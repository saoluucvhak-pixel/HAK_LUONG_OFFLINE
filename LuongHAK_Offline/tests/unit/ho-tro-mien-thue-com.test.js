'use strict';
// Rà mã 29/12/2026, chủ repo quyết 30/12/2026 ("2 A"): chỉ mã hỗ trợ là TIỀN CƠM ("Loại công thức" HT_THEO_NGAY — trống ở ô "Mã hỗ trợ" cũng là
// HT_THEO_NGAY — và tên có chữ "cơm" / "ăn") được miễn thuế TNCN như tiền cơm. Mã khác ở ô 1 (điện thoại, cơ giới...) vẫn trả như cũ nhưng chịu thuế.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../engine');
const H = require('../../hr');
const { baseDb, ccRow, staff } = require('../fixtures/build');

const BIEU = [[1, 0, 10e6, 0.05], [2, 10e6, 30e6, 0.1], [3, 30e6, 60e6, 0.2], [4, 60e6, 100e6, 0.3], [5, 100e6, 0, 0.35]];
const LT = { 'Mã thuế TNCN': 'LT01', 'Nội dung': 'Lũy tiến', 'Hiệu lực từ': '2020-01-01' };
const thueLT = (tinhThue) => E.tinhThueLuyTien(Math.max(0, tinhThue), BIEU.map((b) => ({ 'Thu nhập từ': b[1], 'Thu nhập đến': b[2], 'Tỷ lệ': b[3] })));

function cauHinhThue(db, tncn) {
  db.dm_bacthue = BIEU.map((b) => ({ 'Bậc': b[0], 'Thu nhập từ': b[1], 'Thu nhập đến': b[2], 'Tỷ lệ': b[3], 'Hiệu lực từ': '2026-01-01' }));
  db.dm_giamtru = [{ 'Mã giảm trừ': 'G', 'Số tiền': 15500000, 'Hiệu lực từ': '2026-01-01' }];
  db.dm_tncn = tncn || [LT];
  return db;
}
/** 1 người, lương thời gian 27tr, 20 công BT + 20 ngày cơm (CC), ô "Mã hỗ trợ" = mã đầu của dmHotro. */
function tinh(dmHotro, tncn) {
  const db = cauHinhThue(baseDb(), tncn);
  db.dm_hotro = dmHotro;
  db.nhansu = [staff({ 'Mã BHXH': '', 'Mã tiền lương 1': 'TG1', 'Mã hỗ trợ': dmHotro[0]['Mã hỗ trợ'], 'Lương thỏa thuận': 27000000, 'Mã TNCN': 'LT01', 'Mã GT_TNCN_BT': 'G' })];
  db.chamcong = [ccRow('NV', 2026, 9, 'BT', 1, 20), ccRow('NV', 2026, 9, 'CC', 1, 20)];
  const kq = E.tinhBangLuong(db, 2026, 9, false);
  return { row: kq.bangluong[0], ct: kq.bangluong[0]._ct };
}

test('HT-COM-01 HT.01 "Tiền cơm" (Loại công thức trống) ở ô 1: miễn thuế TNCN như cũ, kể cả có trần miễn thuế', () => {
  const { row, ct } = tinh([{ 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Số tiền': 20000, 'Cách tính': 'Số tiền * Số ngày công' }]);
  assert.equal(row['Tiền cơm'], 400000);
  assert.equal(ct.mienThueTienCom, 400000);
  assert.equal(ct.thuNhapChiuThue, row['Tổng thu nhập'] - 400000);
  assert.equal(row['Thuế TNCN'], thueLT(ct.thuNhapChiuThue - 15500000));
  const tran = tinh([{ 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Số tiền': 50000 }], [Object.assign({}, LT, { 'Tiền cơm miễn thuế tối đa': 730000 })]);
  assert.equal(tran.row['Tiền cơm'], 1000000);
  assert.equal(tran.ct.mienThueTienCom, 730000);
  assert.equal(tran.ct.thuNhapChiuThue, tran.row['Tổng thu nhập'] - 730000);
});

test('HT-COM-02 mã HT_THEO_NGAY "Hỗ trợ điện thoại" ở ô 1: vẫn trả theo số ngày nhưng TÍNH VÀO thu nhập chịu thuế', () => {
  const com = tinh([{ 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Loại công thức': 'HT_THEO_NGAY', 'Số tiền': 20000 }]);
  const dt = tinh([{ 'Mã hỗ trợ': 'HT.DT', 'Tên hỗ trợ': 'Hỗ trợ điện thoại', 'Loại công thức': 'HT_THEO_NGAY', 'Số tiền': 20000 }]);
  assert.equal(dt.row['Tiền cơm'], 400000); // số tiền trả không đổi
  assert.equal(dt.row['Tổng thu nhập'], com.row['Tổng thu nhập']);
  assert.equal(dt.ct.mienThueTienCom, 0);
  assert.equal(dt.ct.thuNhapChiuThue, dt.row['Tổng thu nhập']);
  assert.equal(dt.ct.thuNhapChiuThue - com.ct.thuNhapChiuThue, 400000);
  assert.equal(dt.row['Thuế TNCN'], thueLT(dt.ct.thuNhapChiuThue - 15500000));
  assert.ok(dt.row['Thuế TNCN'] > com.row['Thuế TNCN']);
});

test('HT-COM-03 nhận diện mã tiền cơm: có / không dấu, hoa thường; loại khác HT_THEO_NGAY hoặc tên khác thì không', () => {
  const la = (ten, loai, macDinh) => E.laMaTienCom({ 'Tên hỗ trợ': ten, 'Loại công thức': loai || '' }, macDinh === undefined ? 'HT_THEO_NGAY' : macDinh);
  ['Tiền cơm', 'TIỀN CƠM CA', 'Tiền ăn ca', 'Ăn trưa', 'Tien com', 'TIEN AN CA', 'Cơm ca đêm', 'Tiền cơm'.normalize('NFD')].forEach((t) => assert.equal(la(t), true, t));
  ['Hỗ trợ điện thoại', 'Hỗ trợ lương cơ giới', 'Hỗ trợ an toàn', 'Ho tro an toan', 'Phụ cấp an ninh', 'Xăng xe', ''].forEach((t) => assert.equal(la(t), false, t));
  assert.equal(la('Tiền cơm', 'HT_THIEU_CHUAN'), false);
  assert.equal(la('Tiền cơm', 'CT_HO_TRO_RIENG'), false);
  assert.equal(la('Tiền cơm', '', ''), false); // ô 2 (mặc định HT_THIEU_CHUAN) không phải tiền cơm
  assert.equal(E.laMaTienCom(undefined, 'HT_THEO_NGAY'), false);
});

test('HT-COM-04 mẫu HAK (HT.01 Tiền cơm + HT.02 cơ giới qua phụ lục HĐ): tiền cơm miễn thuế như cũ, lương hỗ trợ cơ giới chịu thuế như cũ', () => {
  const db = cauHinhThue(baseDb());
  db.dm_hotro = [
    { 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Số tiền': 20000, 'Cách tính': 'Số tiền * Số ngày công' },
    { 'Mã hỗ trợ': 'HT.02', 'Tên hỗ trợ': 'Hỗ trợ lương cơ giới', 'Số tiền': 150000, 'Cách tính': 'Nếu công thực tế <công chuẩn = (công chuẩn - công thực tế) *150.000' }
  ];
  db.nhanvien = [{ 'Mã NV': 'NV', 'Họ và tên': 'Test' }];
  db.hopdong = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Ngày vào làm': '2026-01-01' }];
  db.chitiethd = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Hiệu lực từ': '2026-01-01', 'Mã lương': 'TG1', 'Lương thỏa thuận': 27000000, 'Mức đóng bảo hiểm': 'BH00', 'Thuế TNCN': 'LT01', 'Hỗ trợ': 'HT.02, HT.01' }];
  db.chamcong = [ccRow('NV', 2026, 9, 'BT', 1, 20), ccRow('NV', 2026, 9, 'CC', 1, 20)];
  const sp = H.staffForPayroll(db, 2026, 9);
  assert.equal(sp.list[0]['Mã hỗ trợ'], 'HT.01'); assert.equal(sp.list[0]['Mã hỗ trợ 2'], 'HT.02');
  assert.ok(!sp.warn.some((m) => /hỗ trợ/i.test(m)), sp.warn.join(' | '));
  sp.list[0]['Mã GT_TNCN_BT'] = 'G';
  const row = E.tinhBangLuong(Object.assign({}, db, { nhansu: sp.list }), 2026, 9, false).bangluong[0], ct = row._ct;
  assert.equal(row['Tiền cơm'], 400000);
  assert.ok(row['Lương hỗ trợ'] > 0);
  assert.equal(ct.mienThueTienCom, 400000);
  assert.equal(ct.thuNhapChiuThue, row['Tổng thu nhập'] - 400000);
});

test('HT-COM-05 phụ lục HĐ chọn mã điện thoại HT_THEO_NGAY: hr.js cảnh báo chịu thuế, engine không miễn', () => {
  const db = cauHinhThue(baseDb());
  db.dm_hotro = [{ 'Mã hỗ trợ': 'HT.DT', 'Tên hỗ trợ': 'Hỗ trợ điện thoại', 'Loại công thức': 'HT_THEO_NGAY', 'Số tiền': 10000 }];
  db.nhanvien = [{ 'Mã NV': 'NV', 'Họ và tên': 'Test' }];
  db.hopdong = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Ngày vào làm': '2026-01-01' }];
  db.chitiethd = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Hiệu lực từ': '2026-01-01', 'Mã lương': 'TG1', 'Lương thỏa thuận': 27000000, 'Mức đóng bảo hiểm': 'BH00', 'Thuế TNCN': 'LT01', 'Hỗ trợ': 'HT.DT' }];
  db.chamcong = [ccRow('NV', 2026, 9, 'BT', 1, 20), ccRow('NV', 2026, 9, 'CC', 1, 20)];
  const sp = H.staffForPayroll(db, 2026, 9);
  assert.equal(sp.list[0]['Mã hỗ trợ'], 'HT.DT');
  assert.ok(sp.warn.some((m) => m.includes("'HT.DT'") && /CHỊU THUẾ TNCN/.test(m)), sp.warn.join(' | '));
  sp.list[0]['Mã GT_TNCN_BT'] = 'G';
  const row = E.tinhBangLuong(Object.assign({}, db, { nhansu: sp.list }), 2026, 9, false).bangluong[0];
  assert.equal(row['Tiền cơm'], 200000);
  assert.equal(row._ct.mienThueTienCom, 0);
  assert.equal(row._ct.thuNhapChiuThue, row['Tổng thu nhập']);
});
