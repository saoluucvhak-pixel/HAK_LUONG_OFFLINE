// Sữa bồi dưỡng độc hại theo công BT thực tế (v2.1.51): tiêu chuẩn basis "cong" ghi số lượng/công. Dữ liệu giả.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../../core/benefits");
const R = require("../../core/benefits-rules");
const days = (map) => Object.fromEntries(Object.entries(map).map(([d, v]) => [d.padStart(2, "0"), v]));
const base = (extra = {}) => ({
  hopdong: [{ "Mã NV": "A", "Số HĐLĐ": "H1", "Ngày vào làm": "2026-01-01", "Ngày hết hạn": "2026-12-31" }],
  benefitStandards: [{ code: "S1", from: "2026-01-01", basis: "cong", items: [{ code: "MILK", name: "Sữa", unit: "hộp", quantity: 1 }] }],
  benefitAssignments: [{ employee: "A", contract: "H1", code: "S1", from: "2026-01-01" }],
  chamcong: [],
  ...extra
});
const cc = (ky, ht, map) => ({ "Kỳ": ky, "Mã NV": "A", "Hình thức công": ht, ...days(map) });
const allow = (db, period) => (B.entitlement(db, "A", period)[0] || {}).allowance;

test("U-BEN-CONG-01 tròn công mới cấp: ngày đủ 1 công BT tính 1 phần, ngày nửa công không tính", () => {
  const db = base({ chamcong: [cc("2026-11", "BT", { 2: 1, 3: 1, 4: 0.5, 5: "1QC", 6: "0,5" })] });
  assert.equal(allow(db, "2026-11"), 3, "ngày 2, 3, 5 tròn công; ngày 4 và 6 nửa công không cấp");
  db.chamcong.push(cc("2026-11", "BT", { 4: 0.5 }));
  assert.equal(allow(db, "2026-11"), 4, "hai dòng BT cùng ngày cộng đủ 1 công thì ngày đó được cấp");
  db.benefitStandards[0].items[0].quantity = 0.5;
  assert.equal(allow(db, "2026-11"), 2, "0,5 hộp/công × 4 ngày tròn công = 2");
  assert.equal(R.fullDay(0.5), 0); assert.equal(R.fullDay(1), 1); assert.equal(R.fullDay(1.5), 1);
});

test("U-BEN-CONG-02 lễ, phép, tăng ca, cơm không tính; kỳ khác không tính", () => {
  const db = base({ chamcong: [cc("2026-11", "BT", { 2: 1 }), cc("2026-11", "CL", { 3: 1 }), cc("2026-11", "PN", { 4: 1 }),
    cc("2026-11", "TC", { 2: 1 }), cc("2026-11", "CC", { 2: 1 }), cc("2026-10", "BT", { 2: 1 })] });
  assert.equal(allow(db, "2026-11"), 1);
});

test("U-BEN-CONG-03 không có công thì định mức 0 nhưng vẫn có dòng, nên phiếu cấp báo vượt định mức", () => {
  const db = base();
  assert.deepEqual(B.entitlement(db, "A", "2026-11").map((e) => [e.code, e.allowance]), [["MILK", 0]]);
  const doc = { id: "P1", date: "2026-11-20", period: "2026-11", lines: [{ employee: "A", item: "MILK", quantity: 1 }] };
  assert.match(B.reviewIssue(db, doc).issues[0], /vượt định mức 1 hộp/);
});

test("U-BEN-CONG-04 quá ngày hết hạn hợp đồng mà vẫn có công thì vẫn tính; sau ngày chấm dứt thì không", () => {
  const db = base({ hopdong: [{ "Mã NV": "A", "Số HĐLĐ": "H1", "Ngày vào làm": "2026-01-01", "Ngày hết hạn": "2026-11-10" }],
    chamcong: [cc("2026-11", "BT", { 9: 1, 10: 1, 11: 1, 12: 1 })] });
  assert.equal(allow(db, "2026-11"), 4);
  db.hopdong[0]["Ngày chấm dứt"] = "2026-11-11";
  assert.equal(allow(db, "2026-11"), 3);
});

test("U-BEN-CONG-05 tiêu chuẩn theo tháng (bản cũ) giữ nguyên cách tính; đổi sang theo công giữa tháng thì cộng hai phần", () => {
  const legacy = base({ benefitStandards: [{ code: "S1", from: "2026-01-01", items: [{ code: "MILK", name: "Sữa", unit: "hộp", quantity: 30 }] }] });
  assert.equal(allow(legacy, "2026-11"), 30, "theo tháng, đủ tháng");
  const mixed = base({ benefitStandards: [legacy.benefitStandards[0], { code: "S1", from: "2026-11-16", basis: "cong", items: [{ code: "MILK", name: "Sữa", unit: "hộp", quantity: 1 }] }],
    chamcong: [cc("2026-11", "BT", { 16: 1, 17: 1 })] });
  assert.equal(allow(mixed, "2026-11"), 17, "30 × 15/30 = 15 + 2 công × 1 = 17");
});

test("U-BEN-CONG-06 kiểm tra tiêu chuẩn: theo công nhận số lẻ 2 chữ số; cách tính lạ bị chặn; theo tháng vẫn phải số nguyên", () => {
  const who = { user: "u", perms: ["dm.edit"] }, before = { benefitStandards: [] };
  const save = (row) => B.validateChanges("benefitStandards", before, { benefitStandards: [row] }, who, "single");
  const row = (basis, quantity) => ({ code: "S9", from: "2026-12-01", ...(basis ? { basis } : {}), items: [{ code: "MILK", name: "Sữa", unit: "hộp", quantity }] });
  assert.equal(save(row("cong", 0.5)), "");
  assert.match(save(row("cong", 0.125)), /định mức không hợp lệ/);
  assert.match(save(row("", 0.5)), /định mức không hợp lệ/);
  assert.match(save(row("ngay", 1)), /Cách tính định mức không hợp lệ/);
});
