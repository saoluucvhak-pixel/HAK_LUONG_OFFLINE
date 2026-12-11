const { app, BrowserWindow, Menu, ipcMain, shell, dialog, clipboard, safeStorage } = require("electron");

// Chọn đúng hồ sơ trước khi khóa. Tiến trình thứ hai dừng trước khi đọc hay mở kho công ty.
if (process.env.HAK_USER_DATA) app.setPath("userData", process.env.HAK_USER_DATA);
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

const path = require("path");
const os = require("os");
const { createStorage } = require("./main/storage");
const { createExports } = require("./main/exports");
const { sanitizeOcrItems } = require("./main/ocr-service");
const { createOcrPool } = require("./ocr/ocr-worker");
const { createUmiClient } = require("./main/umi-ocr");
const { createOcrControl } = require("./main/ocr-control");
const pdfSvc = require("./main/pdf");
const { createVault } = require("./main/documents");
const fullBackup = require("./main/fullbackup");
const { createGuard } = require("./main/ipc-guard");
const { createPolicy, fileSig } = require("./main/write-policy");
// OUTSIDE-DATA-BEGIN
/** T-11: thư mục `dir` có nằm NGOÀI thư mục dữ liệu `base` (userData) không — trùng hoặc nằm trong = cùng nơi với dữ liệu, không tính là "ngoài máy". Windows: không phân biệt hoa/thường. */
function outsideDataDir(dir, base, P, plat) {
  P = P || require("path"); plat = plat || process.platform;
  let a = P.resolve(String(dir || "")), b = P.resolve(String(base || ""));
  if (plat === "win32") { a = a.toLowerCase(); b = b.toLowerCase(); }
  const rel = P.relative(b, a);
  return !!rel && (rel === ".." || rel.startsWith(".." + P.sep) || P.isAbsolute(rel));
}
// OUTSIDE-DATA-END
const payGate = require("./main/payroll-gate");
const passwordKdf = require("./v33/password-kdf");
const readIsolation = require("./v33/read-isolation");
const { applyMutationToDoc, withMergedNguoidung, syncMergedDeltaMutation } = require("./v33/mutation-apply");
const { createCompanyRegistry } = require("./v33/company-registry");
const companyData = require("./v33/company-data-dir");
const PERMCORE = require("./core/permissions.js");
const { setupLockError } = require("./v33/setup-fence");
const startupSetupError = setupLockError({ verifyMutex: true });
const companyRegistry = createCompanyRegistry(app.getPath("userData"));
const requestedCompanyId = ((process.argv.find((a) => a.startsWith("--company-id=")) || "").slice("--company-id=".length) || process.env.HAK_COMPANY_ID || "").trim();
const activeCompany = startupSetupError ? {} : companyRegistry.resolveActiveContext(requestedCompanyId);
const activeDataDir = activeCompany.dataDir || activeCompany.profileDir || app.getPath("userData");
let mountedData = activeCompany.ok && !activeCompany.isLegacySingleCompany ? companyData.inspect(activeCompany) : null;
let activeDataError = "";
function dataDirectoryError() {
  if (!mountedData || activeDataError) return activeDataError;
  const current = companyData.inspect(activeCompany);
  if (!mountedData.ok || !current.ok || mountedData.dev !== current.dev || mountedData.ino !== current.ino
      || mountedData.dbDev !== current.dbDev || mountedData.dbIno !== current.dbIno) {
    activeDataError = current.error || mountedData.error || "Thư mục dữ liệu đã đổi trong phiên này. Hãy đóng và mở lại hồ sơ.";
  }
  return activeDataError;
}

function assertDataAvailable() {
  const error = dataDirectoryError();
  if (error) throw new Error(error);
}

function adoptRestoredDataFile() {
  const current = companyData.inspect(activeCompany, true);
  if (!current.ok || current.dev !== mountedData.dev || current.ino !== mountedData.ino) {
    throw new Error(current.error || "Thư mục dữ liệu đã đổi trong khi khôi phục.");
  }
  mountedData = current;
}
// Danh sách tài khoản ĐỌC TỪ ĐĨA tại tiến trình chính (cache theo mtime+size) — renderer không quyết định quyền
const accessMode = require("./core/access-mode");
const configureAccess = require("./main/access-mode").configure;
let usersCache = { sig: null, mode: "", users: [], recovery: null };
function readAccessFromDisk() {
  const unavailable = { mode: "", users: [], recovery: null };
  try {
    if (!storage || dataDirectoryError()) return unavailable;
    const sig = storage.sig ? storage.sig() : fileSig(storage.dataFile)();
    if (sig === usersCache.sig) return usersCache;
    const ld = storage.load();
    if (!ld || !ld.ok) return unavailable;
    const d = ld.text ? JSON.parse(ld.text) : {};
    usersCache = { sig, mode: accessMode.mode(d), users: accessMode.accounts(d), recovery: (d.baomat || [])[0]?.khoiPhuc || null };
    return usersCache;
  } catch (e) { return unavailable; }
}
const guard = createGuard(__dirname, {
  lockoutFile: path.join(activeDataDir, "lockout.json"),
  readUsers: () => readAccessFromDisk().users, readRecovery: () => readAccessFromDisk().recovery,
  localUser: () => (!expiredRecovery && !licenseBlockedProbe() && readAccessFromDisk().mode === "direct") ? accessMode.LOCAL_USER : null, // hết hạn: không còn phiên cục bộ (LU-D07)
  rolePerms: (role) => (PERMCORE.ROLES[role] ? PERMCORE.ROLES[role].perms.slice() : []),
  verify: (pw, u) => passwordKdf.verifyPassword(pw, u)
});

// Dữ liệu: %APPDATA%\Tinh Luong HAK\data.json — sao lưu trong thư mục backups (xem main/storage.js).
// Gỡ cài đặt KHÔNG xóa thư mục này (electron-builder: deleteAppDataOnUninstall mặc định false).
let yearBusy = false;
let licenseBlockedProbe = () => false; // LU-D07: hết hạn GIỮA PHIÊN (gán trong registerIpc); dùng cho tác vụ ngoài registerIpc (tải file, sao lưu định kỳ)
let expiredRecovery = false; // LU-D07: giấy phép hết hạn, app chỉ cho đặt lại mật khẩu quản trị
let fbJob = null; // Full Backup đang chạy (worker)
let shadow = null; // bản sao bóng SQLite (chỉ nghiệm thu, mặc định tắt)
let storage = null, exportsDir = null, ocr = null, vault = null, ocrLib = null, restorer = null;
// Umi-OCR (tuỳ chọn): người dùng tự cài và chạy Umi-OCR trên MÁY NÀY → ô số được đọc thêm làm ý kiến thứ hai (không thay kết quả Tesseract).
// Tắt: HAK_UMI_OCR=0 · cổng khác: HAK_UMI_OCR=<cổng>. Umi không chạy → tự bỏ qua (ngắt mạch 30 giây).
const umi = process.env.HAK_UMI_OCR === "0" ? null : createUmiClient({ port: /^\d+$/.test(process.env.HAK_UMI_OCR || "") ? +process.env.HAK_UMI_OCR : 1224 });
const ocrControl = createOcrControl(umi), ocrJobs = new Map();
const ocrSvc = () => ocr || (ocr = createOcrPool({ appDir: __dirname, secondOpinion: ocrControl })); // v2.0.99: bể luồng phụ (ocr/ocr-worker.js), mỗi luồng nạp Tesseract khi dùng lần đầu
const NO_SHELL = !!process.env.HAK_NO_SHELL; // kiểm thử tự động: không mở Explorer thật, chỉ ghi lại thao tác
let lastShell = null;
function shellDo(kind, f) { lastShell = { kind, name: path.basename(f) }; if (NO_SHELL) return; if (kind === "show") shell.showItemInFolder(f); else shell.openPath(f); }

// Windows: gom cửa sổ / thông báo / ghim thanh tác vụ đúng với shortcut của bộ cài (cùng appId)
if (process.platform === "win32") app.setAppUserModelId("vn.hak.luong");

let licenseRuntime; // cổng cấp phép (main/license/runtime.js), tạo trong app.whenReady

function registerIpc() {
  // Mọi lệnh đồng bộ (ipcMain.on) chỉ nhận từ đúng trang index.html của app; nguồn lạ nhận null/false, không chạm dữ liệu
  // LU-D07: khi giấy phép hết hạn, tầng tin cậy (main) chỉ mở danh sách kênh tối thiểu cho việc đặt lại mật khẩu; mọi kênh khác bị từ chối TRƯỚC khi vào handler (không dựa vào giao diện).
  const EXPIRED_ON = new Set(["auth-login", "auth-recover", "auth-state", "auth-logout", "auth-activity", "license-expired-recovery", "store-load", "app-quit"]);
  const EXPIRED_HANDLE = new Set(["hak-reset:request", "hak-reset:apply", "o04-company:status", "o04-company:request", "o04-company:apply"]);
  // Kiểm tra giấy phép giữa phiên & hàng rào Setup<->App cho mọi thao tác ghi/xuất/chốt/sao lưu (§17, TC-64)
  let _licCache = { at: 0, res: { ok: true } };
  const refreshLicenseStatus = () => {
    if (!licenseRuntime || !licenseRuntime.service) return { ok: true };
    const now = Date.now();
    const cachedExpiry = _licCache.res.expiresAt * 1000;
    if (!_licCache.at || now < _licCache.at || now - _licCache.at > 5000 || !_licCache.res.ok || now >= cachedExpiry) {
      _licCache = { at: now, res: licenseRuntime.service.status() };
    }
    return _licCache.res;
  };
  const isMidSessionLicenseBlocked = () => !expiredRecovery && refreshLicenseStatus().ok === false;
  licenseBlockedProbe = () => expiredRecovery || isMidSessionLicenseBlocked();
  // LU-D07: giấy phép hết hạn GIỮA PHIÊN → ngay khi phát hiện: thu hồi mọi phiên, hủy OCR/Full Backup đang chạy và nạp lại giao diện
  // để dữ liệu nghiệp vụ đã tải trước đó không còn nằm trong renderer (màn hình chuyển sang chế độ chỉ đặt lại mật khẩu).
  let _wasLicenseBlocked = false;
  require("timers").setInterval(() => {
    let blocked = false; try { blocked = isMidSessionLicenseBlocked(); } catch (err) { blocked = false; }
    if (blocked && !_wasLicenseBlocked) {
      try { guard.revokeAll(); } catch (err) { /* tiếp tục */ }
      for (const j of ocrJobs.values()) j.cancelled = true;
      if (fbJob) { try { fbJob.cancel(); } catch (err) { /* đã xong */ } }
      for (const w of BrowserWindow.getAllWindows()) {
        try {
          if (w.isDestroyed()) continue;
          const wc = w.webContents, force = (ev) => ev.preventDefault(); // bỏ qua hộp "chưa lưu" của trang: ghi đã bị chặn, dữ liệu đã tải phải được xóa khỏi renderer
          wc.on("will-prevent-unload", force);
          wc.once("did-stop-loading", () => { try { wc.removeListener("will-prevent-unload", force); } catch (err) { /* đã hủy */ } });
          wc.reloadIgnoringCache();
        } catch (err) { /* cửa sổ đang đóng */ }
      }
    }
    _wasLicenseBlocked = blocked;
  }, Number(process.env.HAK_LICENSE_WATCH_MS) || 1000).unref();
  const _on = ipcMain.on.bind(ipcMain);
  ipcMain.on = (ch, fn) => _on(ch, (e, ...a) => {
    if (!guard.trusted(e) || (expiredRecovery && !EXPIRED_ON.has(ch)) ||
      (isMidSessionLicenseBlocked() && !EXPIRED_ON.has(ch) && ch !== "store-save" && ch !== "store-save-delta")) {
      e.returnValue = null; return;
    }
    return fn(e, ...a);
  });
  // Mọi lệnh bất đồng bộ (ipcMain.handle) cũng phải đúng nguồn (lớp dưới guarded: thêm đăng nhập + quyền)
  const _handle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (ch, fn) => _handle(ch, (e, ...a) => ((expiredRecovery || isMidSessionLicenseBlocked()) && !EXPIRED_HANDLE.has(ch) ? { ok: false, error: "Giấy phép đã hết hạn: chỉ được đặt lại mật khẩu quản trị.", licenseBlocked: true } : yearBusy && ch.startsWith("rs-") ? {ok:false,error:"Đang xử lý hồ sơ năm, chờ hoàn tất trước khi khôi phục"} : guard.trusted(e) ? fn(e, ...a) : { ok: false, error: "Nguồn lệnh không hợp lệ" }));
  const licenseWriteBlocked = () => {
    const setupError = setupLockError();
    if (setupError) return setupError;
    const dataError = dataDirectoryError();
    if (dataError) return dataError;
    const st = refreshLicenseStatus();
    return st.ok ? "" : (st.message || "Giấy phép không còn hiệu lực — vui lòng gia hạn trước khi ghi hoặc xuất dữ liệu.");
  };
  // Lệnh nhạy cảm: kiểm nguồn + đăng nhập + quyền trước khi chạy
  const wl = (fn) => async (e, ...a) => {
    const licErr = licenseWriteBlocked();
    if (licErr) return { ok: false, error: licErr, licenseBlocked: true };
    return (yearBusy ? {ok:false,error:"Đang xử lý hồ sơ năm — vui lòng chờ hoàn tất"} : fbJob ? { ok: false, error: "Đang sao lưu Full Backup — chờ sao lưu xong (hoặc bấm Hủy) rồi thử lại" } : restorer && restorer.busy() ? { ok: false, error: "Đang khôi phục dữ liệu — vui lòng chờ khôi phục kết thúc rồi thử lại" } : fn(e, ...a)); // khóa ghi trong lúc COMMIT khôi phục
  };
  const guardedW = (perm, fn) => guarded(perm, wl(fn)); // lệnh GHI: bị chặn trong lúc COMMIT khôi phục
  const guarded = (perm, fn) => async (e, ...a) => { const d = guard.deny(e, perm); return d ? { ok: false, error: d, problems: [d] } : fn(e, ...a); };
  const syncGuard = (e, perm) => guard.deny(e, perm) || "";
  // LU-D07: bỏ qua riêng kiểm tra giấy phép hết hạn, giữ hàng rào Setup, thư mục dữ liệu và tác vụ nền. Chỉ dùng cho hai kênh đặt lại mật khẩu.
  const recoveryBusy = () => setupLockError() || dataDirectoryError() || (yearBusy ? "Đang xử lý hồ sơ năm — vui lòng chờ hoàn tất" : fbJob ? "Đang sao lưu Full Backup — chờ sao lưu xong" : restorer && restorer.busy() ? "Đang khôi phục dữ liệu — vui lòng chờ" : "");
  const syncWriteBusy = () => (licenseWriteBlocked() || (yearBusy ? "Đang xử lý hồ sơ năm — vui lòng chờ hoàn tất" : fbJob ? "Đang sao lưu Full Backup — chờ sao lưu xong (hoặc bấm Hủy) rồi thử lại" : restorer && restorer.busy() ? "Đang khôi phục dữ liệu — vui lòng chờ khôi phục kết thúc rồi thử lại" : ""));
  const inRecovery = () => { try { const ld = storage.load(); return !ld || !ld.ok || !!(storage.needsRecovery && storage.needsRecovery()); } catch (err) { return true; } };
  // V9: phiên do TIẾN TRÌNH CHÍNH tạo sau khi tự kiểm mật khẩu với tài khoản trên đĩa; renderer không gửi được danh sách quyền
  ipcMain.on("auth-login", (e, name, pw) => { e.returnValue = (expiredRecovery || isMidSessionLicenseBlocked()) ? { ok: false, error: "Giấy phép đã hết hạn: chỉ được đặt lại mật khẩu quản trị, chưa được đăng nhập." } : guard.login(e, name, pw); });
  ipcMain.on("license-expired-recovery", (e) => { e.returnValue = guard.trusted(e) && (expiredRecovery || isMidSessionLicenseBlocked()); });
  ipcMain.on("auth-configure-access", (e, request, baseSig) => {
    const fail = error => ({ ok: false, error });
    try {
      const busy = syncWriteBusy();
      if (busy) { e.returnValue = fail(busy); return; }
      const loaded = storage.load();
      if (!loaded || !loaded.ok) { e.returnValue = fail("Kho dữ liệu cần được khôi phục trước"); return; }
      const signature = String(sigNow());
      if (baseSig !== signature) { e.returnValue = fail("Dữ liệu vừa thay đổi. Mở lại ứng dụng trước khi đổi chế độ"); return; }
      const saved = loaded.text ? JSON.parse(loaded.text) : {};
      // Thiết lập ban đầu: tên/mã công ty lấy từ giấy phép HAK nếu có (không cho nhập tay đè)
      const lic = require("./main/license/company").parse(licenseRuntime.service.status().config);
      if (lic.ok && lic.profile && !(saved.congty || []).length) {
        request = { ...request, company: lic.profile["Tên công ty"] };
        if (lic.profile["Mã công ty"]) request.companyId = lic.profile["Mã công ty"];
      }
      const result = configureAccess(saved, request, { who: guard.current(e), reauthenticate: (name, password) => guard.login(e, name, password) });
      if (!result.ok) { e.returnValue = result; return; }
      const done = storage.save(JSON.stringify(result.next), result.next, null, signature);
      if (done !== true) { e.returnValue = fail(String(done || "Không lưu được chế độ đăng nhập")); return; }
      require("./main/license/company").sync({ service: licenseRuntime.service, storage, sig: sigNow }); // điền địa chỉ, MST… từ giấy phép vào hồ sơ vừa tạo
      usersCache.sig = null;
      guard.logout(e);
      guard.recoveryDone(e);
      e.returnValue = { ok: true, recoveryCode: result.recoveryCode };
    } catch (err) { e.returnValue = fail(String(err.message || err)); }
  });
  // Quên mật khẩu quản trị bằng phản hồi cấp phép HAK: kênh IPC riêng (main/license/reset-ipc.js), không qua store-save và không nằm trong danh sách lệnh có quyền.
  require("./main/license/reset-ipc").register({ ipcMain, guard, reset: () => licenseRuntime.reset, storage: () => storage, accessMode: () => readAccessFromDisk().mode,
    busy: () => recoveryBusy(), sig: () => sigNow(), usersChanged: () => { usersCache.sig = null; } });
  ipcMain.on("license-info", (e) => { try { e.returnValue = require("./main/license/info").info({ service: licenseRuntime.service, machine: licenseRuntime.machine, displayName: licenseRuntime.displayName }); } catch (err) { e.returnValue = { ok: false }; } });
  const o04Company = require("./main/license/recovery-o04-company");
  o04Company.register({ ipcMain, guard, recovery: o04Company.createForApp({ app, machine: licenseRuntime.machine }),
    context: activeCompany, store: storage, busy: recoveryBusy, invalidateUsers: () => { usersCache.sig = null; } });
  // Cập nhật giấy phép trong app (HAK đổi thông tin công ty / gia hạn): kênh riêng, cần quyền system.admin (main/license/update-ipc.js)
  require("./main/license/update-ipc").register({ ipcMain, guard, update: () => licenseRuntime.update, service: () => licenseRuntime.service, storage: () => storage, sig: () => sigNow(), store: () => licenseRuntime.store });
  ipcMain.on("auth-logout", (e) => { e.returnValue = guard.logout(e); });
  // V10.1: main tự xác minh mã khôi phục Admin, cấp phiên khôi phục ngắn hạn (1 tài khoản, 1 lần ghi) — policy chỉ chấp nhận đặt lại Admin khi có phiên này
  ipcMain.on("auth-recover", (e, code, name) => { if (expiredRecovery || isMidSessionLicenseBlocked()) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không dùng mã khôi phục cũ." }; return; } try { e.returnValue = guard.recover(e, code, name); } catch (err) { e.returnValue = { ok: false, error: "Lỗi xác minh mã khôi phục" }; } });
  ipcMain.on("auth-state", (e) => { const c = guard.trusted(e) ? guard.current(e) : null; e.returnValue = c ? { ok: true, user: c.user, role: c.role, perms: c.perms } : { ok: false }; });
  // Gia hạn phiên hiện có khi người dùng thao tác; deny vẫn kiểm nguồn, hạn phiên và thu hồi quyền.
  ipcMain.on("auth-activity", (e) => { const error = guard.deny(e); e.returnValue = error ? { ok: false, error } : { ok: true }; });
  ipcMain.on("store-load", (e) => {
    if (expiredRecovery || isMidSessionLicenseBlocked()) {
      const unavailable = { ok: false, error: "Giấy phép đã hết hạn: không xử lý kho dữ liệu ở chế độ đặt lại mật khẩu." };
      try {
        const ld = storage.load();
        if (!ld || !ld.ok) { e.returnValue = unavailable; return; }
        const doc = ld.text ? JSON.parse(ld.text) : {};
        if (!doc || typeof doc !== "object" || Array.isArray(doc)) { e.returnValue = unavailable; return; }
        // Luồng đặt lại dùng IPC riêng. Giao diện chỉ cần cấu trúc rỗng hợp lệ để khởi tạo.
        const bootstrap = { _preAuthBootstrap: true };
        if (Number.isInteger(doc.schemaVersion)) bootstrap.schemaVersion = doc.schemaVersion;
        if (doc.schemaVersion >= 5) bootstrap._inputReviews = [];
        e.returnValue = { ok: true, text: JSON.stringify(bootstrap) };
      } catch (err) { e.returnValue = unavailable; }
      return;
    }
    const ld = storage.load();
    if (ld && ld.ok && !ld.baseSig) {
      ld.baseSig = String(sigNow());
    }
    if (ld && ld.ok && ld.text) {
      try {
        const doc = JSON.parse(ld.text);
        const mode = accessMode.mode(doc);
        const sess = guard.trusted(e) ? guard.current(e) : null;
        if (mode !== "direct" && mode !== "setup") {
          const filtered = readIsolation.filterDocForSession(doc, sess);
          e.returnValue = Object.assign({}, ld, { text: JSON.stringify(filtered) });
          return;
        }
      } catch (err) { /* JSON lỗi: trả nguyên ld để màn hình khôi phục xử lý */ }
    }
    e.returnValue = ld;
  });
  // V9.2: main so với bản đang lưu, tìm bảng thay đổi và kiểm quyền THEO PHIÊN ĐĂNG NHẬP CỦA MAIN (không tin renderer); chốt kỳ được tính lại để chặn lỗi
  let wpol = null;
  const years = require("./main/year-archive").createYearArchive({storage,dir:activeDataDir});
  const yearJob = require('./main/year-job').createYearJob({storage,canCommit:()=>!isMidSessionLicenseBlocked(),runWorker:(method,args)=>require('./main/year-archive-worker').run(activeDataDir,method,args)});
  const yearWorker = async (method,args) => {
    if(yearBusy||fbJob||(restorer&&restorer.busy()))return {ok:false,error:"Đang có thao tác dữ liệu khác; vui lòng chờ"};
    yearBusy=true;
    try{
      const r=await yearJob(method,args);
      if(isMidSessionLicenseBlocked())return {ok:false,licenseBlocked:true,error:"Giấy phép đã hết hạn: không trả kết quả hồ sơ năm."};
      return r;
    }
    finally{yearBusy=false;years.release();wpol=null;}
  };
  const yearCall = fn => { try{return fn();}catch(err){return {ok:false,error:String(err.message||err)};} };
  ipcMain.handle("year-list",guarded("backup.restore",async()=>yearCall(()=>({...years.list(),token:years.token()}))));
  ipcMain.handle("year-release",guarded("backup.restore",async()=>years.release()));
  ipcMain.handle("year-preview",guarded("system.admin",async(e,year)=>yearWorker("preview",[year])));
  ipcMain.handle("year-archive",guardedW("system.admin",async(e,year,token)=>yearWorker("archive",[year,token,guard.userOf(e)])));
  ipcMain.handle("year-table",guarded("backup.restore",async(e,year,kind,period,page)=>yearWorker("table",[year,kind,period,page])));
  ipcMain.handle("year-export",guarded("export",async(e,year,kind,period,format,page)=>{const denied=guard.deny(e,"backup.restore");if(denied)return {ok:false,error:denied};try{return await require('./main/year-archive-export').exportYear({years,exportsDir,year,kind,period,format,page,renderPdf:p=>pdfSvc.renderPdf({BrowserWindow},p)});}catch(err){return {ok:false,error:String(err.message||err)};}}));
  ipcMain.handle("year-restore",guardedW("system.admin",async(e,year,reason,token)=>yearWorker("restore",[year,reason,token,guard.userOf(e)])));
  const policy = () => wpol || (wpol = createPolicy({ readText: () => { const l = storage.load(); return l && l.ok ? l.text : null; }, readObj: storage.currentDoc ? () => storage.currentDoc() : null, sigOf: storage.sig ? () => storage.sig() : fileSig(storage.dataFile), gate: payGate }));
  const sigNow = () => (storage.sig ? storage.sig() : fileSig(storage.dataFile)());
  ipcMain.on("store-sig", (e) => { try { e.returnValue = String(sigNow()); } catch (err) { e.returnValue = ""; } });
  function handleDeltaSave(mutation, baseSig, e, opts) {
    try {
      const restoreError = restorer && restorer.writeBlockReason();
      if (restoreError || yearBusy) {
        const error = restoreError || "Đang xử lý hồ sơ năm; vui lòng chờ hoàn tất rồi lưu lại";
        return (opts && opts.structured)
          ? { ok: false, error }
          : error;
      }
      const sig = String((mutation && mutation.baseSig) || baseSig || "");
      const curSig = String(sigNow());
      if (sig && sig !== curSig) {
        const errObj = { ok: false, conflict: true, code: "STALE_BASE", error: "STALE_BASE: Dữ liệu đã được thay đổi ở nơi khác kể từ lần nạp/lưu gần nhất; bản đang mở là bản cũ nên KHÔNG được ghi để tránh ghi đè." };
        return (opts && opts.structured) ? errObj : errObj.error;
      }
      const c = guard.current(e), who = c ? { user: c.user, perms: c.perms } : null;
      const rcv = guard.recoveryFor(e);
      let curDoc = storage.currentDoc ? storage.currentDoc() : null;
      if (curDoc && curDoc.doc && typeof curDoc.doc === "object") curDoc = curDoc.doc;
      if (!curDoc) {
        const ld = storage.load();
        try { curDoc = (ld && ld.ok && ld.text) ? JSON.parse(ld.text) : {}; } catch (e2) { curDoc = {}; }
      }
      let nextDoc = applyMutationToDoc(curDoc, mutation);
      const mergeSess = c || (rcv ? { user: rcv.user, perms: [], recovery: true } : null);
      if (mergeSess) {
        nextDoc = readIsolation.mergePreservingHidden(nextDoc, curDoc, mergeSess);
        mutation = withMergedNguoidung(mutation, nextDoc.nguoidung); // mọi dạng payload: tables / table / mutations
        // Bảng bị ẩn theo quyền và baomat (phiên không phải admin/khôi phục): payload không được ghi đè bản trên đĩa.
        const protectedNames = [...readIsolation.hiddenTablesForPerms(mergeSess.perms)];
        if (!(mergeSess.perms || []).includes("system.admin") && !mergeSess.recovery) protectedNames.push("baomat");
        // Bảng bị ẩn/baomat luôn lấy từ dữ liệu trên đĩa (curDoc), kể cả dropTables/top; rồi tính lại bản sẽ kiểm + ghi từ CHÍNH payload đã trung hoà.
        mutation = syncMergedDeltaMutation(mutation, nextDoc, protectedNames, curDoc);
        nextDoc = readIsolation.mergePreservingHidden(applyMutationToDoc(curDoc, mutation), curDoc, mergeSess);
      }
      const hasKyluong = nextDoc.kyluong !== curDoc.kyluong;
      const nextText = (hasKyluong || !storage.saveDelta) ? JSON.stringify(nextDoc) : "";
      const restoring = !!(restorer && restorer.restoring());
      const v = policy().check(nextText, who, { restoring, recovery: rcv, parsed: nextDoc });
      if (!v.ok) {
        if (process.env.HAK_DEBUG_POLICY) require("fs").appendFileSync(process.env.HAK_DEBUG_POLICY, v.error + "\n");
        // Mã lỗi có cấu trúc để giao diện DỪNG ngay, không thử ghi toàn phần lần hai.
        return (opts && opts.structured) ? { ok: false, code: "WRITE_POLICY", error: v.error } : v.error;
      }
      if (storage.hasDataFile()) years.checkWrite(nextText, restoring, nextDoc);
      let r;
      if (storage.saveDelta) {
        r = storage.saveDelta(mutation);
      } else {
        const saveRes = storage.save(nextText, nextDoc, policy().rowsFor ? policy().rowsFor(nextDoc) : null);
        r = saveRes === true ? { ok: true, written: 1, rev: 1 } : { ok: false, error: String(saveRes) };
      }
      if (r && r.ok) {
        policy().commit();
        if (rcv && !who) guard.recoveryDone(e);
        if (c && c.touch) c.touch();
        return (opts && opts.structured)
          ? { ok: true, baseSig: String(sigNow()), rev: r.rev, written: r.written }
          : true;
      }
      return (opts && opts.structured) ? r : (r && r.error || "Lỗi lưu delta");
    } catch (err) {
      const errMsg = "Lỗi lưu delta: " + String(err && err.message || err);
      return (opts && opts.structured) ? { ok: false, error: errMsg } : errMsg;
    }
  }

  ipcMain.on("store-save", (e, text, baseSig, opts) => {
    try {
      const licenseError = licenseWriteBlocked();
      if (licenseError) { e.returnValue = (opts && opts.structured) ? { ok: false, error: licenseError, licenseBlocked: true } : licenseError; return; }
      const dataError = dataDirectoryError() || (restorer && restorer.writeBlockReason());
      if (dataError) { e.returnValue = (opts && opts.structured) ? { ok: false, error: dataError } : dataError; return; }
      if (typeof text === "object" && text !== null && (text.table || text.tables || text.action || text.mutations)) {
        e.returnValue = handleDeltaSave(text, baseSig, e, opts);
        return;
      }
      if (yearBusy) { e.returnValue = (opts && opts.structured) ? { ok: false, error: "Đang xử lý hồ sơ năm; vui lòng chờ hoàn tất rồi lưu lại" } : "Đang xử lý hồ sơ năm; vui lòng chờ hoàn tất rồi lưu lại"; return; }
      // Kiểm bản nền: giao diện gửi kèm phiên bản kho nó đã nạp/lưu gần nhất. Lệch ⇒ kho đã đổi ở nơi khác (khôi phục, lưu trữ năm, ghi ngoài giao diện) và bản trong
      // bộ nhớ của giao diện là bản CŨ: từ chối ghi để KHÔNG ghi đè âm thầm. Không gửi baseSig (khách cũ, kịch bản kiểm thử) ⇒ giữ hành vi cũ.
      const stale = typeof baseSig === "string" && baseSig !== String(sigNow());
      if (process.env.HAK_DEBUG_SAVE) { try { require("fs").appendFileSync(process.env.HAK_DEBUG_SAVE, JSON.stringify({ t: Date.now(), base: baseSig === undefined ? null : baseSig, now: String(sigNow()), len: String(text).length, stale }) + "\n"); } catch (err) { /* chỉ chẩn đoán */ } } // chẩn đoán kiểm thử: ghi mỗi lần lưu (bản nền, phiên bản kho, kết luận)
      if (stale) {
        if (opts && opts.structured) {
          e.returnValue = { ok: false, conflict: true, code: "STALE_BASE", error: "STALE_BASE: Dữ liệu đã được thay đổi ở nơi khác kể từ lần giao diện nạp hoặc lưu gần nhất; bản đang mở là bản cũ nên KHÔNG được ghi để tránh ghi đè." };
        } else {
          e.returnValue = "STALE_BASE: Dữ liệu đã được thay đổi ở nơi khác kể từ lần giao diện nạp hoặc lưu gần nhất; bản đang mở là bản cũ nên KHÔNG được ghi để tránh ghi đè.";
        }
        return;
      }
      const c = guard.current(e), who = c ? { user: c.user, perms: c.perms } : null;
      const rcv = guard.recoveryFor(e);
      let parsed = null; try { parsed = JSON.parse(text); } catch (e2) { parsed = null; } // phân tích MỘT lần cho policy, kho năm và kho dữ liệu
      if (parsed && (c || rcv)) {
        let diskDoc = storage.currentDoc ? storage.currentDoc() : null;
        if (diskDoc && diskDoc.doc && typeof diskDoc.doc === "object") diskDoc = diskDoc.doc;
        if (!diskDoc) { const ld0 = storage.load(); try { diskDoc = (ld0 && ld0.ok && ld0.text) ? JSON.parse(ld0.text) : null; } catch (e3) { diskDoc = null; } }
        if (diskDoc) { parsed = readIsolation.mergePreservingHidden(parsed, diskDoc, c || { user: rcv.user, perms: [], recovery: true }); text = JSON.stringify(parsed); }
      }
      const restoring = !!(restorer && restorer.restoring());
      const v = policy().check(text, who, { restoring, recovery: rcv, parsed });
      if (!v.ok) { if (process.env.HAK_DEBUG_POLICY) require("fs").appendFileSync(process.env.HAK_DEBUG_POLICY, v.error + "\n"); e.returnValue = (opts && opts.structured) ? { ok: false, error: v.error } : v.error; return; }
      if(storage.hasDataFile()) years.checkWrite(text,restoring,parsed);
      const r = storage.save(text, parsed, policy().rowsFor ? policy().rowsFor(parsed) : null); // 006: dùng lại chuỗi từng dòng đã tính ở bước kiểm
      if (r === true) { policy().commit(); if (rcv && !who) guard.recoveryDone(e); }
      if (c && c.touch) c.touch();
      e.returnValue = (opts && opts.structured && r === true) ? { ok: true, baseSig: String(sigNow()) } : r;
    } catch (err) { e.returnValue = (opts && opts.structured) ? { ok: false, error: "Lỗi kiểm tra quyền ghi: " + String(err && err.message || err) } : "Lỗi kiểm tra quyền ghi: " + String(err && err.message || err); }
  });
  ipcMain.on("store-save-delta", (e, payload, baseSig) => {
    const licenseError = licenseWriteBlocked();
    if (licenseError) { e.returnValue = { ok: false, error: licenseError, licenseBlocked: true }; return; }
    e.returnValue = handleDeltaSave(payload, baseSig, e, { structured: true });
  });
  // store-info / store-has-data-file: màn khởi động & màn khôi phục cần đọc trước khi đăng nhập
  ipcMain.on("store-info", (e) => { e.returnValue = storage.info(); });
  // "truoc-nang-cap" chỉ được miễn quyền khi dữ liệu TRÊN ĐĨA thật sự là bản cũ (chưa có schemaVersion hoặc < 2).
  // Mọi trường hợp khác (kể cả DB v5) phải có backup.restore — không để nhãn tag mở đường ghi/sao lưu trái phép.
  const legacyPreUpgradeBackup = (tag) => {
    if (tag !== "truoc-nang-cap") return false;
    try {
      const ld = storage.load();
      if (!ld || !ld.ok) return false;
      if (!ld.text) return true; // hồ sơ mới/chưa có dữ liệu: không có schemaVersion
      const d = JSON.parse(ld.text);
      return !d || !d.schemaVersion || d.schemaVersion < 2;
    } catch (err) { return false; }
  };
  ipcMain.on("store-backup", (e, tag) => { if (!legacyPreUpgradeBackup(tag)) { const denied = syncGuard(e, "backup.restore"); if (denied) { e.returnValue = null; return; } } if (syncWriteBusy()) { e.returnValue = null; return; } try { e.returnValue = storage.backup(tag); } catch (err) { e.returnValue = null; } });
  ipcMain.on("store-has-data-file", (e) => { try { e.returnValue = storage.hasDataFile(); } catch (err) { e.returnValue = false; } });
  ipcMain.on("store-list", (e) => { if (expiredRecovery || isMidSessionLicenseBlocked()) { e.returnValue = []; return; } if (!inRecovery() && syncGuard(e, "backup.restore")) { e.returnValue = []; return; } try { e.returnValue = storage.list(); } catch (err) { e.returnValue = []; } });
  ipcMain.on("store-verify", (e) => { if (syncGuard(e, "backup.restore")) { e.returnValue = []; return; } try { e.returnValue = storage.verifyAll(); } catch (err) { e.returnValue = []; } });
  ipcMain.on("store-read", (e, name) => { if (expiredRecovery || isMidSessionLicenseBlocked()) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không đọc bản sao lưu ở chế độ đặt lại mật khẩu." }; return; } if (!inRecovery()) { const d = syncGuard(e, "backup.restore"); if (d) { e.returnValue = { ok: false, error: d }; return; } } try { e.returnValue = storage.readBackup(name); } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; } });
  // Khôi phục từ bản chụp SQLite: CHỈ khi kho không mở được (màn hình khôi phục, chưa đăng nhập — cùng quy ước với khôi phục từ file khi dữ liệu hỏng); kho đang mở bình thường thì từ chối
  // store-snapshot-status / store-snapshot-info: màn khôi phục gọi trước khi đăng nhập
  ipcMain.on("store-snapshot-status", (e) => { try { e.returnValue = storage.snapshotStatus ? storage.snapshotStatus() : null; } catch (err) { e.returnValue = { lastError: String(err && err.message || err), history: [] }; } }); // quy trình sao lưu SQLite: bản chụp mới nhất, lịch sử, lỗi gần nhất
  ipcMain.on("store-snapshot-info", (e) => { try { e.returnValue = storage.snapshotInfo ? storage.snapshotInfo() : { exists: false, ok: false, error: "Chế độ lưu này không có bản chụp SQLite." }; } catch (err) { e.returnValue = { exists: false, ok: false, error: String(err.message || err) }; } });
  ipcMain.on("store-restore-snapshot", (e) => {
    if (expiredRecovery) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không khôi phục dữ liệu ở chế độ đặt lại mật khẩu." }; return; }
    try {
      if (yearBusy || fbJob || (restorer && restorer.busy())) { e.returnValue = { ok: false, error: "Đang có thao tác dữ liệu khác; vui lòng chờ" }; return; }
      if (!storage.restoreFromSnapshot || !storage.needsRecovery()) { e.returnValue = { ok: false, error: "Chỉ khôi phục từ bản chụp khi kho dữ liệu không mở được." }; return; }
      const r = storage.restoreFromSnapshot("(màn hình khôi phục, chưa đăng nhập)"); wpol = null; e.returnValue = r;
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  // 002b: khôi phục từ bản chụp SQLite nằm TRONG gói Full Backup — cùng điều kiện như store-restore-snapshot (chỉ khi kho không mở được, màn hình khôi phục chưa đăng nhập). Gói mã hóa (.hakenc) chưa hỗ trợ ở đây.
  ipcMain.on("store-restore-package-snapshot", (e) => {
    if (expiredRecovery) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không khôi phục dữ liệu ở chế độ đặt lại mật khẩu." }; return; }
    try {
      if (yearBusy || fbJob || (restorer && restorer.busy())) { e.returnValue = { ok: false, error: "Đang có thao tác dữ liệu khác; vui lòng chờ" }; return; }
      if (!storage.restoreFromPackage || !storage.needsRecovery()) { e.returnValue = { ok: false, error: "Chỉ khôi phục từ bản chụp khi kho dữ liệu không mở được." }; return; }
      let f = process.env.HAK_FB_PICK || "";
      if (!f) { const r = dialog.showOpenDialogSync(BrowserWindow.fromWebContents(e.sender), { title: "Chọn gói Full Backup có bản chụp SQLite (.zip)", filters: [{ name: "Gói sao lưu", extensions: ["zip"] }], properties: ["openFile"] }); if (!r || !r[0]) { e.returnValue = { ok: false, cancelled: true }; return; } f = r[0]; }
      if (/\.hakenc$/i.test(f)) { e.returnValue = { ok: false, error: "Gói mã hóa chưa hỗ trợ ở màn hình khôi phục — giải mã trước hoặc dùng Khôi phục từ file." }; return; }
      const r = storage.restoreFromPackage(f, "(màn hình khôi phục, chưa đăng nhập)", { tmpDir: app.getPath("userData") }); wpol = null; e.returnValue = r;
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  // v2.1.7: khôi phục từ bản chụp SQLite ở THƯ MỤC SAO LƯU ĐÃ CHỌN (sqliteDir) hoặc thư mục dữ liệu. Đồng bộ (ipcMain.on) vì màn khôi phục chạy TRƯỚC đăng nhập. Renderer chỉ gửi `id` trong danh sách do main liệt kê — KHÔNG nhận đường dẫn tùy ý.
  const noCand = { ok: false, error: "Chế độ lưu này không có bản chụp SQLite." };
  // Danh sách/kiểm tra/đề xuất bản chụp chỉ dành cho màn hình khôi phục TRƯỚC đăng nhập (kho không mở được).
  // Khi kho mở bình thường, các kênh này phải có quyền backup.restore; giấy phép hết hạn thì từ chối trước khi chạm đĩa.
  const restoreReadBlocked = (e) => {
    if (expiredRecovery || isMidSessionLicenseBlocked()) return { ok: false, error: "Giấy phép đã hết hạn: không xem bản sao lưu ở chế độ đặt lại mật khẩu." };
    if (!inRecovery()) { const denied = syncGuard(e, "backup.restore"); if (denied) return { ok: false, error: denied }; }
    return null;
  };
  ipcMain.on("store-restore-candidates", (e) => { const blocked = restoreReadBlocked(e); if (blocked) { e.returnValue = blocked; return; } try { e.returnValue = storage.listRestoreCandidates ? storage.listRestoreCandidates() : noCand; } catch (err) { e.returnValue = { ok: false, error: String(err && err.message || err) }; } });
  ipcMain.on("store-inspect-candidate", (e, id) => { const blocked = restoreReadBlocked(e); if (blocked) { e.returnValue = blocked; return; } try { e.returnValue = storage.inspectCandidate ? storage.inspectCandidate(String(id)) : noCand; } catch (err) { e.returnValue = { ok: false, error: String(err && err.message || err) }; } });
  ipcMain.on("store-find-best-candidate", (e) => { const blocked = restoreReadBlocked(e); if (blocked) { e.returnValue = blocked; return; } try { e.returnValue = storage.findBestCandidate ? storage.findBestCandidate() : noCand; } catch (err) { e.returnValue = { ok: false, error: String(err && err.message || err) }; } });
  ipcMain.on("store-restore-candidate", (e, id) => {
    if (expiredRecovery) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không khôi phục dữ liệu ở chế độ đặt lại mật khẩu." }; return; }
    try {
      if (yearBusy || fbJob || (restorer && restorer.busy())) { e.returnValue = { ok: false, error: "Đang có thao tác dữ liệu khác; vui lòng chờ" }; return; }
      if (!storage.restoreCandidate || !storage.needsRecovery()) { e.returnValue = { ok: false, error: "Chỉ khôi phục từ bản chụp khi kho dữ liệu không mở được." }; return; }
      const r = storage.restoreCandidate("(màn hình khôi phục, chưa đăng nhập)", String(id)); wpol = null; e.returnValue = r;
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  ipcMain.on("store-quarantine", (e) => { if (expiredRecovery) { e.returnValue = null; return; } if (!inRecovery() && syncGuard(e, "backup.restore")) { e.returnValue = null; return; } if (syncWriteBusy()) { e.returnValue = null; return; } try { e.returnValue = storage.quarantineCorrupt(); } catch (err) { e.returnValue = null; } });
  // Xuất PDF báo cáo: giao diện gửi HTML (đã escape) + TÊN file; đường dẫn lưu do tiến trình chính quyết (thư mục xuất, không ghi đè)
  ipcMain.handle("report-pdf", guarded("export", async (e, payload) => {
    try {
      const bad = pdfSvc.validate(payload); if (bad) return { ok: false, error: bad };
      // V10.1: PDF bảng lương cũng bị kiểm tra như file tải về (trước đây PDF không đi qua gate)
      const chk = payGate.checkExport(String(payload.name || ""), () => { const ld = storage.load(); if (!ld || !ld.ok || !ld.text) throw new Error("no data"); return JSON.parse(ld.text); });
      if (!chk.ok) return { ok: false, error: "⛔ " + chk.message, code: chk.code, blocked: chk.blocked };
      const buf = await pdfSvc.renderPdf({ BrowserWindow }, payload);
      let name = exportsDir.cleanName(payload.name || "BaoCao"); if (!/\.pdf$/i.test(name)) name = name.replace(/\.[^.]*$/, "") + ".pdf";
      const f = exportsDir.target(name); require("fs").writeFileSync(f, buf);
      const opened = exportsDir.openAfter(); if (opened) shellDo("show", f);
      return { ok: true, name: path.basename(f), dir: path.dirname(f), size: buf.length, pages: pdfSvc.countPages(buf), opened };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  // Thư viện mẫu OCR (V7): ghi tự động khi người dùng sửa ô; quản lý (duyệt/từ chối/đổi nhãn) cần quyền ocr.library. Không có thao tác xóa mẫu.
  const olWrap = (fn) => async (e, ...a) => { try { return Object.assign({ ok: true }, await fn(...a)); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } };
  // V9: tên người thực hiện do MAIN lấy từ phiên đã xác thực — không tin `user` renderer gửi lên
  const olWrapU = (fn) => async (e, ...a) => { try { return Object.assign({ ok: true }, await fn(guard.userOf(e), ...a)); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } };
  const olStrip = (s) => { const o = Object.assign({}, s); delete o.vec; delete o.coarse; return o; };
  ipcMain.handle("ocrlib-record", guardedW("input.edit", olWrapU((user, p) => { const r = ocrLib.recordSpooled(Object.assign({}, p || {}, { user })); return { sampleId: r.sampleId, note: r.note || "", duplicate: !!r.duplicate, missingSource: !!r.missingSource }; })));
  ipcMain.handle("ocrlib-spool-put", guardedW("input.edit", olWrapU((user, p) => ocrLib.spoolPut(Object.assign({}, p || {}, { user })))));
  ipcMain.handle("ocrlib-spool-list", guarded("input.edit", olWrap(() => ({ items: ocrLib.spoolList() }))));
  ipcMain.handle("ocrlib-spool-remove", guarded("input.edit", olWrap((txId) => ({ removed: ocrLib.spoolRemove(String(txId || "")) }))));
  ipcMain.handle("ocrlib-confirm", guardedW("input.edit", olWrapU((user, p) => { const r = ocrLib.confirm(Object.assign({}, p || {}, { user })); return { sampleId: r.sampleId }; })));
  ipcMain.handle("ocrlib-approve", guardedW("input.edit", olWrapU((user, q) => { const r = ocrLib.approve(Object.assign({}, q || {}, { user })); return { verified: r.verified, conflict: r.conflict, skippedMismatch: r.skippedMismatch, skippedNotAssigned: r.skippedNotAssigned, skippedUnknownKind: r.skippedUnknownKind, skippedLayout: r.skippedLayout }; })));
  ipcMain.handle("ocrlib-undo", guardedW("input.edit", olWrapU((user, key) => { ocrLib.undoCell(String(key || ""), user); return {}; })));
  ipcMain.handle("ocrlib-lookup", guarded("input.view", olWrap((items) => ({ results: ocrLib.lookup(Array.isArray(items) ? items : []).map((r) => ({ status: r.status, label: r.label, score: r.score, consensus: r.consensus, reason: r.reason, top: (r.top || []).slice(0, 5) })) }))));
  ipcMain.handle("ocrlib-list", guarded("input.view", olWrap((f) => { ocrLib.load(); return { samples: ocrLib.lib.list(f || {}).map((x) => Object.assign(olStrip(x), { uses: ocrLib.lib.refsOf(x.id) })), stats: ocrLib.lib.stats(), confusions: ocrLib.lib.confusions() }; })));
  ipcMain.handle("ocrlib-edits", guarded("input.view", olWrap(() => { ocrLib.load(); return { edits: ocrLib.lib.edits() }; })));
  ipcMain.handle("ocrlib-image", guarded("input.view", olWrap((sha) => { const b = ocrLib.readImage(String(sha || "")); return b ? { data: new Uint8Array(b) } : { ok: false, error: "không có ảnh" }; })));
  ipcMain.handle("ocrlib-set-status", guardedW("ocr.library", olWrapU((user, id, st, _u, reason) => { ocrLib.setStatus(String(id), String(st), user, reason); return {}; })));
  ipcMain.handle("ocrlib-relabel", guardedW("ocr.library", olWrapU((user, id, label, kind, _u, reason) => { ocrLib.relabel(String(id), label, kind, user, reason); return {}; })));
  ipcMain.handle("ocrlib-layouts", guarded("input.view", olWrap(() => ({ layouts: ocrLib.layouts().map((l) => { const o = Object.assign({}, l); delete o.sig; return o; }) }))));
  ipcMain.handle("ocrlib-layout-match", guarded("input.view", olWrap((sig) => ({ match: ocrLib.layoutMatch(sig) }))));
  ipcMain.handle("ocrlib-layout-save", guarded("input.edit", olWrapU((user, sig, name) => ocrLib.layoutSave(sig, name, user))));
  ipcMain.handle("ocrlib-verify", guarded("input.view", olWrap(() => ({ report: ocrLib.verify() }))));
  // Kho chứng từ gốc (GĐ4): chỉ THÊM / ĐỌC / KIỂM TRA — không có thao tác xóa. Giao diện chỉ dùng DocumentID, không truyền đường dẫn.
  const toBuf = (d) => d instanceof ArrayBuffer ? Buffer.from(d) : ArrayBuffer.isView(d) ? Buffer.from(d.buffer, d.byteOffset, d.byteLength) : null;
  // V9.2: tài liệu HĐLĐ (docType HDLD) là hồ sơ nhân sự → thêm cần hr.edit, xem/mở/liệt kê cần hr.view; chứng từ chấm công giữ input.edit / input.view
  const isHdld = (m) => !!(m && m.docType === "HDLD");
  ipcMain.handle("doc-add", guardedW(null, async (e, data, info) => {
    try {
      const hd = info && typeof info === "object" && String(info.docType || "").toUpperCase() === "HDLD", d = guard.deny(e, hd ? "hr.edit" : "input.edit");
      if (d) return { ok: false, error: d };
      const b = toBuf(data); if (!b) return { ok: false, error: "Dữ liệu chứng từ không hợp lệ" }; if (b.length > 300 * 1024 * 1024) return { ok: false, error: "Chứng từ quá lớn (tối đa 300 MB)" };
      return vault.add(b, Object.assign({}, info && typeof info === "object" ? info : {}, { user: guard.userOf(e) }));
    }
    catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  ipcMain.handle("doc-list", guarded(null, async (e) => { try { const hv = !guard.deny(e, "hr.view"), iv = !guard.deny(e, "input.view"); if (!hv && !iv) return { ok: false, error: "Bạn không có quyền xem chứng từ" }; return { ok: true, docs: vault.list().filter((m) => (isHdld(m) ? hv : iv)) }; } catch (err) { return { ok: false, error: String(err.message || err) }; } }));
  ipcMain.handle("doc-read", guarded(null, async (e, id) => { try { const m = vault.find(String(id || "")), d = guard.deny(e, isHdld(m) ? "hr.view" : "input.view"); if (d) return { ok: false, error: d }; const r = vault.read(String(id || "")); return r.ok ? { ok: true, meta: r.meta, data: r.data } : r; } catch (err) { return { ok: false, error: String(err.message || err) }; } }));
  ipcMain.handle("doc-verify", guarded(null, async (e, ids) => { try { const hv = !guard.deny(e, "hr.view"), iv = !guard.deny(e, "input.view"); if (!hv && !iv) return { ok: false, error: "Bạn không có quyền xem chứng từ" }; const items = vault.verify(Array.isArray(ids) ? ids.map(String) : undefined); return { ok: true, items: items.filter((x) => (isHdld(vault.find(x.id)) ? hv : iv)) }; } catch (err) { return { ok: false, error: String(err.message || err) }; } }));
  ipcMain.on("doc-open", (e, id) => { const m = vault.find(String(id || "")); if (guard.deny(e, isHdld(m) ? "hr.view" : "input.view")) { e.returnValue = false; return; } const f = vault.pathOf(String(id || "")); if (f) shellDo("open", f); e.returnValue = !!f; });
  // Full Backup / Restore (GĐ5): gói ZIP = dữ liệu + chứng từ gốc + manifest SHA-256. Giao diện không truyền đường dẫn:
  // tạo vào thư mục xuất (và chép sang thư mục sao lưu thứ hai nếu có); đọc gói qua hộp thoại chọn file hoặc theo TÊN trong thư mục xuất.
  // Thư mục Full Backup chính: cấu hình `backupDir` (Cài đặt → Lưu trữ) hoặc thư mục xuất file
  const fbDir = () => { const d = storage.readSettings().backupDir; return d || exportsDir.dir(); };
  const fbList = () => { const d = storage.readSettings().backupDir; if (!d) return exportsDir.list(500); try { return require("fs").readdirSync(d).filter((n) => /^LuongHAK_FullBackup_.*\.zip(\.hakenc)?$/i.test(n)).map((n) => { const st = require("fs").statSync(path.join(d, n)); return { name: n, size: st.size, mtime: st.mtime.toISOString() }; }); } catch (e) { return []; } };
  const fbResolve = (name) => { const d = storage.readSettings().backupDir; if (!d) return exportsDir.resolve(name) || ""; const f = path.join(d, path.basename(name)); return require("fs").existsSync(f) ? f : ""; };
  // Cài đặt lưu trữ: 4 thư mục (chứng từ gốc, thư viện mẫu OCR, sao lưu chính, sao lưu dự phòng). Chuyển = chép + kiểm SHA-256, KHÔNG xóa nguồn.
  const SP = require("./main/storage-paths");
  const spCur = () => SP.resolve(activeDataDir, storage.readSettings(), exportsDir.dir());
  /* @pure:isNestedOrSame */
  function isNestedOrSame(a, b, pathMod, platform) {
    const p = pathMod || path;
    const plat = platform || process.platform;
    if (!a || !b) return false;
    const norm = (x) => { const r = p.resolve(String(x)); return plat === "win32" ? r.toLowerCase() : r; };
    const na = norm(a), nb = norm(b);
    const inside = (rel) => rel === "" || (!!rel && !rel.startsWith("..") && !p.isAbsolute(rel));
    return inside(p.relative(na, nb)) || inside(p.relative(nb, na));
  }
  /* @end:isNestedOrSame */
  const checkDirConflict = (target, excludeKind) => {
    const t = String(target || "");
    if (!t || !path.isAbsolute(t)) return "cần đường dẫn đầy đủ";
    const userDataDir = activeDataDir;
    if (isNestedOrSame(t, userDataDir)) return "không được đặt trong hoặc chứa thư mục dữ liệu ứng dụng (userData)";
    const autoBackupDir = storage.info().backupDir;
    if (autoBackupDir && isNestedOrSame(t, autoBackupDir)) return "không được đặt trong hoặc chứa thư mục sao lưu tự động (backups)";
    const sqDir = (storage.readSettings() || {}).sqliteDir;
    if (excludeKind !== "sqlite" && sqDir && isNestedOrSame(t, sqDir)) return "trùng hoặc lồng với thư mục sao lưu SQLite (" + sqDir + ")";
    const expDir = exportsDir.dir();
    if (excludeKind !== "export" && expDir && isNestedOrSame(t, expDir)) return "trùng hoặc lồng với thư mục xuất file (" + expDir + ")";
    const jDir = jsonDirOf();
    if (excludeKind !== "json" && jDir && isNestedOrSame(t, jDir)) return "trùng hoặc lồng với thư mục sao lưu JSON (" + jDir + ")";
    const cur = spCur();
    for (const k of SP.KINDS) {
      if (k !== excludeKind && cur[k] && isNestedOrSame(t, cur[k])) return "trùng hoặc lồng với thư mục " + SP.LABEL[k] + " (" + cur[k] + ")";
    }
    return "";
  };
  ipcMain.handle("paths-get", guarded("backup.restore", async () => ({ ok: true, paths: spCur(), defaults: SP.defaults(activeDataDir, exportsDir.dir()), labels: SP.LABEL, custom: Object.fromEntries(SP.KINDS.map((k) => [k, !!storage.readSettings()[SP.KEY[k]]])) })));
  ipcMain.handle("paths-pick", guarded("backup.restore", async (e, kind) => {
    if (process.env.HAK_PICK_DIR) return { ok: true, dir: process.env.HAK_PICK_DIR };
    const labels = { json: "Sao lưu JSON", sqlite: "Sao lưu SQLite", ...SP.LABEL };
    if (!Object.hasOwn(labels, kind)) return { ok: false, error: "Loại thư mục không hợp lệ" };
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      title: "Chọn thư mục: " + labels[kind],
      defaultPath: dirOfKind(kind) || undefined,
      properties: ["openDirectory", "createDirectory"]
    });
    return !r.canceled && r.filePaths[0] ? { ok: true, dir: r.filePaths[0] } : { ok: false, cancelled: true };
  }));
  // Quản lý 5 thư mục: mở / dung lượng / kiểm tra toàn vẹn (chỉ đọc)
  const spKinds = SP.KINDS.concat(["export", "json", "sqlite"]); // 012-A: json = thư mục sao lưu JSON (jsonDir) · sqlite = nơi ghi các bản tự động (chỉ xem/mở/kiểm)
  const dirOfKind = (k) => (k === "export" ? exportsDir.dir() : k === "json" ? jsonDirOf() : k === "sqlite" ? sqliteDirOf() : spCur()[k]);
  ipcMain.handle("paths-info", guarded("backup.restore", async () => { const p = spCur(), out = {}; SP.KINDS.forEach((k) => { out[k] = p[k] ? SP.info(p[k]) : { exists: false, files: 0, bytes: 0, free: null }; }); out.export = SP.info(exportsDir.dir()); out.json = SP.info(jsonDirOf()); out.sqlite = SP.info(sqliteDirOf()); return { ok: true, info: out, exportDir: exportsDir.dir() }; }));
  ipcMain.handle("paths-open", guarded("backup.restore", async (e, kind) => { const k = String(kind); if (spKinds.indexOf(k) < 0) return { ok: false, error: "loại thư mục không hợp lệ" }; const d = dirOfKind(k); if (!d || !require("fs").existsSync(d)) return { ok: false, error: "Thư mục chưa tồn tại" }; if (process.env.HAK_NO_SHELL) return { ok: true, dir: d }; const er = await shell.openPath(d); return er ? { ok: false, error: er } : { ok: true, dir: d }; }));
  ipcMain.handle("paths-verify", guarded("backup.restore", async (e, kind) => {
    try {
      const k = String(kind), p = spCur();
      if (k === "docs") { const v = vault.verify(), bad = v.filter((x) => x.status !== "ok"); return { ok: true, good: bad.length === 0, total: v.length, bad: bad.slice(0, 20), text: v.length - bad.length + "/" + v.length + " chứng từ nguyên vẹn (SHA-256)" }; }
      if (k === "ocrLib") { const v = ocrLib.verify(); return { ok: true, good: v.ok, total: v.samples, bad: v.bad.slice(0, 20), text: (v.samples - v.bad.length) + "/" + v.samples + " mẫu có ảnh nguyên vẹn" + (v.corruptLines ? ", " + v.corruptLines + " dòng nhật ký hỏng" : "") }; }
      if (k === "backup" || k === "export") { const d = k === "export" ? exportsDir.dir() : p.backup, fs2 = require("fs"); const zips = fs2.existsSync(d) ? fs2.readdirSync(d).filter((n) => /^LuongHAK_(Full|Partial)Backup_.*\.zip$/i.test(n)) : []; return { ok: true, good: true, total: zips.length, text: zips.length + " gói sao lưu trong thư mục" }; }
      if (k === "json") { const d = jsonDirOf(), fs2 = require("fs"), names = fs2.existsSync(d) ? fs2.readdirSync(d).filter((n) => JSON_NAME.test(n)) : []; const bad = names.filter((n) => { try { JSON.parse(fs2.readFileSync(path.join(d, n), "utf8")); return false; } catch (err) { return true; } }); return { ok: true, good: bad.length === 0, total: names.length, bad: bad.slice(0, 20), text: (names.length - bad.length) + "/" + names.length + " file JSON đọc được" + (bad.length ? " — HỎNG: " + bad.slice(0, 5).join(", ") : "") }; }
      if (k === "sqlite" && (storage.readSettings() || {}).sqliteDir && storage.verifyExternal) { const ex = storage.verifyExternal(), v0 = storage.verifyAll() || [], b0 = v0.filter((x) => x.status === "mismatch" || x.status === "invalid"); return { ok: true, good: ex.good && b0.length === 0, total: (ex.total || 0) + v0.length, bad: (ex.bad || []).concat(b0).slice(0, 20), text: "Thư mục đã chọn: " + ex.text + " · Thư mục dữ liệu: " + (v0.length - b0.length) + "/" + v0.length + " bản sao lưu tự động đọc được" }; } // v2.1.7: kiểm cả thư mục SQLite đã chọn
      if (k === "sqlite") { const v = storage.verifyAll() || [], bad = v.filter((x) => x.status === "mismatch" || x.status === "invalid"); return { ok: true, good: bad.length === 0, total: v.length, bad: bad.slice(0, 20), text: (v.length - bad.length) + "/" + v.length + " bản sao lưu tự động đọc được" + (bad.length ? " — HỎNG: " + bad.slice(0, 5).map((x) => x.name).join(", ") : "") }; }
      if (k === "mirror") { if (!p.mirror) return { ok: true, good: true, total: 0, text: "Chưa chọn thư mục sao lưu dự phòng" }; const bad = require("./main/storage-paths").validate("mirror", p.mirror, Object.assign({}, p, { mirror: "" })); return { ok: true, good: !bad, total: 0, text: bad ? "Không dùng được: " + bad : "Ghi được, không lồng thư mục khác" }; }
      return { ok: false, error: "loại thư mục không hợp lệ" };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  ipcMain.handle("paths-move", guardedW("backup.restore", async (e, kind, dir) => {
    try {
      const k = String(kind), target = String(dir || "");
      const conflict = checkDirConflict(target, k);
      if (conflict) return { ok: false, error: conflict, state: "INVALID_TARGET" };
      const source = spCur()[k];
      let encryptedCopy;
      const result = SP.move({ kind: k, dir: target, userData: activeDataDir, settings: storage.readSettings(), exportsDir: exportsDir.dir(), writeSettings: storage.writeSettings,
        verifyStore: (k, d) => { // mở thử kho ở thư mục MỚI trước khi đổi cấu hình
          if (k === "backup") {
            // Bộ chuyển thư mục chung xử lý ZIP. Chép thêm gói mã hóa trước khi lưu đường dẫn mới.
            encryptedCopy = SP.copyVerified(source, d, (name) => /^LuongHAK_FullBackup_.*\.zip\.hakenc(?:\.sha256)?$/i.test(name));
            return encryptedCopy.ok ? "" : encryptedCopy.problems.slice(0, 5).join("; ");
          }
          if (k === "docs") { const bad = createVault(d).verify().filter((x) => x.status !== "ok"); return bad.length ? bad.length + " chứng từ lỗi/mất" : ""; }
          if (k === "ocrLib") { const v = require("./main/ocr-library").createStore(d, { spoolDir: path.join(require("os").tmpdir(), "hak-verify-spool") }).verify(); return v.ok ? "" : v.bad.length + " ảnh mẫu lỗi, " + v.corruptLines + " dòng nhật ký hỏng"; }
          return "";
        },
        onApplied: (n) => { if (kind === "docs") vault = createVault(n.docs); else if (kind === "ocrLib") ocrLib = require("./main/ocr-library").createStore(n.ocrLib, { spoolDir: path.join(activeDataDir, "ocr-spool") }); } });
      if (result.ok && encryptedCopy) {
        result.files += encryptedCopy.files;
        result.bytes += encryptedCopy.bytes;
      }
      return result;
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  // 012-A (issue #113): thư mục sao lưu JSON — khóa cài đặt MỚI `jsonDir` (chỉ thêm; cấu hình cũ vẫn đọc được). dùng lại validate/copy kiểm SHA-256 của main/storage-paths.js.
  const jsonDirOf = () => { const s0 = storage.readSettings() || {}; return s0.jsonDir ? String(s0.jsonDir) : path.join(activeDataDir, "json_backups"); };
  // v2.1.5: thư mục sao lưu SQLite chọn được — khóa cài đặt MỚI `sqliteDir` (chỉ thêm). Các bản chụp vẫn ghi trong thư mục dữ liệu (backups) TRƯỚC, rồi chép có kiểm SHA-256 sang thư mục này (xem main/sqlite-storage.js snapshotNow).
  const sqliteDirOf = () => { const s0 = storage.readSettings() || {}; return s0.sqliteDir ? String(s0.sqliteDir) : storage.info().backupDir; };
  const SNAP_NAME = /^(data-snapshot\.sqlite|snap_\d{8}-\d{6}-\d{3}_[a-z0-9-]+\.sqlite)$/i;
  ipcMain.handle("sqlite-drill", guarded("backup.restore", async () => { try { return storage.restoreDrill ? storage.restoreDrill() : { ok: true, good: false, text: "Chế độ lưu này không có bản chụp SQLite." }; } catch (err) { return { ok: false, error: String(err && err.message || err) }; } })); // v2.1.8: diễn tập khôi phục, không ghi gì
  ipcMain.handle("sqlite-external", guarded("backup.restore", async () => { try { return storage.externalStatus ? storage.externalStatus() : { ok: true, configured: false }; } catch (err) { return { ok: false, error: String(err && err.message || err) }; } })); // v2.1.7: bản ngoài máy gần nhất (đọc từ thư mục thật, có thời hạn chờ)
  ipcMain.handle("sqlite-get", guarded("backup.restore", async () => { const d = sqliteDirOf(); return { ok: true, dir: d, custom: !!(storage.readSettings() || {}).sqliteDir, info: SP.info(d) }; }));
  ipcMain.handle("sqlite-set-dir", guardedW("backup.restore", async (e, dir) => {
    try {
      const fs2 = require("fs"), target = String(dir || ""), old = sqliteDirOf(), local = storage.info().backupDir;
      const conflict = target && isNestedOrSame(target, local) ? "không được đặt trong hoặc chứa thư mục dữ liệu / sao lưu tự động của app" : checkDirConflict(target, "sqlite");
      if (conflict) return { ok: false, error: conflict };
      try { fs2.mkdirSync(target, { recursive: true }); const t = path.join(target, ".hak-write-test-" + process.pid); fs2.writeFileSync(t, "ok"); fs2.unlinkSync(t); } catch (err) { return { ok: false, error: "không ghi được vào thư mục: " + (err.message || err) }; }
      const r = SP.copyVerified(local, target, (rel) => SNAP_NAME.test(rel), { previouslyUsed: false });
      if (!r.ok) return { ok: false, error: "Chép các bản chụp SQLite hiện có không thành công — giữ nguyên cấu hình cũ: " + r.problems.slice(0, 5).join("; ") };
      storage.writeSettings(Object.assign({}, storage.readSettings() || {}, { sqliteDir: target }));
      return { ok: true, from: old, to: target, files: r.files, note: "Các bản chụp SQLite vẫn được ghi trong thư mục dữ liệu và chép thêm sang thư mục này sau mỗi lần sao lưu (có kiểm SHA-256). Bản cũ trong " + local + " không bị xóa." };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  ipcMain.handle("sqlite-clear-dir", guardedW("backup.restore", async () => { const s0 = Object.assign({}, storage.readSettings() || {}); delete s0.sqliteDir; storage.writeSettings(s0); return { ok: true }; }));
  const JSON_NAME = /^LuongHAK_JSON_\d{8}_\d{6}(-\d+)?\.json$/;
  ipcMain.handle("json-get", guarded("backup.restore", async () => { const d = jsonDirOf(); return { ok: true, dir: d, custom: !!(storage.readSettings() || {}).jsonDir, info: SP.info(d) }; }));
  ipcMain.handle("json-list", guarded("backup.restore", async () => {
    const fs2 = require("fs"), d = jsonDirOf(); let names = []; try { names = fs2.existsSync(d) ? fs2.readdirSync(d).filter((n) => JSON_NAME.test(n)) : []; } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
    return { ok: true, dir: d, items: names.map((n) => { const st2 = fs2.statSync(path.join(d, n)); return { name: n, size: st2.size, mtime: st2.mtimeMs }; }).sort((a, b) => b.mtime - a.mtime) };
  }));
  ipcMain.handle("json-set-dir", guardedW("backup.restore", async (e, dir) => {
    try {
      const fs2 = require("fs"), target = String(dir || ""), old = jsonDirOf();
      const conflict = checkDirConflict(target, "json");
      if (conflict) return { ok: false, error: conflict };
      if (isNestedOrSame(old, target)) return { ok: false, error: SP.inside(old, target) && SP.inside(target, old) ? "Thư mục mới trùng thư mục hiện tại" : "Thư mục mới nằm trong / chứa thư mục JSON hiện tại — chép sẽ tự lồng vào chính nó" };
      try { fs2.mkdirSync(target, { recursive: true }); const t = path.join(target, ".hak-write-test-" + process.pid); fs2.writeFileSync(t, "ok"); fs2.unlinkSync(t); } catch (err) { return { ok: false, error: "không ghi được vào thư mục: " + (err.message || err) }; }
      const r = SP.copyVerified(old, target, (rel) => JSON_NAME.test(rel), { previouslyUsed: false });
      if (!r.ok) return { ok: false, error: "Chép các bản JSON cũ không thành công — giữ nguyên thư mục cũ: " + r.problems.slice(0, 5).join("; ") };
      storage.writeSettings(Object.assign({}, storage.readSettings() || {}, { jsonDir: target }));
      return { ok: true, from: old, to: target, files: r.files, note: "Các bản JSON cũ vẫn còn nguyên ở " + old + " (app không tự xóa)." };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  ipcMain.handle("json-backup", guardedW("backup.restore", async () => {
    try {
      const fs2 = require("fs"), crypto2 = require("crypto"), ld = storage.load(); if (!ld.ok || !ld.text) return { ok: false, error: ld.error || "Chưa có dữ liệu để sao lưu" };
      JSON.parse(ld.text); // không ghi bản hỏng
      const d = jsonDirOf(); fs2.mkdirSync(d, { recursive: true });
      const n0 = new Date(), p2 = (x) => String(x).padStart(2, "0"), stamp = n0.getFullYear() + p2(n0.getMonth() + 1) + p2(n0.getDate()) + "_" + p2(n0.getHours()) + p2(n0.getMinutes()) + p2(n0.getSeconds());
      let name = "LuongHAK_JSON_" + stamp + ".json", i = 2; while (fs2.existsSync(path.join(d, name))) name = "LuongHAK_JSON_" + stamp + "-" + (i++) + ".json";
      const file = path.join(d, name), tmp = file + ".tmp" + process.pid; require("./main/restore").writeTextDurable(tmp, ld.text); // ghi + fsync TRƯỚC rename: mất điện không để lại tệp rỗng mang tên hợp lệ
      const sha = crypto2.createHash("sha256").update(fs2.readFileSync(tmp)).digest("hex"), want = crypto2.createHash("sha256").update(Buffer.from(ld.text, "utf8")).digest("hex");
      if (sha !== want) { try { fs2.unlinkSync(tmp); } catch (err) { /* tệp tạm */ } return { ok: false, error: "Ghi file JSON không khớp SHA-256 — đã hủy, không để lại file" }; }
      fs2.renameSync(tmp, file); try { if (storage.noteExternal && outsideDataDir(d, app.getPath("userData"))) storage.noteExternal(); } catch (err) { /* chỉ ghi nhận mốc sao lưu */ } // T-11: thư mục mặc định (trong userData) KHÔNG phải "ngoài máy"
      return { ok: true, name, dir: d, size: Buffer.byteLength(ld.text, "utf8"), sha256: sha };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  // V9: Full Backup chạy trong worker_thread (không treo giao diện), có tiến độ + nút Hủy; trong lúc chạy các lệnh GHI chứng từ/thư viện OCR bị khóa → gói nhất quán
// HAK_EXPORT_START:checkStrongBackupPassword
function checkStrongBackupPassword(pwd) {
  const s = String(pwd == null ? "" : pwd);
  if (s.length < 12) return "Mật khẩu sao lưu phải có ít nhất 12 ký tự";
  if ([/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(s)).length < 2) {
    return "Mật khẩu cần kết hợp ít nhất 2 nhóm: chữ thường, chữ hoa, số, ký tự đặc biệt";
  }
  if (/(.)\1{4,}/.test(s)) return "Mật khẩu không được chứa chuỗi ký tự lặp lại liên tiếp (ví dụ: aaaaaa)";
  const low = s.toLowerCase();
  const weakWords = [
    "password", "123456", "12345678", "123456789", "1234567890",
    "qwerty", "qwertyuiop", "matkhau", "admin", "administrator",
    "luonghak", "tinhluong", "saoluu", "backup", "welcome",
    "letmein", "iloveyou", "passw0rd", "abc123", "111111", "000000"
  ];
  if (weakWords.some((w) => low.includes(w))) {
    return "Mật khẩu quá yếu hoặc nằm trong danh sách từ phổ biến dễ đoán";
  }
  let inc = 1, dec = 1;
  for (let i = 1; i < low.length; i++) {
    const a = low.charCodeAt(i - 1), b = low.charCodeAt(i);
    const sameClass = (a >= 48 && a <= 57 && b >= 48 && b <= 57) || (a >= 97 && a <= 122 && b >= 97 && b <= 122);
    inc = sameClass && b - a === 1 ? inc + 1 : 1;
    dec = sameClass && a - b === 1 ? dec + 1 : 1;
    if (inc >= 6 || dec >= 6) return "Mật khẩu không được chứa chuỗi ký tự hoặc chữ số liên tiếp (ví dụ: 123456, abcdef)";
  }
  return "";
}
// HAK_EXPORT_END:checkStrongBackupPassword

  ipcMain.handle("fb-create", guardedW("backup.restore", async (e, info) => {
    if (fbJob) return { ok: false, error: "Đang có một lần Full Backup khác chạy — chờ nó kết thúc hoặc bấm Hủy" };
    const bcrypt = require("./main/backup-crypt"), pwd = info && info.password ? String(info.password) : "";
    if (pwd) { const bad = checkStrongBackupPassword(pwd) || bcrypt.checkPassword(pwd); if (bad) return { ok: false, error: bad }; }
    let dropSnap = () => {};
    try {
      const ld = storage.load(); if (!ld.ok || !ld.text) return { ok: false, error: ld.error || "Chưa có file dữ liệu để sao lưu" };
      const sp = spCur(), sender = e.sender;
      // 002b: bản chụp SQLite cùng nhịp đồng bộ với dataText (cùng revision) — lỗi chỉ thành cảnh báo, gói vẫn tạo bằng data.json
      let sqliteSnapshot = null, sqliteSnapshotError = "", snapTmp = "";
      if (storage.snapshotForPackage) { try { snapTmp = path.join(app.getPath("userData"), "fb-snapshot-" + Date.now() + ".sqlite"); const sn = storage.snapshotForPackage(snapTmp); if (sn.ok) sqliteSnapshot = { file: snapTmp, rev: sn.rev, records: sn.records, schema: sn.schema }; else sqliteSnapshotError = sn.error || "không rõ lý do"; } catch (err) { sqliteSnapshotError = String(err && err.message || err); } }
      dropSnap = () => { if (snapTmp) for (const x of ["", "-wal", "-shm"]) { try { require("fs").rmSync(snapTmp + x, { force: true }); } catch (err) { /* bỏ qua */ } } };
      fbJob = require("./main/fullbackup-worker").run({ dataText: ld.text, sqliteSnapshot, sqliteSnapshotError, yearArchiveDir:years.root, docsDir: sp.docs, ocrDir: sp.ocrLib, spoolDir: path.join(app.getPath("userData"), "ocr-spool"), destDir: fbDir(), appVersion: app.getVersion(), user: guard.userOf(e), allowPartial: !!(info && info.allowPartial === true), productId: "com.hakgroup.luongoffline", companyId: (activeCompany && activeCompany.companyId) || "", databaseId: (activeCompany && activeCompany.databaseId) || "",
        restoreConfig: { note: "đường dẫn thư mục là của máy gốc; khi khôi phục sang máy khác dùng thư mục mặc định hoặc chọn lại", customPaths: Object.keys(storage.readSettings()).filter((k) => /Dir$/.test(k)) } },
      (m) => { try { if (!sender.isDestroyed()) sender.send("fb-progress", m); } catch (x) { /* cửa sổ đã đóng */ } });
      const r = await fbJob.promise; fbJob = null; dropSnap();
      if (isMidSessionLicenseBlocked()) {
        if (r && r.file) { for (const f of [r.file, r.file + ".sha256"]) { try { require("fs").rmSync(f, { force: true }); } catch (x) { /* đã xóa */ } } }
        return { ok: false, status: "CANCELLED", licenseBlocked: true, error: "Giấy phép đã hết hạn trong lúc sao lưu." };
      }
      if (!r.file) return r; // FAILED / CANCELLED: không có gói
      if (pwd) { // V10.1: bọc mã hóa AES-256-GCM; chỉ xóa bản rõ SAU KHI bản mã hóa giải mã thử khớp SHA-256 bản rõ
        const fsx = require("fs"), fsp0 = fsx.promises, plain = r.file, encF = plain + ".hakenc", chk = encF + ".verify";
        try {
          const en = await bcrypt.encryptFile(plain, encF, pwd, { onProgress: (p) => { try { if (!sender.isDestroyed()) sender.send("fb-progress", "Mã hóa gói sao lưu… " + Math.round(p * 100) + "%"); } catch (x) { /* cửa sổ đã đóng */ } } });
          if (isMidSessionLicenseBlocked()) throw Object.assign(new Error("Giấy phép đã hết hạn trong lúc sao lưu."), { licenseBlocked: true });
          if (!en.ok) throw new Error(en.error);
          const de = await bcrypt.decryptFile(encF, chk, pwd);
          if (isMidSessionLicenseBlocked()) throw Object.assign(new Error("Giấy phép đã hết hạn trong lúc sao lưu."), { licenseBlocked: true });
          if (!de.ok) throw new Error("Giải mã thử thất bại: " + de.error);
          const h = (f) => require("crypto").createHash("sha256").update(fsx.readFileSync(f)).digest("hex");
          const same = h(chk) === r.sha256; try { await fsp0.unlink(chk); } catch (x) { /* đã xóa */ }
          if (!same) throw new Error("Bản giải mã thử không khớp SHA-256 bản gốc");
          await fsp0.writeFile(encF + ".sha256", en.sha256 + "  " + path.basename(encF) + "\n");
          await fsp0.unlink(plain); try { await fsp0.unlink(plain + ".sha256"); } catch (x) { /* không có */ }
          r.file = encF; r.name = path.basename(encF); r.size = en.size; r.sha256 = en.sha256; r.encrypted = true;
        } catch (err) {
          try { await fsp0.unlink(encF); } catch (x) { /* chưa tạo */ } try { await fsp0.unlink(chk); } catch (x) { /* chưa tạo */ } try { await fsp0.unlink(encF + ".sha256"); } catch (x) { /* chưa tạo */ }
          try { await fsp0.unlink(plain); } catch (x) { /* dọn bản rõ */ } try { await fsp0.unlink(plain + ".sha256"); } catch (x) { /* dọn bản rõ */ }
          if (err && err.licenseBlocked) { r.ok = false; r.status = "CANCELLED"; r.licenseBlocked = true; r.error = err.message; return r; }
          r.ok = false; r.status = "FAILED"; r.error = "KHÔNG mã hóa được (" + (err.message || err) + ") — đã hủy, không lưu bản rõ";
          return r;
        }
      }
      let mirrored = "";
      try { const md = storage.readSettings().mirrorDir; if (md) mirrored = fullBackup.mirrorFullBackup(r.file, md, { expectedSha256: r.sha256 }); } catch (err) { (r.warnings = r.warnings || []).push("Không chép được sang thư mục sao lưu thứ hai: " + (err.message || err)); }
      return { ok: r.ok, status: r.status, partial: !!r.partial, missing: r.missing, name: r.name, dir: path.dirname(r.file), size: r.size, sha256: r.sha256, docs: r.docs, ocrSamples: r.ocrSamples, warnings: r.warnings, mirrored, encrypted: !!r.encrypted };
    } catch (err) { fbJob = null; dropSnap(); return { ok: false, error: String(err && err.message || err) }; }
  }));
  ipcMain.handle("fb-cancel", guarded("backup.restore", async () => { if (!fbJob) return { ok: false, error: "Không có Full Backup đang chạy" }; fbJob.cancel(); return { ok: true }; }));
  ipcMain.handle("fb-list", guarded("backup.restore", async () => { try { return { ok: true, files: fbList().filter((f) => /^LuongHAK_FullBackup_.*\.zip(\.hakenc)?$/i.test(f.name)).map((f) => Object.assign({}, f, { encrypted: /\.hakenc$/i.test(f.name) })) }; } catch (err) { return { ok: false, error: String(err.message || err) }; } }));
  // Gói mã hóa (.hakenc): giải mã vào thư mục tạm riêng, chạy fn(đường dẫn zip), LUÔN xóa bản giải mã khi xong (kể cả lỗi)
  const withPlain = async (f, password, fn) => {
    const bcrypt = require("./main/backup-crypt");
    if (!bcrypt.isEnc(f)) return fn(f);
    if (!password) return { ok: false, needPassword: true, error: "Gói được mã hóa — nhập mật khẩu", problems: ["Gói được mã hóa — nhập mật khẩu"], phases: [] };
    const fsx = require("fs"), base = path.join(app.getPath("userData"), "restore-tmp"); fsx.mkdirSync(base, { recursive: true });
    const d = fsx.mkdtempSync(path.join(base, "d-"));
    try {
      const out = path.join(d, "plain.zip"), de = await bcrypt.decryptFile(f, out, String(password));
      if (!de.ok) { const m = de.code === "AUTH" ? "Sai mật khẩu hoặc gói đã bị sửa" : de.error; return { ok: false, wrongPassword: de.code === "AUTH", error: m, problems: [m], phases: [] }; }
      return await fn(out);
    } finally { try { fsx.rmSync(d, { recursive: true, force: true }); } catch (x) { /* dọn lần sau */ } }
  };
  ipcMain.handle("fb-inspect", guarded("backup.restore", async (e, name, password) => {
    try {
      let f = "";
      if (name) { f = fbResolve(String(name)); if (!/\.zip(\.hakenc)?$/i.test(f)) return { ok: false, problems: ["Không tìm thấy gói trong thư mục xuất"] }; }
      else if (process.env.HAK_FB_PICK) f = process.env.HAK_FB_PICK;
      else { const r = dialog.showOpenDialogSync(BrowserWindow.fromWebContents(e.sender), { title: "Chọn gói Full Backup (.zip / .hakenc)", filters: [{ name: "Gói sao lưu", extensions: ["zip", "hakenc"] }], properties: ["openFile"] }); if (!r || !r[0]) return { ok: false, cancelled: true }; f = r[0]; }
      return await withPlain(f, password, async (pf) => { const rep = fullBackup.inspect(pf, vault, { expectedProductId: "com.hakgroup.luongoffline", expectedMst: (activeCompany && activeCompany.normalizedMst) || "" });
      return { ok: rep.ok, problems: rep.problems, label: path.basename(f), manifest: rep.manifest && { createdAt: rep.manifest.createdAt, createdBy: rep.manifest.createdBy, appVersion: rep.manifest.appVersion, warnings: rep.manifest.warnings }, docs: rep.docs, ocrSamples: rep.ocrSamples || 0, text: rep.ok ? rep.dataText : null, encrypted: pf !== f }; });
    } catch (err) { return { ok: false, problems: [String(err && err.message || err)] }; }
  }));
  // 012-B1 (issue #113): gói KỲ LƯƠNG — tạo (ghi vào thư mục Full Backup, tên LuongHAK_Ky_YYYY-MM_<ngày-giờ>.zip|.hakenc) và kiểm gói (chỉ đọc; trả payload cho lõi period.plan ở giao diện 012-B2)
  ipcMain.handle("ky-create", guardedW("backup.restore", async (e, info) => {
    try {
      info = info || {}; const ld = storage.load(); if (!ld.ok || !ld.text) return { ok: false, error: ld.error || "Chưa có dữ liệu để sao lưu" };
      let data; try { data = JSON.parse(ld.text); } catch (err) { return { ok: false, error: "Dữ liệu hiện tại không đọc được — không tạo gói" }; }
      const kyPwd = info.password ? String(info.password) : "";
      if (kyPwd) { const bad = checkStrongBackupPassword(kyPwd); if (bad) return { ok: false, error: bad }; }
      return await fullBackup.createPeriodPackage({ dir: spCur().backup, ky: String(info.ky || ""), data, appVersion: app.getVersion(), user: String(info.user || ""), password: kyPwd });
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  let lastKyPick = "";
  ipcMain.handle("ky-inspect", guarded("backup.restore", async (e, name, password) => {
    try {
      let f = "";
      if (name === ":last") { f = lastKyPick; if (!f) return { ok: false, error: "Chưa chọn gói kỳ lương" }; } // 012-B2: nhập mật khẩu xong không phải chọn lại file
      else if (name) { const cand = path.join(spCur().backup, path.basename(String(name))); f = /^LuongHAK_Ky_\d{4}-\d{2}_.*\.(zip|hakenc)$/i.test(path.basename(cand)) && require("fs").existsSync(cand) ? cand : ""; if (!f) return { ok: false, error: "Không tìm thấy gói kỳ lương trong thư mục sao lưu" }; }
      else if (process.env.HAK_KY_PICK) f = process.env.HAK_KY_PICK;
      else { const r = dialog.showOpenDialogSync(BrowserWindow.fromWebContents(e.sender), { title: "Chọn gói kỳ lương (.zip / .hakenc)", filters: [{ name: "Gói kỳ lương", extensions: ["zip", "hakenc"] }], properties: ["openFile"] }); if (!r || !r[0]) return { ok: false, cancelled: true }; f = r[0]; }
      lastKyPick = f;
      const rep = await fullBackup.inspectPeriodPackage(f, password ? String(password) : "");
      return rep.ok ? { ok: true, label: path.basename(f), manifest: rep.manifest, payload: rep.payload, encrypted: rep.encrypted } : { ok: false, error: rep.error, needPassword: !!rep.needPassword, wrongPassword: !!rep.wrongPassword };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  }));
  // Khôi phục Full Backup theo giao dịch (V8): stage (PRECHECK→STAGING→VERIFY) → commit tài sản → [giao diện thay dữ liệu] → postcheck → finish | rollback
  ipcMain.handle("rs-stage", guarded("backup.restore", async (e, opt) => {
    try {
      opt = opt || {}; let f = "";
      if (opt.name) { f = fbResolve(String(opt.name)); if (!/\.zip(\.hakenc)?$/i.test(f)) return { ok: false, error: "Không tìm thấy gói trong thư mục xuất" }; }
      else if (process.env.HAK_FB_PICK) f = process.env.HAK_FB_PICK;
      else { const r = dialog.showOpenDialogSync(BrowserWindow.fromWebContents(e.sender), { title: "Chọn gói Full Backup (.zip / .hakenc)", filters: [{ name: "Gói sao lưu", extensions: ["zip", "hakenc"] }], properties: ["openFile"] }); if (!r || !r[0]) return { ok: false, cancelled: true }; f = r[0]; }
      return await withPlain(f, opt.password, async (pf) => { const r = restorer.stage(pf, { acceptPartial: opt.acceptPartial === true }); r.label = path.basename(f); return r; });
    } catch (err) { return { ok: false, error: String(err && err.message || err), phases: [] }; }
  }));
  ipcMain.handle("rs-commit", guardedW("backup.restore", async (e, rid) => { try { return restorer.commitAssets(String(rid || "")); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } }));
  ipcMain.handle("rs-postcheck", guarded("backup.restore", async (e, rid) => { try { return restorer.postcheck(String(rid || "")); } catch (err) { return { ok: false, checks: [{ name: "postcheck", ok: false, detail: String(err && err.message || err) }] }; } }));
  ipcMain.handle("rs-rollback", guarded("backup.restore", async (e, rid) => { try { return restorer.rollback(String(rid || "")); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } }));
  ipcMain.handle("rs-finish", guarded("backup.restore", async (e, rid) => { try { return restorer.finish(String(rid || "")); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } }));
  ipcMain.handle("rs-discard", guarded("backup.restore", async (e, rid) => { try { return restorer.discard(String(rid || "")); } catch (err) { return { ok: false, error: String(err && err.message || err) }; } }));
  ipcMain.on("open-data-folder", (e) => { if (!guard.userOf(e) || syncGuard(e)) { e.returnValue = false; return; } shell.openPath(path.dirname(storage.dataFile)); e.returnValue = true; });
  // File xuất (2.0-α16): giao diện chỉ gửi TÊN file — đường dẫn ghép trong thư mục xuất (main/exports.js)
  // OCR bảng chấm công (α20): giao diện gửi ẢNH Ô đã cắt (xám, nhỏ) — không gửi đường dẫn file; chạy offline
  ipcMain.handle("ocr-batch", guarded("input.edit", async (e, items) => {
    if (!Array.isArray(items) || items.length > 5000) throw new Error("Lô OCR không hợp lệ");
    if (ocrJobs.has(e.sender.id)) throw new Error("OCR đang chạy");
    const job = { cancelled: false }, safe = sanitizeOcrItems(items), out = [];
    ocrJobs.set(e.sender.id, job);
    try {
      // Các ô chạy song song trên bể luồng phụ; kết quả giữ ĐÚNG thứ tự gửi vào. Hủy: ngừng giao ô mới, ô đang đọc dở xong rồi báo OCR_CANCELLED.
      const gone = () => job.cancelled || e.sender.isDestroyed();
      const res = await ocrSvc().batch(safe, { shouldCancel: gone, onProgress: (done, total) => { if (!e.sender.isDestroyed()) e.sender.send("ocr-progress", { done, total }); } });
      // Các ô xong gần cùng lúc (chạy song song) → sự kiện tiến độ cuối và phản hồi được gửi liền nhau; thứ tự giữa hai kênh IPC không được đảm bảo nên sự kiện cuối có thể tới giao diện SAU phản hồi và bị mất. Chờ một nhịp ngắn (25 ms, rất nhỏ so với thời gian OCR) cho các sự kiện tiến độ tới nơi.
      await new Promise((resolve) => setTimeout(resolve, 25));
      if (gone() || isMidSessionLicenseBlocked()) throw new Error("OCR_CANCELLED"); // hết hạn giữa lúc chạy: không trả kết quả muộn
      out.push(...res);
      return out; // không trả lô dở dang khi hủy
    } finally { ocrJobs.delete(e.sender.id); }
  }));
  ipcMain.handle("ocr-cancel", guarded("input.edit", async (e) => { const j = ocrJobs.get(e.sender.id); if (j) j.cancelled = true; return { ok: true }; }));
  ipcMain.handle("ocr-options", guarded("input.edit", async (_e, enabled) => {
    if (typeof enabled === "boolean" && !ocrJobs.size) return ocrControl.setEnabled(enabled);
    return ocrControl.info();
  }));
  ipcMain.handle("ocr-selftest", guarded("input.edit", async () => { try { const r = await ocrSvc().selfTest(); r.umi = await ocrControl.probe(); return r; } catch (err) { return { ok: false, error: String(err.message || err) }; } }));
  // Lịch sao lưu (α17) — cấu hình của máy này (settings.json)
  ipcMain.on("backup-schedule-get", (e) => {
    if (expiredRecovery || isMidSessionLicenseBlocked()) { e.returnValue = { ok: false, error: "Giấy phép đã hết hạn: không xem lịch sao lưu." }; return; }
    try {
      const s = storage.getSchedule();
      if (!guard.userOf(e)) { // chưa đăng nhập: chỉ trả cấu hình công khai, không lộ dấu vết/đường dẫn nội bộ
        e.returnValue = { ok: true, loginRequired: true, everyHours: s.everyHours, onClose: s.onClose, keepDaily: s.keepDaily };
        return;
      }
      e.returnValue = Object.assign({ ok: true }, s);
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  ipcMain.on("backup-schedule-set", (e, o) => { const d = syncGuard(e, "backup.restore") || syncWriteBusy(); if (d) { e.returnValue = { ok: false, error: d }; return; } try { e.returnValue = storage.setSchedule(o && typeof o === "object" ? { everyHours: o.everyHours, onClose: o.onClose, keepDaily: o.keepDaily } : {}); } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; } });
  ipcMain.on("files-info", (e) => {
    if (!guard.userOf(e)) { e.returnValue = { ok: false, error: "Chưa đăng nhập", files: [] }; return; } // màn đăng nhập/khởi động không được lộ danh sách file
    const denied = syncGuard(e);
    if (denied) { e.returnValue = { ok: false, error: denied, files: [] }; return; }
    try { e.returnValue = { ok: true, dir: exportsDir.dir(), openAfterDownload: exportsDir.openAfter(), files: exportsDir.list(100), lastShell }; } catch (err) { e.returnValue = { ok: false, error: String(err.message || err), files: [] }; }
  });
  ipcMain.on("files-open", (e, name) => { if (!guard.userOf(e) || syncGuard(e)) { e.returnValue = false; return; } const f = exportsDir.resolve(name); if (f) shellDo("open", f); e.returnValue = !!f; });
  ipcMain.on("files-show", (e, name) => { if (!guard.userOf(e) || syncGuard(e)) { e.returnValue = false; return; } const f = exportsDir.resolve(name); if (f) shellDo("show", f); e.returnValue = !!f; });
  ipcMain.on("files-open-dir", (e) => { if (!guard.userOf(e) || syncGuard(e)) { e.returnValue = false; return; } try { const d = exportsDir.dir(); require("fs").mkdirSync(d, { recursive: true }); shellDo("open", d); e.returnValue = true; } catch (err) { e.returnValue = false; } });
  ipcMain.on("files-choose-dir", (e) => {
    const d = syncGuard(e); if (d || !guard.userOf(e)) { e.returnValue = { ok: false, error: d || "Chưa đăng nhập" }; return; }
    try {
      const w = BrowserWindow.fromWebContents(e.sender);
      const r = dialog.showOpenDialogSync(w, { title: "Chọn thư mục lưu file Excel / báo cáo", defaultPath: exportsDir.dir(), properties: ["openDirectory", "createDirectory"] });
      e.returnValue = r && r[0] ? exportsDir.setDir(r[0]) : { ok: false, cancelled: true };
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  ipcMain.on("files-reset-dir", (e) => { const d = syncGuard(e); if (d || !guard.userOf(e)) { e.returnValue = { ok: false, error: d || "Chưa đăng nhập" }; return; } try { e.returnValue = exportsDir.setDir(null); } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; } });
  ipcMain.on("files-open-after", (e, on) => { const d = syncGuard(e); if (d || !guard.userOf(e)) { e.returnValue = { ok: false, error: d || "Chưa đăng nhập" }; return; } try { e.returnValue = exportsDir.setOpenAfter(on); } catch (err) { e.returnValue = { ok: false }; } });
  // Thư mục sao lưu thứ hai: người dùng CHỌN bằng hộp thoại của Windows ở tiến trình chính (giao diện không gửi đường dẫn tùy ý)
  ipcMain.on("backup-mirror-choose", (e) => {
    const d = syncGuard(e, "backup.restore") || syncWriteBusy(); if (d) { e.returnValue = { ok: false, error: d }; return; }
    try {
      const w = BrowserWindow.fromWebContents(e.sender);
      const r = dialog.showOpenDialogSync(w, { title: "Chọn thư mục sao lưu thứ hai (USB / ổ mạng / thư mục Google Drive)", properties: ["openDirectory", "createDirectory"] });
      if (!r || !r[0]) { e.returnValue = { ok: false, cancelled: true }; return; }
      const conflict = checkDirConflict(r[0], "mirror");
      if (conflict) { e.returnValue = { ok: false, error: conflict }; return; }
      e.returnValue = storage.setMirror(r[0]);
    } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; }
  });
  ipcMain.on("backup-mirror-clear", (e) => { const d = syncGuard(e, "backup.restore") || syncWriteBusy(); if (d) { e.returnValue = { ok: false, error: d }; return; } try { e.returnValue = storage.setMirror(null); } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; } });
  ipcMain.on("backup-mirror-sync", (e) => { const d = syncGuard(e, "backup.restore") || syncWriteBusy(); if (d) { e.returnValue = { ok: false, error: d }; return; } try { e.returnValue = storage.syncMirror(); } catch (err) { e.returnValue = { ok: false, error: String(err.message || err) }; } });
  // backup-status: màn khởi động / cảnh báo sao lưu có thể đọc trước khi đăng nhập
  ipcMain.on("backup-status", (e) => { try { e.returnValue = storage.backupStatus(); } catch (err) { e.returnValue = null; } });
  ipcMain.on("backup-note-external", (e) => { if (syncGuard(e, "backup.restore") || syncWriteBusy()) { e.returnValue = false; return; } try { storage.noteExternal(); e.returnValue = true; } catch (err) { e.returnValue = false; } });
  // Băm mật khẩu ở tiến trình chính (scrypt mặc định + tương thích ngược PBKDF2-SHA256) — giao diện không tự xử lý thuật toán; so sánh chống đo thời gian
  const crypto = require("crypto");
  ipcMain.on("auth-salt", (e) => { e.returnValue = crypto.randomBytes(16).toString("hex"); });
  ipcMain.on("auth-hash", (e, pw, salt, iter) => { try { e.returnValue = passwordKdf.hashPassword(pw, salt, { iter }); } catch (err) { e.returnValue = null; } });
  ipcMain.on("auth-verify", (e, pw, salt, iter, hash) => {
    e.returnValue = passwordKdf.verifyPassword(pw, hash, salt, iter);
  });
  // Người thực hiện mặc định cho nhật ký thao tác: tài khoản Windows + tên máy (chưa có đăng nhập riêng — Phase phân quyền)
  ipcMain.on("app-user", (e) => { let u = ""; try { u = os.userInfo().username; } catch (err) { u = process.env.USERNAME || process.env.USER || ""; } e.returnValue = { user: u, host: os.hostname() }; });
  // Đa công ty & Install Admin (V3.3 §05, §06, §08, §12, LU-D01)
  registerCompanyIpc({ wl });
}

const installAdminSessions = new Map();
const INSTALL_ADMIN_TTL_MS = 15 * 60 * 1000;
/** Chỉ đọc: trả phiên Install Admin còn hạn (hoặc null), KHÔNG kéo dài expiresAt. */
function peekInstallAdminSession(e) {
  const id = e && e.sender ? e.sender.id : 0;
  const s = installAdminSessions.get(id);
  if (!s) return null;
  if (Date.now() > s.expiresAt) { installAdminSessions.delete(id); return null; }
  return s;
}
function getInstallAdminSession(e) {
  const id = e && e.sender ? e.sender.id : 0;
  const s = installAdminSessions.get(id);
  if (!s) return null;
  if (Date.now() > s.expiresAt) { installAdminSessions.delete(id); return null; }
  s.expiresAt = Date.now() + INSTALL_ADMIN_TTL_MS;
  return s;
}
function requireInstallAdmin(e) {
  const st = companyRegistry.installAdminStatus();
  if (st.corrupt) return st.error;
  if (!st.configured) return "Chưa thiết lập Quản trị bản cài (Install Admin)";
  const s = getInstallAdminSession(e);
  if (!s) return "Cần xác thực Quản trị bản cài (Install Admin) để thực hiện thao tác này";
  return "";
}
function peekAccessModeForDir(profileDir) { return require("./v33/peek-access-mode").peekAccessModeForDir(profileDir, accessMode); }
function registerCompanyIpc(opts) {
  const wlFn = (opts && opts.wl) || ((fn) => fn);
  // MỌI kênh company-* và app-quit chỉ nhận từ đúng khung chính index.html (guard.trusted), cả ở chế độ Launcher (khi registerIpc() không chạy nên ipcMain chưa được bọc).
  const ipcOn = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (!guard.trusted(e)) { e.returnValue = null; return; } return fn(e, ...a); });
  const ipcHandle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => (guard.trusted(e) ? fn(e, ...a) : { ok: false, error: "Nguồn lệnh không hợp lệ" }));
  const fs2 = require("fs");
  const P = require("./main/license/protocol");

  ipcOn("company-list", (e) => { try { e.returnValue = companyRegistry.listCompanies({ includeTombstoned: true }); } catch (err) { e.returnValue = []; } });
  ipcOn("company-current", (e) => { e.returnValue = activeCompany; });
  ipcOn("company-install-admin-status", (e) => { e.returnValue = companyRegistry.installAdminStatus(); });
  ipcOn("company-install-admin-session", (e) => {
    const s = peekInstallAdminSession(e); // chỉ đọc: KHÔNG gia hạn hiệu lực (chỉ thao tác quản trị thật mới gia hạn, trong requireInstallAdmin)
    e.returnValue = s ? { active: true, username: s.username } : { active: false };
  });
  ipcOn("company-verify-install-admin", (e, u, p) => { e.returnValue = companyRegistry.verifyInstallAdmin(u, p); });

  ipcHandle("company-install-admin-setup", async (e, u, p) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    const r = companyRegistry.setupInstallAdmin(u, p);
    if (r && r.ok) {
      installAdminSessions.set(e.sender.id, { username: r.username, expiresAt: Date.now() + INSTALL_ADMIN_TTL_MS });
    }
    return r;
  });
  ipcHandle("company-install-admin-login", async (e, u, p) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    const r = companyRegistry.verifyInstallAdmin(u, p);
    if (r && r.ok) {
      installAdminSessions.set(e.sender.id, { username: r.username, expiresAt: Date.now() + INSTALL_ADMIN_TTL_MS });
    }
    return r;
  });
  ipcHandle("company-install-admin-logout", async (e) => {
    if (e && e.sender) installAdminSessions.delete(e.sender.id);
    return { ok: true };
  });
  ipcHandle("company-setup-install-admin", async (e, u, p) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    return companyRegistry.setupInstallAdmin(u, p);
  });

  ipcHandle("company-launcher-list", async (e) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    try {
      const list = companyRegistry.listCompanies({ includeTombstoned: true });
      if (!list.length && !fs2.existsSync(path.join(app.getPath("userData"), "companies.json")) && (fs2.existsSync(path.join(app.getPath("userData"), "data.sqlite")) || fs2.existsSync(path.join(app.getPath("userData"), "data.json")))) {
        list.push({ id: "default-legacy", name: "Công ty mặc định", mst: "", normalizedMst: "", status: "active", isLegacyRoot: true, profileDir: app.getPath("userData") });
      }
      const activeId = companyRegistry.getActiveCompanyId();
      const enriched = list.map((co) => {
        const lic = licenseRuntime ? licenseRuntime.inspectCompanyLicense(co.profileDir, !!co.isLegacyRoot) : { ok: false, reason: "unknown" };
        const dataStatus = companyData.inspect(co);
        const dirMissing = !dataStatus.ok;
        const mode = dirMissing ? "unknown" : peekAccessModeForDir(dataStatus.dir);
        return {
          id: co.id,
          name: co.name,
          mst: co.mst,
          normalizedMst: co.normalizedMst,
          status: co.status,
          tombstoneReason: co.tombstoneReason || "",
          createdAt: co.createdAt || null,
          lastOpenedAt: co.lastOpenedAt || null,
          isLegacyRoot: !!co.isLegacyRoot,
          isLastActive: co.id === activeId,
          accessMode: mode,
          dirMissing,
          externalData: !!co.externalData,
          previousLocation: !co.externalData && !!co.dataDir && co.dataDir !== co.profileDir,
          license: lic
        };
      });
      return { ok: true, activeCompanyId: activeId, companies: enriched, installAdmin: companyRegistry.installAdminStatus() };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });

  // Mở công ty từ Launcher — KHÔNG yêu cầu Install Admin
  ipcHandle("company-open", wlFn(async (_e, targetId) => {
    let r = companyRegistry.switchCompany(targetId);
    if ((!r || !r.ok) && targetId === "default-legacy" && !fs2.existsSync(path.join(app.getPath("userData"), "companies.json"))) {
      r = { ok: true, relaunchArgs: [] };
    }
    if (!r || !r.ok) return r;
    if (storage && storage.close) storage.close();
    if (typeof app.releaseSingleInstanceLock === "function") app.releaseSingleInstanceLock();
    app.relaunch({ args: process.argv.slice(1).filter((a) => !a.startsWith("--company-id=") && a !== "--hak-launcher").concat(r.relaunchArgs || []) });
    app.exit(0);
    return r;
  }));

  // Đổi công ty từ bên trong app: ngừng nhận tác vụ, đợi tác vụ nền/OCR kết thúc, flush + backupOnClose, thu hồi session, quay về Launcher (§13)
  let switchingCompany = false;
  ipcHandle("company-switch-to-launcher", async (e) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    if (yearBusy) return { ok: false, error: "Đang xử lý hồ sơ năm — vui lòng chờ hoàn tất." };
    if (fbJob) return { ok: false, error: "Đang sao lưu Full Backup — chờ sao lưu xong rồi thử lại." };
    if (restorer && restorer.busy()) return { ok: false, error: "Đang khôi phục dữ liệu — vui lòng chờ khôi phục kết thúc rồi thử lại." };
    if (switchingCompany) return { ok: false, error: "Đang chuyển công ty — vui lòng chờ." };
    switchingCompany = true;
    try {
      if (ocr && ocr.terminate) await Promise.race([ocr.terminate().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
      if (storage && storage.backupOnClose) storage.backupOnClose();
      if (storage && storage.close) storage.close();
      guard.logout(e);
      if (e && e.sender) installAdminSessions.delete(e.sender.id);
      if (typeof app.releaseSingleInstanceLock === "function") app.releaseSingleInstanceLock();
      app.relaunch({ args: process.argv.slice(1).filter((a) => !a.startsWith("--company-id=") && a !== "--hak-launcher").concat(["--hak-launcher"]) });
      app.exit(0);
      return { ok: true };
    } catch (err) {
      switchingCompany = false;
      return { ok: false, error: String(err && err.message || err) };
    }
  });

  ipcHandle("company-pick-dir", async (e, title) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    if (process.env.HAK_PICK_DIR) return { ok: true, dir: process.env.HAK_PICK_DIR };
    const res = await dialog.showOpenDialog({ title: title || "Chọn thư mục", properties: ["openDirectory", "createDirectory"] });
    return res.canceled || !res.filePaths[0] ? { ok: false, cancelled: true } : { ok: true, dir: res.filePaths[0] };
  });

  ipcHandle("company-create-license-request", async (e, fresh) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    const denied = requireInstallAdmin(e);
    if (denied) return { ok: false, error: denied, needInstallAdmin: true };
    try { return { ok: true, ...licenseRuntime.requestNewCompany({ fresh: fresh !== false }) }; }
    catch (err) { return { ok: false, error: "Không tạo được mã yêu cầu: " + String(err && err.message || err) }; }
  });

  ipcHandle("company-create-by-license", wlFn(async (e, response, fileBase64, opts) => {
    const denied = requireInstallAdmin(e);
    if (denied) return { ok: false, error: denied, needInstallAdmin: true };
    opts = opts || {};
    try {
      if (typeof response !== "string" || response.length > 512) throw new P.LicenseError("Dán mã phản hồi HAKA4 do HAK cấp.");
      if (typeof fileBase64 !== "string" || !fileBase64 || fileBase64.length > 60000) throw new P.LicenseError("Chọn file .haksetup do HAK cấp cho công ty mới.");
      const verified = licenseRuntime.verifyNewCompany(response.replace(/\s+/g, ""), Buffer.from(fileBase64, "base64"));
      let legacyInfo = null;
      if (storage && activeCompany && activeCompany.isLegacySingleCompany) {
        try {
          const ld = storage.load();
          const d0 = ld && ld.ok && ld.text ? JSON.parse(ld.text) : null;
          const c0 = d0 && Array.isArray(d0.congty) && d0.congty[0] ? d0.congty[0] : null;
          if (c0) legacyInfo = { name: c0["Tên công ty"] || "", mst: c0["Mã số thuế"] || "" };
        } catch (err) { /* best effort */ }
      }
      const reg = companyRegistry.registerCompany({
        name: verified.profile["Tên công ty"],
        mst: verified.profile["Mã số thuế"],
        dataDir: opts.dataDir || "",
        backupDir: opts.backupDir || "",
        accessMode: opts.accessMode || "account",
        legacyInfo
      });
      if (!reg || !reg.ok) return reg;
      verified.commitLicense(path.join(reg.company.profileDir, "license"));
      companyRegistry.appendAdminAudit("CREATE_COMPANY", { id: reg.company.id, mst: reg.company.normalizedMst, name: reg.company.name });
      return { ok: true, company: reg.company, expiresAt: verified.expiresAt };
    } catch (err) {
      return { ok: false, error: err instanceof P.LicenseError ? err.message : "Không tạo được công ty từ giấy phép: " + String(err && err.message || err) };
    }
  }));

  ipcHandle("company-renew-request", async (e, companyId, fresh) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    try {
      const co = companyRegistry.listCompanies({ includeTombstoned: true }).find((c) => c.id === companyId);
      if (!co) return { ok: false, error: "Không tìm thấy công ty" };
      return { ok: true, ...licenseRuntime.requestRenewCompany(co.profileDir, !!co.isLegacyRoot, { fresh: fresh !== false }) };
    } catch (err) {
      return { ok: false, error: "Không tạo được mã yêu cầu gia hạn: " + String(err && err.message || err) };
    }
  });

  ipcHandle("company-renew-apply", wlFn(async (e, companyId, response, fileBase64) => {
    try {
      const co = companyRegistry.listCompanies({ includeTombstoned: true }).find((c) => c.id === companyId);
      if (!co) return { ok: false, error: "Không tìm thấy công ty" };
      if (typeof response !== "string" || response.length > 512) throw new P.LicenseError("Dán mã phản hồi HAKA4 do HAK cấp.");
      if (typeof fileBase64 !== "string" || !fileBase64 || fileBase64.length > 60000) throw new P.LicenseError("Chọn file .haksetup gia hạn do HAK cấp.");
      const res = licenseRuntime.renewCompanyLicense(co.profileDir, !!co.isLegacyRoot, co.mst, response.replace(/\s+/g, ""), Buffer.from(fileBase64, "base64"));
      companyRegistry.appendAdminAudit("RENEW_COMPANY_LICENSE", { id: co.id, mst: co.normalizedMst, expiresAt: res.expiresAt });
      return res;
    } catch (err) {
      return { ok: false, error: err instanceof P.LicenseError ? err.message : "Không gia hạn được giấy phép: " + String(err && err.message || err) };
    }
  }));

  ipcHandle("company-attach-existing", wlFn(async (e, existingDir, response, fileBase64) => {
    const denied = requireInstallAdmin(e);
    if (denied) return { ok: false, error: denied, needInstallAdmin: true };
    try {
      if (!existingDir || !fs2.existsSync(existingDir)) return { ok: false, error: "Thư mục dữ liệu không tồn tại" };
      const hasSqlite = fs2.existsSync(path.join(existingDir, "data.sqlite"));
      const hasJson = fs2.existsSync(path.join(existingDir, "data.json"));
      if (!hasSqlite && !hasJson) return { ok: false, error: "Thư mục không chứa data.sqlite hoặc data.json" };
      if (typeof response !== "string" || response.length > 512) throw new P.LicenseError("Dán mã phản hồi HAKA4 do HAK cấp.");
      if (typeof fileBase64 !== "string" || !fileBase64 || fileBase64.length > 60000) throw new P.LicenseError("Chọn file .haksetup do HAK cấp.");
      const verified = licenseRuntime.verifyNewCompany(response.replace(/\s+/g, ""), Buffer.from(fileBase64, "base64"));
      const reg = companyRegistry.registerCompany({
        name: verified.profile["Tên công ty"],
        mst: verified.profile["Mã số thuế"],
        profileDir: existingDir,
        accessMode: peekAccessModeForDir(existingDir)
      });
      if (!reg || !reg.ok) return reg;
      verified.commitLicense(path.join(reg.company.profileDir, "license"));
      companyRegistry.appendAdminAudit("ATTACH_EXISTING_COMPANY", { id: reg.company.id, mst: reg.company.normalizedMst, dir: existingDir });
      return { ok: true, company: reg.company };
    } catch (err) {
      return { ok: false, error: err instanceof P.LicenseError ? err.message : "Không gắn được dữ liệu có sẵn: " + String(err && err.message || err) };
    }
  }));

  ipcHandle("company-switch", wlFn(async (_e, targetId, opts) => {
    const r = companyRegistry.switchCompany(targetId);
    if (r.ok && opts && opts.relaunch) {
      if (storage && storage.close) storage.close();
      if (typeof app.releaseSingleInstanceLock === "function") app.releaseSingleInstanceLock();
      app.relaunch({ args: process.argv.slice(1).filter((a) => !a.startsWith("--company-id=") && a !== "--hak-launcher").concat(r.relaunchArgs) });
      app.exit(0);
    }
    return r;
  }));

  ipcHandle("company-tombstone", wlFn(async (e, id, reason, confirmMst) => {
    const denied = requireInstallAdmin(e);
    if (denied) return { ok: false, error: denied, needInstallAdmin: true };
    const r = companyRegistry.tombstoneCompany(id, reason, { confirmMst });
    if (r && r.ok) companyRegistry.appendAdminAudit("TOMBSTONE_COMPANY", { id, reason });
    return r;
  }));

  ipcHandle("company-reattach", wlFn(async (e, id) => {
    const denied = requireInstallAdmin(e);
    if (denied) return { ok: false, error: denied, needInstallAdmin: true };
    const r = companyRegistry.reattachCompany(id);
    if (r && r.ok) companyRegistry.appendAdminAudit("REATTACH_COMPANY", { id });
    return r;
  }));

  // O04 Recovery (HAKR1/HAKRA1): mặc định tắt trên production (policy.qa !== true); chỉ bật trong QA/dev khi cấu hình hợp lệ
  const o04Recovery = require("./main/license/recovery-o04-company").createForApp({
    app, machine: () => (licenseRuntime ? licenseRuntime.machine() : require("./main/license/machine").fingerprint())
  });
  ipcHandle("o04-status", async (e) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    return { ok: true, enabled: o04Recovery.isEnabled(), ...o04Recovery.limits() };
  });
  ipcHandle("o04-request", async (e, scope, mst) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    try {
      if (scope !== "INSTALL_ADMIN") return { ok: false, error: "Tạo yêu cầu Company Admin trên màn đăng nhập của công ty." };
      const adm = companyRegistry.installAdminStatus();
      const acc = (adm && adm.username) || "install-admin";
      return {
        ok: true,
        request: o04Recovery.request({
          scope,
          accountId: acc,
          companyId: (activeCompany && activeCompany.companyId) || "",
          databaseId: (activeCompany && activeCompany.databaseId) || "",
          mst: mst || (activeCompany && activeCompany.normalizedMst) || ""
        })
      };
    } catch (err) { return { ok: false, code: err.code || "O04_ERR", error: String(err && err.message || err) }; }
  });
  ipcHandle("o04-reset-install-admin", async (e, responseToken, username, newPassword, confirmation) => {
    if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
    try {
      if (!o04Recovery.isEnabled()) return { ok: false, code: "O04_DISABLED", error: "O04 HAKR1/HAKRA1 chưa bật trên bản phát hành này." };
      const adm = companyRegistry.installAdminStatus();
      if (adm.corrupt) return { ok: false, error: adm.error };
      if (!adm.configured) return { ok: false, error: "Chưa thiết lập Install Admin" };
      const targetUser = adm.username;
      if (username && String(username).trim().toLowerCase() !== targetUser.toLowerCase()) {
        return { ok: false, error: "Tên tài khoản Install Admin không khớp" };
      }
      if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 256 || !newPassword.trim()) {
        return { ok: false, error: "Mật khẩu mới cần từ 8 đến 256 ký tự" };
      }
      if (newPassword !== confirmation) return { ok: false, error: "Hai lần nhập mật khẩu không khớp" };
      const r = companyRegistry.recoverInstallAdmin({
        username: targetUser, newPassword, authorizedBy: "O04_HAKRA1",
        commit: (account, credential) => o04Recovery.commitPasswordReset(responseToken, {
          expectedScope: "INSTALL_ADMIN", expectedAccountId: account
        }, credential)
      });
      if (r && r.ok) installAdminSessions.clear();
      return r;
    } catch (err) {
      return { ok: false, code: err.code || "O04_ERR", error: String(err && err.message || err) };
    }
  });

  ipcOn("app-quit", () => { app.quit(); });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 800, title: "Tính Lương HAK", icon: path.join(__dirname, "ui", "icon.png"), backgroundColor: "#f3f6fa",
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.js") }
  });
  Menu.setApplicationMenu(null);
  // Bảo mật: không mở cửa sổ mới / không điều hướng ra ngoài app
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (ev, url) => { if (!url.startsWith("file://")) ev.preventDefault(); });
  // Tải file (xuất Excel, báo cáo, sao lưu ra file): lưu thẳng vào thư mục xuất, không ghi đè; xong → báo giao diện + (mặc định) mở thư mục chọn sẵn file
  win.webContents.session.on("will-download", (ev, item) => {
    // LU-D07: hết hạn → không xuất/tải bất kỳ tệp nào từ dữ liệu đã nằm sẵn trong giao diện
    if (licenseBlockedProbe()) { item.cancel(); if (!win.isDestroyed()) win.webContents.send("download-done", { ok: false, name: item.getFilename(), state: "blocked", blocked: "LICENSE: Giấy phép đã hết hạn — không xuất dữ liệu." }); return; }
    // V9.2→V10.1: tệp có vẻ là bảng lương → main kiểm lại từ dữ liệu trên đĩa, FAIL-CLOSED (không xác định được kỳ / không đọc được dữ liệu / engine lỗi ⇒ hủy tải)
    {
      const nm = item.getFilename();
      const chk = payGate.checkExport(nm, () => { const ld = storage.load(); if (!ld || !ld.ok || !ld.text) throw new Error("no data"); return JSON.parse(ld.text); });
      if (!chk.ok) { item.cancel(); if (!win.isDestroyed()) win.webContents.send("download-done", { ok: false, name: nm, state: "blocked", blocked: chk.code + ": " + chk.message }); return; }
    }
    const f = exportsDir.target(item.getFilename());
    item.setSavePath(f);
    item.once("done", (e2, state) => {
      const ok = state === "completed";
      if (ok && exportsDir.openAfter()) shellDo("show", f);
      if (!win.isDestroyed()) win.webContents.send("download-done", { ok, name: path.basename(f), dir: path.dirname(f), state, opened: ok && exportsDir.openAfter() });
    });
  });
  require("./main/window-close").install(win, { dialog, isBusy: () => yearBusy });
  win.loadFile(path.join(__dirname, "index.html"));
  win.maximize();
  return win;
}

app.on("second-instance", () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
});
app.whenReady().then(() => {
  const setupError = startupSetupError || setupLockError();
  if (setupError) {
    dialog.showErrorBox("Cài đặt Tính Lương HAK", setupError);
    app.exit(32);
    return;
  }
  // Kiểm tra SQLite trong BẢN ĐÓNG GÓI (CI Windows): HAK_SQLITE_SELFTEST=<file kết quả> → chạy trọn vòng lưu/đóng/mở/đọc trên thư mục tạm, ghi JSON, thoát.
  if (process.env.HAK_SQLITE_SELFTEST) {
    const out = process.env.HAK_SQLITE_SELFTEST, fs = require("fs"), os = require("os");
    let r;
    try { r = require("./main/sqlite-selftest").run(path.join(os.tmpdir(), "hak-sqlite-selftest-" + process.pid)); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
    fs.writeFileSync(out, JSON.stringify(Object.assign({ packaged: app.isPackaged, electron: process.versions.electron, node: process.versions.node }, r)));
    app.exit(r.ok ? 0 : 1); return;
  }
  // Kiểm tra OCR trong BẢN ĐÓNG GÓI (CI Windows): HAK_OCR_SELFTEST=<file kết quả> → đọc thử, ghi JSON, thoát. Không mở dữ liệu, không mở cửa sổ.
  if (process.env.HAK_OCR_SELFTEST) {
    const out = process.env.HAK_OCR_SELFTEST;
    ocrSvc().selfTest().then((r) => r, (e) => ({ ok: false, error: String(e && e.message || e) })).then((r) => {
      require("fs").writeFileSync(out, JSON.stringify(Object.assign({ packaged: app.isPackaged }, r)));
      return ocr.terminate().catch(() => {}).then(() => app.exit(r.ok && /12/.test(r.text) ? 0 : 1));
    });
    return;
  }
  // Cấp phép offline HAK v4: không mở dữ liệu, IPC hay cửa sổ làm việc khi chưa có giấy phép hợp lệ (kiểm tra lại chữ ký, mã app, mã máy, hạn dùng ở MỖI lần chạy).
  // Setup (NSIS) gọi `--hak-enroll-install` để bắt kích hoạt ngay khi cài; lối mở trực tiếp (shortcut, exe, electron .) vẫn đi qua cùng cổng này.
  const regExists = require("fs").existsSync(path.join(app.getPath("userData"), "companies.json")) || require("fs").existsSync(path.join(app.getPath("userData"), "companies.json.lkg"));
  const forceLauncher = process.argv.includes("--hak-launcher");
  const showLauncher = !requestedCompanyId && !process.env.HAK_NO_LAUNCHER && (regExists || forceLauncher);
  if ((!activeCompany.ok || dataDirectoryError()) && !showLauncher) {
    dialog.showErrorBox("Lỗi hồ sơ công ty", activeCompany.error || dataDirectoryError() || "Ngữ cảnh công ty không hợp lệ");
    app.exit(1);
    return;
  }
  if (!showLauncher && (activeCompany.externalData || !activeCompany.isLegacySingleCompany)) { // hồ sơ nội bộ: chỉ chặn khi kho CÓ dòng company_binding mà không khớp
    const data = companyData.inspect(activeCompany, true);
    if (!data.ok) {
      dialog.showErrorBox("Lỗi định danh cơ sở dữ liệu", data.error);
      app.exit(1);
      return;
    }
  }
  const activeCoLicDir = (activeCompany && activeCompany.profileDir && !activeCompany.isLegacySingleCompany)
    ? path.join(activeCompany.profileDir, "license")
    : "";
  try { licenseRuntime = require("./main/license/runtime").create({ app, BrowserWindow, ipcMain, clipboard, safeStorage, licenseDir: activeCoLicDir, companyDataDir: activeDataDir }); }
  catch (err) { dialog.showErrorBox("Cấp phép HAK", "Không khởi tạo được bộ kiểm tra giấy phép: " + String(err && err.message || err)); app.exit(1); return; }
  if (process.argv.includes("--hak-enroll-install")) { licenseRuntime.enrollInstall().then((code) => app.exit(code), () => app.exit(1)); return; }

  // Launcher: nếu đã có sổ công ty hoặc người dùng chọn về Launcher mà không truyền --company-id, hiển thị màn hình chọn công ty
  if (showLauncher) {
    registerCompanyIpc({});
    const lwin = new BrowserWindow({
      width: 1200, height: 780, title: "Tính Lương HAK — Chọn công ty", icon: path.join(__dirname, "ui", "icon.png"), backgroundColor: "#f3f6fa",
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.js") }
    });
    Menu.setApplicationMenu(null);
    lwin.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    lwin.webContents.on("will-navigate", (ev, url) => { if (!url.startsWith("file://")) ev.preventDefault(); });
    lwin.loadFile(path.join(__dirname, "index.html"), { query: { mode: "launcher" } });
    return;
  }

  licenseRuntime.ensure().then((gate) => {
    if (!gate.ok && gate.recoveryOnly) expiredRecovery = true; // LU-D07
    else if (!gate.ok) { app.quit(); return; }
    const dataError = dataDirectoryError();
    if (dataError) { dialog.showErrorBox("Lỗi hồ sơ công ty", dataError); app.exit(1); return; }
    boot();
    if (gate.close) gate.close(); // đóng cửa sổ kích hoạt SAU khi cửa sổ làm việc đã mở (tránh window-all-closed)
  }, (err) => { dialog.showErrorBox("Cấp phép HAK", String(err && err.message || err)); app.exit(1); });
});
function boot() {
  // Nguồn dữ liệu chính (từ v2.0.29): SQLite (data.sqlite); data.json là bản xuất dẫn xuất. HAK_STORAGE=json quay về kho data.json như các bản trước.
  // Nếu runtime không có node:sqlite thì dùng data.json (không mở SQLite hỏng/thiếu một cách âm thầm trên dữ liệu đã chuyển: xem sqlite-storage.js).
  storage = (() => {
    const dir = activeDataDir;
    const opts = { assertAvailable: assertDataAvailable, fs: companyData.guardedFileSystem(assertDataAvailable) };
    if (!activeCompany.externalData) {
      if (process.env.HAK_STORAGE === "json") return createStorage(dir, opts);
      try { require("node:sqlite"); } catch (e) { return createStorage(dir, opts); }
    } else {
      opts.assertDatabase = (db) => companyData.assertDbBinding(activeCompany, db);
      opts.onDatabaseReplaced = adoptRestoredDataFile;
      opts.requirePrimary = true; // kho ngoài: kho dở dang không được tự chuyển lại từ data.json
    }
    if (!activeCompany.externalData && activeCompany.ok && !activeCompany.isLegacySingleCompany) {
      opts.assertDatabase = (db) => companyData.assertDbBinding(activeCompany, db); // hồ sơ nội bộ có quản lý: kiểm + tự đóng dấu company_binding
    }
    return require("./main/sqlite-storage").createSqliteStorage(dir, opts);
  })();
  // Bản sao bóng SQLite (mặc định TẮT): bọc storage.save — điểm ghi data.json DUY NHẤT, gồm cả store-save của giao diện lẫn lưu trữ/khôi phục năm trong tiến trình chính. Mirror không bao giờ ném lỗi.
  if (process.env.HAK_SQLITE_SHADOW) { try { shadow = require("./main/sqlite-mirror").create(storage.dataFile, process.env.HAK_SQLITE_SHADOW); const saveJson = storage.save; storage.save = (text) => { const r = saveJson(text); if (r === true && shadow) shadow.mirror(text); return r; }; } catch (e) { shadow = null; } }
  const spaths = require("./main/storage-paths").resolve(activeDataDir, storage.readSettings(), "");
  vault = createVault(spaths.docs);
  ocrLib = require("./main/ocr-library").createStore(spaths.ocrLib, { spoolDir: path.join(activeDataDir, "ocr-spool") });
  restorer = require("./main/restore").createRestorer({ userData: activeDataDir, getVault: () => vault, getOcrLib: () => ocrLib, readData: () => storage.load(), maxSchema: require("./core/schema.js").SUPPORTED_SCHEMA, appVersion: app.getVersion() });
  try { require("./main/storage-paths").markUsed(activeDataDir, storage.readSettings(), "", storage.writeSettings); } catch (e) { /* không chặn khởi động */ }
  try { const rc = restorer.recover(); if (rc.note) { const st0 = storage.readSettings(); st0.lastRestoreNote = rc.note; storage.writeSettings(st0); } } catch (e) { /* không chặn khởi động */ }
  exportsDir = createExports({ readSettings: storage.readSettings, writeSettings: storage.writeSettings, defaultDir: path.join(app.getPath("documents"), "Tinh Luong HAK", "File xuat"), fixedDir: process.env.HAK_DOWNLOAD_DIR || "" });
  try { if (!expiredRecovery && (!storage.changedSinceBackup || storage.changedSinceBackup())) storage.backup("startup"); } catch (e) { /* lần đầu chưa có dữ liệu */ }
  // Thông tin công ty lấy từ giấy phép HAK: mỗi lần mở app đồng bộ vào hồ sơ công ty (không chặn khởi động nếu lỗi)
  licenseRuntime.useStorage(() => storage); // đối chiếu mã số thuế khi cập nhật giấy phép đọc qua kho đang mở
  try { require("./main/license/company").sync({ service: licenseRuntime.service, storage, confirmedMst: licenseRuntime.store.takeMstConfirmed(), sig: () => (storage.sig ? storage.sig() : fileSig(storage.dataFile)()) }); } catch (e) { /* không chặn khởi động */ }
  registerIpc();
  createWindow();
  // Sao lưu định kỳ khi app đang mở (kiểm tra mỗi phút; chỉ sao lưu khi đến giờ VÀ dữ liệu đã đổi). HAK_SCHEDULE_TICK_MS: kiểm thử tự động
  require("timers").setInterval(() => { if (!licenseBlockedProbe() && !yearBusy && !dataDirectoryError()) storage.tickSchedule(); }, Number(process.env.HAK_SCHEDULE_TICK_MS) || 60000).unref();
}
app.on("before-quit", e => {if(yearBusy)e.preventDefault();});
app.on("window-all-closed", () => app.quit());
// Lịch sao lưu (α17): cửa sổ đã đóng (giao diện đã lưu lần cuối ở beforeunload) → sao lưu "khi-dong" nếu dữ liệu đã đổi.
// will-quit chạy cả khi bấm ✕ lẫn khi app.quit() (tắt máy / cài bản mới).
app.on("will-quit", () => { if (shadow) shadow.close(); if (storage && storage.backupOnClose && !licenseBlockedProbe() && !dataDirectoryError()) storage.backupOnClose(); if (storage && storage.close) storage.close(); if (ocr) ocr.terminate().catch(() => {}); });
