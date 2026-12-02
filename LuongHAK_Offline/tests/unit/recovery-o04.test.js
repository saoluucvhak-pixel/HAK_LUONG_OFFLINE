"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { createO04Recovery, PRODUCT_ID } = require("../../main/license/recovery-o04");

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

test("O04 recovery: HAKR1/HAKRA1 verifies scope, mst, machine, nonce, and single-use in QA mode", () => {
  const { rawPub, privateKey } = genKeypair();
  let t = 1_700_000_000;
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => t, enabled: true });

  const req = o04.request({ scope: "COMPANY_ADMIN", mst: "0123456789" });
  assert.ok(req.startsWith("HAKR1."));
  const payload = JSON.parse(Buffer.from(req.slice(6), "base64url").toString("utf8"));

  // Wrong scope rejected without consuming
  const badScope = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "INSTALL_ADMIN", mst: "0123456789", nonce: payload.nonce, exp: t + 600 });
  assert.throws(() => o04.verifyResponse(badScope, { expectedScope: "COMPANY_ADMIN", expectedMst: "0123456789" }), /scope/i);

  // Valid response passes and is single-use
  const okTok = signHakra1(privateKey, { product: PRODUCT_ID, machine: "m1", scope: "COMPANY_ADMIN", mst: "0123456789", nonce: payload.nonce, exp: t + 600 });
  const res = o04.verifyResponse(okTok, { expectedScope: "COMPANY_ADMIN", expectedMst: "0123456789" });
  assert.equal(res.ok, true);
  assert.equal(res.scope, "COMPANY_ADMIN");
  assert.throws(() => o04.verifyResponse(okTok, { expectedScope: "COMPANY_ADMIN" }), /HAKR1/);
});
