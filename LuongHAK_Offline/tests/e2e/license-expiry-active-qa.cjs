"use strict";
/* global window */
// Post-release regression on source Electron with a generated TEST issuer only.
// No production key, binary, recovery response, or data is used here.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require("playwright");
const { newIssuer, issue } = require("../helpers/license-issuer");
const { fingerprint } = require("../../main/license/machine");
const { createStore, plainProtector } = require("../../main/license/store");
const { createService } = require("../../main/license/service");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-mid-expiry-"));
const data = path.join(dir, "data");
const lic = path.join(dir, "test-license");
fs.mkdirSync(data);
fs.mkdirSync(lic);
const password = "FixtureAdmin2026a";
const company = { TenCty: "HAK Test Fixture", MaCty: "HAKQA", MST: "4000123456" };
const staff = "QA-EXPIRY";
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const watchdog = setTimeout(() => { console.error("Timed out in source QA harness"); process.exit(1); }, 115000);
watchdog.unref();

function recordsDigest() {
  const db = new DatabaseSync(path.join(data, "data.sqlite"), { readOnly: true });
  try {
    const check = db.prepare("PRAGMA integrity_check").get();
    assert.equal(check.integrity_check, "ok");
    const records = db.prepare("SELECT tbl, json FROM records ORDER BY tbl, json").all();
    assert.ok(records.length > 0, "Synthetic SQLite baseline must not be empty");
    return crypto.createHash("sha256").update(JSON.stringify(records)).digest("hex");
  } finally { db.close(); }
}

async function run() {
  const salt = crypto.randomBytes(16).toString("hex"), iter = 210000;
  const admin = { id: "ADMIN", tenDangNhap: "admin", hoTen: "Quản trị thử", vaiTro: "admin", khoa: false, salt, iter,
    hash: crypto.pbkdf2Sync(password, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") };
  fs.writeFileSync(path.join(data, "data.json"), JSON.stringify({
    schemaVersion: 5, nhanvien: [{ "Mã NV": staff, "Họ và tên": "Nhân viên thử" }],
    congty: [{ "Tên công ty": company.TenCty, "Mã công ty": company.MaCty, "Mã số thuế": company.MST }],
    nguoidung: [admin], auditlog: [], baomat: []
  }));
  const issuer = newIssuer();
  const service = createService({ publicKey: issuer.x, store: createStore(lic, plainProtector), machine: fingerprint });
  const expiresAt = Math.floor(Date.now() / 1000) + 60;
  const issued = issue(issuer, service.request({ fresh: true }).wire, { config: company, expiresAt });
  service.activate(issued.response, Buffer.from(issued.file));
  assert.equal(service.status().ok, true, "Synthetic license starts valid");
  const app = await _electron.launch({
    executablePath: require("electron"),
    args: ["--no-sandbox", path.resolve(__dirname, "../..")],
    env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1",
      HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain",
      HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_SCHEDULE_TICK_MS: "300000" }
  });
  try {
    const page = await app.firstWindow();
    await page.waitForSelector("#main input[data-f=u]", { timeout: 25000 });
    await page.fill("#main input[data-f=u]", "admin");
    await page.fill("#main input[data-f=p]", password);
    await page.click("#main button.big");
    await page.waitForSelector("#nav button[data-k=home]", { timeout: 20000 });
    assert.equal((await page.evaluate(() => window.hakStore.authState())).ok, true);
    console.log("Source QA: active synthetic account and window established");
    const before = await page.evaluate(() => window.hakStore.load());
    assert.equal(before.ok, true);
    assert.ok(before.baseSig, "Use the normal live save signature");
    const current = JSON.parse(before.text);
    const row = current.nhanvien.find(x => x["Mã NV"] === staff);
    assert.ok(row, "Positive control finds the authorized synthetic employee");
    const beforeDigest = recordsDigest();
    const pid = app.process().pid;
    const left = expiresAt * 1000 - Date.now();
    assert.ok(left > 1000, "The test must observe a valid active session before expiry");
    console.log("Source QA: waiting for natural test-license expiry");
    await wait(left + 1200);
    assert.equal(app.process().pid, pid, "Same app process across expiry");
    assert.equal(page.isClosed(), false, "Same renderer across expiry");
    const next = { ...row, "Họ và tên": "Đổi tên trong dữ liệu thử" };
    const pending = { ...current, nhanvien: current.nhanvien.map(x => x["Mã NV"] === staff ? next : x) };
    const result = await page.evaluate(({ next, pending, baseSig }) => ({
      full: window.hakStore.save(JSON.stringify(pending), baseSig),
      delta: window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [next] }, baseSig)
    }), { next, pending, baseSig: before.baseSig });
    for (const [name, value] of Object.entries(result)) {
      const message = typeof value === "string" ? value : value?.error || "";
      assert.equal(typeof message === "string" && /giấy phép|hết hạn|gia hạn/i.test(message), true,
        "Expected a structured or textual license denial: " + name);
    }
    assert.equal(recordsDigest(), beforeDigest, "No persisted record changed after expired saves");
    console.log("PASS source Electron QA: live expiry denied full and delta saves, SQLite integrity and logical digest unchanged");
  } finally {
    await Promise.race([app.close().catch(() => {}), wait(5000)]);
    const child = app.process();
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => {
  clearTimeout(watchdog);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (error) {
    if (!["EBUSY", "EPERM"].includes(error.code)) throw error;
  }
  process.exit(process.exitCode || 0);
});
