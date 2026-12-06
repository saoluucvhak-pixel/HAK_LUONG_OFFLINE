"use strict";
/* global window */
// Audit check on SOURCE (26334c6) with generated TEST issuer:
// Verifies whether mid-session license expiry blocks IPC reads (store-load, doc-list, yr-list) in addition to writes.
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

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-mid-read-"));
const data = path.join(dir, "data");
const lic = path.join(dir, "test-license");
fs.mkdirSync(data);
fs.mkdirSync(lic);
const password = "FixtureAdmin2026a";
const company = { TenCty: "HAK Audit Fixture", MaCty: "HAKAU", MST: "4000123456" };
const staff = "AUDIT-EXPIRY";
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const watchdog = setTimeout(() => { console.error("Timed out in mid-session read check"); process.exit(1); }, 115000);
watchdog.unref();

function recordsDigest() {
  const db = new DatabaseSync(path.join(data, "data.sqlite"), { readOnly: true });
  try {
    const check = db.prepare("PRAGMA integrity_check").get();
    assert.equal(check.integrity_check, "ok");
    const records = db.prepare("SELECT tbl, json FROM records ORDER BY tbl, json").all();
    return crypto.createHash("sha256").update(JSON.stringify(records)).digest("hex");
  } finally { db.close(); }
}

async function run() {
  const salt = crypto.randomBytes(16).toString("hex"), iter = 210000;
  const admin = { id: "ADMIN", tenDangNhap: "admin", hoTen: "Quản trị thử", vaiTro: "admin", khoa: false, salt, iter,
    hash: crypto.pbkdf2Sync(password, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") };
  fs.writeFileSync(path.join(data, "data.json"), JSON.stringify({
    schemaVersion: 5, nhanvien: [{ "Mã NV": staff, "Họ và tên": "Nhân viên kiểm đọc" }],
    congty: [{ "Tên công ty": company.TenCty, "Mã công ty": company.MaCty, "Mã số thuế": company.MST }],
    nguoidung: [admin], auditlog: [], baomat: []
  }));
  const issuer = newIssuer();
  const service = createService({ publicKey: issuer.x, store: createStore(lic, plainProtector), machine: fingerprint });
  const expiresAt = Math.floor(Date.now() / 1000) + 40;
  const issued = issue(issuer, service.request({ fresh: true }).wire, { config: company, expiresAt });
  service.activate(issued.response, Buffer.from(issued.file));
  assert.equal(service.status().ok, true);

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
    const before = await page.evaluate(() => window.hakStore.load());
    assert.equal(before.ok, true);
    assert.ok(JSON.parse(before.text).nhanvien.some(x => x["Mã NV"] === staff), "Active session reads employee");
    const beforeDigest = recordsDigest();

    const left = expiresAt * 1000 - Date.now();
    if (left > 0) await wait(left + 6000);

    // Trigger license cache refresh via write attempt, then test IPC reads in same session
    const after = await page.evaluate(async () => {
      const saveRes = window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [{ "Mã NV": "AUDIT-EXPIRY", "Họ và tên": "Blocked" }] });
      const loadRes = window.hakStore.load();
      let docRes = null;
      try { docRes = await window.hakDocs.list({}); } catch (e) { docRes = { ok: false, error: e.message }; }
      let yrRes = null;
      try { yrRes = await window.hakYears.list(); } catch (e) { yrRes = { ok: false, error: e.message }; }
      const parsedLoad = loadRes && loadRes.text ? JSON.parse(loadRes.text) : null;
      return {
        saveBlocked: !!(saveRes && saveRes.licenseBlocked),
        loadOk: !!(loadRes && loadRes.ok),
        loadHasStaff: !!(parsedLoad && Array.isArray(parsedLoad.nhanvien) && parsedLoad.nhanvien.some(x => x["Mã NV"] === "AUDIT-EXPIRY")),
        loadIsBootstrap: !!(parsedLoad && parsedLoad._preAuthBootstrap),
        docOk: !!(docRes && docRes.ok),
        yrOk: !!(yrRes && yrRes.ok)
      };
    });
    console.log("MID_EXPIRY_RESULT=" + JSON.stringify(after));
    assert.equal(recordsDigest(), beforeDigest, "SQLite unchanged");
    assert.equal(after.saveBlocked, true, "Write must be blocked");
    assert.equal(after.loadHasStaff, false, "Read (store-load) must NOT return business staff data after mid-session expiry");
    assert.equal(after.docOk, false, "Read (doc-list) must be denied after mid-session expiry");
    assert.equal(after.yrOk, false, "Read (yr-list) must be denied after mid-session expiry");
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
