"use strict";
// O04 Recovery Migration (dev/QA only unless explicitly authorized): HAKR1 (request) / HAKRA1 (signed response).
// Production flag in policy.json (`qa: false`) keeps HAKR1/HAKRA1 disabled until formally enabled.
// Request TTL: 24h; Response max age: 15m; Grant TTL: max 5m.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const PRODUCT_ID = "com.hakgroup.luongoffline";
const SCOPES = new Set(["COMPANY_ADMIN", "INSTALL_ADMIN"]);
const REQUEST_TTL_S = 24 * 3600;
const RESPONSE_MAX_AGE_S = 15 * 60;
const GRANT_TTL_S = 5 * 60;

function b64uEnc(buf) {
  return Buffer.from(buf).toString("base64url");
}
function b64uDec(str) {
  return Buffer.from(String(str || ""), "base64url");
}

function createO04Recovery({ publicKey, machine, now, enabled = false, product = PRODUCT_ID, auditDir = "" } = {}) {
  const clock = now || (() => Math.floor(Date.now() / 1000));
  let pending = null;
  const grants = new Map();

  function ensureEnabled() {
    if (!enabled) {
      const err = new Error("O04 HAKR1/HAKRA1 chưa bật trên bản phát hành này.");
      err.code = "O04_DISABLED";
      throw err;
    }
  }

  function appendAudit(action, detail) {
    if (!auditDir) return;
    try {
      fs.mkdirSync(auditDir, { recursive: true });
      fs.appendFileSync(
        path.join(auditDir, "o04-recovery-audit.jsonl"),
        JSON.stringify({ at: new Date(clock() * 1000).toISOString(), action, detail: detail || {} }) + "\n",
        "utf8"
      );
    } catch (e) { /* best effort audit */ }
  }

  return {
    isEnabled: () => !!enabled,
    limits: () => ({ requestTtlS: REQUEST_TTL_S, responseMaxAgeS: RESPONSE_MAX_AGE_S, grantTtlS: GRANT_TTL_S }),
    request({ scope, mst = "" } = {}) {
      ensureEnabled();
      if (!SCOPES.has(scope)) throw new Error("Scope khôi phục không hợp lệ.");
      const nonce = crypto.randomBytes(16).toString("hex");
      const t = clock();
      const payload = {
        v: 1,
        product,
        machine: machine(),
        scope,
        mst: String(mst || "").trim(),
        nonce,
        iat: t,
        exp: t + REQUEST_TTL_S
      };
      pending = payload;
      appendAudit("O04_REQUEST", { scope, mst: payload.mst, iat: t });
      return "HAKR1." + b64uEnc(JSON.stringify(payload));
    },
    verifyResponse(token, { expectedScope, expectedMst = "" } = {}) {
      ensureEnabled();
      const t = clock();
      if (!pending) throw new Error("Chưa có yêu cầu HAKR1 đang chờ.");
      if (t > pending.iat + REQUEST_TTL_S) {
        pending = null;
        throw new Error("Yêu cầu HAKR1 đã quá hạn 24 giờ.");
      }
      const parts = String(token || "").trim().split(".");
      if (parts.length !== 3 || parts[0] !== "HAKRA1") throw new Error("Định dạng HAKRA1 không hợp lệ.");
      const bodyBuf = b64uDec(parts[1]);
      const sigBuf = b64uDec(parts[2]);
      const pub = crypto.createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), b64uDec(publicKey)]), format: "der", type: "spki" });
      if (!crypto.verify(null, bodyBuf, pub, sigBuf)) throw new Error("Chữ ký HAKRA1 không hợp lệ.");
      const claims = JSON.parse(bodyBuf.toString("utf8"));
      if (claims.product !== product) throw new Error("Sai Product ID.");
      if (claims.machine !== machine()) throw new Error("Sai máy.");
      if (claims.nonce !== pending.nonce) throw new Error("Sai nonce (không khớp yêu cầu HAKR1).");
      if (expectedScope && claims.scope !== expectedScope) throw new Error("Sai phạm vi khôi phục (scope).");
      if (claims.scope === "COMPANY_ADMIN" && expectedMst && claims.mst !== expectedMst) throw new Error("MST không khớp công ty.");
      if (!Number.isFinite(claims.exp) || claims.exp < t) throw new Error("Phản hồi HAKRA1 đã hết hạn.");
      if (Number.isFinite(claims.iat) && t - claims.iat > RESPONSE_MAX_AGE_S) throw new Error("Phản hồi HAKRA1 quá hạn 15 phút.");
      pending = null; // single-use
      const grantId = crypto.randomBytes(12).toString("hex");
      grants.set(grantId, { scope: claims.scope, mst: claims.mst || "", exp: Math.min(claims.exp, t + GRANT_TTL_S) });
      appendAudit("O04_VERIFIED", { scope: claims.scope, mst: claims.mst || "", grantId });
      return { ok: true, scope: claims.scope, mst: claims.mst || "", grantId, grantTtlS: GRANT_TTL_S };
    },
    consumeGrant(grantId, expectedScope) {
      ensureEnabled();
      const g = grants.get(grantId);
      if (!g) throw new Error("Grant khôi phục không tồn tại hoặc đã sử dụng.");
      grants.delete(grantId);
      if (clock() > g.exp) throw new Error("Grant khôi phục đã quá hạn 5 phút.");
      if (expectedScope && g.scope !== expectedScope) throw new Error("Grant không đúng phạm vi.");
      appendAudit("O04_GRANT_CONSUMED", { scope: g.scope, mst: g.mst, grantId });
      return g;
    }
  };
}

module.exports = { createO04Recovery, SCOPES, PRODUCT_ID, REQUEST_TTL_S, RESPONSE_MAX_AGE_S, GRANT_TTL_S };
