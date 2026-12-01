"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { pathToFileURL } = require("url");
const { createGuard } = require("../../main/ipc-guard");
const kdf = require("../../main/password-kdf");

function makeEvent(appDir, wcId = 1) {
  return {
    sender: { id: wcId, mainFrame: { url: pathToFileURL(path.join(appDir, "index.html")).href }, getURL() { return this.mainFrame.url; } },
    senderFrame: null
  };
}

test("password-kdf: new hashes use scrypt and verify legacy PBKDF2-SHA256 hashes", () => {
  const salt = crypto.randomBytes(16).toString("hex");
  const scryptHash = kdf.hashPassword("MatKhau@123", salt);
  assert.ok(scryptHash.startsWith("scrypt$16384$8$1$"));
  assert.equal(kdf.isLegacyHash(scryptHash), false);
  assert.equal(kdf.verifyPassword("MatKhau@123", { salt, hash: scryptHash }), true);
  assert.equal(kdf.verifyPassword("SaiMatKhau", { salt, hash: scryptHash }), false);

  const legacyHash = kdf.hashPbkdf2("Cu@123456", salt, 210000);
  assert.equal(kdf.isLegacyHash(legacyHash), true);
  assert.equal(kdf.verifyPassword("Cu@123456", { salt, iter: 210000, hash: legacyHash }), true);
  assert.equal(kdf.verifyPassword("Sai", { salt, iter: 210000, hash: legacyHash }), false);
});

test("ipc-guard: durable lockout persists across guard restarts and clears on valid login", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-lockout-"));
  const lockoutFile = path.join(tmpDir, "lockout.json");
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = kdf.hashPassword("Admin@123", salt);
  const users = [{ tenDangNhap: "admin", vaiTro: "admin", khoa: false, salt, iter: 210000, hash }];
  let clock = 1000000;

  const opts = {
    lockoutFile,
    now: () => clock,
    maxFails: 5,
    lockMs: 30000,
    readUsers: () => users,
    rolePerms: () => ["system.admin", "payroll.view"],
    verify: (pw, u) => kdf.verifyPassword(pw, u)
  };

  const g1 = createGuard(tmpDir, opts);
  const ev = makeEvent(tmpDir, 7);
  for (let i = 0; i < 5; i++) {
    const r = g1.login(ev, "admin", "wrong-" + i);
    assert.equal(r.ok, false);
  }
  assert.ok(fs.existsSync(lockoutFile), "lockout.json must be persisted");

  // Simulate app restart with a brand new guard instance reading the same lockoutFile
  const g2 = createGuard(tmpDir, opts);
  const blocked = g2.login(ev, "admin", "Admin@123");
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /chờ 30 giây/);

  // Advance past lockout window -> valid login succeeds and clears lockout
  clock += 31000;
  const okRes = g2.login(ev, "admin", "Admin@123");
  assert.equal(okRes.ok, true);
  assert.equal(g2.stepUp(ev, "wrong").ok, false);
  assert.equal(g2.stepUp(ev, "Admin@123").ok, true);

  g2.revokeAll();
  assert.equal(g2.current(ev), null);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
