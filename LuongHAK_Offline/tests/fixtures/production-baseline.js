"use strict";
// Dữ liệu giả lập ĐẦY ĐỦ cho kiểm thử nâng cấp production (A03/A04): mọi bảng áp dụng đều có nội dung thật; kỳ lương đã chốt được tạo
// bằng đúng luồng nghiệp vụ (HR.staffForPayroll → engine.tinhBangLuong → payroll-close.buildSnapshot/close/reopen), không chèn JSON tay.
// Không có CCCD/STK/lương thật: mọi số định danh là giá trị giả lập rõ ràng.
const { fixture } = require("./production-carry");
const HR = require("../../hr.js"), E = require("../../engine.js"), CLS = require("../../core/payroll-close.js"), CARRY = require("../../core/production-carry.js");

const cc = (ma, ky, ht, days) => Object.assign({ "Kỳ": ky, "Mã NV": ma, "Hình thức công": ht }, days);
/** Tính + chốt một kỳ bằng luồng nghiệp vụ thật. Trả về bản chốt đã ghi vào db.kyluong. */
function closePeriod(db, ky, meta) {
  const y = +ky.slice(0, 4), m = +ky.slice(5, 7), qc = E.quyCheBuChinhThuc(db.dm_quychebu, y, m), method = qc && qc["Cách bù"];
  const sp = HR.staffForPayroll(db, y, m), sl = HR.sanLuongKy(db, y, m, "sanluong"), bd = HR.sanLuongKy(db, y, m, "bandam");
  const carry = CARRY.prepare(db, ky, sp.list, sl.rows, method, { quyChe: "2026" });
  const kq = E.tinhBangLuong(Object.assign({}, carry.data, { bandam: bd.rows }), y, m, method, { quyChe: "2026", suppressProduction: carry.suppress });
  if (!kq.bangluong.length) throw new Error("Kỳ " + ky + " không có bảng lương để chốt: " + JSON.stringify(kq.canhbao || kq.inputErrors));
  const snap = CLS.buildSnapshot(db, ky, kq, carry.staff, Object.assign({ buTheoNgay: method, quyChe: "2026", engineVersion: E.ENGINE_VERSION, user: "ketoan" }, meta || {}));
  return CLS.close(db, snap);
}
function baseline() {
  const d = fixture();
  d.schemaVersion = 2; d.auditlog = []; d.baomat = [];
  d.chitiethd.forEach((r) => { r["Hỗ trợ"] = "HT.01"; });            // tiền cơm = ngày cơm × 20.000 (HT.01)
  d.canhan = [{ "Mã NV": "A", "Số CCCD": "000000000001", "Ngày sinh": "1990-01-15", "Giới tính": "Nam", "Mã số thuế": "0000000001", "Số sổ BHXH": "TEST-0001", "Hiệu lực từ": "2026-01-01" }];
  d.thanhtoan = [{ "Mã NV": "A", "Số tài khoản": "000000001", "Tên ngân hàng": "NGAN HANG THU NGHIEM", "Chi nhánh": "Giả lập", "Hiệu lực từ": "2026-01-01" }];
  d.nhanthan = [{ "Mã NV": "A", "Họ tên nhân thân": "Người phụ thuộc thử", "Quan hệ": "Con", "Ngày sinh": "2015-05-05", "Đăng ký phụ thuộc": "Có", "Trạng thái đăng ký": "Đã đăng ký", "Giảm trừ từ tháng": "2026-01", "Hiệu lực từ": "2026-01-01" }];
  d.chamcong = [
    cc("A", "2026-09", "BT", { "01": 1, "02": 1, "03": 1, "04": 1, "05": 1 }), cc("B", "2026-09", "BT", { "01": 1, "02": 1 }),
    cc("A", "2026-09", "CC", { "01": 1, "02": 1, "03": 1 }), cc("B", "2026-09", "CC", { "01": 1 }),
    cc("A", "2026-09", "TC", { "04": 2 }),
    cc("C", "2026-10", "BT", { "01": 1, "02": 1 }), cc("C", "2026-10", "CC", { "01": 1 })
  ];
  d.sanluong = [{ "Phiếu cân": "P9", "Ngày cân": "2026-09-01", "KL hàng (Tấn)": 10, "Mã phòng ban": "02.01" }, { "Phiếu cân": "P10", "Ngày cân": "2026-10-01", "KL hàng (Tấn)": 6, "Mã phòng ban": "02.01" }];
  d.bandam = [{ "Phiếu cân": "BD9", "Ngày cân": "2026-09-02", "KL hàng (Tấn)": 5, "Mã phòng ban": "02.01" }];
  d.psluong = [{ "Ngày hạch toán": "2026-09-28", "Số chứng từ": "PS-0001", "Mã NV": "A", "Diễn giải": "Thưởng thử", "Thưởng": 100000, "Thu nhập khác": 0, "Trừ khác": 0 },
    { "Ngày hạch toán": "2026-09-28", "Số chứng từ": "PS-0002", "Mã NV": "B", "Diễn giải": "Khoản trừ thử", "Thưởng": 0, "Thu nhập khác": 50000, "Trừ khác": 20000 },
    { "Ngày hạch toán": "2026-10-05", "Số chứng từ": "PS-0003", "Mã NV": "C", "Diễn giải": "Thưởng kỳ mở", "Thưởng": 70000, "Thu nhập khác": 0, "Trừ khác": 0 }];
  d.ungluong = [{ "Ngày hạch toán": "2026-09-15", "Số chứng từ": "TU-0001", "Mã NV": "A", "Diễn giải": "Tạm ứng thử", "Tạm ứng": 200000 }, { "Ngày hạch toán": "2026-10-06", "Số chứng từ": "TU-0002", "Mã NV": "C", "Diễn giải": "Tạm ứng kỳ mở", "Tạm ứng": 150000 }];
  d.tiencom = [
    { "Ngày": "2026-09-10", "Mã NV": "A", "Số suất cơm": 2, "Ghi chú": "suất riêng, không có công CC ngày 10" },
    { "Ngày": "2026-09-01", "Mã NV": "A", "Số suất cơm": 1, "Ghi chú": "bổ sung, đã xác nhận", "Suất bổ sung": "Có" },
    { "Ngày": "2026-10-04", "Mã NV": "C", "Số suất cơm": 3, "Ghi chú": "kỳ mở" }
  ];
  // Kỳ 08/2026: chốt → mở chốt có lý do → chốt lại (tạo kyluong_lichsu bằng luồng thật). Kỳ 09/2026: chốt một lần. Kỳ 10/2026 để mở.
  d.chamcong.push(cc("A", "2026-08", "BT", { "01": 1, "02": 1 }), cc("B", "2026-08", "BT", { "01": 1 }), cc("A", "2026-08", "CC", { "01": 1, "02": 1 }));
  d.sanluong.push({ "Phiếu cân": "P8", "Ngày cân": "2026-08-01", "KL hàng (Tấn)": 8, "Mã phòng ban": "02.01" });
  d.tiencom.push({ "Ngày": "2026-08-03", "Mã NV": "B", "Số suất cơm": 1, "Ghi chú": "kỳ đã chốt, suất riêng" });
  closePeriod(d, "2026-08", { now: "2026-09-02T01:00:00.000Z" });
  CLS.reopen(d, "2026-08", "Điều chỉnh công thử nghiệm", { now: "2026-09-03T01:00:00.000Z", user: "ketoan" });
  closePeriod(d, "2026-08", { now: "2026-09-04T01:00:00.000Z" });
  closePeriod(d, "2026-09", { now: "2026-10-02T01:00:00.000Z" });
  return d;
}
module.exports = { baseline, closePeriod };
