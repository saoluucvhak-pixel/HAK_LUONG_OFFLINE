"use strict";
// LU-D07 / TC-54 / LC-23 / RC-44: giấy phép HẾT HẠN → chỉ đặt lại mật khẩu quản trị (cơ chế HAK V4 hiện hành); không đăng nhập, không gia hạn.
// Khóa người cấp THỬ tạo mới mỗi lần chạy; app nhận qua HAK_LICENSE_TEST_PUBKEY (chỉ khi chưa đóng gói).
// Chạy: xvfb-run -a node tests/e2e/license-reset-expired.cjs
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { newIssuer, fromPem, issue } = require("../helpers/license-issuer");
const M = require("../../main/license/machine"), S = require("../../main/license/store"), { createService } = require("../../main/license/service");

const appPath = path.resolve(__dirname, "../..");
const exeIndex = process.argv.indexOf("--exe");
const packagedExe = exeIndex === -1 ? "" : process.argv[exeIndex + 1];
const issuer = packagedExe ? fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8")) : newIssuer();
const stranger = newIssuer();
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-direct-exp-" + n + "-"));
const LIC = tmp("lic"), DATA = tmp("data"), CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" }, OLD = "MatKhauCu2026", NEWPW = "MatKhauMoi2026", OTHERPW = "KeToan2026ok";
const ok = (n) => console.log("PASS " + n);
const { DatabaseSync } = require("node:sqlite");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const account = (user, role, pw, extra) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return Object.assign({ id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }, extra); };

(async () => {
  const store = S.createStore(LIC, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => M.fingerprint() });
  const act = issue(issuer, svc.request({ fresh: true }).wire, { config: CO, expiresAt: Math.floor(Date.now() / 1000) + 4 });
  svc.activate(act.response, Buffer.from(act.file));
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 2, accessSettings: { mode: "direct" }, nhanvien: [{ "Mã NV": "BI-MAT-DIRECT", "Họ và tên": "Không được lộ" }], auditlog: [], nguoidung: [] }));
  await sleep(5500);
  const app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain" } });
  const gate = await app.firstWindow();
  assert.match(gate.url(), /license\.html$/);
  await gate.locator("#recovery").waitFor({ state: "visible" });
  const next = app.waitForEvent("window", { timeout: 60000, predicate: (w) => w !== gate });
  await gate.locator("#recovery").click();
  const page = await next;
  await page.waitForSelector("#main [data-expired-recovery]");
  assert.equal((await page.evaluate(() => window.hakStore.authState())).ok, false, "chế độ một người dùng không còn phiên cục bộ khi hết hạn");
  const ld = await page.evaluate(() => window.hakStore.load());
  assert.ok(!JSON.stringify(ld).includes("BI-MAT-DIRECT"), "đọc kho không lộ dữ liệu nghiệp vụ khi hết hạn");
  const w = await page.evaluate((sig) => window.hakStore.save(JSON.stringify({ schemaVersion: 2, accessSettings: { mode: "direct" }, nhanvien: [{ "Mã NV": "GHI-TRAI-PHEP" }], nguoidung: [] }), sig), ld.baseSig);
  assert.notEqual(w, true); assert.ok(w === null || /hết hạn|giấy phép/i.test(String(w)));
  const dl = await page.evaluate((sig) => window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [{ "Mã NV": "GHI-TRAI-PHEP" }] }, sig), ld.baseSig);
  assert.notEqual(dl && dl.ok, true);
  assert.ok(!fs.readFileSync(path.join(DATA, "data.json"), "utf8").includes("GHI-TRAI-PHEP"), "dữ liệu trên đĩa không đổi");
  ok("Hết hạn ở chế độ một người dùng (direct): không phiên cục bộ, không đọc, không ghi (baseSig hợp lệ), chỉ có màn khôi phục");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
