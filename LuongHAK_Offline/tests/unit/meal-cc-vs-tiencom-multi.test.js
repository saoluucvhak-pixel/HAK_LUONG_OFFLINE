// A02 — Tiền cơm có HAI cơ chế riêng: công CC (chấm công) và chứng từ Suất cơm (bảng tiencom). Kiểm thử nhiều nhân viên, nhiều kỳ,
// ca không có công cơm, và bảo đảm công CC không bị đánh đồng với chứng từ Suất cơm. Đơn giá HT.01 = 20.000 đ/ngày (fixtures/build.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../../engine.js");
const OPS = require("../../core/reporting/ops-reports.js");
const HR = require("../../hr.js");
const { baseDb, staff } = require("../fixtures/build.js");

const cc = (ma, ky, days) => Object.assign({ "Kỳ": ky, "Mã NV": ma, "Hình thức công": "CC" }, days);
function mkDb() {
  const db = baseDb();
  db.nhansu = ["A", "B", "C", "D"].map((ma) => staff({ "Mã nhân viên": ma, "Mã hỗ trợ": "HT.01" }));
  db.chamcong = [cc("A", "2026-09", { "01": 1, "02": 1, "03": 1 }), cc("A", "2026-10", { "01": 1 }), cc("B", "2026-09", { "01": 1 })];
  db.tiencom = [
    { "Ngày": "2026-09-10", "Mã NV": "A", "Số suất cơm": 2 },                              // riêng (không có CC ngày 10) → +2
    { "Ngày": "2026-09-02", "Mã NV": "A", "Số suất cơm": 1, "Suất bổ sung": "Có" },        // trùng CC, đã xác nhận bổ sung → +1
    { "Ngày": "2026-09-01", "Mã NV": "B", "Số suất cơm": 1 },                              // trùng CC chưa xác nhận → chờ, không tính
    { "Ngày": "2026-09-05", "Mã NV": "C", "Số suất cơm": 3 },                              // chỉ có chứng từ, không có công CC → +3
    { "Ngày": "2026-10-04", "Mã NV": "A", "Số suất cơm": 4 }                               // kỳ khác
  ];
  return db;
}
const bl = (kq, ma) => kq.bangluong.find((r) => r["Mã NV"] === ma);

test("MEAL-01 nhiều nhân viên kỳ 09/2026: tiền cơm = (công CC + suất riêng + suất bổ sung) × đơn giá; dòng trùng chưa xác nhận không tính", () => {
  const kq = E.tinhBangLuong(mkDb(), 2026, 9, "to", { quyChe: "2026" });
  assert.equal(bl(kq, "A")["Ngày cơm"], 3 + 2 + 1); assert.equal(bl(kq, "A")["Tiền cơm"], 6 * 20000);
  assert.equal(bl(kq, "B")["Ngày cơm"], 1);         assert.equal(bl(kq, "B")["Tiền cơm"], 1 * 20000);
  assert.equal(bl(kq, "C")["Ngày cơm"], 3);         assert.equal(bl(kq, "C")["Tiền cơm"], 3 * 20000);
  assert.ok(kq.inputErrors.some((m) => /^B: 1\/9/.test(m) && /Suất bổ sung/.test(m)), "dòng trùng chưa xác nhận phải được báo");
});
test("MEAL-02 nhân viên không có công CC lẫn chứng từ cơm → 0 ngày cơm, 0 đồng; kỳ khác không lẫn sang", () => {
  const db = mkDb(), kq9 = E.tinhBangLuong(db, 2026, 9, "to", { quyChe: "2026" });
  assert.equal(bl(kq9, "D")["Ngày cơm"], 0); assert.equal(bl(kq9, "D")["Tiền cơm"], 0);
  const kq10 = E.tinhBangLuong(db, 2026, 10, "to", { quyChe: "2026" });
  assert.equal(bl(kq10, "A")["Ngày cơm"], 1 + 4); assert.equal(bl(kq10, "A")["Tiền cơm"], 5 * 20000);
  assert.equal(bl(kq10, "C")["Ngày cơm"], 0); assert.equal(bl(kq10, "C")["Tiền cơm"], 0);
});
test("MEAL-03 công CC KHÔNG phải chứng từ Suất cơm: báo cáo Suất cơm phân biệt nguồn và tổng khớp bảng lương", () => {
  const db = mkDb(), kq = E.tinhBangLuong(db, 2026, 9, "to", { quyChe: "2026" });
  const vm = OPS.build("SUAT_COM", db, { nam: 2026, thang: 9, tenCongTy: "CÔNG TY TEST", ngay: "01/10/2026", nguoiLap: "ketoan", hr: HR, num: E.num, money: E.money, homNay: "2026-10-14" });
  const det = vm.extras.find((s) => s.name === "DoiChieuSuatCom").rows;
  const nguon = (ma, n) => det.filter((r) => r["Mã NV"] === ma && r["Nguồn"] === n).reduce((s, r) => s + r["Số suất tính lương"], 0);
  assert.equal(nguon("A", "Công CC"), 3); assert.equal(nguon("A", "Suất nhập riêng"), 2); assert.equal(nguon("A", "Suất bổ sung"), 1);
  assert.equal(nguon("B", "Dòng trùng chờ xử lý"), 0);
  ["A", "B", "C"].forEach((ma) => assert.equal(vm.rows.find((r) => r["Mã NV"] === ma)["Tổng suất"], bl(kq, ma)["Ngày cơm"], "báo cáo = bảng lương cho " + ma));
  assert.ok(!vm.rows.some((r) => r["Mã NV"] === "D"), "NV không có cơm không xuất hiện");
});
