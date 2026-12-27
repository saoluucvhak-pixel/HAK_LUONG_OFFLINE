// Mức miễn thuế, ngưỡng khấu trừ và cách tính KPCĐ lấy từ danh mục theo ngày hiệu lực; không có số luật định trong mã.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../../engine"), V = require("../../core/validate"), TC = require("../../core/tax-config");
const { baseDb, ccRow, staff } = require("../fixtures/build");

const BIEU = [[1, 0, 10e6, 0.05], [2, 10e6, 30e6, 0.1], [3, 30e6, 60e6, 0.2], [4, 60e6, 100e6, 0.3], [5, 100e6, 0, 0.35]];
const BH = { "Mã bảo hiểm": "BH", "DN.BHXH": 0.175, "DN.BHYT": 0.03, "DN.BHTN": 0.01, "DN.KPCD": 0.02, "NLD.BHXH": 0.08, "NLD.BHYT": 0.015, "NLD.BHTN": 0.01, "NLD.KPCD": 0, "Hiệu lực từ": "2020-01-01" };
const LT = { "Mã thuế TNCN": "LT01", "Nội dung": "Lũy tiến", "Hiệu lực từ": "2020-01-01" };
const VL = { "Mã thuế TNCN": "VL01", "Nội dung": "Khấu trừ vãng lai", "Mức thuế": 0.1, "Hiệu lực từ": "2020-01-01" };
/** opt.tncn / opt.bh = phiên bản danh mục THÊM vào sau phiên bản 2020 (ô trống). */
function tinh(nam, thang, nv, opt) {
  opt = opt || {};
  const db = baseDb();
  db.dm_bacthue = BIEU.map((b) => ({ "Bậc": b[0], "Thu nhập từ": b[1], "Thu nhập đến": b[2], "Tỷ lệ": b[3], "Hiệu lực từ": "2026-01-01" }));
  db.dm_giamtru = [{ "Mã giảm trừ": "G", "Số tiền": 15500000, "Hiệu lực từ": "2026-01-01" }];
  db.dm_tangca = [{ "Mã tăng ca": "TC4", "Loại công thức": "TC4", "Hệ số tăng ca": 1.5 }];
  db.dm_tncn = [LT, VL].concat(opt.tncn || []);
  db.dm_baohiem = [BH].concat(opt.bh || []);
  db.dm_hotro = [{ "Mã hỗ trợ": "COM", "Tên hỗ trợ": "Tiền cơm", "Số tiền": opt.com || 0 }];
  db.nhansu = [staff(Object.assign({ "Mã BHXH": "", "Mã tiền lương 1": "TG1", "Mã tăng ca": "TC4", "Mã hỗ trợ": "COM", "Lương thỏa thuận": 27000000, "Mã TNCN": "LT01", "Mã GT_TNCN_BT": "G" }, nv))];
  db.chamcong = [ccRow("NV", nam, thang, "BT", 1, 20)];
  if (opt.tc) db.chamcong.push(ccRow("NV", nam, thang, "TC", 1, opt.tc));
  if (opt.ngayCom) db.chamcong.push(ccRow("NV", nam, thang, "CC", 1, opt.ngayCom));
  const kq = E.tinhBangLuong(db, nam, thang, "to", { quyChe: "2026" });
  return { db, kq, row: kq.bangluong[0], bh: kq.bhxh[0], ct: kq.bangluong[0]._ct };
}
const ban = (goc, tu, o) => Object.assign({}, goc, { "Hiệu lực từ": tu }, o);

test("Tăng ca: danh mục để trống thì chịu thuế ở mọi kỳ; khai Có thì miễn từ đúng ngày hiệu lực", () => {
  const moi = [ban(LT, "2026-07-01", { "Miễn thuế tăng ca": "Có" })];
  [[2026, 6, moi, false], [2026, 7, moi, true], [2027, 1, moi, true], [2026, 10, [], false]].forEach(([y, m, tncn, mien]) => {
    const { row, ct } = tinh(y, m, {}, { tc: 3, tncn });
    assert.ok(row["Tiền tăng ca"] > 0);
    assert.equal(ct.mienThueTangCa, mien ? row["Tiền tăng ca"] : 0, m + "/" + y);
    assert.equal(ct.thuNhapChiuThue, row["Tổng thu nhập"] - ct.mienThueTangCa);
    assert.equal(row["Thuế TNCN"], E.tinhThueLuyTien(Math.max(0, ct.thuNhapChiuThue - 15500000), BIEU.map((b) => ({ "Thu nhập từ": b[1], "Thu nhập đến": b[2], "Tỷ lệ": b[3] }))));
  });
});

test("Luật đổi lần nữa: chỉ thêm phiên bản danh mục, từng kỳ lấy đúng mức của mình", () => {
  const tncn = [ban(LT, "2026-07-01", { "Tiền cơm miễn thuế tối đa": "1.200.000" }), ban(LT, "2028-01-01", { "Tiền cơm miễn thuế tối đa": "1.500.000" })];
  const mien = (y, m) => tinh(y, m, {}, { com: 80000, ngayCom: 20, tncn }).ct.mienThueTienCom; // tiền cơm 1.600.000
  assert.equal(mien(2026, 6), 1600000);
  assert.equal(mien(2026, 7), 1200000);
  assert.equal(mien(2027, 12), 1200000);
  assert.equal(mien(2028, 1), 1500000);
  const { row, ct } = tinh(2026, 7, {}, { com: 80000, ngayCom: 20, tncn });
  assert.equal(row["Tổng thu nhập"] - ct.thuNhapChiuThue, 1200000);
});

test("Tiền cơm khai 0 = không miễn; khác với để trống = miễn toàn bộ", () => {
  const mien = (v) => tinh(2026, 7, {}, { com: 40000, ngayCom: 20, tncn: [ban(LT, "2026-07-01", { "Tiền cơm miễn thuế tối đa": v })] }).ct.mienThueTienCom;
  assert.equal(mien("0"), 0);
  assert.equal(mien(""), 800000);
});

test("Giờ tăng ca: cảnh báo theo số giờ khai ở danh mục, để trống thì không cảnh báo", () => {
  const coCB = (tc, gio) => tinh(2026, 10, {}, { tc, tncn: [ban(LT, "2026-07-01", { "Miễn thuế tăng ca": "Có", "Giờ tăng ca miễn thuế tối đa": gio })] }).kq.canhbao.some((w) => /giờ\/tháng khai ở Danh mục/.test(w));
  assert.equal(coCB(5, 40), false);
  assert.equal(coCB(6, 40), true);
  assert.equal(coCB(6, 60), false);
  assert.equal(coCB(6, ""), false);
});

test("Vãng lai: ngưỡng khấu trừ theo danh mục, để trống thì khấu trừ mọi khoản", () => {
  const tncn = [ban(VL, "2026-07-01", { "Thu nhập tối thiểu bị khấu trừ": "5.000.000" })];
  const nv = (l) => ({ "Mã TNCN": "VL01", "Mã tiền lương 1": "CĐ", "Lương thỏa thuận": l });
  assert.equal(tinh(2026, 7, nv(4999999), { tncn }).row["Thuế TNCN"], 0);
  assert.equal(tinh(2026, 7, nv(5000000), { tncn }).row["Thuế TNCN"], 500000);
  assert.equal(tinh(2026, 6, nv(4999999), { tncn }).row["Thuế TNCN"], 500000);
  assert.equal(tinh(2026, 7, nv(4999999)).row["Thuế TNCN"], 500000);
  const { db } = tinh(2026, 7, nv(1), { tncn });
  assert.equal(E.thuThuTNCN(db, "VL01", 2026, 7, 4000000).thue, 0);
  assert.equal(E.thuThuTNCN(db, "VL01", 2026, 6, 4000000).thue, 400000);
});

test("Mã cũ TNCN1/TNCN2: có dòng trong danh mục thì cũng lấy mức ở đó, dòng đã ngừng thì không", () => {
  const dong = (ma, o) => Object.assign({ "Mã thuế TNCN": ma, "Hiệu lực từ": "2026-07-01" }, o);
  const t2 = (o) => tinh(2026, 7, { "Mã TNCN": "TNCN2" }, { tc: 3, tncn: [dong("TNCN2", o)] });
  let r = t2({ "Miễn thuế tăng ca": "Có" }); assert.equal(r.ct.mienThueTangCa, r.row["Tiền tăng ca"]);
  r = t2({ "Miễn thuế tăng ca": "Có", "Trạng thái": "Ngừng" }); assert.equal(r.ct.mienThueTangCa, 0);
  r = tinh(2026, 7, { "Mã TNCN": "TNCN1", "Mã tiền lương 1": "CĐ", "Lương thỏa thuận": 4000000 }, { tncn: [dong("TNCN1", { "Thu nhập tối thiểu bị khấu trừ": 5000000 })] });
  assert.equal(r.row["Thuế TNCN"], 0);
});

test("KPCĐ công ty: theo trần khi danh mục khai Có, từ đúng ngày hiệu lực; để trống giữ cách cũ", () => {
  const bh = [ban(BH, "2026-07-01", { "KPCĐ công ty tính theo trần": "Có" })];
  const nv = (l) => ({ "Mã BHXH": "BH", "Lương cơ bản": l, "Lương thỏa thuận": l });
  assert.equal(tinh(2026, 7, nv(60000000), { bh }).bh["CTY.KPCĐ"], 1012000);
  assert.equal(tinh(2026, 6, nv(60000000), { bh }).bh["CTY.KPCĐ"], 1200000);
  assert.equal(tinh(2026, 7, nv(60000000)).bh["CTY.KPCĐ"], 1200000);
  assert.equal(tinh(2026, 7, nv(6000000), { bh }).bh["CTY.KPCĐ"], 120000);
  const b = tinh(2026, 7, nv(60000000), { bh }).bh;
  assert.equal(b["Cộng BH công ty đóng"], b["CTY.BHXH"] + b["CTY.BHYT"] + b["CTY.BHTN"] + b["CTY.KPCĐ"]);
});

test("Giá trị danh mục không đọc được: báo lỗi chặn chốt, không âm thầm bỏ qua", () => {
  const xau = ban(LT, "2026-07-01", { "Tiền cơm miễn thuế tối đa": "một triệu hai" });
  const { db, kq } = tinh(2026, 7, {}, { tncn: [xau] });
  assert.ok(kq.loiThue.some((e) => /Tiền cơm miễn thuế tối đa/.test(e.message)));
  assert.ok(TC.check(db).some((x) => x.level === "High" && /Tiền cơm miễn thuế tối đa/.test(x.msg)));
  const b = tinh(2026, 7, { "Mã BHXH": "BH", "Lương cơ bản": 6000000 }, { bh: [ban(BH, "2026-07-01", { "KPCĐ công ty tính theo trần": "abc" })] });
  assert.ok(JSON.stringify(b.kq.loiDauVao || b.kq).includes("KPCĐ công ty tính theo trần"));
  assert.equal(V.normCell("Miễn thuế tăng ca", " có ").value, "Có");
  assert.ok(V.normCell("Miễn thuế tăng ca", "1").error);
  assert.ok(V.normCell("Thu nhập tối thiểu bị khấu trừ", "-5").error);
  assert.ok(V.normCell("Giờ tăng ca miễn thuế tối đa", "bốn mươi").error);
});
