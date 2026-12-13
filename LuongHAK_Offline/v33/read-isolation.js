// Cô lập dữ liệu đọc theo trạng thái xác thực và quyền phiên (V3.3 §04, §09, §18.3, TC-09, LU-05).
// - Trước đăng nhập: chỉ trả metadata khởi tạo (congty cơ bản, chế độ truy cập, danh sách tên đăng nhập không kèm hash/salt),
//   tuyệt đối KHÔNG trả dữ liệu nhân sự, hợp đồng, chấm công, bảng lương, kỳ chốt hay thanh toán.
// - Sau đăng nhập: lọc bảng theo quyền của phiên (hr.view, payroll.view, input.view) và ẩn hash mật khẩu của tài khoản khác.
// - Khi lưu toàn phần (store-save fallback): bảo toàn các bảng/trường bị ẩn trên đĩa để không bao giờ ghi đè mất dữ liệu.
"use strict";

// Tên bảng THỰC TẾ của kho dữ liệu (app-src/00-mo-dau-dinh-nghia-bang.js, main/write-policy.js).
// canhan = CCCD/thông tin cá nhân (chỉ hr.view); nhansu = tên bảng cũ của dữ liệu đời trước (giữ tương thích ngược).
// quyenloiphep (quỹ phép năm) và các bảng phúc lợi/cấp phát theo nhân viên (benefitAssignments, benefitIssues, benefitAdjustments) cũng là dữ liệu nhân sự.
const HR_TABLES = ["nhanvien", "nhanthan", "nghiepvu_nhansu", "hopdong", "canhan", "nhansu", "quyenloiphep", "benefitAssignments", "benefitIssues", "benefitAdjustments"];
// chitiethd (phụ lục/chi tiết lương hợp đồng) và thanhtoan (tài khoản ngân hàng): hr.view HOẶC payroll.view/payroll.calc đọc được; thiếu cả hai thì ẩn.
// congtac / nghiphep / nghiom: kế toán lương cần để tính công, nhưng tài khoản không có hr.view lẫn quyền lương thì không đọc được.
const HR_OR_PAYROLL_TABLES = ["chitiethd", "thanhtoan", "congtac", "nghiphep", "nghiom"];
const PAYROLL_TABLES = ["ttluong", "kyluong", "kyluong_lichsu"];
// Phiếu duyệt bảng lương (người lập/người duyệt/mã băm kỳ): chỉ phiên có payroll.view, payroll.calc hoặc payroll.approve đọc được (v2.1.55).
const PAYROLL_APPROVAL_TABLES = ["payrollApprovals"];
const INPUT_TABLES = ["chamcong", "sanluong", "bandam", "psluong", "ungluong", "tiencom", "_inputReviews", "productionAttendance", "sl_chuyenky"];
// Thưởng/trừ, tạm ứng, suất cơm: người xem được bảng lương (payroll.view/payroll.calc) cũng cần đọc để đối chiếu → chỉ ẩn khi thiếu CẢ input.view lẫn quyền lương.
// productionAttendance (công theo sản lượng) và sl_chuyenky (sản lượng chuyển kỳ) cũng cần cho tính lương.
const INPUT_OR_PAYROLL_TABLES = ["psluong", "ungluong", "tiencom", "productionAttendance", "sl_chuyenky"];
const BOOTSTRAP_SCALARS = ["schemaVersion", "migVersion", "caiDatTruyCap", "namLuuTru"];

function stripUserSecrets(u) {
  if (!u || typeof u !== "object") return u;
  const copy = Object.assign({}, u);
  delete copy.hash;
  delete copy.salt;
  delete copy.iter;
  delete copy.resetCode;
  return copy;
}

function stripBaomatSecrets(list) {
  if (!Array.isArray(list)) return [];
  return list.map((b) => {
    if (!b || typeof b !== "object") return b;
    const copy = Object.assign({}, b);
    if (copy.khoiPhuc && typeof copy.khoiPhuc === "object") {
      copy.khoiPhuc = { hasCode: !!copy.khoiPhuc.hash, taoLuc: copy.khoiPhuc.taoLuc || null };
    }
    return copy;
  });
}

function sanitizePreAuthDoc(doc) {
  const src = doc && typeof doc === "object" ? doc : {};
  const out = { _preAuthBootstrap: true };
  for (const k of BOOTSTRAP_SCALARS) {
    if (src[k] !== undefined) out[k] = src[k];
  }
  if (src.schemaVersion >= 5 || src._inputReviews !== undefined) {
    out._inputReviews = []; // Giữ cấu trúc schema trước đăng nhập, chỉ nạp các dòng đã duyệt sau khi kiểm quyền input.view.
  }
  if (Array.isArray(src.congty)) {
    out.congty = src.congty.map((c) => {
      if (!c || typeof c !== "object") return {};
      const safe = {};
      for (const f of ["id", "Tên công ty", "Mã số thuế", "Địa chỉ", "Điện thoại", "Email", "Website", "Người đại diện", "Chức vụ", "ten", "mst"]) {
        if (c[f] !== undefined) safe[f] = c[f];
      }
      return safe;
    });
  }
  if (Array.isArray(src.baomat)) out.baomat = stripBaomatSecrets(src.baomat);
  if (Array.isArray(src.nguoidung)) out.nguoidung = src.nguoidung.map(stripUserSecrets);
  return out;
}

function hiddenTablesForPerms(perms) {
  const p = Array.isArray(perms) ? perms : [];
  const hidden = new Set();
  if (!p.includes("hr.view")) HR_TABLES.forEach((t) => hidden.add(t));
  const payrollReader = p.includes("payroll.view") || p.includes("payroll.calc");
  if (!payrollReader) PAYROLL_TABLES.forEach((t) => hidden.add(t));
  if (!payrollReader && !p.includes("payroll.approve")) PAYROLL_APPROVAL_TABLES.forEach((t) => hidden.add(t));
  if (!p.includes("hr.view") && !payrollReader) HR_OR_PAYROLL_TABLES.forEach((t) => hidden.add(t));
  if (!p.includes("input.view")) {
    INPUT_TABLES.forEach((t) => { if (!(payrollReader && INPUT_OR_PAYROLL_TABLES.includes(t))) hidden.add(t); });
  }
  return hidden;
}

function filterDocForSession(doc, session) {
  const src = doc && typeof doc === "object" ? doc : {};
  if (!session) return sanitizePreAuthDoc(src);
  const perms = Array.isArray(session.perms) ? session.perms : [];
  const hidden = hiddenTablesForPerms(perms);
  const isAdmin = perms.includes("system.admin");
  const selfName = String(session.user || "").trim().toLowerCase();
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (hidden.has(k)) continue;
    if (k === "nguoidung" && Array.isArray(v)) {
      out.nguoidung = v.map((u) => {
        const isSelf = u && String(u.tenDangNhap || "").trim().toLowerCase() === selfName;
        return (isAdmin || isSelf) ? u : stripUserSecrets(u);
      });
    } else if (k === "baomat" && Array.isArray(v)) {
      out.baomat = isAdmin ? v : stripBaomatSecrets(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function mergePreservingHidden(incomingDoc, diskDoc, session) {
  if (!incomingDoc || typeof incomingDoc !== "object" || !diskDoc || typeof diskDoc !== "object") return incomingDoc;
  if (!session) return incomingDoc;
  const perms = Array.isArray(session.perms) ? session.perms : [];
  const hidden = hiddenTablesForPerms(perms);
  const isAdmin = perms.includes("system.admin");
  // Phiên khôi phục (đặt lại Admin bằng mã): renderer được phép thay baomat + mật khẩu Admin được chọn, nhưng KHÔNG được làm mất bí mật của tài khoản khác
  const recovery = !!session.recovery;
  const merged = Object.assign({}, incomingDoc);
  delete merged._preAuthBootstrap;
  for (const tbl of hidden) {
    if (diskDoc[tbl] !== undefined) merged[tbl] = diskDoc[tbl];
  }
  if (!isAdmin && !recovery && Array.isArray(diskDoc.baomat)) {
    merged.baomat = diskDoc.baomat;
  }
  if ((!isAdmin || recovery) && Array.isArray(merged.nguoidung) && Array.isArray(diskDoc.nguoidung)) {
    const byName = new Map(diskDoc.nguoidung.map((u) => [String(u.tenDangNhap || "").trim().toLowerCase(), u]));
    merged.nguoidung = merged.nguoidung.map((u) => {
      if (!u || u.hash) return u;
      const orig = byName.get(String(u.tenDangNhap || "").trim().toLowerCase());
      if (!orig) return u;
      // Giữ đúng THỨ TỰ khóa của bản trên đĩa: write-policy băm JSON.stringify theo thứ tự khóa để phát hiện tài khoản bị sửa.
      const restored = {};
      for (const k of Object.keys(orig)) restored[k] = (k === "salt" || k === "iter" || k === "hash" || k === "resetCode") ? orig[k] : (k in u ? u[k] : orig[k]);
      for (const k of Object.keys(u)) if (!(k in restored)) restored[k] = u[k];
      return restored;
    });
  }
  return merged;
}

module.exports = {
  HR_TABLES,
  HR_OR_PAYROLL_TABLES,
  PAYROLL_TABLES,
  PAYROLL_APPROVAL_TABLES,
  INPUT_TABLES,
  INPUT_OR_PAYROLL_TABLES,
  sanitizePreAuthDoc,
  hiddenTablesForPerms,
  filterDocForSession,
  mergePreservingHidden
};
