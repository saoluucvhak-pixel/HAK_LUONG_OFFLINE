"use strict";
// Định mức bảo hộ lao động theo chức vụ và chu kỳ (v2.1.52): vượt định mức thì cảnh báo, không chặn. Dữ liệu giả.
const test = require("node:test"), assert = require("node:assert/strict");
const B = require("../../core/benefits.js");

const when = "2026-11-20T08:00:00.000Z";
const norm = (title, quantity, months, from) => ({ title, quantity, months, from });
const base = (norms, over) => Object.assign({
  nhanvien: [{ "Mã NV": "A", "Họ và tên": "Nguyễn An" }],
  hopdong: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Ngày vào làm": "2025-01-01" }],
  chitiethd: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Hiệu lực từ": "2025-01-01", "Phòng ban": "SX", "Chức vụ": "CN" }],
  benefitPpeItems: [
    { code: "GIAY", name: "Giày bảo hộ", group: "Giày", unit: "đôi", spec: "", active: true, sizes: ["39", "40"], norms },
    { code: "MUBH", name: "Mũ bảo hộ", group: "Mũ", unit: "cái", spec: "", active: true, sizes: [] }],
  benefitIssues: [], benefitAdjustments: []
}, over || {});
const doc = (id, date, quantity, extra) => ({ type: "ppe", id, date, period: date.slice(0, 7), maker: "hr", status: "draft",
  lines: [{ employee: "A", item: "GIAY", size: "40", quantity }], ...extra });
const issued = (id, date, quantity) => doc(id, date, quantity, { status: "issued", reviewer: "boss", confirmedAt: when });
const warn = (db, d) => { const r = B.reviewIssue(db, d); assert.deepEqual(r.issues, []); return r.warnings; };

test("U-PPE-NORM-01 chu kỳ tính lùi từ ngày cấp: 2 đôi/12 tháng, đã cấp 2 ngày 10/01/2026 → cấp thêm 10/11/2026 bị cảnh báo, 11/01/2027 thì không", () => {
  const db = base([norm("CN", 2, 12, "2025-01-01")], { benefitIssues: [issued("BH1", "2026-01-10", 2)] });
  assert.equal(B.cycleStart("2026-11-10", 12), "2025-11-11");
  const w = warn(db, doc("BH2", "2026-11-10", 1));
  assert.equal(w.length, 1);
  assert.match(w[0], /A \/ GIAY: vượt định mức chức vụ CN \(2 đôi\/12 tháng\) — đã cấp 2 từ 11\/11\/2025, phiếu này cấp 1, vượt 1 đôi/);
  assert.deepEqual(warn(db, doc("BH3", "2027-01-11", 2)), [], "lần cấp 10/01/2026 đã ra khỏi chu kỳ");
  assert.equal(warn(db, doc("BH4", "2027-01-09", 1)).length, 1, "cấp 09/01/2027: chu kỳ từ 10/01/2026 nên còn tính lần cấp ngày 10/01/2026");
  assert.deepEqual(warn(db, doc("BH5", "2027-01-10", 1)), [], "cấp 10/01/2027: chu kỳ từ 11/01/2026");
});

// v2.1.53: chỉ trừ điều chỉnh có ngày giao dịch không muộn hơn ngày kiểm (xem V2153-03) nên điều chỉnh ở đây ghi ngày 01/06/2026.
test("U-PPE-NORM-02 thu hồi trừ vào số đã cấp; đổi cỡ không đổi tổng; phiếu nháp và phiếu đã thu hồi không tính", () => {
  const first = issued("BH1", "2026-03-01", 2);
  let db = base([norm("CN", 2, 12, "2025-01-01")], { benefitIssues: [first, doc("NHAP", "2026-04-01", 5), { ...issued("HUY", "2026-04-02", 5), status: "recalled" }] });
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-11-11", "2026-11-10"), 2);
  db = { ...db, benefitAdjustments: [{ id: "DC1", ref: "BH1", kind: "resize", reason: "Đổi cỡ", by: "boss", at: when, date: "2026-06-01", lines: [{ employee: "A", item: "GIAY", size: "40", quantity: 1 }], to: [{ employee: "A", item: "GIAY", size: "39", quantity: 1 }] }] };
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-11-11", "2026-11-10"), 2, "đổi cỡ giữ nguyên tổng");
  db = { ...db, benefitAdjustments: db.benefitAdjustments.concat([{ id: "DC2", ref: "BH1", kind: "recall", reason: "Nghỉ việc trả lại", by: "boss", at: when, date: "2026-06-01", lines: [{ employee: "A", item: "GIAY", size: "39", quantity: 1 }] }]) };
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-11-11", "2026-11-10"), 1);
  assert.deepEqual(warn(db, doc("BH2", "2026-11-10", 1)), [], "1 + 1 = 2, đúng định mức");
});

test("U-PPE-NORM-03 theo chức vụ tại ngày cấp: đổi chức vụ mà chưa có định mức thì cảnh báo; phiên bản định mức mới áp dụng từ ngày hiệu lực", () => {
  const db = base([norm("CN", 2, 12, "2025-01-01"), norm("CN", 4, 12, "2026-10-01")], { benefitIssues: [issued("BH1", "2026-03-01", 2)] });
  assert.equal(warn(db, doc("BH2", "2026-09-30", 1)).length, 1, "trước 01/10/2026 vẫn là 2 đôi/12 tháng");
  assert.deepEqual(warn(db, doc("BH3", "2026-10-01", 2)), [], "từ 01/10/2026 là 4 đôi/12 tháng");
  const moved = { ...db, chitiethd: db.chitiethd.concat([{ "Mã NV": "A", "Số HĐLĐ": "HA", "Hiệu lực từ": "2026-11-01", "Phòng ban": "SX", "Chức vụ": "TT" }]) };
  assert.equal(B.titleOf(moved, "A", "2026-11-05"), "TT");
  assert.match(warn(moved, doc("BH4", "2026-11-05", 1))[0], /chức vụ TT chưa có định mức cho vật tư này/);
  const zero = { ...db, benefitPpeItems: [{ ...db.benefitPpeItems[0], norms: [norm("CN", 0, 12, "2025-01-01")] }] };
  assert.match(warn({ ...zero, benefitIssues: [] }, doc("BH5", "2026-11-05", 1))[0], /\(0 đôi\/12 tháng\).*vượt 1 đôi/, "định mức 0 = chức vụ này không được cấp");
});

test("U-PPE-NORM-04 vật tư chưa khai báo định mức thì không cảnh báo; cảnh báo không chặn lưu và xác nhận phiếu", () => {
  const db = base([norm("CN", 1, 12, "2025-01-01")]);
  const mu = { ...doc("BH1", "2026-11-10", 9), lines: [{ employee: "A", item: "MUBH", size: "", quantity: 9 }] };
  assert.deepEqual(warn(db, mu), []);
  const draft = doc("BH2", "2026-11-10", 3);
  assert.equal(warn(db, draft).length, 1);
  const before = { ...db, benefitIssues: [] }, saved = { ...db, benefitIssues: [draft] };
  assert.equal(B.validateChanges("benefitIssues", before, saved, { user: "hr", perms: ["hr.edit"] }, "single"), "");
  const confirmed = { ...draft, status: "issued", reviewer: "admin", confirmedAt: when };
  assert.equal(B.validateChanges("benefitIssues", saved, { ...db, benefitIssues: [confirmed] }, { user: "admin", perms: ["system.admin"] }, "single"), "");
});

test("U-PPE-NORM-05 lưu danh mục: định mức phải đủ chức vụ, ngày, số lượng nguyên không âm, chu kỳ 1–120 tháng, không trùng; định mức đã lưu không sửa/xóa", () => {
  const who = { user: "u", perms: ["dm.edit"] }, item = base([]).benefitPpeItems[0];
  const save = (prior, next) => B.validateChanges("benefitPpeItems", { benefitPpeItems: prior }, { benefitPpeItems: next }, who, "single");
  const withNorms = (norms) => [{ ...item, norms }];
  assert.equal(save([], withNorms([norm("CN", 2, 12, "2026-01-01")])), "");
  assert.match(save([], withNorms([norm("", 2, 12, "2026-01-01")])), /cần chức vụ/);
  assert.match(save([], withNorms([norm("CN", 1.5, 12, "2026-01-01")])), /số nguyên không âm/);
  assert.match(save([], withNorms([norm("CN", 2, 0, "2026-01-01")])), /1 đến 120 tháng/);
  assert.match(save([], withNorms([norm("CN", 2, 12, "2026-01-01"), norm("CN", 3, 6, "2026-01-01")])), /trùng chức vụ CN/);
  const saved = withNorms([norm("CN", 2, 12, "2026-01-01")]);
  assert.equal(save(saved, withNorms([norm("CN", 2, 12, "2026-01-01"), norm("CN", 3, 12, "2027-01-01")])), "", "thêm phiên bản mới");
  assert.match(save(saved, withNorms([norm("CN", 3, 12, "2026-01-01")])), /không được sửa hoặc xóa/);
  assert.match(save(saved, [{ ...item }]), /không được sửa hoặc xóa/);
});

test("U-PPE-NORM-06 báo cáo định mức tại ngày: đã cấp trong chu kỳ, còn được cấp, vượt; bỏ người hết hợp đồng; liệt kê người chưa có chức vụ", () => {
  const db = base([norm("CN", 2, 12, "2025-01-01")], {
    nhanvien: [{ "Mã NV": "A", "Họ và tên": "Nguyễn An" }, { "Mã NV": "B", "Họ và tên": "Trần Bình" }, { "Mã NV": "C", "Họ và tên": "Lê Cường" }, { "Mã NV": "D", "Họ và tên": "Phạm Dũng" }],
    hopdong: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Ngày vào làm": "2025-01-01" }, { "Mã NV": "B", "Số HĐLĐ": "HB", "Ngày vào làm": "2025-01-01" },
      { "Mã NV": "C", "Số HĐLĐ": "HC", "Ngày vào làm": "2025-01-01", "Ngày chấm dứt": "2026-06-30" }, { "Mã NV": "D", "Số HĐLĐ": "HD", "Ngày vào làm": "2025-01-01" }],
    chitiethd: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Hiệu lực từ": "2025-01-01", "Chức vụ": "CN" }, { "Mã NV": "B", "Số HĐLĐ": "HB", "Hiệu lực từ": "2025-01-01", "Chức vụ": "CN" },
      { "Mã NV": "C", "Số HĐLĐ": "HC", "Hiệu lực từ": "2025-01-01", "Chức vụ": "CN" }, { "Mã NV": "D", "Số HĐLĐ": "HD", "Hiệu lực từ": "2025-01-01" }],
    dm_chucvu: [{ "Mã chức vụ": "CN", "Tên chức vụ": "Công nhân" }],
    benefitIssues: [issued("BH0", "2025-10-01", 2), issued("BH1", "2026-03-01", 1),
      { ...issued("BH2", "2026-05-01", 3), lines: [{ employee: "B", item: "GIAY", size: "39", quantity: 3 }] }]
  });
  const rep = B.ppeNormReport(db, "2026-11-10");
  assert.deepEqual(rep.rows.map(r => [r["Mã NV"], r["Chức vụ"], r["Mã vật tư"], r["Tính từ ngày"], r["Đã cấp"], r["Còn được cấp"], r["Vượt"]]),
    [["A", "Công nhân", "GIAY", "11/11/2025", 1, 1, 0], ["B", "Công nhân", "GIAY", "11/11/2025", 3, 0, 1]],
    "lần cấp 01/10/2025 ngoài chu kỳ; C hết hợp đồng; MUBH chưa có định mức nên không có dòng");
  assert.deepEqual(rep.unknown, [{ "Mã NV": "D", "Họ và tên": "Phạm Dũng" }]);
  assert.equal(rep.columns.length, 12);
  assert.deepEqual(B.ppeNormReport(db, "10/11/2026").rows, [], "ngày không hợp lệ");
  assert.deepEqual(B.ppeNormReport({ ...db, benefitPpeItems: db.benefitPpeItems.map(i => ({ ...i, norms: undefined })) }, "2026-11-10").rows, []);
});
