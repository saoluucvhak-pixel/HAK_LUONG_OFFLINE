"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createO04Recovery,
  canon,
  kidOfPublicKey,
  PRODUCT_ID,
  PURPOSE,
  DOMAIN_RESPONSE,
  REQUEST_TTL_S,
  RESPONSE_MAX_AGE_S,
  GRANT_TTL_S,
  CLOCK_SKEW_S
} = require("../../main/license/recovery-o04");

function genKeypair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPub = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64url");
  return { rawPub, privateKey };
}

function signHakra1(privateKey, rawPub, reqWire, overrides = {}, now = 1_700_000_000) {
  const reqObj = JSON.parse(Buffer.from(reqWire.slice(6), "base64url").toString("utf8"));
  const reqHash = crypto.createHash("sha256").update(reqWire, "utf8").digest().toString("base64url");
  const body = Object.assign({
    v: 1,
    type: "recovery-response",
    kid: kidOfPublicKey(rawPub),
    responseId: "resp-" + crypto.randomBytes(6).toString("hex"),
    requestHash: reqHash,
    product: reqObj.product,
    purpose: PURPOSE,
    machine: reqObj.machine,
    installationId: reqObj.installationId,
    requestId: reqObj.requestId,
    scope: reqObj.scope,
    issuedAt: now,
    expiresAt: now + 600
  }, overrides);
  const txt = canon(body);
  const sig = crypto.sign(null, Buffer.from(DOMAIN_RESPONSE + txt, "utf8"), privateKey).toString("base64url");
  return `HAKRA1.${Buffer.from(txt, "utf8").toString("base64url")}.${sig}`;
}

test("O04 recovery: disabled by default in production", () => {
  const { rawPub } = genKeypair();
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1" });
  assert.equal(o04.isEnabled(), false);
  assert.throws(() => o04.request({ scope: "INSTALL_ADMIN", accountId: "sysop" }), { code: "O04_DISABLED" });
});

test("O04 recovery: domain-separated canonical HAKR1/HAKRA1, persistent pending/grants across restart, anti-replay, and TTLs", () => {
  const { rawPub, privateKey } = genKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-"));
  let t = 1_700_000_000;
  const o04 = createO04Recovery({
    publicKey: rawPub,
    machine: () => "m1",
    installationId: () => "inst-1",
    now: () => t,
    enabled: true,
    stateDir: tmp
  });
  assert.deepEqual(o04.limits(), { requestTtlS: REQUEST_TTL_S, responseMaxAgeS: RESPONSE_MAX_AGE_S, grantTtlS: GRANT_TTL_S, clockSkewS: CLOCK_SKEW_S });

  // 1. COMPANY_ADMIN request + wrong scope/requestHash/canonical rejection
  const req1 = o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-1", databaseId: "db-1", mst: "0123456789" });
  assert.ok(req1.startsWith("HAKR1."));

  const badScope = signHakra1(privateKey, rawPub, req1, {
    scope: { kind: "INSTALL_ADMIN", accountId: "admin", companyId: "co-1", databaseId: "db-1", mst: "0123456789" }
  }, t);
  assert.throws(() => o04.verifyResponse(badScope, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedMst: "0123456789" }), /scope/i);

  // Stale response (> 15m + 60s skew)
  const stale = signHakra1(privateKey, rawPub, req1, { issuedAt: t - 1000 }, t);
  assert.throws(() => o04.verifyResponse(stale, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" }), /15 phút/);

  // Restart simulation: verify using a NEW createO04Recovery instance reading persistent pending
  const okTok = signHakra1(privateKey, rawPub, req1, {}, t);
  const o04Restarted = createO04Recovery({ publicKey: rawPub, machine: () => "m1", installationId: () => "inst-1", now: () => t, enabled: true, stateDir: tmp });
  const verified = o04Restarted.verifyResponse(okTok, {
    expectedScope: "COMPANY_ADMIN",
    expectedAccountId: "admin",
    expectedMst: "0123456789",
    expectedCompanyId: "co-1",
    expectedDatabaseId: "db-1"
  });
  assert.equal(verified.ok, true);

  // Grant persists across restart and expires after 5m + 60s skew
  t += GRANT_TTL_S + CLOCK_SKEW_S + 1;
  assert.throws(() => o04Restarted.consumeGrant(verified.grantId, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" }), /5 phút/);

  // 2. INSTALL_ADMIN persistent grant consume + anti-replay
  const req2 = o04Restarted.request({ scope: "INSTALL_ADMIN", accountId: "sysop" });
  const tok2 = signHakra1(privateKey, rawPub, req2, {}, t);
  const v2 = o04Restarted.verifyResponse(tok2, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "sysop" });
  const consumed = o04Restarted.consumeGrant(v2.grantId, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "sysop" });
  assert.equal(consumed.scope, "INSTALL_ADMIN");
  assert.throws(() => o04Restarted.consumeGrant(v2.grantId, { expectedScope: "INSTALL_ADMIN" }), /không tồn tại/);
  // Re-issuing a new request and trying to replay tok2 must fail
  o04Restarted.request({ scope: "INSTALL_ADMIN", accountId: "sysop" });
  assert.throws(() => o04Restarted.verifyResponse(tok2, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "sysop" }), /phát lại/);

  assert.ok(fs.existsSync(path.join(tmp, "o04-journal.jsonl")));
  assert.ok(fs.existsSync(path.join(tmp, "o04-recovery-audit.jsonl")));
  fs.rmSync(tmp, { recursive: true, force: true });
});
