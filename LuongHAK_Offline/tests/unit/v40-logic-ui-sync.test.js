// V4.0 — v2.1.53: sửa 5 lỗi logic tính toán/kiểm tra dữ liệu, đồng bộ quyền hủy phiếu nháp, cô lập đọc thêm bảng. Dữ liệu giả.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const B = require("../../core/benefits.js");
const R = require("../../core/benefits-rules.js");
const TC = require("../../core/tax-config.js");
const ri = require("../../v33/read-isolation.js");
const { applyMutationToDoc, syncMergedDeltaMutation } = require("../../v33/mutation-apply.js");
const APP = path.resolve(__dirname, "../..");
const read = (f) => fs.readFileSync(path.join(APP, f), "utf8");

const when = "2026-11-20T08:00:00.000Z";

// ---------- 1. okQty: tiêu chuẩn theo công nhận đủ số 2 chữ số thập phân ----------
test("V2153-01 tiêu chuẩn theo công chấp nhận 0.07, 0.14, 0.29, 0.55, 0.57, 1.1, 1.13; từ chối 0.123 và số âm", () => {
  const save = (quantity, basis) => B.validateChanges("benefitStandards", { benefitStandards: [] },
    { benefitStandards: [{ code: "S1", from: "2026-01-01", ...(basis ? { basis } : {}), items: [{ code: "MILK", name: "Sữa", unit: "hộp", quantity }] }] },
    { user: "kt", perms: ["dm.edit"] }, "single");
  for (const q of [0.07, 0.14, 0.29, 0.55, 0.57, 1.1, 1.13, 0, 2]) assert.equal(save(q, "cong"), "", "phải nhận " + q);
  for (const q of [0.123, -0.5, -1, NaN, Infinity]) assert.match(save(q, "cong"), /định mức không hợp lệ/, "phải từ chối " + q);
  assert.match(save(0.5), /định mức không hợp lệ/, "theo tháng vẫn chỉ nhận số nguyên");
  assert.equal(save(3), "");
});

// ---------- 2. issued(): bỏ qua điều chỉnh của chính phiếu đang loại trừ ----------
test("V2153-02 issued(db, period, ignoreId) không trừ điều chỉnh của chính phiếu ignoreId nên không âm", () => {
  const doc = { id: "P1", type: "milk", date: "2026-11-10", period: "2026-11", maker: "hr", status: "issued", reviewer: "boss", confirmedAt: when,
    lines: [{ employee: "A", item: "MILK", quantity: 4 }] };
  const other = { ...doc, id: "P2", lines: [{ employee: "A", item: "MILK", quantity: 2 }] };
  const db = { benefitIssues: [doc, other], benefitAdjustments: [
    { id: "DC-P1-01", ref: "P1", kind: "recall", reason: "Trả lại", by: "boss", at: when, lines: [{ employee: "A", item: "MILK", quantity: 1 }] },
    { id: "DC-P2-01", ref: "P2", kind: "recall", reason: "Trả lại", by: "boss", at: when, lines: [{ employee: "A", item: "MILK", quantity: 1 }] }] };
  const key = JSON.stringify(["A", "MILK"]);
  assert.equal(B.issued(db, "2026-11").get(key), 4, "4 + 2 − 1 − 1");
  assert.equal(B.issued(db, "2026-11", "P1").get(key), 1, "bỏ cả phiếu P1 lẫn điều chỉnh của P1: 2 − 1");
  assert.equal(B.issued({ ...db, benefitIssues: [doc] }, "2026-11", "P1").get(key), undefined, "không còn số âm −1");
});

// ---------- 3. ppeIssuedBetween / ppeNormReport tại ngày quá khứ ----------
const norm = (title, quantity, months, from) => ({ title, quantity, months, from });
const ppeBase = (over) => Object.assign({
  nhanvien: [{ "Mã NV": "A", "Họ và tên": "Nguyễn An" }],
  hopdong: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Ngày vào làm": "2025-01-01" }],
  chitiethd: [{ "Mã NV": "A", "Số HĐLĐ": "HA", "Hiệu lực từ": "2025-01-01", "Phòng ban": "SX", "Chức vụ": "CN" }],
  benefitPpeItems: [{ code: "GIAY", name: "Giày bảo hộ", group: "Giày", unit: "đôi", spec: "", active: true, sizes: ["39", "40"], norms: [norm("CN", 2, 12, "2025-01-01")] }],
  benefitIssues: [{ type: "ppe", id: "BH1", date: "2026-03-01", period: "2026-03", maker: "hr", status: "issued", reviewer: "boss", confirmedAt: when,
    lines: [{ employee: "A", item: "GIAY", size: "40", quantity: 2 }] }],
  benefitAdjustments: [{ id: "DC-BH1-01", ref: "BH1", kind: "recall", reason: "Trả lại", by: "boss", at: "2026-09-01T03:00:00.000Z", date: "2026-09-01",
    lines: [{ employee: "A", item: "GIAY", size: "40", quantity: 1 }] }]
}, over || {});

test("V2153-03 ppeIssuedBetween và ppeNormReport tại ngày quá khứ không bị lượt thu hồi có ngày sau `to` trừ ngược", () => {
  const db = ppeBase();
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-06-02", "2026-06-01"), 2, "thu hồi 01/09/2026 chưa xảy ra tại 01/06/2026");
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-10-02", "2026-10-01"), 1, "sau ngày thu hồi thì trừ");
  assert.equal(B.ppeIssuedBetween(db, "A", "GIAY", "2025-09-02", "2026-09-01"), 1, "thu hồi đúng ngày `to` thì tính");
  const past = B.ppeNormReport(db, "2026-06-01").rows[0], now = B.ppeNormReport(db, "2026-10-01").rows[0];
  assert.deepEqual([past["Đã cấp"], past["Còn được cấp"]], [2, 0]);
  assert.deepEqual([now["Đã cấp"], now["Còn được cấp"]], [1, 1]);
  // Hồ sơ cũ không có `date`: lấy ngày của thời điểm thao tác (giờ Việt Nam), cùng cách tính với sổ cái.
  const legacy = ppeBase({ benefitAdjustments: [{ ...ppeBase().benefitAdjustments[0], date: undefined, at: "2026-08-31T18:30:00.000Z" }] });
  assert.equal(B.ppeIssuedBetween(legacy, "A", "GIAY", "2025-09-01", "2026-08-31"), 2, "18:30 UTC ngày 31/08 là 01:30 ngày 01/09 giờ Việt Nam");
  assert.equal(B.ppeIssuedBetween(legacy, "A", "GIAY", "2025-09-02", "2026-09-01"), 1);
  assert.equal(B.adjustmentDate(legacy.benefitAdjustments[0]), "2026-09-01", "khớp ngày hiển thị của sổ cái");
});

test("V2153-04 ppeNormReport dùng chung chỉ mục nhân sự (ix) khi tra chức vụ", () => {
  const src = read("core/benefits-rules.js");
  assert.match(src, /function titleOf\(db, employee, date, ix\)/);
  assert.match(src, /H\.hienHanh\(db, employee, date, ix\)/);
  assert.match(src, /const title = titleOf\(db, employee, date, ix\);/);
  const H = require("../../hr.js"), db = ppeBase();
  assert.equal(R.titleOf(db, "A", "2026-06-01", H.buildIndex(db)), "CN");
  assert.equal(R.titleOf(db, "A", "2026-06-01"), "CN", "không truyền ix vẫn chạy như cũ");
});

// ---------- 4. tax-config: chồng khoảng hiệu lực khi để trống "Hiệu lực đến" ----------
test("V2153-05 tax-config.check() phát hiện chồng khoảng khi có phiên bản không ghi Hiệu lực đến; không báo giả khi nối tiếp", () => {
  const v = (from, to) => ({ "Mã thuế TNCN": "LT01", "Nội dung": "Lũy tiến", "Phương pháp": "LUY_TIEN", "Hiệu lực từ": from, ...(to ? { "Hiệu lực đến": to } : {}) });
  const bac = { "Mã thuế TNCN": "LT01", "Bậc": 1, "Thu nhập từ": 0, "Thu nhập đến": 0, "Tỷ lệ": 0.05, "Hiệu lực từ": "2025-01-01" };
  const overlap = (rows) => TC.check({ dm_tncn: rows, dm_bacthue: [bac] }).filter((x) => /chồng khoảng hiệu lực/.test(x.msg));
  assert.equal(overlap([v("2025-01-01"), v("2026-01-01")]).length, 1, "cả hai đều để trống Hiệu lực đến");
  assert.equal(overlap([v("2025-01-01"), v("2026-01-01", "2026-12-31")]).length, 1, "bản cũ mở, bản mới có hạn");
  assert.equal(overlap([v("2025-01-01", "2026-06-30"), v("2026-01-01")]).length, 1, "bản cũ kết thúc sau ngày bản mới bắt đầu");
  assert.equal(overlap([v("2025-01-01", "2025-12-31"), v("2026-01-01")]).length, 0, "bản cũ kết thúc trước ngày bản mới bắt đầu");
  assert.equal(overlap([v("2026-01-01"), v("2025-01-01", "2025-12-31")]).length, 0, "thứ tự dòng không ảnh hưởng");
  assert.equal(overlap([v("2025-01-01", "2025-06-30"), v("2025-07-01", "2025-12-31")]).length, 0);
  assert.equal(overlap([v("2025-01-01", "2025-12-31"), v("2025-06-01", "2026-06-30")]).length, 1, "hai bản có hạn chồng nhau vẫn báo");
  assert.equal(overlap([v("2025-01-01"), { ...v("2026-01-01"), "Trạng thái": "Nháp" }]).length, 0, "bản nháp không xét");
});

// ---------- 5. benefits-import: trả cảnh báo vượt định mức bảo hộ ----------
test("V2153-06 planImport() trả warnings vượt định mức bảo hộ trên từng phiếu (không chặn lưu nháp)", () => {
  const db = ppeBase({ benefitAdjustments: [] });
  const row = (n, id, qty) => ({ row: n, values: { "Mã phiếu": id, "Ngày cấp": "2026-11-10", "Địa điểm": "Xưởng", "Mã NV": "A", "Mã vật tư": "GIAY", "Kích cỡ": "40", "Số lượng": qty, "Lý do": "", "Ghi chú": "" } });
  const plan = B.planImport(db, "ppe", [row(3, "BH9", 1)], "hr", () => ({ code: "SX", name: "Sản xuất" }));
  assert.deepEqual(plan.errors, []);
  const v = plan.vouchers[0];
  assert.equal(v.action, "new"); assert.deepEqual(v.issues, []);
  assert.equal(v.warnings.length, 1);
  assert.match(v.warnings[0], /^BH9 · A \/ GIAY: vượt định mức chức vụ CN \(2 đôi\/12 tháng\) — đã cấp 2/);
  const ok = B.planImport(ppeBase({ benefitIssues: [], benefitAdjustments: [] }), "ppe", [row(3, "BH9", 1)], "hr", () => null).vouchers[0];
  assert.deepEqual(ok.warnings, [], "trong định mức thì không cảnh báo");
  const bad = B.planImport(db, "ppe", [row(3, "BH9", 0)], "hr", () => null).vouchers[0];
  assert.equal(bad.action, "error"); assert.deepEqual(bad.warnings, [], "phiếu lỗi không kèm cảnh báo");
  const ui = read("app-src/29-cap-phat-bao-cao.js");
  assert.match(ui, /v\.warnings \|\| \[\]/); assert.match(ui, /data-cp-import-warnings/); assert.match(ui, /không chặn lưu nháp/);
});

// ---------- 6. Đồng bộ quyền "Hủy phiếu nháp" giữa giao diện và tiến trình chính ----------
test("V2153-07 validateChanges: người lập hủy nháp của mình; người khác không có hr.approve bị chặn; phiếu đã cấp vẫn cần người xác nhận", () => {
  const draft = { type: "ppe", id: "BH1", date: "2026-11-10", period: "2026-11", maker: "hr", status: "draft", lines: [{ employee: "A", item: "GIAY", size: "40", quantity: 1 }] };
  const db = ppeBase({ benefitIssues: [draft], benefitAdjustments: [] });
  const recall = (doc, by, reason) => ({ ...db, benefitIssues: [{ ...doc, status: "recalled", recalledBy: by, reason }] });
  const save = (prior, next, who, mode) => B.validateChanges("benefitIssues", prior, next, who, mode || "roles");
  assert.equal(save(db, recall(draft, "hr", "Lập nhầm"), { user: "HR", perms: ["hr.edit"] }), "", "người lập hủy nháp của mình");
  assert.equal(save(db, recall(draft, "hr", "Lập nhầm"), { user: "hr", perms: ["hr.edit"] }, "single"), "", "chế độ một người duyệt cũng cho người lập hủy nháp");
  assert.match(save(db, recall(draft, "hr", ""), { user: "hr", perms: ["hr.edit"] }), /cần lý do/, "vẫn phải ghi lý do");
  assert.match(save(db, { ...db, benefitIssues: [{ ...draft, status: "recalled", recalledBy: "hr", reason: "x", lines: [] }] }, { user: "hr", perms: ["hr.edit"] }), /cần lý do/, "không được đổi nội dung khi hủy");
  assert.match(save(db, recall(draft, "hr2", "Lập nhầm"), { user: "hr2", perms: ["hr.edit"] }), /quyền xác nhận/, "người khác chỉ có hr.edit bị chặn");
  assert.match(save(db, recall(draft, "hr", "Lập nhầm"), { user: "hr", perms: [] }), /quyền xác nhận/, "người lập nhưng đã mất hr.edit bị chặn");
  assert.equal(save(db, recall(draft, "boss", "Lập nhầm"), { user: "boss", perms: ["hr.approve"] }), "", "người xác nhận khác người lập vẫn hủy được");
  const issued = { ...draft, status: "issued", reviewer: "boss", confirmedAt: when };
  const dbIssued = { ...db, benefitIssues: [issued] };
  assert.match(save(dbIssued, { ...db, benefitIssues: [{ ...issued, status: "recalled", recalledBy: "hr", reason: "x" }] }, { user: "hr", perms: ["hr.edit"] }), /quyền xác nhận/, "người lập không thu hồi được phiếu đã cấp");
  assert.match(save(db, { ...db, benefitIssues: [{ ...draft, status: "issued", reviewer: "hr", confirmedAt: when }] }, { user: "hr", perms: ["hr.edit", "hr.approve"] }), /quyền xác nhận/, "người lập không tự xác nhận phiếu của mình");
  const ui = read("app-src/28-cap-phat.js");
  assert.match(ui, /if \(\(can\("hr\.edit"\) && doc\.maker === me\) \|\| canConfirm\) bar\.appendChild\(btn\("Hủy phiếu nháp"/, "nút trên giao diện khớp điều kiện của tiến trình chính");
});

// ---------- 7. Cô lập đọc: thêm bảng còn thiếu ----------
const isoDoc = {
  schemaVersion: 5, nguoidung: [{ tenDangNhap: "admin", vaiTro: "admin", hash: "h", salt: "s", iter: 1 }],
  nhanvien: [{ "Mã NV": "NV001" }], quyenloiphep: [{ "Mã NV": "NV001", nam: 2026, soNgay: 12 }],
  benefitAssignments: [{ employee: "NV001" }], benefitIssues: [{ id: "P1" }], benefitAdjustments: [{ id: "DC1" }],
  congtac: [{ "Mã NV": "NV001", ngay: "2026-11-02" }], nghiphep: [{ "Mã NV": "NV001" }], nghiom: [{ "Mã NV": "NV001" }],
  productionAttendance: [{ "Mã NV": "NV001", cong: 1 }], sl_chuyenky: [{ ky: "2026-11", tan: 3 }], chamcong: [{ "Mã NV": "NV001" }], ttluong: [{ maNV: "NV001" }]
};

test("V2153-08 read-isolation: chỉ input.view không đọc được nghiom/benefitIssues/congtac; payroll.calc vẫn đọc bảng cần để tính lương", () => {
  const input = ri.filterDocForSession(isoDoc, { user: "nhap", perms: ["input.view", "input.edit"] });
  for (const t of ["nghiom", "nghiphep", "congtac", "benefitIssues", "benefitAssignments", "benefitAdjustments", "quyenloiphep", "ttluong"]) assert.equal(input[t], undefined, "input.view không đọc " + t);
  for (const t of ["chamcong", "productionAttendance", "sl_chuyenky"]) assert.ok(Array.isArray(input[t]), "input.view vẫn đọc " + t);
  const calc = ri.filterDocForSession(isoDoc, { user: "kt", perms: ["payroll.calc"] });
  for (const t of ["nghiom", "congtac", "nghiphep", "productionAttendance", "sl_chuyenky", "ttluong"]) assert.ok(Array.isArray(calc[t]), "payroll.calc đọc " + t);
  for (const t of ["benefitIssues", "quyenloiphep", "nhanvien"]) assert.equal(calc[t], undefined, "payroll.calc không có hr.view thì không đọc " + t);
  const none = ri.filterDocForSession(isoDoc, { user: "xem", perms: ["report.view"] });
  for (const t of ["congtac", "nghiphep", "nghiom", "productionAttendance", "sl_chuyenky"]) assert.equal(none[t], undefined, "không quyền lương/nhân sự/nhập liệu thì không đọc " + t);
  const hr = ri.filterDocForSession(isoDoc, { user: "ns", perms: ["hr.view"] });
  for (const t of ["quyenloiphep", "benefitIssues", "congtac", "nghiom"]) assert.ok(Array.isArray(hr[t]), "hr.view đọc " + t);
});

test("V2153-09 mergePreservingHidden và syncMergedDeltaMutation bảo toàn bảng mới bị ẩn khi ghi toàn phần / ghi delta", () => {
  const sess = { user: "nhap", perms: ["input.view", "input.edit"] };
  const visible = ri.filterDocForSession(isoDoc, sess);
  const merged = ri.mergePreservingHidden({ ...visible, chamcong: [] }, isoDoc, sess);
  for (const t of ["quyenloiphep", "benefitAssignments", "benefitIssues", "benefitAdjustments", "congtac", "nghiphep", "nghiom"]) assert.deepEqual(merged[t], isoDoc[t], "ghi toàn phần giữ " + t);
  assert.deepEqual(merged.chamcong, []);
  const names = [...ri.hiddenTablesForPerms(sess.perms)];
  const forged = { tables: { congtac: [], benefitIssues: [], nghiom: [{ hacked: 1 }], chamcong: [{ "Mã NV": "NV002" }] }, dropTables: ["quyenloiphep", "nghiphep"] };
  const safe = syncMergedDeltaMutation(forged, applyMutationToDoc(isoDoc, forged), names, isoDoc);
  const after = applyMutationToDoc(isoDoc, safe);
  for (const t of ["congtac", "benefitIssues", "nghiom", "quyenloiphep", "nghiphep"]) assert.deepEqual(after[t], isoDoc[t], "ghi delta không ghi đè/xóa " + t);
  assert.deepEqual(after.chamcong, [{ "Mã NV": "NV002" }], "bảng được phép vẫn ghi bình thường");
  const one = syncMergedDeltaMutation({ table: "sl_chuyenky", action: "replace", delta: [] }, isoDoc, [...ri.hiddenTablesForPerms(["hr.view"])], isoDoc);
  assert.deepEqual(applyMutationToDoc(isoDoc, one).sl_chuyenky, isoDoc.sl_chuyenky, "hr.view không có quyền nhập liệu/lương: không xóa được sl_chuyenky");
});

// ---------- 8. Đồng bộ giao diện ----------
test("V2153-10 giao diện: ô số nhận số thập phân, Xuất PDF định mức bảo hộ đồng bộ, màu theo biến CSS, không alert() ở Cấp phát/Phúc lợi", () => {
  const pl = read("app-src/30-phuc-loi.js"), bc = read("app-src/29-cap-phat-bao-cao.js");
  assert.match(pl, /if \(type === "number"\) input\.step = "any";/);
  const pdf = bc.slice(bc.indexOf('btn("⬇ Xuất PDF"'), bc.indexOf("box.appendChild(bar); box.appendChild(tw);"));
  assert.match(pdf, /if \(!rows\.length\) \{ toast\("Không có dữ liệu để xuất PDF"\); return; \}/);
  assert.match(pdf, /\{ chuKy: DR && DR\.SIGN \}/);
  assert.match(pdf, /audit\("Xuất PDF báo cáo định mức bảo hộ", cpNormScope\(n\)\)/);
  assert.match(bc, /data-cp-norm-empty": hasNorms \? "no-match" : "no-norms"/, "phân biệt chưa có định mức và không có người khớp");
  assert.match(read("app-src/07-bang-nhap-lieu.js"), /color:var\(--red\)'>⚠ /);
  assert.match(read("app-src/17-chot-ky.js"), /color:var\(--mut\);font-size:12px/);
  assert.match(read("app-src/21-mau-bao-cao-rieng.js"), /color:var\(--mut\)'>Tổng công/);
  for (const f of ["28-cap-phat.js", "29-cap-phat-bao-cao.js", "30-phuc-loi.js"]) assert.doesNotMatch(read("app-src/" + f), /(^|[^\w.$])alert\s*\(/m, f);
  assert.match(read("app-src/28-cap-phat.js"), /function cpNotice\(message\)/);
});

test("V2153-11 giữ App ID; Electron ghim cố định, không thấp hơn 45.7.0 của PR #251", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.build.appId, "vn.hak.luong");
  const v = pkg.devDependencies.electron;
  assert.match(v, /^\d+\.\d+\.\d+$/, "Electron phải ghim đúng một số phiên bản (không ^ hay ~)");
  const [major, minor] = v.split(".").map(Number);
  assert.ok(major > 45 || (major === 45 && minor >= 7), "đã gồm phần nâng Electron 45.7.0 của PR #251");
});
