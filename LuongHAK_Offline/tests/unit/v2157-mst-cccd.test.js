"use strict";
// v2.1.57: từ 01/07/2025 số CCCD 12 chữ số được dùng làm mã số thuế cá nhân (Thông tư 86/2024/TT-BTC).
// Dữ liệu giả.
const test = require("node:test");
const assert = require("node:assert/strict");
const HC = require("../../core/hr-create.js");
const DEP = require("../../core/dependents.js");

const base = (mst) => ({
  b: { "Mã NV": "NV900", "Họ và tên": "Nguyễn Văn Thử", "Trạng thái": "Đang làm việc" },
  c: { "Quốc tịch": "Việt Nam", "Mã số thuế": mst }, hv: {},
  hd: { "Số HĐLĐ": "NV900/HĐ01", "Hình thức HĐLĐ": "Thử việc", "Ngày vào làm": "2026-12-02" },
  l: { HTTT: "Tiền mặt", "Mã hình thức lương": "LTG" }, tk: {}, today: "2026-12-14"
});
const db = { nhanvien: [], canhan: [], hopdong: [] };
const mstErr = (mst) => HC.validate(base(mst), db).filter((x) => /Mã số thuế/.test(x));

test("V2157-MST1 thêm nhân viên: MST 12 số (số CCCD) hợp lệ", () => {
  assert.deepEqual(mstErr("001099012345"), []);
});

test("V2157-MST2 thêm nhân viên: 10, 13 và 10-3 số vẫn hợp lệ; để trống hợp lệ", () => {
  ["0312345678", "0312345678001", "0312345678-001", ""].forEach((m) => assert.deepEqual(mstErr(m), [], m));
});

test("V2157-MST3 thêm nhân viên: 9, 11, 14 số hoặc có chữ vẫn bị chặn, thông báo nêu 12 số", () => {
  ["123456789", "01234567890", "01234567890123", "00109901234A"].forEach((m) => {
    const e = mstErr(m);
    assert.equal(e.length, 1, m);
    assert.match(e[0], /10, 12 .*13 chữ số/);
  });
});

const npt = (mst) => ({ "Họ tên nhân thân": "Trần Thị Thử", "Mã số thuế": mst });
const depMst = (mst) => DEP.checkRow(npt(mst), "2026-12-14").filter((x) => /Mã số thuế/.test(x.msg));

test("V2157-MST4 người phụ thuộc: MST 12 số hợp lệ; 10/13/10-3 vẫn hợp lệ", () => {
  ["001218012345", "0312345678", "0312345678001", "0312345678-001"].forEach((m) => assert.deepEqual(depMst(m), [], m));
});

test("V2157-MST5 người phụ thuộc: 11 số bị cảnh báo, thông báo nêu 12 số", () => {
  const e = depMst("01234567890");
  assert.equal(e.length, 1);
  assert.match(e[0].msg, /10, 12 .*13 chữ số/);
});
