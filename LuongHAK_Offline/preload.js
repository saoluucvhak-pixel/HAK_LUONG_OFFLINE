const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("hakYears",{
  list:()=>ipcRenderer.invoke("year-list"),release:()=>ipcRenderer.invoke("year-release"),preview:year=>ipcRenderer.invoke("year-preview",year),
  archive:(year,token)=>ipcRenderer.invoke("year-archive",year,token),
  table:(year,kind,period,page)=>ipcRenderer.invoke("year-table",year,kind,period,page),
  export:(year,kind,period,format,page)=>ipcRenderer.invoke("year-export",year,kind,period,format,page),
  restore:(year,reason,token)=>ipcRenderer.invoke("year-restore",year,reason,token)
});
// Cầu nối tối thiểu giữa giao diện và tiến trình chính: chỉ các thao tác lưu trữ dữ liệu của app.
contextBridge.exposeInMainWorld("hakStore", {
  load: () => ipcRenderer.sendSync("store-load"),          // { ok, text } | { ok:false, error, backups }
  save: (text, baseSig) => ipcRenderer.sendSync("store-save", text, baseSig), // true | "lỗi" ("STALE_BASE: …" nếu bản nền đã cũ)
  saveDelta: (mutation, baseSig) => ipcRenderer.sendSync("store-save-delta", mutation, baseSig),
  sig: () => ipcRenderer.sendSync("store-sig"), // phiên bản hiện tại của kho; giao diện gửi lại ở lần lưu sau để main từ chối ghi đè bản cũ
  info: () => ipcRenderer.sendSync("store-info"),
  backup: (tag) => ipcRenderer.sendSync("store-backup", tag),
  hasDataFile: () => ipcRenderer.sendSync("store-has-data-file"),
  listBackups: () => ipcRenderer.sendSync("store-list"),
  verifyBackups: () => ipcRenderer.sendSync("store-verify"),  // [{ name, tag, created, status: ok|unverified|mismatch|invalid }]
  readBackup: (name) => ipcRenderer.sendSync("store-read", name),
  quarantine: () => ipcRenderer.sendSync("store-quarantine"),
  snapshotStatus: () => ipcRenderer.sendSync("store-snapshot-status"),     // { latest:{name,at,records}, history:[{name,tag,size,mtime,permanent}], keep, lastError }
  snapshotInfo: () => ipcRenderer.sendSync("store-snapshot-info"),         // { exists, ok, mtime, size, records, error }
  restoreSnapshot: () => ipcRenderer.sendSync("store-restore-snapshot"),   // { ok, records, before, kept } | { ok:false, error }
  restorePackageSnapshot: () => ipcRenderer.sendSync("store-restore-package-snapshot"), // { ok, records, before, kept } | { ok:false, cancelled?, error }
  restoreCandidates: () => ipcRenderer.sendSync("store-restore-candidates"),                      // v2.1.7 { ok, sources:[{source,label,dir,reachable,error}], candidates:[{id,source,name,mtimeMs,size,shaConflict}], warnings }
  inspectCandidate: (id) => ipcRenderer.sendSync("store-inspect-candidate", id),                // { ok, records, schema, sha256 } | { ok:false, error }
  findBestCandidate: () => ipcRenderer.sendSync("store-find-best-candidate"),                  // { ok, best, checked }
  restoreCandidate: (id) => ipcRenderer.sendSync("store-restore-candidate", id),                // { ok, records, before, kept } | { ok:false, error }
  openFolder: () => ipcRenderer.send("open-data-folder"),
  mirrorChoose: () => ipcRenderer.sendSync("backup-mirror-choose"), // { ok, copied?, error?, cancelled? }
  mirrorClear: () => ipcRenderer.sendSync("backup-mirror-clear"),
  mirrorSync: () => ipcRenderer.sendSync("backup-mirror-sync"),
  backupStatus: () => ipcRenderer.sendSync("backup-status"),       // { mirrorDir, lastMirrorOk, lastMirrorError, lastExternal, daysSinceExternal, permanent }
  scheduleGet: () => ipcRenderer.sendSync("backup-schedule-get"),     // { ok, everyHours, onClose, keepDaily, lastAuto }
  scheduleSet: (o) => ipcRenderer.sendSync("backup-schedule-set", o),  // { everyHours?, onClose?, keepDaily? }
  noteExternal: () => ipcRenderer.sendSync("backup-note-external"),
  login: (name, pw) => ipcRenderer.sendSync("auth-login", name, pw), // V9: tiến trình chính tự xác thực & cấp quyền (renderer không gửi được danh sách quyền)
  logout: () => ipcRenderer.sendSync("auth-logout"),
  configureAccess: (request, baseSig) => ipcRenderer.sendSync("auth-configure-access", request, baseSig),
  recover: (code, name) => ipcRenderer.sendSync("auth-recover", code, name), // V10.1: main xác minh mã khôi phục Admin → phiên khôi phục ngắn hạn
  authState: () => ipcRenderer.sendSync("auth-state"), // quyền HIỆN TẠI do main xác định (chỉ để ẩn/hiện giao diện)
  activity: () => ipcRenderer.sendSync("auth-activity"), // không đăng nhập lại / không phục hồi phiên hết hạn
  whoami: () => ipcRenderer.sendSync("app-user"),            // { user, host } — tài khoản Windows đang dùng
  authSalt: () => ipcRenderer.sendSync("auth-salt"),
  authHash: (pw, salt, iter) => ipcRenderer.sendSync("auth-hash", pw, salt, iter),
  authVerify: (pw, salt, iter, hash) => ipcRenderer.sendSync("auth-verify", pw, salt, iter, hash)
});
// OCR ảnh bảng chấm công / chấm cơm (α20): chỉ gửi ảnh ô đã cắt (xám) — chạy offline ở tiến trình chính
contextBridge.exposeInMainWorld("hakOcr", {
  batch: (items, progress) => {
    const listener = (_e, p) => { if (typeof progress === "function") progress(p); };
    ipcRenderer.on("ocr-progress", listener);
    return ipcRenderer.invoke("ocr-batch", items).finally(() => ipcRenderer.removeListener("ocr-progress", listener));
  },
  cancel: () => ipcRenderer.invoke("ocr-cancel"),
  options: (enabled) => ipcRenderer.invoke("ocr-options", enabled),
  selfTest: () => ipcRenderer.invoke("ocr-selftest")
});
// File xuất (Excel, báo cáo): chỉ thao tác theo TÊN file trong thư mục xuất — không truyền đường dẫn
contextBridge.exposeInMainWorld("hakFiles", {
  info: () => ipcRenderer.sendSync("files-info"),                 // { ok, dir, openAfterDownload, files: [{ name, size, mtime }] }
  open: (name) => ipcRenderer.sendSync("files-open", name),       // mở file bằng Excel / ứng dụng mặc định
  show: (name) => ipcRenderer.sendSync("files-show", name),       // mở thư mục, chọn sẵn file
  openDir: () => ipcRenderer.sendSync("files-open-dir"),
  chooseDir: () => ipcRenderer.sendSync("files-choose-dir"),      // { ok, dir } | { cancelled }
  resetDir: () => ipcRenderer.sendSync("files-reset-dir"),
  setOpenAfter: (on) => ipcRenderer.sendSync("files-open-after", !!on),
  onDone: (cb) => { ipcRenderer.on("download-done", (e, info) => { try { cb(info); } catch (err) { /* lỗi giao diện không làm hỏng tải file */ } }); }
});

contextBridge.exposeInMainWorld("hakReport", {
  pdf: (payload) => ipcRenderer.invoke("report-pdf", payload) // { html, name, landscape, footer } → { ok, name, dir, size, pages } | { ok:false, error }
});

// Kho chứng từ gốc: chỉ thêm / đọc / kiểm tra theo DocumentID — không có hàm xóa
contextBridge.exposeInMainWorld("hakOcrLib", {
  record: (p) => ipcRenderer.invoke("ocrlib-record", p), confirm: (p) => ipcRenderer.invoke("ocrlib-confirm", p),
  approve: (q) => ipcRenderer.invoke("ocrlib-approve", q), spoolPut: (p) => ipcRenderer.invoke("ocrlib-spool-put", p), spoolList: () => ipcRenderer.invoke("ocrlib-spool-list"), spoolRemove: (t) => ipcRenderer.invoke("ocrlib-spool-remove", t), undo: (key, user) => ipcRenderer.invoke("ocrlib-undo", key, user),
  lookup: (items) => ipcRenderer.invoke("ocrlib-lookup", items), list: (f) => ipcRenderer.invoke("ocrlib-list", f),
  edits: () => ipcRenderer.invoke("ocrlib-edits"), image: (sha) => ipcRenderer.invoke("ocrlib-image", sha),
  setStatus: (id, st, user, reason) => ipcRenderer.invoke("ocrlib-set-status", id, st, user, reason),
  relabel: (id, label, kind, user, reason) => ipcRenderer.invoke("ocrlib-relabel", id, label, kind, user, reason),
  verify: () => ipcRenderer.invoke("ocrlib-verify"),
  layouts: () => ipcRenderer.invoke("ocrlib-layouts"), layoutMatch: (sig) => ipcRenderer.invoke("ocrlib-layout-match", sig), layoutSave: (sig, name, user) => ipcRenderer.invoke("ocrlib-layout-save", sig, name, user)
});
contextBridge.exposeInMainWorld("hakPaths", {
  get: () => ipcRenderer.invoke("paths-get"), pick: (kind) => ipcRenderer.invoke("paths-pick", kind), move: (kind, dir) => ipcRenderer.invoke("paths-move", kind, dir),
  info: () => ipcRenderer.invoke("paths-info"), open: (kind) => ipcRenderer.invoke("paths-open", kind), verify: (kind) => ipcRenderer.invoke("paths-verify", kind)
});
contextBridge.exposeInMainWorld("hakPeriod", { // 012-B1: gói kỳ lương (lõi khôi phục ở core/repository.js period.*, giao diện ở 012-B2)
  create: (info) => ipcRenderer.invoke("ky-create", info),             // { ky, user, password? } → { ok, name, dir, size, sha256, encrypted, soDong } | { ok:false, error }
  inspect: (name, password) => ipcRenderer.invoke("ky-inspect", name, password) // name tùy chọn; bỏ trống = hộp thoại chọn file → { ok, manifest, payload } | { ok:false, error, needPassword?, wrongPassword?, cancelled? }
});
contextBridge.exposeInMainWorld("hakJson", { // 012-A: sao lưu JSON vào thư mục JSON đã đặt
  get: () => ipcRenderer.invoke("json-get"), list: () => ipcRenderer.invoke("json-list"), setDir: (dir) => ipcRenderer.invoke("json-set-dir", dir), backup: () => ipcRenderer.invoke("json-backup")
});
contextBridge.exposeInMainWorld("hakSqlite", { // v2.1.5: thư mục sao lưu SQLite chọn được
  get: () => ipcRenderer.invoke("sqlite-get"), setDir: (dir) => ipcRenderer.invoke("sqlite-set-dir", dir), clearDir: () => ipcRenderer.invoke("sqlite-clear-dir"), external: () => ipcRenderer.invoke("sqlite-external"), drill: () => ipcRenderer.invoke("sqlite-drill")
});
contextBridge.exposeInMainWorld("hakDocs", {
  add: (data, info) => ipcRenderer.invoke("doc-add", data, info),   // Uint8Array, { name, user, note, pages } → { ok, id, sha256, duplicate, size } | { ok:false, error }
  list: () => ipcRenderer.invoke("doc-list"),
  read: (id) => ipcRenderer.invoke("doc-read", id),                  // → { ok, meta, data }
  verify: (ids) => ipcRenderer.invoke("doc-verify", ids),            // → { ok, items: [{ id, name, status: ok|missing|mismatch }] }
  open: (id) => ipcRenderer.sendSync("doc-open", id)
});

// Full Backup / Restore: gói ZIP (dữ liệu + chứng từ + manifest SHA-256). Khôi phục: inspect (chỉ đọc) → app xác nhận → importDocs
contextBridge.exposeInMainWorld("hakFull", {
  create: (info) => ipcRenderer.invoke("fb-create", info),     // { user } → { ok, name, dir, size, sha256, docs, warnings, mirrored } | { ok:false, error }
  cancel: () => ipcRenderer.invoke("fb-cancel"),                // V9: hủy Full Backup đang chạy (file tạm được dọn, trả CANCELLED)
  onProgress: (cb) => { const h = (_e, m) => { try { cb(m); } catch (x) { /* giao diện lỗi không làm hỏng sao lưu */ } }; ipcRenderer.on("fb-progress", h); return () => ipcRenderer.removeListener("fb-progress", h); },
  list: () => ipcRenderer.invoke("fb-list"),
  inspect: (name, password) => ipcRenderer.invoke("fb-inspect", name, password),   // name tùy chọn (trong thư mục xuất); bỏ trống = hộp thoại chọn file → { ok, problems, manifest, docs, text }
  // Khôi phục theo giao dịch: stage(opt{name?,acceptPartial?}) → commit(rid) → [giao diện thay dữ liệu] → postcheck(rid) → finish(rid) | rollback(rid)
  stage: (opt) => ipcRenderer.invoke("rs-stage", opt), commit: (rid) => ipcRenderer.invoke("rs-commit", rid), postcheck: (rid) => ipcRenderer.invoke("rs-postcheck", rid),
  rollback: (rid) => ipcRenderer.invoke("rs-rollback", rid), finish: (rid) => ipcRenderer.invoke("rs-finish", rid), discard: (rid) => ipcRenderer.invoke("rs-discard", rid)
});

// Khôi phục mật khẩu quản trị bằng phản hồi cấp phép HAK: kênh riêng, tách khỏi hakStore (main tự xác minh và ghi; renderer không gửi được dữ liệu người dùng).
contextBridge.exposeInMainWorld("hakReset", {
  request: () => ipcRenderer.invoke("hak-reset:request"),
  apply: (input) => ipcRenderer.invoke("hak-reset:apply", input)
});

// LU-D07: app mở ở chế độ chỉ đặt lại mật khẩu vì giấy phép hết hạn (không đăng nhập, không nghiệp vụ).
contextBridge.exposeInMainWorld("hakExpiredRecovery", { active: () => ipcRenderer.sendSync("license-expired-recovery") === true });

// Thông tin giấy phép (chỉ đọc) và cập nhật giấy phép khi HAK đổi thông tin công ty/gia hạn. Cập nhật: main tự xác minh, cần quyền quản trị.
contextBridge.exposeInMainWorld("hakLicenseInfo", {
  get: () => ipcRenderer.sendSync("license-info"),
  requestUpdate: () => ipcRenderer.invoke("hak-license-update:request"),
  applyUpdate: (response, fileBase64) => ipcRenderer.invoke("hak-license-update:apply", response, fileBase64)
});

// Đa công ty & Install Admin (V3.3 §05, §06, §08, §12)
contextBridge.exposeInMainWorld("hakCompany", {
  list: () => ipcRenderer.sendSync("company-list"),
  current: () => ipcRenderer.sendSync("company-current"),
  installAdminStatus: () => ipcRenderer.sendSync("company-install-admin-status"),
  installAdminSession: () => ipcRenderer.sendSync("company-install-admin-session"),
  verifyInstallAdmin: (u, p) => ipcRenderer.sendSync("company-verify-install-admin", u, p),
  setupInstallAdmin: (u, p) => ipcRenderer.invoke("company-install-admin-setup", u, p),
  loginInstallAdmin: (u, p) => ipcRenderer.invoke("company-install-admin-login", u, p),
  logoutInstallAdmin: () => ipcRenderer.invoke("company-install-admin-logout"),
  launcherList: () => ipcRenderer.invoke("company-launcher-list"),
  open: (targetId) => ipcRenderer.invoke("company-open", targetId),
  switchToLauncher: () => ipcRenderer.invoke("company-switch-to-launcher"),
  pickDir: (title) => ipcRenderer.invoke("company-pick-dir", title),
  create: (payload) => ipcRenderer.invoke("company-create", payload),
  requestCreateLicense: (fresh) => ipcRenderer.invoke("company-create-license-request", fresh),
  createByLicense: (response, fileBase64, opts) => ipcRenderer.invoke("company-create-by-license", response, fileBase64, opts),
  requestRenew: (companyId, fresh) => ipcRenderer.invoke("company-renew-request", companyId, fresh),
  applyRenew: (companyId, response, fileBase64) => ipcRenderer.invoke("company-renew-apply", companyId, response, fileBase64),
  attachExisting: (existingDir, response, fileBase64) => ipcRenderer.invoke("company-attach-existing", existingDir, response, fileBase64),
  switch: (targetId, opts) => ipcRenderer.invoke("company-switch", targetId, opts),
  tombstone: (id, reason, confirmMst) => ipcRenderer.invoke("company-tombstone", id, reason, confirmMst),
  reattach: (id) => ipcRenderer.invoke("company-reattach", id),
  quitApp: () => ipcRenderer.send("app-quit")
});

// O04 Recovery (HAKR1/HAKRA1 — tắt trên bản production khi policy qa=false)
contextBridge.exposeInMainWorld("hakRecoveryO04", {
  status: () => ipcRenderer.invoke("o04-status"),
  request: (scope, mst) => ipcRenderer.invoke("o04-request", scope, mst),
  resetInstallAdmin: (responseToken, username, newPassword, confirmation) => ipcRenderer.invoke("o04-reset-install-admin", responseToken, username, newPassword, confirmation),
  companyStatus: () => ipcRenderer.invoke("o04-company:status"),
  requestCompany: (username) => ipcRenderer.invoke("o04-company:request", username),
  applyCompany: (payload) => ipcRenderer.invoke("o04-company:apply", payload)
});
