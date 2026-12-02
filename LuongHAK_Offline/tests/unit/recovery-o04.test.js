"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createO04Recovery, PRODUCT_ID, REQUEST_TTL_S, RESPONSE_MAX_AGE_S, GRANT_TTL_S } = require("../../main/license/recovery-o04");

function genKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPub = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64url");
  return { rawPub, privateKey };
}

function signHakra1(privateKey, claims) {
  const body = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const sig = crypto.sign(null, Buffer.from(body, "base64url"), privateKey).toString("base64url");
  return `HAKRA1.${body}.${sig}`;
}

test("O04 recovery: disabled by default in production", () => {
  const { rawPub } = genKeypair();
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1" });
  assert.equal(o04.isEnabled(), false);
  assert.throws(() => o04.request({ scope: "INSTALL_ADMIN" }), { code: "O04_DISABLED" });
});

test("O04 recovery: HAKR1/HAKRA1 enforces 24h request, 15m response, 5m grant, scope/mst, single-use, and audit journal", () => {
  const { rawPub, privateKey } = genKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-"));
  let t = 1_700_000_000;
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => t, enabled: true, auditDir: tmp });
  assert.deepEqual(o04.limits(), { requestTtlS: REQUEST_TTL_S, responseMaxAgeS: RESPONSE_MAX_AGE_S, grantTtlS: GRANT_TTL_S });

  // 1. COMPANY_ADMIN scope + wrong scope rejection + single-use grant
  const req = o04.request({ scope: "COMPANY_ADMIN", mst: "0123456789" });
  const payload = JSON.parse(Buffer.from(req.slice(6), "base64url").toString("utf8"));
  const badScope = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "INSTALL_ADMIN", mst: "0123456789", nonce: payload.nonce, iat: t, exp: t + 600 });
  assert.throws(() => o04.verifyResponse(badScope, { expectedScope: "COMPANY_ADMIN", expectedMst: "0123456789" }), /scope/i);

  // Response older than 15m rejected
  const staleTok = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "COMPANY_ADMIN", mst: "0123456789", nonce: payload.nonce, iat: t - 1000, exp: t + 600 });
  assert.throws(() => o04.verifyResponse(staleTok, { expectedScope: "COMPANY_ADMIN", expectedMst: "0123456789" }), /15 phút/);

  const okTok = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "COMPANY_ADMIN", mst: "0123456789", nonce: payload.nonce, iat: t, exp: t + 600 });
  const res = o04.verifyResponse(okTok, { expectedScope: "COMPANY_ADMIN", expectedMst: "0123456789" });
  assert.equal(res.ok, true);
  assert.ok(res.grantId);
  assert.throws(() => o04.verifyResponse(okTok, { expectedScope: "COMPANY_ADMIN" }), /HAKR1/);

  // Grant expires after 5m
  t += GRANT_TTL_S + 1;
  assert.throws(() => o04.consumeGrant(res.grantId, "COMPANY_ADMIN"), /5 phút/);

  // 2. INSTALL_ADMIN scope + 24h request TTL
  const req2 = o04.request({ scope: "INSTALL_ADMIN" });
  const p2 = JSON.parse(Buffer.from(req2.slice(6), "base64url").toString("utf8"));
  const tok2 = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "INSTALL_ADMIN", nonce: p2.nonce, iat: t, exp: t + 600 });
  const res2 = o04.verifyResponse(tok2, { expectedScope: "INSTALL_ADMIN" });
  const consumed = o04.consumeGrant(res2.grantId, "INSTALL_ADMIN");
  assert.equal(consumed.scope, "INSTALL_ADMIN");

  // 3. Request > 24h rejected
  o04.request({ scope: "INSTALL_ADMIN" });
  t += REQUEST_TTL_S + 1;
  assert.throws(() => o04.verifyResponse(tok2, { expectedScope: "INSTALL_ADMIN" }), /24 giờ/);

  const auditLines = fs.readFileSync(path.join(tmp, "o04-recovery-audit.jsonl"), "utf8").trim().split("\n");
  assert.ok(auditLines.length >= 4);
  fs.rmSync(tmp, { recursive: true, force: true });
});
