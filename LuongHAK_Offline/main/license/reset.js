"use strict";
// Khôi phục mật khẩu quản trị bằng phản hồi cấp phép của HAK (khi quên mật khẩu và mất mã khôi phục).
// Dùng ĐÚNG bộ kiểm tra cấp phép v4: mã HAKA4 + file .haksetup khớp yêu cầu còn chờ, chữ ký HAK, đúng app + đúng máy, còn hạn.
// Mỗi lần mở màn "Quên mật khẩu quản trị" tạo một yêu cầu HAK4 MỚI, lưu riêng (reset-pending.hakreq) — không dùng chung với yêu cầu kích hoạt,
// nên phản hồi cấp cho lần kích hoạt không dùng lại được. Quyền đặt lại dùng đúng MỘT lần: yêu cầu chờ bị xóa ngay khi xác minh xong.
// Toàn bộ chạy ở tiến trình chính (kênh IPC riêng, không qua kênh lưu dữ liệu chung); phần thuần này không gọi Electron nên kiểm thử đơn vị được.
const crypto = require("node:crypto");
const P = require("./protocol");
const PERM = require("../../core/permissions.js");
const ACCESS = require("../../core/access-mode.js");
const company = require("./company");

const RESET_MAX_AGE_S = 3 * 86400; // yêu cầu chờ quá 3 ngày thì phải tạo mã mới
const MAX_FAILS = 5, LOCK_S = 30;
const AUDIT_ACTION = "AUTH_RESET_BY_LICENSE";

const makeCredential = (secret) => {
  const salt = crypto.randomBytes(16).toString("hex"), iter = PERM.ITER;
  return { salt, iter, hash: crypto.pbkdf2Sync(secret, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") };
};
const fail = (error) => ({ ok: false, error });

function createReset({ publicKey, store, machine, now, product }) {
  const clock = now || (() => Math.floor(Date.now() / 1000)), productId = product || P.PRODUCT;
  let fails = 0, lockedUntil = 0;
  return {
    /** Yêu cầu HAK4 mới cho lần đặt lại này (thay yêu cầu chờ cũ nếu có). */
    request() {
      const session = P.newSession(machine(), productId);
      store.savePending(session, clock());
      return { wire: session.wire, machine: machine(), product: productId };
    },
    /**
     * Đặt lại mật khẩu cho tài khoản Admin `input.username` trong `db`. Kiểm tra đầu vào TRƯỚC khi dùng quyền (không phí phản hồi của HAK vì gõ sai),
     * rồi xác minh phản hồi + file, xóa yêu cầu chờ (dùng một lần) và trả bản dữ liệu mới. Không ghi đĩa: bên gọi lưu và, nếu lưu hỏng, phải xin mã mới.
     */
    apply(db, input) {
      const t = clock();
      if (lockedUntil > t) return fail("Nhập sai quá " + MAX_FAILS + " lần — chờ " + (lockedUntil - t) + " giây");
      const mode = ACCESS.mode(db);
      if (mode !== "legacy" && mode !== "account") return fail("Chỉ dùng được khi ứng dụng đang bật đăng nhập");
      const name = input && typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
      const user = name && ACCESS.accounts(db).find((u) => String(u.tenDangNhap).trim().toLowerCase() === name);
      if (!user || user.vaiTro !== "admin") return fail("Không có tài khoản quản trị tên này");
      const password = input.password;
      if (typeof password !== "string" || password.length > 256) return fail("Mật khẩu không hợp lệ");
      const bad = PERM.validatePassword(password);
      if (bad) return fail(bad);
      if (password !== input.confirmPassword) return fail("Hai lần nhập mật khẩu không khớp");
      const pending = store.readPending();
      if (!pending) return fail("Chưa có mã yêu cầu. Hãy mở lại màn Quên mật khẩu quản trị để tạo mã mới.");
      if (t - pending.createdAt > RESET_MAX_AGE_S || pending.createdAt > t + 60) { store.clearPending(); return fail("Mã yêu cầu đã hết hạn. Hãy tạo mã yêu cầu mới."); }
      const file = Buffer.from(typeof input.file === "string" ? input.file : "", "base64");
      let opened;
      try {
        P.verifyResponse(input.response, publicKey, pending.session);
        opened = P.openSetup(file, publicKey, pending.session, machine(), { now: t, product: productId });
      } catch (e) {
        if (!(e instanceof P.LicenseError)) throw e;
        if (++fails >= MAX_FAILS) { lockedUntil = t + LOCK_S; fails = 0; }
        return fail(e.message);
      }
      fails = 0;
      // Đối chiếu mã số thuế: file phục hồi phải mang thông tin công ty và MST phải khớp dữ liệu hiện có (chặn dùng file của công ty khác).
      // Không tiêu hao quyền (yêu cầu chờ giữ nguyên) vì lỗi nằm ở file HAK cấp, không phải do gõ sai.
      const parsed = company.parse(opened.config), licMst = parsed.ok && parsed.profile ? parsed.profile["Mã số thuế"] : "";
      if (!licMst) return fail("File phục hồi cần có thông tin công ty kèm mã số thuế để đối chiếu với dữ liệu. Xin HAK cấp lại bằng HTML có thông tin công ty.");
      const dbMst = ((db.congty || [])[0] || {})["Mã số thuế"], conflict = company.mstConflict(opened.config, dbMst);
      if (conflict) return fail(conflict);
      const mstNote = String(dbMst || "").trim() ? "MST khớp dữ liệu (" + licMst + ")" : "MST dữ liệu trống nên chưa đối chiếu được (giấy phép: " + licMst + ")";
      store.clearPending(); // dùng một lần
      const stamp = new Date(t * 1000).toISOString();
      const next = { ...db };
      next.nguoidung = (db.nguoidung || []).map((u) => (u === user ? { ...u, ...makeCredential(password), khoa: false, phaiDoiMK: false, doiMKLuc: stamp } : u));
      next.auditlog = (db.auditlog || []).concat({ luc: stamp, nguoi: "#license", thaoTac: AUDIT_ACTION, chiTiet: "Đặt lại mật khẩu quản trị " + user.tenDangNhap + " bằng phản hồi cấp phép của HAK; " + mstNote });
      return { ok: true, next, user: user.tenDangNhap };
    }
  };
}
module.exports = { createReset, makeCredential, AUDIT_ACTION, RESET_MAX_AGE_S };
