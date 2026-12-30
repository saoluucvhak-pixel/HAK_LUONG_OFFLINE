'use strict';
// Rà mã 29/12/2026 (mức Trung bình): hai mã "Hỗ trợ" của phụ lục HĐ được xếp ô theo LOẠI của mã, không theo thứ tự chọn.
// Ô 1 "Mã hỗ trợ" = tiền cơm (tính theo số ngày cơm, miễn thuế TNCN như tiền cơm); ô 2 "Mã hỗ trợ 2" = bù thiếu công chuẩn.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../engine');
const H = require('../../hr');
const { baseDb, ccRow } = require('../fixtures/build');

function dbWith(chon, dmHotro) {
  const db = baseDb();
  db.nhanvien = [{ 'Mã NV': 'NV', 'Họ và tên': 'Test' }];
  db.hopdong = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Ngày vào làm': '2026-01-01' }];
  db.chitiethd = [{ 'Mã NV': 'NV', 'Số HĐLĐ': 'H', 'Hiệu lực từ': '2026-01-01', 'Mã lương': 'TG1', 'Lương thỏa thuận': 6000000, 'Mức đóng bảo hiểm': 'BH00', 'Thuế TNCN': 'MT00', 'Hỗ trợ': chon }];
  if (dmHotro) db.dm_hotro = dmHotro;
  return db;
}
const slots = (db) => { const { list: [row], warn } = H.staffForPayroll(db, 2026, 9); return { ht1: row['Mã hỗ trợ'], ht2: row['Mã hỗ trợ 2'], warn }; };

test('HT-XEP-01 mẫu HAK (HT.01 Tiền cơm + HT.02 cơ giới) chọn theo thứ tự nào cũng ra cùng ô, không thêm cảnh báo hỗ trợ', () => {
  for (const chon of ['HT.01, HT.02', 'HT.02, HT.01']) {
    const s = slots(dbWith(chon));
    assert.equal(s.ht1, 'HT.01'); assert.equal(s.ht2, 'HT.02');
    assert.ok(!s.warn.some((m) => /hỗ trợ/i.test(m)), s.warn.join(' | '));
  }
});

test('HT-XEP-02 "Loại công thức" của danh mục quyết định ô, kể cả khi tên không có chữ cơm / cơ giới', () => {
  const dm = [
    { 'Mã hỗ trợ': 'HT.X', 'Tên hỗ trợ': 'Hỗ trợ lương bổ sung', 'Loại công thức': 'HT_THIEU_CHUAN', 'Số tiền': 100000 },
    { 'Mã hỗ trợ': 'HT.Y', 'Tên hỗ trợ': 'Tiền ăn ca', 'Loại công thức': 'HT_THEO_NGAY', 'Số tiền': 25000 }
  ];
  const s = slots(dbWith('HT.X, HT.Y', dm));
  assert.equal(s.ht1, 'HT.Y'); assert.equal(s.ht2, 'HT.X');
});

test('HT-XEP-03 hai mã tiền cơm: mã thứ hai KHÔNG bị tính kiểu thiếu công chuẩn, có cảnh báo cùng loại', () => {
  const dm = [
    { 'Mã hỗ trợ': 'COM.N', 'Tên hỗ trợ': 'Cơm ca ngày', 'Số tiền': 20000, 'Cách tính': 'Số tiền * Số ngày công' },
    { 'Mã hỗ trợ': 'COM.D', 'Tên hỗ trợ': 'Cơm ca đêm', 'Số tiền': 20000, 'Cách tính': 'Số tiền * Số ngày công' }
  ];
  const db = dbWith('COM.N, COM.D', dm);
  const s = slots(db);
  assert.equal(s.ht1, 'COM.N'); assert.equal(s.ht2, '');
  assert.ok(s.warn.some((m) => m.includes('COM.D') && /cùng loại/.test(m)), s.warn.join(' | '));
  // người đi 20 công (thiếu công chuẩn) trước đây nhận "Lương hỗ trợ" = (công chuẩn − 20) × 20.000 từ mã cơm ca đêm
  db.chamcong = [ccRow('NV', 2026, 9, 'BT', 1, 20)];
  const r = E.tinhBangLuong(Object.assign({}, db, { nhansu: H.staffForPayroll(db, 2026, 9).list }), 2026, 9, false).bangluong[0];
  assert.equal(r['Lương hỗ trợ'], 0);
});

test('HT-XEP-04 mã "Hỗ trợ điện thoại" rơi vào ô Tiền cơm thì có cảnh báo tính thuế TNCN (không miễn như tiền cơm); mã không rõ loại ở ô 2 cũng được cảnh báo', () => {
  const dm = [
    { 'Mã hỗ trợ': 'HT.02', 'Tên hỗ trợ': 'Hỗ trợ lương cơ giới', 'Số tiền': 150000 },
    { 'Mã hỗ trợ': 'HT.DT', 'Tên hỗ trợ': 'Hỗ trợ điện thoại', 'Số tiền': 200000 }
  ];
  const s = slots(dbWith('HT.02, HT.DT', dm));
  assert.equal(s.ht1, 'HT.DT'); assert.equal(s.ht2, 'HT.02');
  assert.ok(s.warn.some((m) => m.includes("'HT.DT'") && /CHỊU THUẾ TNCN/.test(m)), s.warn.join(' | '));
  const s2 = slots(dbWith('HT.01, HT.DT', [{ 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Số tiền': 20000 }, dm[1]]));
  assert.equal(s2.ht1, 'HT.01'); assert.equal(s2.ht2, 'HT.DT');
  assert.ok(s2.warn.some((m) => m.includes("'HT.DT'") && /bù thiếu công chuẩn/.test(m)), s2.warn.join(' | '));
});

test('HT-XEP-05 chọn mã không rõ loại TRƯỚC mã tiền cơm: tiền cơm vẫn vào ô 1 và được tính theo số ngày cơm', () => {
  const dm = [
    { 'Mã hỗ trợ': 'HT.DT', 'Tên hỗ trợ': 'Hỗ trợ điện thoại', 'Số tiền': 200000 },
    { 'Mã hỗ trợ': 'HT.01', 'Tên hỗ trợ': 'Tiền cơm', 'Số tiền': 20000, 'Cách tính': 'Số tiền * Số ngày công' }
  ];
  const db = dbWith('HT.DT, HT.01', dm);
  const s = slots(db);
  assert.equal(s.ht1, 'HT.01'); assert.equal(s.ht2, 'HT.DT');
  db.chamcong = [ccRow('NV', 2026, 9, 'BT', 1, 20), ccRow('NV', 2026, 9, 'CC', 1, 20)];
  const r = E.tinhBangLuong(Object.assign({}, db, { nhansu: H.staffForPayroll(db, 2026, 9).list }), 2026, 9, false).bangluong[0];
  assert.equal(r['Ngày cơm'], 20);
  assert.equal(r['Tiền cơm'], 400000);
});
