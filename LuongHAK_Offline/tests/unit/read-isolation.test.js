"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const ri = require("../../v33/read-isolation");

const sampleDoc = {
  schemaVersion: 5,
  congty: [{ "Tên công ty": "Công ty Test", "Mã số thuế": "0312345678", secretNote: "internal" }],
  baomat: [{ cheDoTruyCap: "account", khoiPhuc: { salt: "aa", iter: 210000, hash: "secret-hash" } }],
  nguoidung: [
    { tenDangNhap: "admin", vaiTro: "admin", khoa: false, salt: "s1", iter: 210000, hash: "h1", dangNhapLuc: "2026-01-01T00:00:00.000Z" },
    { tenDangNhap: "nhansu1", vaiTro: "nhansu", khoa: false, salt: "s2", iter: 210000, hash: "h2" }
  ],
  nhanvien: [{ "Mã NV": "NV001", "Họ tên": "Nguyễn Văn A", "Số CCCD": "079000000001" }],
  ttluong: [{ maNV: "NV001", thucLinh: 15000000 }],
  kyluong: [{ ky: "2026-10", trangThai: "chot" }],
  chamcong: [{ maNV: "NV001", ngay: 1, cong: 1 }],
  _inputReviews: [{ table: "chamcong", period: "2026-10", kind: "", rows: [{ "Kỳ": "2026-10", "Mã NV": "NV001", "01": "1" }] }]
};

test("read-isolation: pre-auth bootstrap strips all HR, payroll, input tables and password/recovery hashes", () => {
  const pre = ri.filterDocForSession(sampleDoc, null);
  assert.equal(pre._preAuthBootstrap, true);
  assert.equal(pre.congty[0]["Tên công ty"], "Công ty Test");
  assert.equal(pre.congty[0].secretNote, undefined);
  assert.equal(pre.baomat[0].khoiPhuc.hash, undefined);
  assert.equal(pre.baomat[0].khoiPhuc.hasCode, true);
  assert.equal(pre.nguoidung.length, 2);
  assert.equal(pre.nguoidung[0].hash, undefined);
  assert.equal(pre.nguoidung[0].salt, undefined);
  assert.equal(pre.nhanvien, undefined);
  assert.equal(pre.ttluong, undefined);
  assert.equal(pre.kyluong, undefined);
  assert.equal(pre.chamcong, undefined);
  assert.deepEqual(pre._inputReviews, []);
  assert.equal(sampleDoc._inputReviews[0].rows.length, 1);
  assert.equal(ri.filterDocForSession(sampleDoc, { user: "report", perms: ["payroll.view"] })._inputReviews, undefined);
});

test("read-isolation: nhansu role cannot read payroll tables, and full save preserves hidden payroll tables", () => {
  const nhansuSess = { user: "nhansu1", perms: ["hr.view", "hr.edit", "input.view", "report.view"] };
  const filtered = ri.filterDocForSession(sampleDoc, nhansuSess);
  assert.ok(Array.isArray(filtered.nhanvien));
  assert.ok(Array.isArray(filtered.chamcong));
  assert.deepEqual(filtered._inputReviews, sampleDoc._inputReviews);
  assert.equal(filtered.ttluong, undefined);
  assert.equal(filtered.kyluong, undefined);
  assert.equal(filtered.nguoidung[0].hash, undefined);

  const merged = ri.mergePreservingHidden(filtered, sampleDoc, nhansuSess);
  assert.deepEqual(merged.ttluong, sampleDoc.ttluong);
  assert.deepEqual(merged.kyluong, sampleDoc.kyluong);
  assert.equal(merged.nguoidung[0].hash, "h1");
  assert.equal(merged.baomat[0].khoiPhuc.hash, "secret-hash");
  // Thứ tự khóa của tài khoản khác phải giống hệt bản trên đĩa (write-policy băm theo thứ tự khóa)
  assert.equal(JSON.stringify(merged.nguoidung[0]), JSON.stringify(sampleDoc.nguoidung[0]));
});
