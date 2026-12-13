"use strict";
// v2.1.55 — cô lập đọc bảng phiếu duyệt bảng lương (payrollApprovals) theo quyền phiên.
const test = require("node:test");
const assert = require("node:assert/strict");
const ri = require("../../v33/read-isolation");

const ticket = { ky: "2026-11", preparer: "ketoan", approver: "pheduyet", digest: "abc123", approvedAt: "2026-11-30T01:00:00.000Z" };
const doc = () => ({
  schemaVersion: 5,
  workflowSettings: [{ mode: "roles" }],
  payrollApprovals: [Object.assign({}, ticket)],
  ttluong: [{ maNV: "NV001" }],
  kyluong: [{ ky: "2026-10" }]
});
const view = (perms) => ri.filterDocForSession(doc(), { user: "u", perms });

test("U-ISO-APR-01 dương tính: payroll.view / payroll.calc / payroll.approve đều đọc được payrollApprovals", () => {
  for (const p of [["payroll.view"], ["payroll.calc"], ["payroll.approve"], ["system.admin", "payroll.view"]]) {
    assert.deepEqual(view(p).payrollApprovals, [ticket], p.join(","));
  }
});

test("U-ISO-APR-02 âm tính: phiên không có quyền lương nào thì không thấy payrollApprovals", () => {
  for (const p of [[], ["hr.view"], ["input.view", "input.edit"], ["report.view", "export"], ["payment.approve"], ["payroll.close"], ["dm.edit"]]) {
    assert.equal(view(p).payrollApprovals, undefined, p.join(",") || "(trống)");
    assert.ok(ri.hiddenTablesForPerms(p).has("payrollApprovals"), p.join(","));
  }
});

test("U-ISO-APR-03 trước đăng nhập: không trả payrollApprovals", () => {
  assert.equal(ri.filterDocForSession(doc(), null).payrollApprovals, undefined);
});

test("U-ISO-APR-04 chỉ payroll.approve: thấy phiếu duyệt nhưng KHÔNG mở rộng sang bảng lương ttluong/kyluong (giữ nguyên quy tắc cũ)", () => {
  const v = view(["payroll.approve"]);
  assert.ok(Array.isArray(v.payrollApprovals));
  assert.equal(v.ttluong, undefined);
  assert.equal(v.kyluong, undefined);
  assert.equal(ri.hiddenTablesForPerms(["payroll.approve"]).has("payrollApprovals"), false);
});

test("U-ISO-APR-05 lưu toàn phần từ phiên bị ẩn: phiếu duyệt trên đĩa được giữ nguyên, renderer không ghi đè/xóa được", () => {
  const sess = { user: "nhap", perms: ["input.view", "input.edit"] };
  const disk = doc();
  const incoming = Object.assign({}, ri.filterDocForSession(disk, sess), { payrollApprovals: [] });
  const merged = ri.mergePreservingHidden(incoming, disk, sess);
  assert.deepEqual(merged.payrollApprovals, [ticket]);
  const forged = Object.assign({}, ri.filterDocForSession(disk, sess), { payrollApprovals: [Object.assign({}, ticket, { approver: "gia" })] });
  assert.deepEqual(ri.mergePreservingHidden(forged, disk, sess).payrollApprovals, [ticket]);
});

test("U-ISO-APR-06 phiên có quyền duyệt: thay đổi của renderer đi qua (để write-policy kiểm), không bị ghi đè bằng bản đĩa", () => {
  const sess = { user: "pheduyet", perms: ["payroll.view", "payroll.approve"] };
  const disk = doc();
  const next = [Object.assign({}, ticket, { approver: "pheduyet" })];
  assert.deepEqual(ri.mergePreservingHidden(Object.assign({}, disk, { payrollApprovals: next }), disk, sess).payrollApprovals, next);
});

test("U-ISO-APR-07 danh sách bảng phiếu duyệt được xuất ra", () => {
  assert.deepEqual(ri.PAYROLL_APPROVAL_TABLES, ["payrollApprovals"]);
});

test("U-ISO-APR-08 vai trò thật: mọi vai trò có payroll.close đều thấy phiếu duyệt (màn chốt kỳ không bị chặn); nhân sự/trưởng bộ phận không thấy", () => {
  const P = require("../../core/permissions.js");
  const roles = P.ROLES || (P.default && P.default.ROLES);
  assert.ok(roles, "core/permissions.js phải xuất ROLES");
  for (const [name, r] of Object.entries(roles)) {
    const seen = view(r.perms).payrollApprovals !== undefined;
    if (r.perms.includes("payroll.close") || r.perms.includes("payroll.approve") || r.perms.includes("payroll.calc")) assert.ok(seen, name);
  }
  assert.equal(view(roles.nhansu.perms).payrollApprovals, undefined);
  assert.equal(view(roles.truongbophan.perms).payrollApprovals, undefined);
});
