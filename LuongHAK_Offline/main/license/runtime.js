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

function create({ app, BrowserWindow, ipcMain, clipboard, safeStorage, env, platform }) {
  const e = env || process.env, packaged = !!app.isPackaged;
  const policy = policyLib.load({ packaged, env: e });
  // Kiểm thử từ mã nguồn: cho phép bộ bảo vệ "plain" và ghi đè mã máy; bản đóng gói luôn dùng safeStorage + máy thật.
  const testing = !packaged && (policy.source === "env-test-key" || e.HAK_LICENSE_TEST === "1");
  const protector = testing && e.HAK_LICENSE_PROTECTOR === "plain" ? storeLib.plainProtector : storeLib.safeStorageProtector(safeStorage);
  // Tính mã máy một lần mỗi tiến trình (Windows: reg.exe + PowerShell mất vài giây); mỗi lần mở app vẫn tính lại.
  let fingerprint = "";
  const machine = () => (testing && e.HAK_LICENSE_MACHINE_OVERRIDE) || fingerprint || (fingerprint = machineLib.fingerprint());
  const store = storeLib.createStore(storeLib.defaultDir(e, platform), protector);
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
    return (probe.readCompany(userData()).company || {})["Mã số thuế"];
  };
  const mstGuard = (config) => company.mstConflict(config, existingMst());
  // Cài mới mà MST giấy phép khác dữ liệu cũ: KHÔNG từ chối nhưng phải CẢNH BÁO và chờ người dùng xác nhận (thông tin công ty sẽ đổi theo giấy phép); Cập nhật: từ chối.
  const validateActivation = (config, opts) => {
    const bad = company.validate(config);
    if (bad) return bad;
    const conflict = mstGuard(config);
    if (!conflict) return "";
    if (store.installMarkerMode() !== "new") return conflict + " Nếu thật sự muốn đổi sang công ty này, hãy chạy lại Setup và chọn \"Cài mới\".";
    if (opts && opts.confirmMstChange) return "";
    return { code: "mst-confirm", message: "CẢNH BÁO: " + conflict.replace(/ Giấy phép này thuộc công ty khác\.$/, "") + ". Nếu tiếp tục, thông tin công ty trong ứng dụng sẽ đổi theo giấy phép (dữ liệu lương cũ vẫn giữ nguyên). Đánh dấu ô xác nhận rồi bấm Kích hoạt lần nữa." };
  };
  const validateUpdate = (config) => company.validate(config) || mstGuard(config);
  const service = createService({ publicKey: policy.publicKey, store, machine, validateConfig: validateActivation });
  // Cập nhật giấy phép trong app (HAK đổi thông tin công ty / gia hạn): yêu cầu chờ lưu riêng; giấy phép cũ giữ nguyên cho tới khi bản mới được xác minh
  const update = createService({ publicKey: policy.publicKey, store: storeLib.createStore(storeLib.defaultDir(e, platform), protector, { pending: "update-pending.hakreq" }), machine, validateConfig: validateUpdate });
  // Khôi phục mật khẩu quản trị: yêu cầu chờ lưu riêng, không lẫn với yêu cầu kích hoạt
  const reset = createReset({ publicKey: policy.publicKey, store: storeLib.createStore(storeLib.defaultDir(e, platform), protector, { pending: "reset-pending.hakreq" }), machine });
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
      const finish = (result) => { if (done) return; done = true; for (const ch of ["state", "copy", "renew", "activate", "cancel"]) ipcMain.removeHandler("hak-license:" + ch); resolve(result); };
      const request = (fresh) => service.request({ fresh });
      let firstState = true; // Setup: yêu cầu mới ở lần mở cửa sổ đầu; tải lại trang không đổi mã đang chờ HAK duyệt
      ipcMain.handle("hak-license:state", (ev) => {
        if (!own(ev)) return null;
        const fresh = mode === "install" && firstState; firstState = false;
        try { return { name: DISPLAY_NAME, product: service.product, mode, qa: policy.qa, reason: service.status().reason || "", ...request(fresh) }; }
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
      ipcMain.handle("hak-license:cancel", (ev) => { if (!own(ev)) return false; finish({ ok: false }); setImmediate(() => { if (!win.isDestroyed()) win.destroy(); }); return true; });
      win.on("closed", () => { finish({ ok: false }); });
      win.once("ready-to-show", () => win.show());
      win.loadFile(page);
    });
  }

  return {
    useStorage: (fn) => { liveStorage = fn; },
    policy, service, update, store, reset, machine, displayName: DISPLAY_NAME, product: service.product,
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
