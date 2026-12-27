// Quy định áp dụng cho kỳ lương từ 07/2026 (Luật 109/2025/QH15, NĐ 253/2026/NĐ-CP, NĐ 105/2026/NĐ-CP). Kỳ trước đó giữ nguyên số cũ.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../../engine");
const { baseDb, ccRow, staff } = require("../fixtures/build");

const BIEU = [[1, 0, 10e6, 0.05], [2, 10e6, 30e6, 0.1], [3, 30e6, 60e6, 0.2], [4, 60e6, 100e6, 0.3], [5, 100e6, 0, 0.35]];
function tinh(nam, thang, nv, opt) {
  opt = opt || {};
  const db = baseDb();
  db.dm_bacthue = BIEU.map((b) => ({ "Bậc": b[0], "Thu nhập từ": b[1], "Thu nhập đến": b[2], "Tỷ lệ": b[3], "Hiệu lực từ": "2026-01-01" }));
  db.dm_giamtru = [{ "Mã giảm trừ": "G", "Số tiền": 15500000, "Hiệu lực từ": "2026-01-01" }];
  db.dm_tangca = [{ "Mã tăng ca": "TC4", "Loại công thức": "TC4", "Hệ số tăng ca": 1.5 }];
  db.dm_baohiem = [{ "Mã bảo hiểm": "BH", "DN.BHXH": 0.175, "DN.BHYT": 0.03, "DN.BHTN": 0.01, "DN.KPCD": 0.02, "NLD.BHXH": 0.08, "NLD.BHYT": 0.015, "NLD.BHTN": 0.01, "NLD.KPCD": 0, "Hiệu lực từ": "2020-01-01" }];
  db.dm_hotro = [{ "Mã hỗ trợ": "COM", "Tên hỗ trợ": "Tiền cơm", "Số tiền": opt.com || 0 }];
  db.nhansu = [staff(Object.assign({ "Mã BHXH": "", "Mã tiền lương 1": "TG1", "Mã tăng ca": "TC4", "Lương thỏa thuận": 27000000, "Mã TNCN": "TNCN2", "Mã GT_TNCN_BT": "G" }, nv))];
  db.chamcong = [ccRow("NV", nam, thang, "BT", 1, 20)];
  if (opt.tc) db.chamcong.push(ccRow("NV", nam, thang, "TC", 1, opt.tc));
  if (opt.ngayCom) db.chamcong.push(ccRow("NV", nam, thang, "CC", 1, opt.ngayCom));
  const kq = E.tinhBangLuong(db, nam, thang, "to", { quyChe: "2026" });
  return { kq, row: kq.bangluong[0], bh: kq.bhxh[0], ct: kq.bangluong[0]._ct };
}

test("Tăng ca: từ 07/2026 tiền tăng ca không chịu thuế lũy tiến; 06/2026 vẫn chịu thuế như cũ", () => {
  [[2026, 6, false], [2026, 7, true], [2027, 1, true]].forEach(([y, m, mien]) => {
    const { row, ct } = tinh(y, m, {}, { tc: 3 });
    assert.ok(row["Tiền tăng ca"] > 0);
    assert.equal(ct.mienThueTangCa, mien ? row["Tiền tăng ca"] : 0, m + "/" + y);
    assert.equal(ct.thuNhapChiuThue, row["Tổng thu nhập"] - (mien ? row["Tiền tăng ca"] : 0));
    assert.equal(row["Thuế TNCN"], E.tinhThueLuyTien(Math.max(0, ct.thuNhapChiuThue - 15500000), BIEU.map((b) => ({ "Thu nhập từ": b[1], "Thu nhập đến": b[2], "Tỷ lệ": b[3] }))));
  });
});

test("Tăng ca vượt 40 giờ/tháng: có cảnh báo để kế toán tách phần vượt mức; đúng 40 giờ thì không", () => {
  const coCB = (tc) => tinh(2026, 10, {}, { tc }).kq.canhbao.some((w) => /vượt 40 giờ\/tháng/.test(w));
  assert.equal(coCB(5), false);
  assert.equal(coCB(6), true);
});

test("KPCĐ công ty đóng: từ 07/2026 theo mức đã áp trần 50,6 triệu; 06/2026 giữ cách cũ; dưới trần không đổi", () => {
  const nv = (l) => ({ "Mã BHXH": "BH", "Lương cơ bản": l, "Lương thỏa thuận": l });
  assert.equal(tinh(2026, 7, nv(60000000)).bh["CTY.KPCĐ"], 1012000);
  assert.equal(tinh(2026, 6, nv(60000000)).bh["CTY.KPCĐ"], 1200000);
  assert.equal(tinh(2026, 7, nv(6000000)).bh["CTY.KPCĐ"], 120000);
  const b = tinh(2026, 7, nv(60000000)).bh;
  assert.equal(b["Cộng BH công ty đóng"], b["CTY.BHXH"] + b["CTY.BHYT"] + b["CTY.BHTN"] + b["CTY.KPCĐ"]);
});

test("Tiền cơm: từ 07/2026 chỉ miễn 1,2 triệu/tháng, phần vượt chịu thuế; 06/2026 miễn toàn bộ như cũ", () => {
  const chiu = (thang, com) => { const { row, ct } = tinh(2026, thang, { "Mã hỗ trợ": "COM" }, { com, ngayCom: 20 }); assert.equal(row["Tiền cơm"], com * 20); return row["Tổng thu nhập"] - ct.thuNhapChiuThue; };
  assert.equal(chiu(7, 80000), 1200000);  // 1.600.000
  assert.equal(chiu(7, 60000), 1200000);  // đúng mức
  assert.equal(chiu(7, 40000), 800000);
  assert.equal(chiu(6, 80000), 1600000);
});

test("Vãng lai: từ 07/2026 dưới 5 triệu không khấu trừ, từ đúng 5 triệu khấu trừ 10%; 06/2026 khấu trừ mọi khoản", () => {
  const nv = (l) => ({ "Mã TNCN": "TNCN1", "Mã tiền lương 1": "CĐ", "Lương thỏa thuận": l });
  assert.equal(tinh(2026, 7, nv(4999999)).row["Thuế TNCN"], 0);
  assert.equal(tinh(2026, 7, nv(5000000)).row["Thuế TNCN"], 500000);
  assert.equal(tinh(2026, 6, nv(4999999)).row["Thuế TNCN"], 500000);
  assert.equal(E.thuThuTNCN(baseDb(), "TNCN1", 2026, 7, 4000000).thue, 0);
  assert.equal(E.thuThuTNCN(baseDb(), "TNCN1", 2026, 6, 4000000).thue, 400000);
});
