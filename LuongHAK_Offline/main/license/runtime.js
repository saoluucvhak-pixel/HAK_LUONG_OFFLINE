"use strict";
// Lớp Electron của cấp phép: nạp chính sách + kho bảo vệ, kiểm tra trước khi mở app, và cửa sổ kích hoạt (cũng dùng cho Setup: --hak-enroll-install).
const path = require("node:path");
const { setImmediate } = require("node:timers");
const policyLib = require("./policy");
const machineLib = require("./machine");
const storeLib = require("./store");
const { createService } = require("./service");
const { createReset } = require("./reset");
const company = require("./company");
const probe = require("./data-probe");
const P = require("./protocol");

// Tên hiển thị = build.productName trong package.json. KHÔNG đọc lúc chạy: electron-builder bỏ mục "build" khỏi package.json của bản đóng gói
// (CI Windows đã bắt lỗi này: tiêu đề hiện "luong-hak"), và không đổi productName ở cấp gốc vì Electron dùng nó đặt thư mục dữ liệu người dùng.
// Test tests/unit/license-service.test.js đối chiếu hằng số này với package.json.
const DISPLAY_NAME = "Tinh Luong HAK";

function create({ app, BrowserWindow, ipcMain, clipboard, safeStorage, env, platform, licenseDir, companyDataDir }) {
  const e = env || process.env, packaged = !!app.isPackaged;
  const policy = policyLib.load({ packaged, env: e });
  // Kiểm thử từ mã nguồn: cho phép bộ bảo vệ "plain" và ghi đè mã máy; bản đóng gói luôn dùng safeStorage + máy thật.
  const testing = !packaged && (policy.source === "env-test-key" || e.HAK_LICENSE_TEST === "1");
  const protector = testing && e.HAK_LICENSE_PROTECTOR === "plain" ? storeLib.plainProtector : storeLib.safeStorageProtector(safeStorage);
  // Tính mã máy một lần mỗi tiến trình (Windows: reg.exe + PowerShell mất vài giây); mỗi lần mở app vẫn tính lại.
  let fingerprint = "";
  const machine = () => (testing && e.HAK_LICENSE_MACHINE_OVERRIDE) || fingerprint || (fingerprint = machineLib.fingerprint());
  const defaultLicenseDir = storeLib.defaultDir(e, platform);
  const store = storeLib.createStore(licenseDir || defaultLicenseDir, protector);
  // Đối chiếu mã số thuế của giấy phép với dữ liệu hiện có khi kích hoạt/cập nhật. Cài mới (Setup chọn "Cài mới") thì không đối chiếu: thông tin công ty theo giấy phép.
  const userData = () => app.getPath("userData");
  // Khi app đang chạy kho SQLite bị khóa độc quyền (đọc từ tiến trình khác không được) nên đọc qua kho đang mở; trước khi app khởi động (Setup, kích hoạt) thì đọc tệp chỉ-đọc.
  let liveStorage = null;
  const existingMst = () => {
    if (liveStorage) {
      try {
        const loaded = liveStorage().load();
        if (loaded && loaded.ok && loaded.text) { const c = JSON.parse(loaded.text).congty; return Array.isArray(c) && c[0] ? c[0]["Mã số thuế"] : ""; }
      } catch (err) { /* thử đọc tệp */ }
    }
    return (probe.readCompany(companyDataDir || userData()).company || {})["Mã số thuế"];
  };
  const mstGuard = (config) => company.mstConflict(config, existingMst());
  // Cài mới mà MST giấy phép khác dữ liệu cũ: KHÔNG từ chối nhưng phải CẢNH BÁO và chờ người dùng xác nhận (thông tin công ty sẽ đổi theo giấy phép); Cập nhật: từ chối.
  const validateActivation = (config, opts) => {
    const bad = company.validate(config);
    if (bad) return bad;
    const conflict = mstGuard(config);
    if (!conflict) return "";
    if (store.installMarkerMode() !== "new") return conflict + " Nếu muốn tạo công ty mới riêng biệt mà giữ nguyên dữ liệu công ty cũ, hãy mở app và chọn Công ty & Sao lưu → + Tạo công ty mới (hoặc Launcher).";
    if (opts && opts.confirmMstChange) return "";
    return { code: "mst-confirm", message: "CẢNH BÁO: " + conflict.replace(/ Giấy phép này thuộc công ty khác\.$/, "") + ". Nếu tiếp tục, thông tin công ty trong ứng dụng sẽ đổi theo giấy phép (dữ liệu lương cũ vẫn giữ nguyên). Đánh dấu ô xác nhận rồi bấm Kích hoạt lần nữa." };
  };
  const validateUpdate = (config) => company.validate(config) || mstGuard(config);
  const service = createService({ publicKey: policy.publicKey, store, machine, validateConfig: validateActivation });
  // Cập nhật giấy phép trong app (HAK đổi thông tin công ty / gia hạn): yêu cầu chờ lưu riêng; giấy phép cũ giữ nguyên cho tới khi bản mới được xác minh
  const update = createService({ publicKey: policy.publicKey, store: storeLib.createStore(licenseDir || defaultLicenseDir, protector, { pending: "update-pending.hakreq" }), machine, validateConfig: validateUpdate });
  // Khôi phục mật khẩu quản trị: yêu cầu chờ lưu riêng, không lẫn với yêu cầu kích hoạt
  const reset = createReset({ publicKey: policy.publicKey, store: storeLib.createStore(licenseDir || defaultLicenseDir, protector, { pending: "reset-pending.hakreq" }), machine });
  // Tạo công ty mới bằng giấy phép: dùng yêu cầu chờ riêng để không đụng giấy phép của công ty đang mở
  const newCoStore = storeLib.createStore(defaultLicenseDir, protector, { pending: "create-company-pending.hakreq" });
  const newCoService = createService({ publicKey: policy.publicKey, store: newCoStore, machine, validateConfig: (config) => company.validate(config) });
  const page = path.join(__dirname, "..", "..", "ui", "license.html");

  function showActivation({ mode }) {
    return new Promise((resolve) => {
      let done = false;
      const win = new BrowserWindow({
        width: 680, height: 780, minWidth: 560, minHeight: 640, title: "Kích hoạt " + DISPLAY_NAME, backgroundColor: "#f3f6fa", autoHideMenuBar: true, show: false,
        icon: path.join(__dirname, "..", "..", "ui", "icon.png"),
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, "preload.js"), devTools: !packaged }
      });
      win.removeMenu();
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (ev) => ev.preventDefault());
      const own = (ev) => ev.sender === win.webContents && !win.isDestroyed();
      const finish = (result) => { if (done) return; done = true; for (const ch of ["state", "copy", "renew", "activate", "cancel", "recovery"]) ipcMain.removeHandler("hak-license:" + ch); resolve(result); };
      const request = (fresh) => service.request({ fresh });
      let firstState = true; // Setup: yêu cầu mới ở lần mở cửa sổ đầu; tải lại trang không đổi mã đang chờ HAK duyệt
      ipcMain.handle("hak-license:state", (ev) => {
        if (!own(ev)) return null;
        const fresh = mode === "install" && firstState; firstState = false;
        try { const reason = service.status().reason || ""; return { name: DISPLAY_NAME, product: service.product, mode, qa: policy.qa, reason, recovery: mode === "gate" && reason === "expired", ...request(fresh) }; }
        catch (err) { return { name: DISPLAY_NAME, product: service.product, mode, fatal: "Không tạo được mã yêu cầu trên máy này. " + (err && err.message || err) }; }
      });
      ipcMain.handle("hak-license:renew", (ev) => { if (!own(ev)) return null; try { return { ok: true, ...request(true) }; } catch (err) { return { ok: false, error: String(err && err.message || err) }; } });
      ipcMain.handle("hak-license:copy", (ev, text) => {
        if (!own(ev) || typeof text !== "string") return false;
        // chỉ sao chép đúng mã yêu cầu hiện tại (renderer không dùng được làm kênh ghi clipboard tùy ý)
        const pending = store.readPending();
        if (!pending || text !== pending.session.wire) return false;
        clipboard.writeText(text); return true;
      });
      ipcMain.handle("hak-license:activate", (ev, response, fileBase64, confirm) => {
        if (!own(ev)) return { ok: false, error: "Nguồn không hợp lệ." };
        try {
          if (typeof response !== "string" || response.length > 512) throw new P.LicenseError("Dán mã phản hồi HAKA4 do HAK cấp.");
          if (typeof fileBase64 !== "string" || !fileBase64 || fileBase64.length > 60000) throw new P.LicenseError("Chọn file .haksetup do HAK cấp cho bản này.");
          service.activate(response, Buffer.from(fileBase64, "base64"), { confirmMstChange: confirm === true });
          if (confirm === true) { const st = service.status(), pr = st.ok ? company.parse(st.config) : null; if (pr && pr.profile) store.setMstConfirmed(pr.profile["Mã số thuế"]); }
          setImmediate(() => finish({ ok: true, close: () => { if (!win.isDestroyed()) win.destroy(); } }));
          return { ok: true };
        } catch (err) { return { ok: false, error: err instanceof P.LicenseError ? err.message : "Không kích hoạt được: " + String(err && err.message || err), code: err instanceof P.LicenseError ? err.code : "" }; }
      });
      // LU-D07: giấy phép HẾT HẠN → chỉ cho vào chế độ đặt lại mật khẩu quản trị. Không gia hạn, không mở nghiệp vụ (main.js chặn đăng nhập và mọi ghi).
      ipcMain.handle("hak-license:recovery", (ev) => {
        if (!own(ev) || mode !== "gate" || service.status().reason !== "expired") return false;
        setImmediate(() => finish({ ok: false, recoveryOnly: true, close: () => { if (!win.isDestroyed()) win.destroy(); } }));
        return true;
      });
      ipcMain.handle("hak-license:cancel", (ev) => { if (!own(ev)) return false; finish({ ok: false }); setImmediate(() => { if (!win.isDestroyed()) win.destroy(); }); return true; });
      win.on("closed", () => { finish({ ok: false }); });
      win.once("ready-to-show", () => win.show());
      win.loadFile(page);
    });
  }

  return {
    useStorage: (fn) => { liveStorage = fn; },
    policy, service, update, store, reset, machine, displayName: DISPLAY_NAME, product: service.product,
    expiryWarningDays(statusObj) {
      if (!statusObj || !statusObj.ok || !statusObj.expiresAt) return { daysLeft: 0, threshold: 0 };
      const daysLeft = Math.max(0, Math.ceil((statusObj.expiresAt - Math.floor(Date.now() / 1000)) / 86400));
      const threshold = daysLeft <= 1 ? 1 : daysLeft <= 3 ? 3 : daysLeft <= 7 ? 7 : daysLeft <= 15 ? 15 : daysLeft <= 30 ? 30 : 0;
      return { daysLeft, threshold };
    },
    inspectCompanyLicense(companyProfileDir, isLegacy) {
      const dir = isLegacy ? defaultLicenseDir : path.join(companyProfileDir, "license");
      const stStore = storeLib.createStore(dir, protector);
      const svc = createService({ publicKey: policy.publicKey, store: stStore, machine });
      const s = svc.status();
      if (!s.ok) {
        return { ok: false, reason: s.reason || "none", message: s.message || "Chưa kích hoạt", expiresAt: null, daysLeft: 0, threshold: 0 };
      }
      const daysLeft = Math.max(0, Math.ceil((s.expiresAt - Math.floor(Date.now() / 1000)) / 86400));
      const threshold = daysLeft <= 1 ? 1 : daysLeft <= 3 ? 3 : daysLeft <= 7 ? 7 : daysLeft <= 15 ? 15 : daysLeft <= 30 ? 30 : 0;
      return { ok: true, expiresAt: s.expiresAt, daysLeft, threshold, config: s.config };
    },
    requestRenewCompany: (companyProfileDir, isLegacy, opts) => {
      const dir = isLegacy ? defaultLicenseDir : path.join(companyProfileDir, "license");
      const rStore = storeLib.createStore(dir, protector, { pending: "renew-pending.hakreq" });
      const rSvc = createService({ publicKey: policy.publicKey, store: rStore, machine });
      return rSvc.request({ fresh: !opts || opts.fresh !== false });
    },
    renewCompanyLicense(companyProfileDir, isLegacy, expectedMst, response, fileBuf) {
      const fs = require("node:fs");
      const dir = isLegacy ? defaultLicenseDir : path.join(companyProfileDir, "license");
      const rStore = storeLib.createStore(dir, protector, { pending: "renew-pending.hakreq" });
      const pending = rStore.readPending();
      if (!pending) throw new P.LicenseError("Chưa có mã yêu cầu gia hạn. Hãy tạo mã yêu cầu mới.");
      P.verifyResponse(response, policy.publicKey, pending.session);
      const opened = P.openSetup(fileBuf, policy.publicKey, pending.session, machine(), { now: Math.floor(Date.now() / 1000), product: service.product });
      const bad = company.validate(opened.config) || company.mstConflict(opened.config, expectedMst);
      if (bad) throw new P.LicenseError(typeof bad === "string" ? bad : bad.message, "config");

      const licFile = path.join(dir, "license.haklic");
      const bakFile = path.join(dir, "license.haklic.bak");
      const journalFile = path.join(dir, "renewal-journal.json");
      fs.mkdirSync(dir, { recursive: true });
      const hadPrev = fs.existsSync(licFile);
      if (hadPrev) fs.copyFileSync(licFile, bakFile);
      fs.writeFileSync(journalFile, JSON.stringify({ state: "IN_PROGRESS", at: new Date().toISOString(), expectedMst, expiresAt: opened.expiresAt }, null, 2));
      try {
        rStore.saveLicense(pending.session, fileBuf);
        if (!rStore.readLastSeen()) rStore.writeLastSeen(Math.floor(Date.now() / 1000));
        const checkSvc = createService({ publicKey: policy.publicKey, store: storeLib.createStore(dir, protector), machine });
        const chk = checkSvc.status();
        if (!chk.ok) throw new P.LicenseError(chk.message || "Giấy phép sau gia hạn không hợp lệ");
        rStore.clearPending();
        fs.writeFileSync(journalFile, JSON.stringify({ state: "COMMITTED", at: new Date().toISOString(), expectedMst, expiresAt: chk.expiresAt }, null, 2));
        if (fs.existsSync(bakFile)) { try { fs.unlinkSync(bakFile); } catch (e0) {} }
        return { ok: true, expiresAt: chk.expiresAt };
      } catch (err) {
        if (hadPrev && fs.existsSync(bakFile)) fs.copyFileSync(bakFile, licFile);
        fs.writeFileSync(journalFile, JSON.stringify({ state: "ROLLED_BACK", at: new Date().toISOString(), error: err && err.message }, null, 2));
        throw err;
      }
    },
    requestNewCompany: (opts) => newCoService.request({ fresh: !opts || opts.fresh !== false }),
    verifyNewCompany(response, fileBuf) {
      const pending = newCoStore.readPending();
      if (!pending) throw new P.LicenseError("Chưa có mã yêu cầu cho lần tạo công ty này. Hãy tạo mã yêu cầu mới.");
      P.verifyResponse(response, policy.publicKey, pending.session);
      const opened = P.openSetup(fileBuf, policy.publicKey, pending.session, machine(), { now: Math.floor(Date.now() / 1000), product: newCoService.product });
      const bad = company.validate(opened.config);
      if (bad) throw new P.LicenseError(typeof bad === "string" ? bad : bad.message, "config");
      const parsed = company.parse(opened.config);
      if (!parsed.ok) throw new P.LicenseError(parsed.error, "config");
      if (!parsed.profile || !parsed.profile["Tên công ty"] || !parsed.profile["Mã số thuế"]) {
        throw new P.LicenseError("Giấy phép .haksetup này chưa có thông tin công ty (Tên công ty, Mã số thuế).", "config");
      }
      return {
        profile: parsed.profile,
        expiresAt: opened.expiresAt,
        commitLicense(targetLicenseDir) {
          const targetStore = storeLib.createStore(targetLicenseDir, protector);
          targetStore.saveLicense(pending.session, fileBuf);
          if (!targetStore.readLastSeen()) targetStore.writeLastSeen(Math.floor(Date.now() / 1000));
          newCoStore.clearPending();
        }
      };
    },
    /** Cổng khởi động: đã kích hoạt hợp lệ → { ok:true }; chưa → mở cửa sổ kích hoạt cho tới khi thành công hoặc người dùng đóng. */
    async ensure() {
      const s = service.status();
      if (s.ok) return { ok: true, config: s.config };
      return showActivation({ mode: "gate" });
    },
    /** Setup (NSIS) gọi `app.exe --hak-enroll-install`: luôn yêu cầu phê duyệt mới, kể cả khi máy đã có giấy phép. Trả mã thoát 0/1. */
    async enrollInstall() {
      const r = await showActivation({ mode: "install" });
      if (r.ok && r.close) r.close();
      return r.ok ? 0 : 1;
    }
  };
}
module.exports = { create, DISPLAY_NAME };
