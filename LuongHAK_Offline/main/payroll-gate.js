// ===== MAIN / PAYROLL-GATE — tiến trình chính TỰ tính lại kỳ lương từ dữ liệu để chặn chốt / xuất bảng lương lỗi (V9.2 mục XV) =====
// Không tin kết quả/trạng thái do renderer gửi: đọc dữ liệu (đã nhận hoặc trên đĩa), tính lại bằng đúng engine + hồ sơ nhân sự, rồi hỏi core/payroll-gate.js.
"use strict";
const E = require("../engine.js");
const HRM = require("../hr.js");
const GATE = require("../core/payroll-gate.js");
const PA = require("../core/production-alloc.js");
const CARRY = require("../core/production-carry.js");
const CLS = require("../core/payroll-close.js");
const PLG = require("../core/payment-ledger.js");

function parseKy(ky) { const m = String(ky || "").match(/^(\d{4})-(\d{2})$/); return m ? { nam: +m[1], thang: +m[2] } : null; }

/** Tính kỳ như app.js tinhLuong() (cùng hàm engine/hồ sơ). opts: { quyChe: "2026"|"1.7", bu: false|true|"daihiep"|"to" } */
/** Phương pháp bù mặc định khi người gọi không truyền `opts.bu`: lấy từ Quy chế bù sản lượng CHÍNH THỨC của kỳ ("to" | "daihiep"), không có thì false. */
function defaultBu(db, p) {
  const qc = E.quyCheBuChinhThuc((db && db.dm_quychebu) || [], p.nam, p.thang);
  const ma = qc && String(qc["Cách bù"] || "").trim();
  return ma === "to" || ma === "daihiep" ? ma : false;
}
function computeKy(db, ky, opts) {
  opts = opts || {};
  const p = parseKy(ky); if (!p) throw new Error("Kỳ không hợp lệ: " + ky);
  const bu = opts.bu === undefined ? defaultBu(db, p) : opts.bu;
  ["nhanvien", "hopdong", "chitiethd", "nhanthan", "thanhtoan", "canhan", "chamcong", "sanluong", "bandam", "psluong", "ungluong", "tiencom", "kyluong", "kyluong_lichsu", "nghiphep", "nghiom", "congtac"].forEach((k) => { if (db[k] === undefined || db[k] === null) db[k] = []; else if (!Array.isArray(db[k])) throw new Error("Bảng '" + k + "' sai cấu trúc (không phải danh sách) — không tính được kỳ"); });
  require("../core/input-review.js").assertReady(db, ky);
  const sp = HRM.staffForPayroll(db, p.nam, p.thang);
  require("../ui/leave-audit.js").applyExpiredNoBH(db, p.nam, p.thang, sp); // v2.1.4: hợp đồng đã hết hạn từ trước kỳ → không tính bảo hiểm (cùng quy tắc với app, xem ui/leave-audit.js)
  const slK = HRM.sanLuongKy(db, p.nam, p.thang, "sanluong"), bdK = HRM.sanLuongKy(db, p.nam, p.thang, "bandam");
  const carry = CARRY.prepare(db, ky, sp.list, slK.rows, bu, { quyChe: opts.quyChe || "2026" });
  const kq = E.tinhBangLuong(Object.assign({}, carry.data, { bandam: bdK.rows }), p.nam, p.thang, bu, { quyChe: opts.quyChe || "2026", suppressProduction: carry.suppress });
  CARRY.annotate(kq, carry.pay);
  kq.loiTyLeBH = GATE.insuranceRateIssues({ kq, staff: carry.staff, catalog: E.hieuLuc(db.dm_baohiem, "Mã bảo hiểm", p.nam, p.thang) }); // cùng kiểm tra với renderer, không tin kết quả renderer gửi
  const staffById = Object.fromEntries(carry.staff.map((x) => [x["Mã nhân viên"], x]));
  kq.bangluong.forEach((row) => {
    const x = staffById[row["Mã NV"]] || {};
    row["HTTT"] = x["HTTT"] || ""; row["Số tài khoản"] = x["Số tài khoản"] || "";
    row["Ngân hàng"] = x["Tên Ngân hàng"] || ""; row["Người phụ thuộc"] = x["Người phụ thuộc"] || 0;
    row["Số HĐLĐ"] = x["Số HĐLĐ"] || ""; row["Mã PB"] = x["Mã PB"] || "";
  });
  kq.canhbao = sp.warn.concat(kq.canhbao);
  const unalloc = HRM.productionPayrollIssues(slK, bdK, kq.bangluong), allocErr = [];
  [["Sản lượng", "sanluong", slK], ["Bơm dăm", "bandam", bdK]].forEach(([ten, loai, k]) => {
    try {
      const pbOf = (ma, d) => (HRM.hienHanh(db, ma, d).pb || "");
      const al = PA.withDirect(k.alloc, k.direct.map((r) => ({ phieu: r["Phiếu cân"] || "", ngay: String(r["Ngày cân"] || "").slice(0, 10), kl: r["KL hàng (Tấn)"], ma: r["Mã NV"] })), pbOf, () => "", (pb) => HRM.refName(db, "dm_phongban", pb) || "");
      if (al && al.unallocated > 0.0005) unalloc.push(ten + ": " + Math.round(al.unallocated * 1000) / 1000 + (loai === "bandam" ? " xe" : " tấn") + " chưa phân bổ được cho ai");
    } catch (e) { allocErr.push(ten + ": " + String(e && e.message || e)); } // V10.1: FAIL-CLOSED — không phân bổ được thì CHẶN, không bỏ qua điều kiện
  });
  const extra = [];
  { // v2.1.4: cùng quy tắc chặn chốt như màn hình (người nghỉ / hợp đồng hết hạn chưa có Ngày chấm dứt mà vẫn nằm trong bảng lương)
    const bad = require("../ui/leave-audit.js").audit(db, p.nam, p.thang, { activeHD: HRM.activeHD, soCong: (v) => E.tachCong(v).soCong }).filter((x) => x.block);
    if (bad.length) extra.push({ code: "NGHI_VIEC_CHUA_CHAM_DUT", ten: "Nghỉ việc / hết hạn hợp đồng chưa có Ngày chấm dứt mà vẫn có trong bảng lương", items: bad.map((x) => x.ma + " " + x.ten + ": " + x.msg) });
  }
  if (unalloc.length) extra.push({ code: "SAN_LUONG_CHUA_PHAN_BO", ten: "Sản lượng chưa phân bổ hết", items: unalloc });
  if (allocErr.length) extra.push({ code: "PRODUCTION_ALLOCATION_ERROR", ten: "Không kiểm tra được phân bổ sản lượng (lỗi nguồn dữ liệu)", items: allocErr });
  return { kq, extra };
}
/** → [{code, ten, count, items}] (rỗng = được phép) */
function blockers(db, ky, opts) {
  let r;
  try { r = computeKy(db, ky, opts); }
  catch (e) { return [{ code: "PAYROLL_RECALCULATION_FAILED", ten: "Không tính lại được kỳ " + ky + " tại tiến trình chính", count: 1, items: [String(e && e.message || e)] }]; } // V10.1: lỗi engine ⇒ CHẶN
  return GATE.blockers(r.kq, r.extra);
}

const isPayrollFile = GATE.isPayrollFile;
const slug = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
/** Lấy kỳ YYYY-MM từ tên file (2026-09, 2026_09, 09-2026, 092026, T09_2026…) hoặc null */
function kyFromName(name) {
  const s = String(name || "");
  let m = s.match(/(20\d{2})[-_.]?(0[1-9]|1[0-2])(?!\d)/); if (m) return m[1] + "-" + m[2];
  m = s.match(/(?:^|[^\d])(0[1-9]|1[0-2])[-_.]?(20\d{2})(?!\d)/); if (m) return m[2] + "-" + m[1];
  return null;
}
// Báo cáo thanh toán (bảng thanh toán / kê chuyển khoản / tiền mặt / chi tiết thanh toán) CHỈ xuất từ kỳ ĐÃ CHỐT
const PAYMENT_FILE = /thanh ?toan|chuyen ?khoan|tien ?mat/i;
function isPaymentFile(name) { return PAYMENT_FILE.test(String(name || "")) || PAYMENT_FILE.test(slug(name)); }
/**
 * V10.1 — kiểm tra xuất file tại MAIN, FAIL-CLOSED. loadDb() → đối tượng dữ liệu hoặc ném lỗi.
 * Tên file không xác định kỳ / không đọc được dữ liệu / engine lỗi / thiếu bản chốt cho báo cáo thanh toán ⇒ CHẶN (không "không kiểm tra được thì cho qua").
 * @returns { ok:true } | { ok:false, code, message, blocked:[...] }
 */
function checkExport(name, loadDb, opts) {
  // loại trừ tên thương hiệu "LuongHAK_…" (sao lưu), danh mục "Mã lương", file mẫu "Mau_…" — không phải báo cáo bảng lương
  if (!GATE.requiresPayrollExportCheck(name)) return { ok: true };
  const ky = kyFromName(name);
  if (!ky) return { ok: false, code: "EXPORT_PERIOD_UNKNOWN", message: "Không xác định được kỳ lương từ tên file '" + name + "' — không thể kiểm tra, không cho xuất", blocked: [] };
  let d; try { d = loadDb(); } catch (e) { d = null; }
  if (!d || typeof d !== "object") return { ok: false, code: "EXPORT_DATA_UNAVAILABLE", message: "Không đọc được dữ liệu để kiểm tra kỳ " + ky + " — không cho xuất", blocked: [] };
  const closed = (d.kyluong || []).some((k) => k.ky === ky);
  if (closed) return { ok: true, closed: true };
  if (isPaymentFile(name)) return { ok: false, code: "EXPORT_NOT_CLOSED", message: "Báo cáo thanh toán chỉ xuất từ kỳ ĐÃ CHỐT — kỳ " + ky + " chưa chốt", blocked: [] };
  const o = Object.assign({ quyChe: ((d.congty || [])[0] || {})["Quy chế tính lương"] === "1.7" ? "1.7" : "2026" }, opts || {});
  const bl = blockers(d, ky, o);
  if (bl.length) return { ok: false, code: "EXPORT_BLOCKED", message: "Kỳ " + ky + " còn lỗi chặn: " + bl.map((b) => b.code + " ×" + b.count).join(", "), blocked: bl };
  return { ok: true, closed: false };
}
/**
 * V10.1 — MAIN kiểm tra bản chốt mà renderer gửi lên: (1) checksum kết quả khớp; (2) tính lại từ dữ liệu → từng nhân viên cùng Thu nhập/Thực lĩnh;
 * (3) kỳ có sản lượng cần bù thì phương pháp bù trong bản chốt phải là bản "Hiệu lực" của Quy chế bù sản lượng (không tin lựa chọn xem thử).
 * Trả về mảng lý do từ chối (rỗng = hợp lệ).
 */
function verifySnapshot(db, snap) {
  const why = [];
  if (!snap || !snap.kq || !Array.isArray(snap.kq.bangluong)) return ["bản chốt thiếu bảng lương"];
  try { if (snap.checksum && CLS.checksum(snap.kq) !== snap.checksum) why.push("checksum kết quả không khớp (bản chốt bị sửa sau khi tạo)"); } catch (e) { why.push("không tính được checksum: " + (e && e.message || e)); }
  let r; try { r = computeKy(db, snap.ky, { quyChe: snap.quyChe || "2026", bu: snap.buTheoNgay }); } catch (e) { return why.concat(["không tính lại được kỳ " + snap.ky + ": " + (e && e.message || e)]); }
  // So từng trường công khai và chỉ ra dòng sai. Các thuộc tính nội bộ của engine có thể khác giữa hai tiến trình.
  const equal = require("node:util").isDeepStrictEqual;
  ["bangluong", "bhxh", "tncn"].forEach((table) => {
    const expected = new Map((r.kq[table] || []).map((row) => [row["Mã NV"], row]));
    const received = new Map();
    const deltas = [];
    for (const row of snap.kq[table] || []) {
      const ma = row["Mã NV"];
      if (received.has(ma)) deltas.push(ma + " trùng dòng");
      received.set(ma, row);
    }
    for (const ma of new Set([...expected.keys(), ...received.keys()])) {
      const a = expected.get(ma), b = received.get(ma);
      if (!a || !b) { deltas.push(ma + (a ? " thiếu trong bản chốt" : " không có khi tính lại")); continue; }
      for (const field of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!field.startsWith("_") && !equal(a[field], b[field])) {
          const detail = typeof a[field] === "number" && typeof b[field] === "number" ?
            " (bản chốt " + b[field] + ", tính lại " + a[field] + ", lệch " + (b[field] - a[field]) + ")" : "";
          deltas.push(ma + " · " + field + detail);
        }
      }
    }
    if (deltas.length) why.push("chi tiết " + table + " khác kết quả tính lại: " + deltas.slice(0, 5).join(" | "));
  });
  const payments = PLG.reconciliation([], r.kq.bangluong, db.ttluong, snap.ky);
  payments.filter(row => row["Chờ chi cần điều chỉnh"] > 0).forEach(row => why.push(row["Mã NV"] + ": chứng từ chờ chi vượt số còn phải trả; điều chỉnh trước khi chốt lại."));
  why.push(...PLG.deficitRegister(db, snap.ky, r.kq.bangluong).errors);
  // Khi kiểm tra bản chốt mới, lấy bảng công ứng viên đang ghi, không đọc snapshot do renderer gửi.
  const active = Object.assign({}, db, { kyluong: (db.kyluong || []).filter(k => k.ky !== snap.ky) });
  const leave = require("../core/leave-reconciliation.js").reconcile(active, snap.ky);
  if (leave.blockers.length) why.push("công phép không khớp đơn nghỉ; hãy đối chiếu rồi tính lại");
  if (leave.quotaBlockers.length) why.push("vượt hạn mức phép năm theo Quyền lợi phép: " + leave.quotaBlockers.map(x => x.ma + " (" + x.excess + " ngày)").join(", "));
  const p = parseKy(snap.ky);
  if (p) {
    const qc = E.quyCheBuChinhThuc(db.dm_quychebu, p.nam, p.thang);
    const ma = qc && String(qc["Cách bù"] || "").trim();
    if (ma === "daihiep" || ma === "to") {
      if (String(snap.buTheoNgay) !== ma) why.push("phương pháp bù trong bản chốt (" + snap.buTheoNgay + ") khác phương pháp chính thức (" + ma + "); hãy tính lương lại");
    } else if (r.kq.bangluong.some((b) => b._ct && b._ct.laSanLuong)) {
      why.push("kỳ có sản lượng cần bù nhưng chưa có phương pháp bù CHÍNH THỨC hợp lệ");
    }
  }
  return why;
}
module.exports = { defaultBu, verifySnapshot, computeKy, blockers, isPayrollFile, isPaymentFile, kyFromName, parseKy, checkExport };
