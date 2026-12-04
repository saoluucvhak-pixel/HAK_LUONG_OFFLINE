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

test("O04 recovery: independent installationId, multi-company same-accountId isolation, strict 5m grant, full journal, clock rollback/missing fail-closed", () => {
  const { rawPub, privateKey } = genKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-"));
  let t = 1_700_000_000;
  const o04 = createO04Recovery({
    publicKey: rawPub,
    machine: () => "m1",
    now: () => t,
    enabled: true,
    stateDir: tmp
  });
  assert.deepEqual(o04.limits(), { requestTtlS: REQUEST_TTL_S, responseMaxAgeS: RESPONSE_MAX_AGE_S, grantTtlS: GRANT_TTL_S, clockSkewS: CLOCK_SKEW_S });

  // Independent installationId is NOT equal to machine()
  const reqA = o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-A", databaseId: "db-A", mst: "0100000001" });
  const reqB = o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-B", databaseId: "db-B", mst: "0200000002" });
  const parsedA = JSON.parse(Buffer.from(reqA.slice(6), "base64url").toString("utf8"));
  assert.notEqual(parsedA.installationId, "m1");

  // Pending for Company A and Company B with same accountId 'admin' do NOT collide
  const tokA = signHakra1(privateKey, rawPub, reqA, {}, t);
  const tokB = signHakra1(privateKey, rawPub, reqB, {}, t);
  const vA = o04.verifyResponse(tokA, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedCompanyId: "co-A", expectedDatabaseId: "db-A", expectedMst: "0100000001" });
  assert.equal(vA.ok, true);

  // Grant expires strictly after 5m (NO skew extension)
  t += GRANT_TTL_S + 1;
  assert.throws(() => o04.consumeGrant(vA.grantId, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" }), /5 phút/);

  // Company B request still works with fresh response
  const reqB2 = o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-B", databaseId: "db-B", mst: "0200000002" });
  const tokB2 = signHakra1(privateKey, rawPub, reqB2, {}, t);
  const o04Restarted = createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => t, enabled: true, stateDir: tmp });
  const vB = o04Restarted.verifyResponse(tokB2, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedCompanyId: "co-B", expectedDatabaseId: "db-B", expectedMst: "0200000002" });
  const consumed = o04Restarted.consumeGrant(vB.grantId, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" });
  assert.equal(consumed.scope, "COMPANY_ADMIN");

  // Full journal states recorded
  const jLines = fs.readFileSync(path.join(tmp, "o04-journal.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).state);
  for (const st of ["PREPARED", "VERIFIED", "STAGED", "COMMITTING", "COMMITTED", "CLEANED"]) {
    assert.ok(jLines.includes(st), `Journal missing state ${st}`);
  }

  // Clock rollback > 60s fails closed
  t -= 120;
  assert.throws(() => o04Restarted.request({ scope: "INSTALL_ADMIN", accountId: "sysop" }), /lùi/);
  t += 120;

  // Missing clock file fails closed when pending/consumed exists
  fs.unlinkSync(path.join(tmp, "o04-clock.json"));
  assert.throws(() => o04Restarted.request({ scope: "INSTALL_ADMIN", accountId: "sysop" }), /Thiếu tệp đồng hồ/);

  // Unused tokB var check
  assert.ok(tokB.startsWith("HAKRA1."));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("O04 KCS B.5-B.9: live-PID lock >30s is NOT stolen, dead-PID lock recovers, corrupt installation-id & journal fault fail closed", () => {
  const { rawPub } = genKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-kcs-"));
  const t = 1_700_000_000;
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => t, enabled: true, stateDir: tmp });

  // B.6: Live PID holding o04.lock > 30s must NOT be broken
  const lockFile = path.join(tmp, "o04.lock");
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, at: Date.now() - 120000 }), "utf8");
  const oldTime = new Date(Date.now() - 120000);
  fs.utimesSync(lockFile, oldTime, oldTime);
  assert.throws(() => o04.request({ scope: "INSTALL_ADMIN", accountId: "sysop" }), /tiến trình khác giữ/);
  assert.equal(fs.existsSync(lockFile), true);

  // Dead PID holding o04.lock IS recovered cleanly
  fs.writeFileSync(lockFile, JSON.stringify({ pid: 999999, at: Date.now() - 120000 }), "utf8");
  const req = o04.request({ scope: "INSTALL_ADMIN", accountId: "sysop" });
  assert.ok(req.startsWith("HAKR1."));
  assert.equal(fs.existsSync(lockFile), false);

  // B.7: Corrupt installation-id fails closed (never silently regenerates)
  fs.writeFileSync(path.join(tmp, "installation-id"), "corrupt!!", "utf8");
  assert.throws(() => o04.request({ scope: "INSTALL_ADMIN", accountId: "sysop" }), /installation-id bị hỏng/);

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("O04 preserves the pending request when writing verification journal fails", (t) => {
  const { rawPub, privateKey } = genKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-journal-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const now = 1_700_000_000;
  const o04 = createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => now, enabled: true, stateDir: tmp });
  const expected = { expectedScope: "INSTALL_ADMIN", expectedAccountId: "sysop" };
  const wire = o04.request({ scope: expected.expectedScope, accountId: expected.expectedAccountId });
  const response = signHakra1(privateKey, rawPub, wire, {}, now);
  const pending = path.join(tmp, "o04-pending.json"), before = fs.readFileSync(pending, "utf8");
  const journal = path.join(tmp, "o04-journal.jsonl");
  const append = fs.appendFileSync;
  const mock = t.mock.method(fs, "appendFileSync", (file, ...args) => {
    if (file === journal) throw Object.assign(new Error("No room for journal"), { code: "ENOSPC" });
    return append(file, ...args);
  });
  assert.throws(() => o04.verifyResponse(response, expected), { code: "ENOSPC" });
  assert.equal(fs.readFileSync(pending, "utf8"), before);
  assert.equal(fs.existsSync(path.join(tmp, "o04-grants.json")), false);
  mock.mock.restore();
  assert.equal(o04.verifyResponse(response, expected).ok, true);
});

for (const phase of ["VERIFIED", "STAGED", "COMMITTING", "credential", "COMMITTED", "consume", "CLEANED"]) {
  test("O04 Company Admin preserves a safe state for ENOSPC at " + phase, (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-company-fault-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const { rawPub, privateKey } = genKeypair();
    const newRecovery = () => createO04Recovery({ publicKey: rawPub, machine: () => "m1", now: () => 1_700_000_000, enabled: true, stateDir: dir });
    const expected = {
      expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedCompanyId: "co-A", expectedDatabaseId: "db-A", expectedMst: "0100000001"
    };
    const request = newRecovery().request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-A", databaseId: "db-A", mst: "0100000001" });
    const response = signHakra1(privateKey, rawPub, request);
    const pendingFile = path.join(dir, "o04-pending.json"), consumedFile = path.join(dir, "o04-consumed.json");
    const pending = fs.readFileSync(pendingFile, "utf8");
    const oldFingerprint = "a".repeat(64), newFingerprint = "b".repeat(64);
    let fingerprint = oldFingerprint, writes = 0, fault = true;
    const diskFull = () => { throw Object.assign(new Error("ENOSPC fixture"), { code: "ENOSPC" }); };
    const append = fs.appendFileSync, rename = fs.renameSync;
    t.mock.method(fs, "appendFileSync", (file, data, ...args) => {
      if (fault && file === path.join(dir, "o04-journal.jsonl") && JSON.parse(data).state === phase) diskFull();
      return append(file, data, ...args);
    });
    t.mock.method(fs, "renameSync", (from, to) => {
      if (fault && phase === "consume" && to === consumedFile) diskFull();
      return rename(from, to);
    });
    const attempt = () => newRecovery().commitPasswordReset(response, expected, {
      currentFingerprint: fingerprint,
      stageCredential: () => ({ fingerprint: newFingerprint, save() {
        if (fault && phase === "credential") diskFull();
        fingerprint = newFingerprint;
        writes += 1;
      } })
    });
    if (["VERIFIED", "STAGED", "COMMITTING", "credential"].includes(phase)) {
      assert.throws(attempt, /ENOSPC/);
      assert.equal(fingerprint, oldFingerprint);
      assert.equal(fs.readFileSync(pendingFile, "utf8"), pending);
      assert.equal(fs.existsSync(consumedFile), false);
      fault = false;
      assert.deepEqual(attempt(), { cleanupPending: false });
    } else {
      assert.deepEqual(attempt(), { cleanupPending: true });
      assert.equal(fingerprint, newFingerprint);
      fault = false;
    }
    assert.throws(attempt, /đã được sử dụng/);
    assert.equal(writes, 1);
    assert.equal(fingerprint, newFingerprint);
    assert.equal(fs.existsSync(consumedFile), true);
  });
}

test("O04 application QA activation requires an unpackaged app and a test public key", () => {
  const { createForApp } = require("../../main/license/recovery-o04-company");
  const { publicKey } = require("../../main/license/policy.json");
  const { rawPub } = genKeypair();
  const runtime = (isPackaged, env) => createForApp({ app: { isPackaged, getPath: () => "" }, machine: () => "m1", env });
  assert.equal(runtime(true, { HAK_O04_QA: "1", HAK_O04_QA_PUBLIC_KEY: rawPub }).isEnabled(), false);
  assert.equal(runtime(false, { HAK_O04_QA: "1", HAK_O04_QA_PUBLIC_KEY: publicKey }).isEnabled(), false);
  assert.equal(runtime(false, { HAK_O04_QA_PUBLIC_KEY: rawPub }).isEnabled(), false);
  assert.equal(runtime(false, { HAK_O04_QA: "1", HAK_O04_QA_PUBLIC_KEY: rawPub }).isEnabled(), true);
});
