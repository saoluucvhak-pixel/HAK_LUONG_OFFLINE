"use strict";
// Cập nhật giấy phép ngay trong app khi HAK đổi thông tin công ty hoặc gia hạn: người dùng (quyền quản trị) lấy mã yêu cầu HAK4. MỚI, gửi HAK,
// nhận lại HAKA4 + .haksetup rồi nạp. Giấy phép cũ giữ nguyên cho tới khi bản mới được xác minh đầy đủ (chữ ký, đúng app và máy, còn hạn).
// Kênh IPC riêng (không qua store-save), yêu cầu quyền system.admin; xong main đồng bộ hồ sơ công ty từ giấy phép mới.
const fs = require("node:fs");
const path = require("node:path");
const company = require("./company");
const P = require("./protocol");
const fail = (error) => ({ ok: false, error });

function register({ ipcMain, guard, update, service, storage, sig, store }) {
  ipcMain.handle("hak-license-update:request", (e) => {
    const denied = guard.deny(e, "system.admin");
    if (denied) return fail(denied);
    try { return { ok: true, ...update().request({ fresh: true }) }; }
    catch (err) { return fail("Không tạo được mã yêu cầu: " + String(err && err.message || err)); }
  });
  ipcMain.handle("hak-license-update:apply", (e, response, fileBase64) => {
    const denied = guard.deny(e, "system.admin");
    if (denied) return fail(denied);
    let licFile = "", bakFile = "", journalFile = "", hadPrev = false;
    try {
      if (typeof response !== "string" || response.length > 512) throw new P.LicenseError("Dán mã phản hồi HAKA4 do HAK cấp.");
      if (typeof fileBase64 !== "string" || !fileBase64 || fileBase64.length > 60000) throw new P.LicenseError("Chọn file .haksetup do HAK cấp cho bản này.");
      const licDir = store && store().dir ? store().dir : "";
      if (licDir) {
        licFile = path.join(licDir, "license.hak");
        bakFile = path.join(licDir, "license.hak.bak");
        journalFile = path.join(licDir, "renewal-journal.json");
        hadPrev = fs.existsSync(licFile);
        if (hadPrev) fs.copyFileSync(licFile, bakFile);
        fs.writeFileSync(journalFile, JSON.stringify({ state: "IN_PROGRESS", at: new Date().toISOString() }, null, 2));
      }
      const done = update().activate(response, Buffer.from(fileBase64, "base64"));
      const synced = company.sync({ service: service(), storage: storage(), sig });
      if (journalFile) fs.writeFileSync(journalFile, JSON.stringify({ state: "COMMITTED", at: new Date().toISOString(), expiresAt: done.expiresAt }, null, 2));
      if (bakFile && fs.existsSync(bakFile)) { try { fs.unlinkSync(bakFile); } catch (e0) {} }
      return { ok: true, expiresAt: done.expiresAt, changed: synced.changed || [], codeKept: synced.codeKept || "" };
    } catch (err) {
      if (hadPrev && bakFile && fs.existsSync(bakFile) && licFile) {
        try {
          fs.copyFileSync(bakFile, licFile);
          fs.writeFileSync(journalFile, JSON.stringify({ state: "ROLLED_BACK", at: new Date().toISOString(), error: err && err.message }, null, 2));
        } catch (e1) { /* best effort rollback */ }
      }
      return fail(err instanceof P.LicenseError ? err.message : "Không cập nhật được giấy phép: " + String(err && err.message || err));
    }
  });
}
module.exports = { register };
