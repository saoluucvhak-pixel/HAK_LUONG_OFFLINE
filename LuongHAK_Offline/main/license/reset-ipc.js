"use strict";
// Kênh IPC RIÊNG cho "Quên mật khẩu quản trị" (trước đăng nhập nên không có quyền để kiểm; bằng chứng là phản hồi cấp phép của HAK).
// Chỉ nhận từ trang index.html chính của app (guard.trusted). Main tự đọc dữ liệu từ kho, tự xác minh, tự ghi — renderer chỉ gửi mã phản hồi, file, tên Admin, mật khẩu mới.
// Không dùng store-save/store-save-delta nên không đi qua write-policy chung; mọi kiểm tra nằm ở main/license/reset.js.
const fail = (error) => ({ ok: false, error });

function register({ ipcMain, guard, reset, storage, accessMode, busy, sig, usersChanged }) {
  ipcMain.handle("hak-reset:request", (e) => {
    if (!guard.trusted(e)) return fail("Nguồn lệnh không hợp lệ");
    try {
      const mode = accessMode();
      if (mode !== "legacy" && mode !== "account") return fail("Chỉ dùng được khi ứng dụng đang bật đăng nhập");
      return { ok: true, ...reset().request() };
    } catch (err) { return fail("Không tạo được mã yêu cầu: " + String(err && err.message || err)); }
  });
  ipcMain.handle("hak-reset:apply", (e, input) => {
    if (!guard.trusted(e)) return fail("Nguồn lệnh không hợp lệ");
    try {
      const wait = busy();
      if (wait) return fail(wait);
      const store = storage(), loaded = store.load();
      if (!loaded || !loaded.ok) return fail("Kho dữ liệu cần được khôi phục trước");
      const signature = String(sig());
      const saved = loaded.text ? JSON.parse(loaded.text) : {};
      const result = reset().apply(saved, input && typeof input === "object" ? input : {});
      if (!result.ok) return result;
      const done = store.save(JSON.stringify(result.next), result.next, null, signature);
      if (done !== true) return fail("Đã xác minh nhưng không lưu được (" + String(done || "lỗi ghi") + "). Quyền đã dùng, hãy tạo mã yêu cầu mới.");
      usersChanged();
      guard.revokeUser(result.user); // thu hồi mọi phiên + xóa đếm khóa cũ của Admin vừa đặt lại mật khẩu
      return { ok: true, user: result.user };
    } catch (err) { return fail(String(err && err.message || err)); }
  });
}
module.exports = { register };
