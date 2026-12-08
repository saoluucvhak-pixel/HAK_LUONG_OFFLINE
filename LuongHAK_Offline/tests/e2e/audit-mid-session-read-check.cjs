"use strict";
/* global window */
// Audit check on SOURCE / fix candidate with generated TEST issuer:
// Verifies that mid-session license expiry blocks IPC reads (store-load, doc-list, yr-list) in addition to writes.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require("playwright");
const { newIssuer, fromPem, issue } = require("../helpers/license-issuer");
const { fingerprint } = require("../../main/license/machine");
const { createStore, plainProtector } = require("../../main/license/store");
const { createService } = require("../../main/license/service");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-mid-read-"));
const data = path.join(dir, "data");
const lic = path.join(dir, "test-license");
fs.mkdirSync(data);
fs.mkdirSync(lic);
const exportsOut = path.join(dir, "exports");
fs.mkdirSync(exportsOut);
const password = "FixtureAdmin2026a";
const company = { TenCty: "HAK Audit Fixture", MaCty: "HAKAU", MST: "4000123456" };
const staff = "AUDIT-EXPIRY";
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const watchdog = setTimeout(() => { console.error("Timed out in mid-session read check"); process.exit(1); }, process.env.HAK_PACKAGED_EXE ? 600000 : 115000);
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
    schemaVersion: 5, _inputReviews: [], nhanvien: [{ "Mã NV": staff, "Họ và tên": "Nhân viên kiểm đọc" }],
    congty: [{ "Tên công ty": company.TenCty, "Mã công ty": company.MaCty, "Mã số thuế": company.MST }],
    nguoidung: [admin], auditlog: [], baomat: []
  }));
  // HAK_PACKAGED_EXE: chạy trên BẢN ĐÓNG GÓI QA (policy.json do scripts/license-policy.cjs --qa tạo; khóa riêng ở HAK_QA_ISSUER_PEM) thay vì mã nguồn.
  const PACKAGED = process.env.HAK_PACKAGED_EXE || "";
  const issuer = PACKAGED ? fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8")) : newIssuer();
  const uiActivate = async (exp) => {
    const first = await _electron.launch({ executablePath: PACKAGED, args: ["--no-sandbox"], env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1" } });
    const w = await first.firstWindow();
    await w.waitForSelector("#wire");
    const act = issue(issuer, await w.locator("#wire").inputValue(), { config: company, expiresAt: exp });
    await w.fill("#response", act.response);
    await w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(act.file) });
    await w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
    await w.click("#activate");
    for (const t0 = Date.now(); !first.windows().some((x) => /index\.html$/.test(x.url())); await wait(400)) if (Date.now() - t0 > 60000) throw new Error("không vào được app sau kích hoạt (QA)");
    await Promise.race([first.close(), wait(15000)]).catch(() => {});
    try { require("node:child_process").execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ }
  };
  const expiresAt = Math.floor(Date.now() / 1000) + (PACKAGED ? 100 : 40);
  if (!PACKAGED) {
    const service = createService({ publicKey: issuer.x, store: createStore(lic, plainProtector), machine: fingerprint });
    const issued = issue(issuer, service.request({ fresh: true }).wire, { config: company, expiresAt });
    service.activate(issued.response, Buffer.from(issued.file));
    assert.equal(service.status().ok, true);
  } else await uiActivate(expiresAt);

  const app = await _electron.launch({
    executablePath: PACKAGED || require("electron"),
    args: PACKAGED ? ["--no-sandbox"] : ["--no-sandbox", path.resolve(__dirname, "../..")],
    env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1",
      HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain",
      HAK_DOWNLOAD_DIR: exportsOut, HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_SCHEDULE_TICK_MS: "300000" }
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
    // LU-D07: ngay khi hết hạn giữa phiên, main thu hồi phiên và nạp lại giao diện → dữ liệu đã tải trước đó không còn trong renderer
    try { await page.waitForSelector("#main [data-expired-recovery]", { timeout: 20000 }); }
    catch (err) { console.error("DIAG url=" + page.url() + " body=" + String(await page.evaluate(() => document.body.innerText).catch((x) => "<" + x.message + ">")).slice(0, 400)); throw err; }
    const domText = await page.evaluate(() => document.body.innerText + JSON.stringify(Object.keys(window.__hakData || {})));
    assert.ok(!domText.includes("Nhân viên kiểm đọc") && !domText.includes(staff), "Giao diện sau hết hạn không còn dữ liệu nhân viên đã tải");
    assert.equal((await page.evaluate(() => window.hakStore.authState())).ok, false, "phiên bị thu hồi khi hết hạn");
    // Quét TOÀN BỘ hàm cầu IPC: không hàm nào ngoài danh sách đặt lại mật khẩu được trả dữ liệu nghiệp vụ
    const ALLOW = ["hakReset.", "hakExpiredRecovery.", "hakRecoveryO04.companyStatus", "hakRecoveryO04.requestCompany", "hakRecoveryO04.applyCompany", "hakStore.login", "hakStore.logout", "hakStore.authState", "hakStore.recover", "hakStore.load", "hakStore.activity"];
    const sweep = await page.evaluate(async () => {
      const out = {};
      for (const n of Object.keys(window).filter((k) => /^hak[A-Z]/.test(k))) {
        const o = window[n]; if (!o || typeof o !== "object") continue;
        for (const f of Object.keys(o)) {
          if (typeof o[f] !== "function" || /^on[A-Z]/.test(f) || n + "." + f === "hakCompany.quitApp") continue;
          let r; try { r = o[f]({}, "x", "x"); if (r && typeof r.then === "function") r = await Promise.race([r, new Promise((res) => setTimeout(() => res("<timeout>"), 4000))]); } catch (e) { r = "<throw>"; }
          try { out[n + "." + f] = String(JSON.stringify(r === undefined ? null : r)); } catch (e) { out[n + "." + f] = "<unserializable>"; }
        }
      }
      return out;
    });
    const leaked = Object.entries(sweep).filter(([, v]) => v.includes(staff) || v.includes("Nhân viên kiểm đọc") || v.includes(data));
    assert.deepEqual(leaked, [], "Lộ dữ liệu/đường dẫn qua: " + leaked.map((x) => x[0]).join(","));
    const open = Object.entries(sweep).filter(([id, v]) => !ALLOW.some((p) => id === p || (p.endsWith(".") && id.startsWith(p))) && !/ok":false|Giấy phép|^null$|^\[\]$|^false$|^\{\}$|<throw>|<timeout>/.test(v));
    assert.deepEqual(open, [], "Kênh không bị từ chối sau hết hạn giữa phiên: " + open.map((x) => x[0] + "=" + x[1].slice(0, 80)).join(" | "));
    console.log("MID_EXPIRY_SWEEP=" + Object.keys(sweep).length + " hàm cầu IPC được quét");
    // Tải/xuất tệp từ giao diện bị hủy (không có tệp nào ra thư mục xuất)
    const dlBefore = fs.readdirSync(exportsOut).length;
    await page.evaluate(() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["BI-MAT-XUAT"], { type: "text/plain" })); a.download = "xuat-trai-phep.txt"; document.body.appendChild(a); a.click(); });
    await wait(1500);
    assert.equal(fs.readdirSync(exportsOut).length, dlBefore, "Không xuất tệp sau khi hết hạn");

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

    // Đóng app sau khi hết hạn: backupOnClose không tạo thêm bản sao lưu
    const backupsDir = path.join(data, "backups");
    const backupsBeforeClose = fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).length : 0;
    await Promise.race([app.close().catch(() => {}), wait(5000)]);
    try { const child = app.process(); if (child.exitCode === null && child.signalCode === null) child.kill(); } catch (e) { /* đã đóng */ }
    const backupsAfterClose = fs.existsSync(backupsDir) ? fs.readdirSync(backupsDir).length : 0;
    assert.equal(backupsAfterClose, backupsBeforeClose, "Không tạo backupOnClose khi đã hết hạn");

    // Tái kích hoạt hợp lệ sau hết hạn giữa phiên: mở lại app hoạt động bình thường, không mất dữ liệu
    if (PACKAGED) await uiActivate(Math.floor(Date.now() / 1000) + 3600);
    else {
      const service = createService({ publicKey: issuer.x, store: createStore(lic, plainProtector), machine: fingerprint });
      const renewed = issue(issuer, service.request({ fresh: true }).wire, { config: company, expiresAt: Math.floor(Date.now() / 1000) + 3600 });
      service.activate(renewed.response, Buffer.from(renewed.file));
      assert.equal(service.status().ok, true, "Tái kích hoạt hợp lệ sau hết hạn");
    }
    const app2 = await _electron.launch({
      executablePath: PACKAGED || require("electron"),
      args: PACKAGED ? ["--no-sandbox"] : ["--no-sandbox", path.resolve(__dirname, "../..")],
      env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1",
        HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain",
        HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_SCHEDULE_TICK_MS: "300000" }
    });
    try {
      const p2 = await app2.firstWindow();
      await p2.waitForSelector("#main input[data-f=u]", { timeout: 25000 });
      await p2.fill("#main input[data-f=u]", "admin");
      await p2.fill("#main input[data-f=p]", password);
      await p2.click("#main button.big");
      await p2.waitForSelector("#nav button[data-k=home]", { timeout: 20000 });
      const reloaded = await p2.evaluate(() => window.hakStore.load());
      assert.equal(reloaded.ok, true);
      assert.ok(JSON.parse(reloaded.text).nhanvien.some(x => x["Mã NV"] === staff), "Dữ liệu trước hết hạn còn nguyên sau tái kích hoạt");
      const saveAgain = await p2.evaluate((sig) => window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [{ "Mã NV": "AUDIT-EXPIRY", "Họ và tên": "Nhân viên tái kích hoạt" }] }, sig), reloaded.baseSig);
      assert.equal(saveAgain && saveAgain.ok, true, "Ghi được bình thường sau tái kích hoạt: " + JSON.stringify(saveAgain));
    } finally {
      await Promise.race([app2.close().catch(() => {}), wait(5000)]);
      try { const child2 = app2.process(); if (child2.exitCode === null && child2.signalCode === null) child2.kill(); } catch (e) { /* đã đóng */ }
    }
  } finally {
    await Promise.race([app.close().catch(() => {}), wait(5000)]);
    try { const child = app.process(); if (child.exitCode === null && child.signalCode === null) child.kill(); } catch (error) { /* ứng dụng đã đóng */ }
  }
}
run().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; }).finally(() => {
  clearTimeout(watchdog);
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (error) {
    if (!["EBUSY", "EPERM"].includes(error.code)) throw error;
  }
  process.exit(process.exitCode || 0);
});
