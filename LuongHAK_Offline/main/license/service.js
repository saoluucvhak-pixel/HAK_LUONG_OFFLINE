"use strict";
// Dịch vụ cấp phép (thuần Node): tạo yêu cầu, nhận phản hồi + file, và KIỂM TRA LẠI toàn bộ ở mỗi lần chạy.
const P = require("./protocol");

const PENDING_MAX_AGE_S = 14 * 86400; // yêu cầu chưa được duyệt sau 14 ngày thì tạo mã mới
const CLOCK_TOLERANCE_S = 86400; // đồng hồ lùi quá 1 ngày so với lần chạy trước → chặn (chống chỉnh ngày để kéo dài hạn)
const SEEN_WRITE_EVERY_S = 3600;

function createService({ publicKey, store, machine, now, product, validateConfig }) {
  const clock = now || (() => Math.floor(Date.now() / 1000));
  const productId = product || P.PRODUCT;
  const verifyStored = () => {
    const stored = store.readLicense();
    if (!stored) return { ok: false, reason: "none", message: "Chưa kích hoạt." };
    if (!stored.session || typeof stored.session.wire !== "string" || typeof stored.session.secret !== "string" || typeof stored.authorization !== "string") return { ok: false, reason: "corrupt", message: "Giấy phép không hợp lệ." };
    const opened = P.openSetup(Buffer.from(stored.authorization, "base64"), publicKey, stored.session, machine(), { now: clock(), product: productId });
    // Đồng hồ bị chỉnh lùi: so với lần chạy thành công gần nhất (không vượt hạn dùng, nên đặt nhầm ngày xa rồi sửa lại không bị khóa oan)
    const t = clock(), rawSeen = store.readLastSeen();
    if (!rawSeen) return { ok: false, reason: "clock", message: "Thiếu tệp đồng hồ xác minh giấy phép." };
    const seen = Math.min(rawSeen, opened.expiresAt);
    if (t + CLOCK_TOLERANCE_S < seen) return { ok: false, reason: "clock", message: "Đồng hồ hệ thống đang lùi so với lần chạy trước." };
    if (t > seen + SEEN_WRITE_EVERY_S) store.writeLastSeen(t);
    return { ok: true, config: opened.config, expiresAt: opened.expiresAt, issuedAt: opened.issuedAt };
  };
  return {
    product: productId,
    /** Trạng thái hiện tại: { ok:true, config, expiresAt } hoặc { ok:false, reason: none|corrupt|expired|device|signature|request|invalid|error, message }. Không bao giờ ném lỗi. */
    status() {
      if (store.installMarkerTime() > 0) return { ok: false, reason: "reinstall", message: "Bộ cài mới cần được HAK phê duyệt." };
      try { return verifyStored(); }
      catch (e) { return { ok: false, reason: e instanceof P.LicenseError ? e.code : "error", message: e instanceof P.LicenseError ? e.message : "Không đọc được giấy phép đã lưu trên máy này." }; }
    },
    /** Mã yêu cầu của phiên. fresh=true (Setup, hoặc người dùng bấm tạo mới) luôn sinh nonce + cặp X25519 mới và thay phiên cũ. */
    request(opts) {
      const fresh = !!(opts && opts.fresh), m = machine();
      let pending = fresh ? null : store.readPending();
      if (pending && pending.createdAt < store.installMarkerTime()) pending = null; // cài lại sau yêu cầu cũ → bắt buộc yêu cầu mới
      if (pending) {
        try {
          const r = P.readRequest(pending.session.wire);
          if (r.machine !== m || r.product !== productId || clock() - pending.createdAt > PENDING_MAX_AGE_S || pending.createdAt > clock() + 60) pending = null;
        } catch (e) { pending = null; }
      }
      if (!pending) { const session = P.newSession(m, productId); store.savePending(session, clock()); pending = { session, createdAt: clock() }; }
      return { wire: pending.session.wire, machine: m, product: productId };
    },
    /** Cần CẢ mã HAKA4 lẫn file .haksetup khớp đúng yêu cầu còn chờ. Thành công mới ghi giấy phép và xóa yêu cầu chờ. */
    activate(response, file, opts) {
      const pending = store.readPending();
      if (!pending) throw new P.LicenseError("Chưa có mã yêu cầu cho lần kích hoạt này. Hãy tạo mã yêu cầu mới.");
      P.verifyResponse(response, publicKey, pending.session);
      const opened = P.openSetup(file, publicKey, pending.session, machine(), { now: clock(), product: productId });
      // validateConfig trả "" nếu ổn; chuỗi = từ chối; { message, code } = từ chối kèm mã (ví dụ "mst-confirm": cần người dùng xác nhận)
      const bad = validateConfig ? validateConfig(opened.config, opts) : "";
      if (bad) throw new P.LicenseError(typeof bad === "string" ? bad : bad.message, typeof bad === "string" ? "config" : bad.code);
      store.saveLicense(pending.session, file);
      if (!store.readLastSeen()) store.writeLastSeen(clock());
      store.clearPending();
      store.clearInstallMarker();
      return { ok: true, config: opened.config, expiresAt: opened.expiresAt };
    }
  };
}
module.exports = { createService, PENDING_MAX_AGE_S, CLOCK_TOLERANCE_S };
