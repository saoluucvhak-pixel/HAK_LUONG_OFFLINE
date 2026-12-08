// V4.0 · kiểm tra độc lập (số kỳ vọng tính tay, không lấy từ engine): lương, BHXH/BHYT/BHTN, thuế TNCN, tạm ứng, khấu trừ khác, thực lĩnh,
// và đối chiếu tổng lương − tổng khấu trừ = tổng thực lĩnh (trước làm tròn nghìn). Không đổi công thức.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../../engine.js");
const HR = require("../../hr.js");
const { baseDb, ccRow } = require("../fixtures/build.js");

function emp(db, id, ltt, lcb, bh, thue) {
  db.nhanvien.push({ "Mã NV": id, "Họ và tên": "NV " + id, "Trạng thái": "Đang làm việc" });
  db.hopdong.push({ "Mã NV": id, "Số HĐLĐ": "H" + id, "Ngày vào làm": "2025-01-01" });
  const r = { "Mã NV": id, "Số HĐLĐ": "H" + id, "Hiệu lực từ": "2025-01-01", "Mã lương": "TG1", "Lương thỏa thuận": String(ltt), "Thuế TNCN": thue };
  if (lcb) r["Lương cơ bản"] = String(lcb); if (bh) r["Mức đóng bảo hiểm"] = bh;
  db.chitiethd.push(r); db.chamcong.push(ccRow(id, 2026, 9));
}
function run(db) {
  const sp = HR.staffForPayroll(db, 2026, 9);
  return E.tinhBangLuong(Object.assign({}, db, { nhansu: sp.list }), 2026, 9, false).bangluong;
}
function build() {
  const db = baseDb(); db.nhanvien = []; db.hopdong = []; db.chitiethd = []; db.chamcong = [];
  emp(db, "B1", 40000000, 10000000, "BH01", "LT01"); // BH NLĐ 10,5% × 10tr = 1.050.000
  emp(db, "B2", 8000000, 0, "", "VL01");            // vãng lai 10%, không BH
  emp(db, "B3", 12000000, 0, "", "MT00");           // miễn thuế, không BH
  db.ungluong = [{ "Ngày hạch toán": "2026-09-05", "Mã NV": "B1", "Tạm ứng": "5000000" }];
  db.psluong = [{ "Ngày hạch toán": "2026-09-10", "Mã NV": "B1", "Trừ khác": "100000" }, { "Ngày hạch toán": "2026-09-12", "Mã NV": "B3", "Thưởng": "500000" }];
  return db;
}
test("V40-01 B1 lũy tiến: BH 1.050.000; thuế (40tr − 1,05tr − 15,5tr = 23,45tr) = 10tr×5% + 13,45tr×10% = 1.845.000; trừ tạm ứng 5tr + khác 0,1tr → thực lĩnh 32.005.000", () => {
  const b = run(build()).find((x) => x["Mã NV"] === "B1");
  assert.equal(b["Tổng thu nhập"], 40000000); assert.equal(b["BH trừ NLĐ"], 1050000); assert.equal(b["Thuế TNCN"], 1845000);
  assert.equal(b["Tạm ứng"], 5000000); assert.equal(b["Trừ khác"], 100000); assert.equal(b["Thực lĩnh"], 32005000);
});
test("V40-02 B2 vãng lai 10%: thuế 800.000, thực lĩnh 7.200.000; B3 miễn thuế + thưởng 0,5tr: thu nhập 12,5tr = thực lĩnh 12.500.000", () => {
  const rows = run(build()), b2 = rows.find((x) => x["Mã NV"] === "B2"), b3 = rows.find((x) => x["Mã NV"] === "B3");
  assert.equal(b2["Thuế TNCN"], 800000); assert.equal(b2["Thực lĩnh"], 7200000);
  assert.ok(!b3["Thuế TNCN"]); assert.equal(b3["Tổng thu nhập"], 12500000); assert.equal(b3["Thực lĩnh"], 12500000);
});
test("V40-03 đối chiếu tổng: Σ thu nhập − Σ khấu trừ (BH + KPCĐ NLĐ + truy thu + thuế + trừ khác + tạm ứng) = Σ thực lĩnh = 51.705.000; không âm, không lệch", () => {
  const rows = run(build()), s = (k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const income = s("Tổng thu nhập"), ded = s("BH trừ NLĐ") + s("KPCĐ trừ NLĐ") + s("Truy thu BH") + s("Thuế TNCN") + s("Trừ khác") + s("Tạm ứng");
  assert.equal(income, 40000000 + 8000000 + 12500000); assert.equal(ded, 1050000 + 1845000 + 100000 + 5000000 + 800000);
  assert.equal(income - ded, 32005000 + 7200000 + 12500000); assert.equal(s("Thực lĩnh"), income - ded);
});
