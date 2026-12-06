"use strict";
// Derived from the synthetic preflight in 302d78c; deliberately has no license exchange, responses, or reusable credentials.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto"), cp = require("node:child_process");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { baseline } = require("../fixtures/production-baseline");
const CLS = require("../../core/payroll-close.js");
const { createStorage } = require("../../main/storage.js");
const { makeCredential } = require("../../main/license/reset.js");
const { DatabaseSync } = require("node:sqlite");
const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ""; };
const STABLE = path.resolve(arg("--stable")), PREV41 = path.resolve(arg("--prev41")), CAND = path.resolve(arg("--candidate")), OUT = path.resolve(arg("--out") || "production-upgrade-out");
const PASS = "Synthetic-fixture#2026", ADMIN = PASS;
const INSTALL = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "hak-prod", "Tinh Luong HAK");
const results = []; fs.mkdirSync(OUT, { recursive: true });
const flush = () => { try { fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2)); } catch (e) { /* đĩa đầy: bỏ qua, không làm hỏng ca */ } };
const ok = (n, cond, extra) => { results.push({ name: n, pass: !!cond, extra: cond ? "" : String(extra || ""), at: new Date().toISOString(), stage: STAGE }); flush(); console.log((cond ? "PASS " : "FAIL ") + n + (!cond && extra ? " — " + String(extra).slice(0, 300) : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const killAll = () => { try { cp.execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ } };
// WATCHDOG (TC-56 hạ tầng): mọi thao tác không có thời hạn đều có chốt; nhịp tim ghi tiến trình; chẩn đoán trước khi thoát.
const T0 = Date.now(); let STAGE = "khởi động";
const stamp = () => ((Date.now() - T0) / 1000).toFixed(0) + "s";
const stage = (name) => { STAGE = name; console.log("STAGE " + stamp() + " " + name); };
setInterval(() => console.log("HEARTBEAT " + stamp() + " giai đoạn=" + STAGE), 30000).unref();
const diagnose = (label) => {
  const out = { label, stage: STAGE, elapsed: stamp(), tasks: "", installedVersion: "" };
  try { out.tasks = cp.execSync('tasklist /FO CSV /NH', { encoding: "utf8", timeout: 20000 }).split("\n").filter((l) => /hak|luong|tinh|setup|nsis|electron/i.test(l)).join("\n"); } catch (e) { out.tasks = "tasklist lỗi: " + e.message; }
  try { out.installedVersion = cp.execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall" /s /f "HAK" /d', { encoding: "utf8", timeout: 20000 }).split("\n").filter((l) => /DisplayVersion|DisplayName|InstallLocation/.test(l)).join("\n"); } catch (e) { out.installedVersion = "registry lỗi"; }
  const dir = path.join(OUT, "diag"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "diag-" + label.replace(/[^a-z0-9]+/gi, "-") + ".json"), JSON.stringify(out, null, 1));
  console.log("DIAG " + label + " " + stamp() + " tasks=" + out.tasks.split("\n").length);
  return out;
};
// chốt thời gian: lỗi rõ ràng thay vì treo vô hạn
const guard = (promise, ms, label) => {
  let t; const timeout = new Promise((_, rej) => { t = setTimeout(() => { diagnose(label); rej(new Error("WATCHDOG " + label + " vượt " + ms / 1000 + "s")); }, ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
};
const closeApp = async (app, label) => { try { await guard(app.close(), 60000, "close-" + label); } catch (e) { console.log("CLOSE_TIMEOUT " + label + " " + e.message.slice(0, 120)); killAll(); } };
const install = (setup) => cp.spawnSync(setup, ["/S", "/D=" + INSTALL], { windowsHide: true, timeout: 300000 });
const exe = () => path.join(INSTALL, fs.readdirSync(INSTALL).find((n) => /\.exe$/i.test(n) && !/^uninstall/i.test(n)));
const account = (user, role) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return { id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(PASS, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }; };

async function launch() { const app = await guard(_electron.launch({ executablePath: exe(), args: [], env: { ...process.env, HAK_NO_SHELL: "1" } }), 120000, "launch"); return { app, w: await guard(app.firstWindow(), 120000, "firstWindow") }; }
const dataDir = (app) => app.evaluate(({ app: a }) => a.getPath("userData"));
function digest(dir) {
  const db = new DatabaseSync(path.join(dir, "data.sqlite"), { readOnly: true }), out = {};
  try { for (const t of db.prepare("SELECT DISTINCT tbl FROM records ORDER BY tbl").all().map((r) => r.tbl)) { const rows = db.prepare("SELECT json FROM records WHERE tbl = ? ORDER BY json").all(t); out[t] = { n: rows.length, h: crypto.createHash("sha256").update(rows.map((r) => r.json).join("\n")).digest("hex") }; } } finally { db.close(); }
  return out;
}
const login = async (w, pass, user) => { await w.waitForSelector("#main input[data-f=u]", { timeout: 60000 }); await w.fill("#main input[data-f=u]", user || "admin"); await w.fill("#main input[data-f=p]", pass || ADMIN); await w.click("#main button.big"); await w.waitForSelector("#nav button[data-k=home]", { timeout: 60000 }); };
const snapshot = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }), out = {}; try { for (const t of db.prepare("SELECT DISTINCT tbl FROM records").all().map((r) => r.tbl)) out[t] = db.prepare("SELECT json FROM records WHERE tbl = ?").all(t).map((r) => r.json).sort(); } finally { db.close(); } return out; };
const integrity = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }); try { return db.prepare("PRAGMA integrity_check").get().integrity_check; } finally { db.close(); } };
const LOGIN_FIELDS = new Set(["dangNhapLuc"]);           // trường tài khoản được phép đổi khi đăng nhập
const RESET_FIELDS = new Set(["salt", "iter", "hash", "khoa", "phaiDoiMK", "doiMKLuc"]); // trường xác thực CHỈ đổi ở tài khoản vừa được Recovery
const AUDIT_OK = new Set(["Đăng nhập", "Đăng xuất", "COMPANY_SYNC_BY_LICENSE"]); // thao tác nhật ký mới hợp lệ
/** So hai ảnh chụp dữ liệu. Không bỏ cả bảng: nhật ký chỉ được thêm mục hợp lệ; tài khoản chỉ đổi trường đăng nhập; congty chỉ đổi khi cho phép đồng bộ giấy phép. */
function compare(a, b, o) {
  const bad = [], keys = new Set([...Object.keys(a), ...Object.keys(b)]), extra = (o && o.addedNhanvien) || 0;
  for (const t of keys) {
    const x = a[t] || [], y = b[t] || [];
    if (t === "auditlog") {
      const miss = x.filter((r) => !y.includes(r)); if (miss.length) bad.push("auditlog: mất " + miss.length + " mục cũ");
      const added = y.filter((r) => !x.includes(r)).map((r) => { try { const j = JSON.parse(r); return j.thaoTac === "AUTH_RESET_BY_LICENSE" ? (j.nguoi === "#license" && o && o.recovered && new RegExp(" " + o.recovered.user + "\\b").test(j.chiTiet || "") ? "RESET_OK" : "RESET_SAI") : j.thaoTac; } catch (e) { return "?"; } }), notOk = added.filter((n) => n !== "RESET_OK" && !AUDIT_OK.has(n)); if (notOk.length) bad.push("auditlog: mục mới không hợp lệ " + [...new Set(notOk)].join("|"));
      const nReset = added.filter((n) => n === "RESET_OK").length, wantReset = (o && o.recovered && o.recovered.times) || 0; if (nReset !== wantReset) bad.push("auditlog: nhật ký AUTH_RESET_BY_LICENSE " + nReset + " (kỳ vọng " + wantReset + ")");
    } else if (t === "nguoidung") {
      const key = (r) => JSON.parse(r).tenDangNhap, mx = new Map(x.map((r) => [key(r), JSON.parse(r)])), my = new Map(y.map((r) => [key(r), JSON.parse(r)]));
      if (mx.size !== my.size) bad.push("nguoidung: số tài khoản " + mx.size + "→" + my.size);
      for (const [k, u] of mx) { const v = my.get(k); if (!v) { bad.push("nguoidung: mất " + k); continue; } const rec = !!(o && o.recovered && o.recovered.user === k); for (const f of new Set([...Object.keys(u), ...Object.keys(v)])) if (!LOGIN_FIELDS.has(f) && !(rec && RESET_FIELDS.has(f)) && JSON.stringify(u[f]) !== JSON.stringify(v[f])) bad.push("nguoidung[" + k + "]." + f + " đổi"); if (rec && u.hash === v.hash) bad.push("nguoidung[" + k + "]: mật khẩu không đổi sau Recovery"); }
    } else if (t === "congty") {
      if (!(o && o.allowCompany) && JSON.stringify(x) !== JSON.stringify(y)) bad.push("congty đổi ngoài đồng bộ giấy phép");
    } else if (t === "nhanvien") {
      const miss = x.filter((r) => !y.includes(r)); if (miss.length) bad.push("nhanvien: mất " + miss.length + " dòng"); if (y.length !== x.length + extra) bad.push("nhanvien: " + x.length + "→" + y.length + " (kỳ vọng +" + extra + ")");
    } else if (JSON.stringify(x) !== JSON.stringify(y)) bad.push(t + " đổi (" + x.length + "→" + y.length + ")");
  }
  return bad;
}
(async () => {
  killAll();
  ok("Bộ cài stable, 2.1.41 và candidate được truyền vào", fs.existsSync(STABLE) && fs.existsSync(PREV41) && fs.existsSync(CAND), "thiếu tệp");
  console.log("STABLE_SHA256=" + sha(STABLE) + " PREV41_SHA256=" + sha(PREV41) + " CANDIDATE_SHA256=" + sha(CAND));
  stage("1-cai-stable-2.1.38");
  // 1. Production nguồn stable 2.1.38 (chưa có cổng HAK4) + dữ liệu giả lập và tài khoản
  let r = install(STABLE); ok("Cài bản production liền trước (stable 2.1.38) im lặng", r.status === 0, "exit " + r.status);
  let h = await launch(); const dir = await dataDir(h.app);
  await h.w.waitForSelector("#main > *", { timeout: 60000 }); await closeApp(h.app, "step"); killAll(); await sleep(2000);
  const d = baseline(); d.nguoidung = [account("admin", "admin"), account("ketoan", "ketoanluong")];
  d.auditlog = [{ luc: "2026-09-02T01:00:00.000Z", nguoi: "ketoan", thaoTac: "Chốt kỳ lương", chiTiet: "Chốt kỳ 2026-08 (phiên bản 2)" }, { luc: "2026-10-02T01:00:00.000Z", nguoi: "ketoan", thaoTac: "Chốt kỳ lương", chiTiet: "Chốt kỳ 2026-09" }, { luc: "2026-10-03T01:00:00.000Z", nguoi: "admin", thaoTac: "Sửa phân quyền", chiTiet: "Giả lập nhật ký bảo mật" }];
  d.baomat = [{ khoiPhuc: makeCredential("MA-KHOI-PHUC-GIA-LAP-0001"), taoLuc: "2026-09-01T00:00:00.000Z" }]; // bản ghi bảo mật thật sự có nội dung (mã khôi phục giả lập)
  createStorage(dir).save(JSON.stringify(d));
  h = await launch(); await login(h.w); await closeApp(h.app, "step"); killAll(); await sleep(2500);
  const S0 = snapshot(dir);
  // Dữ liệu thật sự có nội dung ở MỌI bảng áp dụng (không dùng bảng rỗng để chứng minh bảo toàn)
  for (const t of ["nhanvien", "hopdong", "chitiethd", "canhan", "thanhtoan", "nhanthan", "chamcong", "sanluong", "bandam", "psluong", "ungluong", "tiencom", "kyluong", "kyluong_lichsu", "dm_hotro", "dm_baohiem", "dm_tncn", "dm_bacthue", "dm_giamtru", "dm_phongban", "nguoidung", "auditlog", "baomat"]) { if (!(S0[t] || []).length) throw new Error("Missing nonempty production baseline: " + t); ok("Baseline nghiệp vụ có dữ liệu: " + t, true); }
  const kyRows = S0.kyluong.map((r) => JSON.parse(r)), k09 = kyRows.find((k) => k.ky === "2026-09"), k08 = kyRows.find((k) => k.ky === "2026-08");
  if (!k09 || !k08) throw new Error("Closed payroll baseline missing");
  ok("Baseline kỳ lương đã chốt 08 và 09/2026 (tạo bằng luồng chốt kỳ nghiệp vụ) có bảng lương và checksum đúng", [k08, k09].every((k) => CLS.verify(k) === "ok" && k.kq.bangluong.length >= 2), kyRows.map((k) => k.ky + ":" + CLS.verify(k)).join(","));
  ok("Baseline lịch sử kỳ lương: kỳ 08/2026 đã mở chốt có lý do rồi chốt lại (phiên bản 2)", k08.version === 2 && S0.kyluong_lichsu.map((r) => JSON.parse(r)).some((k) => k.ky === "2026-08" && k.moChot && k.moChot.lyDo));
  const rowA = k09.kq.bangluong.find((r) => r["Mã NV"] === "A"), rowB = k09.kq.bangluong.find((r) => r["Mã NV"] === "B");
  ok("Baseline tiền cơm kỳ chốt 09/2026: công CC (3) + suất riêng (2) + suất bổ sung (1) = 6 ngày × 20.000; NV chỉ có công CC = 1 ngày", !!rowA && !!rowB && rowA["Ngày cơm"] === 6 && rowA["Tiền cơm"] === 120000 && rowB["Ngày cơm"] === 1 && rowB["Tiền cơm"] === 20000, JSON.stringify(rowA && [rowA["Ngày cơm"], rowA["Tiền cơm"]]));
  ok("Baseline công CC và chứng từ Suất cơm là hai nguồn riêng, đều có dữ liệu", S0.chamcong.some((row) => { const k = JSON.parse(row); return k["Hình thức công"] === "CC" && k["Mã NV"] === "A"; }) && S0.tiencom.length === 4);
  ok("Stable: dữ liệu giả lập, đăng nhập được, baseline lập xong", Object.keys(S0).length > 3 && integrity(dir) === "ok", Object.keys(S0).join(","));
  // ROUTE direct (không cần chủ sở hữu): nâng cấp THẲNG stable 2.1.38 -> EXE candidate/main, không qua 2.1.41; dữ liệu phải nguyên vẹn
  if (arg("--route") === "direct") {
    r = install(CAND); ok("Direct: nâng cấp đè stable 2.1.38 → EXE (im lặng)", r.status === 0, "exit " + r.status);
    h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 });
    ok("Direct: EXE chưa kích hoạt đòi kích hoạt HAK4, không mở dữ liệu nghiệp vụ", /license\.html$/.test(h.w.url()), h.w.url());
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
  } else {

  stage("2-nang-2.1.41");
  // 2. Nâng cấp cơ học 2.1.38 -> 2.1.41 (bản có HAK4, chưa kích hoạt): dữ liệu giữ nguyên; app hiện mã HAK4 trên chính máy này
  r = install(PREV41); ok("Nâng cấp đè stable → 2.1.41 (bản có cổng HAK4) im lặng", r.status === 0, "exit " + r.status);
  h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 });
  ok("2.1.41 đòi kích hoạt HAK4 và hiện mã yêu cầu trên chính máy thử", /license\.html$/.test(h.w.url()), h.w.url());
  const c0 = compare(S0, snapshot(dir)); ok("Nâng cấp cơ học 2.1.38→2.1.41, trước kích hoạt: dữ liệu giữ nguyên", c0.length === 0, c0.join("; "));
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
    r = install(CAND); ok("Preflight: nâng cấp đè 2.1.41 chưa kích hoạt → EXE candidate (im lặng)", r.status === 0, "exit " + r.status);
    h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 }); ok("Preflight: candidate chưa kích hoạt đòi kích hoạt HAK4, không mở dữ liệu nghiệp vụ", /license\.html$/.test(h.w.url()), h.w.url());
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
    const cp0 = compare(S0, snapshot(dir)); ok("Preflight: dữ liệu giữ nguyên qua 2.1.38 → 2.1.41 → candidate (chưa kích hoạt), mọi bảng có nội dung", cp0.length === 0 && integrity(dir) === "ok", cp0.join("; "));
  }
  function checkData(label) {
    const delta = compare(S0, snapshot(dir));
    ok(label + ": business records, accounts and SQLite integrity", delta.length === 0 && integrity(dir) === "ok", delta.join("; "));
    const periods = snapshot(dir).kyluong.map(JSON.parse);
    ok(label + ": two locked payroll snapshots retain checksums", periods.length === 2 && periods.every(k => CLS.verify(k) === "ok"));
  }
  async function inactiveGate(label) {
    const app = await launch();
    try {
      await app.w.waitForSelector("#wire", {timeout: 60000});
      ok(label + ": license gate stays closed on unlicensed fixture", /license\.html$/.test(app.w.url()));
    } finally { await closeApp(app.app, label); killAll(); await sleep(2000); }
  }
  checkData("Update");
  if (arg("--route") === "chain") {
    r = install(CAND);
    ok("Repair exact EXE on unlicensed fixture", r.status === 0 && !r.error, "exit " + r.status);
    await inactiveGate("Repair"); checkData("Repair");
    r = install(PREV41);
    ok("Rollback to pinned 2.1.41", r.status === 0 && !r.error, "exit " + r.status);
    await inactiveGate("Rollback"); checkData("Rollback");
    r = install(CAND);
    ok("Reapply exact EXE after rollback", r.status === 0 && !r.error, "exit " + r.status);
    await inactiveGate("Reapply"); checkData("Reapply");
    const removeName = fs.readdirSync(INSTALL).find(n => /^uninstall.*\.exe$/i.test(n));
    if (!removeName) throw new Error("No installed uninstaller");
    const remove = cp.spawnSync(path.join(INSTALL, removeName), ["/S", "_?=" + INSTALL], {windowsHide:true, timeout:180000});
    const end = Date.now() + 60000;
    const gone = () => !fs.existsSync(INSTALL) || !fs.readdirSync(INSTALL).some(n => /\.exe$/i.test(n) && !/^uninstall/i.test(n));
    while (!gone() && Date.now() < end) await sleep(1000);
    ok("Uninstall removes installed application", remove.status === 0 && !remove.error && gone());
    checkData("Uninstall");
    r = install(CAND);
    ok("Reinstall exact EXE after Uninstall", r.status === 0 && !r.error, "exit " + r.status);
    await inactiveGate("Reinstall"); checkData("Reinstall");
  }
  return finish();
})().catch(e => { killAll(); ok("Unexpected harness failure", false, e.message); finish(); });

function finish() { killAll(); fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2)); const bad = results.filter((x) => !x.pass).length; console.log(bad ? "FAILED " + bad : "ALL PASS"); process.exit(bad ? 1 : 0); }