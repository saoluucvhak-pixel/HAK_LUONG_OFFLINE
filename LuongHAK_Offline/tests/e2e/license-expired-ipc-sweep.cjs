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
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-ipc-exp-" + n + "-"));
const LIC = tmp("lic"), DATA = tmp("data"), CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" }, OLD = "MatKhauCu2026", NEWPW = "MatKhauMoi2026", OTHERPW = "KeToan2026ok";
const ok = (n) => console.log("PASS " + n);
const { DatabaseSync } = require("node:sqlite");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const account = (user, role, pw, extra) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return Object.assign({ id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }, extra); };

const PASS_OK = new Set(["hakReset.request", "hakReset.apply", "hakExpiredRecovery.active", "hakRecoveryO04.companyStatus", "hakRecoveryO04.requestCompany", "hakRecoveryO04.applyCompany", "hakStore.login", "hakStore.logout", "hakStore.authState", "hakStore.recover", "hakStore.load", "hakStore.activity"]);
const SKIP = new Set(["hakCompany.quitApp"]);
async function scenario(label, corrupt) {
  const tag = label + "-" + Date.now();
  const D = fs.mkdtempSync(path.join(os.tmpdir(), "hak-ipc-d-")), L = fs.mkdtempSync(path.join(os.tmpdir(), "hak-ipc-l-"));
  const store = S.createStore(L, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => M.fingerprint() });
  const act = issue(issuer, svc.request({ fresh: true }).wire, { config: CO, expiresAt: Math.floor(Date.now() / 1000) + 4 });
  svc.activate(act.response, Buffer.from(act.file));
  const SECRET = "BI-MAT-" + tag, REVIEW = "PHIEU-THU-" + tag, BK = "auto_20261201-000000.json";
  fs.mkdirSync(path.join(D, "backups"), { recursive: true });
  fs.writeFileSync(path.join(D, "backups", BK), JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": SECRET }], nguoidung: [], auditlog: [] }));
  if (corrupt) fs.writeFileSync(path.join(D, "data.json"), "{garbage");
  else fs.writeFileSync(path.join(D, "data.json"), JSON.stringify({ schemaVersion: 5, nhanvien: [{ "Mã NV": SECRET }], auditlog: [], baomat: [], congty: [{ "Tên công ty": CO.TenCty, "Mã số thuế": CO.MST }], nguoidung: [account("admin", "admin", OLD)],
    _inputReviews: [{ table: "sanluong", period: "2026-12", kind: "", user: "admin", at: "2026-12-01T00:00:00.000Z", rows: [{ "Phiếu cân": REVIEW, "Ngày cân": "2026-12-01", "Mã NV": SECRET, "KL hàng (Tấn)": 6 }] }] }));
  const before = fs.readdirSync(path.join(D, "backups")).sort().join();
  await sleep(5500);
  const app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: D, HAK_LICENSE_DIR: L, HAK_NO_SHELL: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain" } });
  const gate = await app.firstWindow(); assert.match(gate.url(), /license\.html$/);
  await gate.locator("#recovery").waitFor({ state: "visible" });
  const next = app.waitForEvent("window", { timeout: 60000, predicate: (w) => w !== gate });
  await gate.locator("#recovery").click(); const page = await next;
  await page.waitForLoadState("domcontentloaded"); await sleep(2000);
  const results = await page.evaluate(async ({ skip, okSet }) => {
    const out = {}, names = Object.keys(window).filter((k) => /^hak[A-Z]/.test(k));
    for (const n of names) {
      const o = window[n]; if (!o || typeof o !== "object") continue;
      for (const f of Object.keys(o)) {
        if (typeof o[f] !== "function") continue;
        const id = n + "." + f; if (skip.includes(id) || /^on[A-Z]/.test(f)) continue;
        let r; try { r = o[f]({}, "x", "x"); if (r && typeof r.then === "function") r = await Promise.race([r, new Promise((res) => setTimeout(() => res("<timeout>"), 4000))]); } catch (e) { r = "<throw " + String(e && e.message).slice(0, 60) + ">"; }
        try { out[id] = String(JSON.stringify(r === undefined ? null : r)); } catch (e) { out[id] = "<unserializable>"; }
      }
    }
    return out;
  }, { skip: [...SKIP], okSet: [...PASS_OK] });
  const leaks = Object.entries(results).filter(([, v]) => v && (v.includes(SECRET) || v.includes(REVIEW) || v.includes(BK) || v.includes(D) || /auto_2026|thu-nang|truoc-nang/.test(v)));
  assert.deepEqual(leaks, [], label + ": lộ dữ liệu/sao lưu qua " + leaks.map((x) => x[0]).join(","));
  const load = JSON.parse(results["hakStore.load"]);
  if (!corrupt) {
    assert.deepEqual(Object.keys(load).sort(), ["ok", "text"], "Không trả metadata của kho ở chế độ Recovery");
    assert.deepEqual(JSON.parse(load.text), { _preAuthBootstrap: true, schemaVersion: 5, _inputReviews: [] }, "Chỉ trả cấu trúc schema rỗng");
  } else assert.deepEqual(Object.keys(load).sort(), ["error", "ok"], "Lỗi mở kho không trả metadata hoặc đường dẫn");
  const allowedFail = (id, v) => PASS_OK.has(id) || /ok":false|^null$|^\[\]$|^false$|^\{\}$|<throw|<timeout>/.test(v);
  const open = Object.entries(results).filter(([id, v]) => !allowedFail(id, v));
  assert.deepEqual(open, [], label + ": kênh không bị từ chối " + open.map((x) => x[0] + "=" + x[1].slice(0, 80)).join(" | "));
  const nowFiles = fs.readdirSync(path.join(D, "backups")).filter((f) => !/^truoc-chuyen-sqlite_/.test(f)).sort().join(); // bản chụp an toàn tự động của lần chuyển JSON→SQLite khi mở kho (không do kênh IPC nào tạo)
  assert.equal(nowFiles, before, label + ": không tạo/sửa bản sao lưu: " + nowFiles);
  if (!corrupt) {
    const stored = fs.readFileSync(path.join(D, "data.json"), "utf8");
    assert.ok(stored.includes(SECRET) && stored.includes(REVIEW), label + ": dữ liệu không đổi");
  }
  const login = await page.evaluate(() => window.hakStore.login("admin", "x")); assert.equal(login.ok, false);
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  ok(label + ": " + Object.keys(results).length + " hàm cầu IPC được quét, không lộ dữ liệu/sao lưu, không tạo sao lưu, không phiên, ngoài danh sách đặt lại mật khẩu đều bị từ chối");
}
(async () => {
  await scenario("tai-khoan", false);
  await scenario("kho-hong", true);
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
