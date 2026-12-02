"use strict";
// O04 Recovery Migration (dev/QA only unless explicitly authorized): HAKR1 (request) / HAKRA1 (signed response).
// Production flag in policy.json (`qa: false`) keeps HAKR1/HAKRA1 disabled until formally enabled.
const crypto = require("node:crypto");

const PRODUCT_ID = "com.hakgroup.luongoffline";
const SCOPES = new Set(["COMPANY_ADMIN", "INSTALL_ADMIN"]);

function b64uEnc(buf) {
  return Buffer.from(buf).toString("base64url");
}
function b64uDec(str) {
  return Buffer.from(String(str || ""), "base64url");
}

function createO04Recovery({ publicKey, machine, now, enabled = false, product = PRODUCT_ID }) {
  const clock = now || (() => Math.floor(Date.now() / 1000));
  let pending = null;

  function ensureEnabled() {
    if (!enabled) {
      const err = new Error("O04 HAKR1/HAKRA1 chưa bật trên bản phát hành này.");
      err.code = "O04_DISABLED";
      throw err;
    }
  }

  return {
    isEnabled: () => !!enabled,
    request({ scope, mst = "" } = {}) {
      ensureEnabled();
      if (!SCOPES.has(scope)) throw new Error("Scope khôi phục không hợp lệ.");
      const nonce = crypto.randomBytes(16).toString("hex");
      const payload = {
        v: 1,
        product,
        machine: machine(),
        scope,
        mst: String(mst || "").trim(),
        nonce,
        iat: clock()
      };
      pending = payload;
      return "HAKR1." + b64uEnc(JSON.stringify(payload));
    },
    verifyResponse(token, { expectedScope, expectedMst = "" } = {}) {
      ensureEnabled();
      if (!pending) throw new Error("Chưa có yêu cầu HAKR1 đang chờ.");
      const parts = String(token || "").trim().split(".");
      if (parts.length !== 3 || parts[0] !== "HAKRA1") throw new Error("Định dạng HAKRA1 không hợp lệ.");
      const bodyBuf = b64uDec(parts[1]);
      const sigBuf = b64uDec(parts[2]);
      const pub = crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), b64uDec(publicKey)]), format: "der", type: "spki" });
      if (!crypto.verify(null, bodyBuf, pub, sigBuf)) throw new Error("Chữ ký HAKRA1 không hợp lệ.");
      const claims = JSON.parse(bodyBuf.toString("utf8"));
      const t = clock();
      if (claims.product !== product) throw new Error("Sai Product ID.");
      if (claims.machine !== machine()) throw new Error("Sai máy.");
      if (claims.nonce !== pending.nonce) throw new Error("Sai nonce (không khớp yêu cầu HAKR1).");
      if (expectedScope && claims.scope !== expectedScope) throw new Error("Sai phạm vi khôi phục (scope).");
      if (claims.scope === "COMPANY_ADMIN" && expectedMst && claims.mst !== expectedMst) throw new Error("MST không khớp công ty.");
      if (!Number.isFinite(claims.exp) || claims.exp < t) throw new Error("Phản hồi HAKRA1 đã hết hạn.");
      pending = null; // single-use
      return { ok: true, scope: claims.scope, mst: claims.mst || "" };
    }
  };
}

module.exports = { createO04Recovery, SCOPES, PRODUCT_ID };
