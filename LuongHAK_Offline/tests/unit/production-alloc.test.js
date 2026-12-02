// Phân bổ khối lượng như công cụ HAK (2.0-α19): chia phiếu theo tổ + NV vắng; 2 cơ chế bù lương của công cụ; đọc file mẫu công cụ
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const PA = require("../../core/production-alloc.js");
const HR = require("../../hr.js");
const E = require("../../engine.js");
const IMP = require("../../core/importer.js");
const { baseDb, staff } = require("../fixtures/build.js");

const TO = { "02.02": [{ ma: "A", hoTen: "Trần Văn Long" }, { ma: "B", hoTen: "Lê Định" }, { ma: "C", hoTen: "Phan Văn Hùng" }, { ma: "D", hoTen: "Đỗ Long" }] };
const mem = (d, pb) => TO[pb] || null;

test("U-PA-01 chia ĐỀU cho người có mặt; NV vắng so theo từ cuối, không dấu (như công cụ); nhận cả Mã NV", () => {
  const r = PA.allocate([{ phieu: 1, ngay: "2026-06-01", kl: 9, maPB: "02.02", vang: "dinh, C" }], mem);
  assert.deepEqual(r.shares.map((x) => [x.ma, x.kl]), [["A", 4.5], ["D", 4.5]]);
  assert.equal(r.audit[0].soNguoi, 2); assert.equal(r.total, 9); assert.equal(r.unallocated, 0);
});

test("U-PA-02 (V5 VII.1) trùng tên cuối → KHÔNG tự loại ai: giữ phiếu PENDING_IDENTITY + liệt kê ứng viên; tên vắng không khớp ai → cảnh báo", () => {
  // "Long" khớp 2 người (Trần Văn Long, Đỗ Long) → mơ hồ → phiếu 2 được giữ nguyên, không chia cho ai
  const r = PA.allocate([{ phieu: 2, ngay: "2026-06-01", kl: 6, maPB: "02.02", vang: "Long; Tuấn" }], mem);
  assert.deepEqual(r.shares, []); assert.equal(r.unallocated, 6); assert.equal(r.total, 6);
  assert.equal(r.audit[0].pending, true); assert.equal(r.audit[0].pendingKind, "IDENTITY");
  assert.deepEqual(r.audit[0].mo[0].ungVien.map((x) => x.ma), ["A", "D"]);
  assert.match(r.warnings.join("\n"), /PENDING_IDENTITY.*"Long" = A Trần Văn Long \/ D Đỗ Long/);
  // tên vắng KHÔNG khớp ai (không mơ hồ) → phiếu vẫn chia cho người có mặt + cảnh báo
  const r2 = PA.allocate([{ phieu: 3, ngay: "2026-06-01", kl: 6, maPB: "02.02", vang: "Tuấn" }], mem);
  assert.equal(r2.shares.length, 4); assert.match(r2.warnings.join("\n"), /"Tuấn" không khớp ai/);
});

test("U-PA-02b trùng tên nhưng phiếu ghi MÃ NV → định danh duy nhất, không mơ hồ, chia bình thường (ưu tiên Mã NV)", () => {
  const r = PA.allocate([{ phieu: 4, ngay: "2026-06-01", kl: 6, maPB: "02.02", vang: "A" }], mem);
  assert.deepEqual(r.shares.map((x) => [x.ma, x.kl]), [["B", 2], ["C", 2], ["D", 2]]);
  assert.equal(r.unallocated, 0);
});

test("U-PA-02c bảo toàn khối lượng: tổng đã chia + chưa phân bổ = tổng phiếu gốc (cả khi có phiếu bị giữ)", () => {
  const rows = [
    { phieu: 1, ngay: "2026-06-01", kl: 9.1, maPB: "02.02", vang: "" },
    { phieu: 2, ngay: "2026-06-01", kl: 6.3, maPB: "02.02", vang: "Long" },      // PENDING_IDENTITY
    { phieu: 3, ngay: "2026-06-01", kl: 5.7, maPB: "99.99", vang: "" },          // mã tổ lạ
    { phieu: 4, ngay: "2026-06-02", kl: 7.7, maPB: "02.02", vang: "dinh, C" }];
  const r = PA.allocate(rows, mem);
  const chia = r.shares.reduce((a, x) => a + x.kl, 0);
  assert.ok(Math.abs(chia + r.unallocated - r.total) < 1e-9, chia + " + " + r.unallocated + " ≠ " + r.total);
  assert.ok(Math.abs(r.total - (9.1 + 6.3 + 5.7 + 7.7)) < 1e-9);
  assert.ok(Math.abs(r.unallocated - (6.3 + 5.7)) < 1e-9);
});

test("U-PA-03 mã tổ lạ / không còn ai có mặt → chưa phân bổ, có cảnh báo, không bỏ sót", () => {
  const r = PA.allocate([{ phieu: 3, ngay: "2026-06-01", kl: 5, maPB: "09.99" }, { phieu: 4, ngay: "2026-06-01", kl: 7, maPB: "02.02", vang: "Long Định Hùng" }], mem);
  assert.equal(r.shares.length, 0); assert.equal(r.unallocated, 12); assert.equal(r.warnings.filter((w) => /chưa phân bổ/.test(w)).length, 2);
  assert.equal(r.byDept["09.99"].unallocated, 5); assert.equal(r.byDept["02.02"].unallocated, 7);
});

function hrDb() {
  const db = baseDb();
  const P = [["T1", "Trần Văn Long", "2025-01-01", ""], ["T2", "Lê Văn Định", "2025-01-01", ""], ["T3", "Phan Văn Hùng", "2026-10-03", ""], ["T4", "Ngô Minh", "2025-01-01", "2026-10-05"]];
  P.forEach(([ma, ten, vao, cd]) => {
    db.nhanvien.push({ "Mã NV": ma, "Họ và tên": ten });
    db.hopdong.push({ "Mã NV": ma, "Số HĐLĐ": ma + "/H", "Ngày vào làm": vao, "Ngày chấm dứt": cd });
    db.chitiethd.push({ "Mã NV": ma, "Số HĐLĐ": ma + "/H", "Hiệu lực từ": vao, "Phòng ban": "02.02", "Mã lương": "SP" });
  });
  // T2 điều chuyển sang tổ 02.01 từ 06/10
  db.chitiethd.push({ "Mã NV": "T2", "Số HĐLĐ": "T2/H", "Hiệu lực từ": "2026-10-06", "Phòng ban": "02.01", "Mã lương": "SP" });
  return db;
}

test("U-PA-04 tổ theo NGÀY CÂN từ hồ sơ: chưa vào làm / đã nghỉ việc / đã điều chuyển thì không nhận; phiếu giao trực tiếp cũng xét hiệu lực hợp đồng", () => {
  const db = hrDb();
  // Mục IX: phải có chấm công BT đúng ngày mới được chia (không còn tự coi cả tổ có mặt khi chưa
  // chấm công) — thêm chấm công BT cho mọi người ở các ngày phiếu dùng tới; người không đủ điều
  // kiện hồ sơ (chưa vào làm / đã nghỉ / đã chuyển tổ) vẫn bị loại như cũ, không liên quan chấm công.
  db.chamcong = ["T1", "T2", "T3", "T4"].map((ma) => ({ "Kỳ": "2026-10", "Mã NV": ma, "Hình thức công": "BT", "01": "1", "07": "1" }));
  db.sanluong = [
    { "Phiếu cân": "P1", "Ngày cân": "2026-10-01", "KL hàng (Tấn)": "30", "Mã phòng ban": "02.02", "NV vắng": "" },   // T1 T2 T4 (T3 chưa vào)
    { "Phiếu cân": "P2", "Ngày cân": "2026-10-07", "KL hàng (Tấn)": "10", "Mã phòng ban": "02.02", "NV vắng": "" },   // T1 T3 (T4 nghỉ, T2 đã chuyển tổ)
    { "Phiếu cân": "P3", "Ngày cân": "2026-10-08", "KL hàng (Tấn)": "4", "Mã NV": "T4" },                              // giao trực tiếp
    { "Phiếu cân": "P4", "Ngày cân": "2026-09-30", "KL hàng (Tấn)": "99", "Mã phòng ban": "02.02" },                 // kỳ khác
    { "Phiếu cân": "P5", "Ngày cân": "2026-10-09", "KL hàng (Tấn)": "3" }                                             // chưa gán
  ];
  const k = HR.sanLuongKy(db, 2026, 10, "sanluong"), by = {};
  k.rows.forEach((r) => { by[r["Mã NV"]] = (by[r["Mã NV"]] || 0) + Number(r["KL hàng (Tấn)"]); });
  assert.deepEqual(by, { T4: 10, T1: 15, T2: 10, T3: 5 });
  assert.equal(k.chuaGan.length, 1); assert.equal(k.direct.length, 0); assert.equal(k.invalidDirect[0]["Phiếu cân"], "P3");
  assert.equal(db.sanluong.length, 5, "không sửa dữ liệu gốc");
});

// ---- Bù lương: so với CÔNG THỨC CỦA CÔNG CỤ (viết lại từ code công cụ: computeLuong / slThamChieuTan) ----
const GIA = 6000; // mức sàn 200.000đ/công lấy từ danh mục chuẩn (SP)
function step(c, sun) { if (!sun) return c < 0.5 ? 0 : c < 1 ? 16.666667 : 33.333333; return c < 0.5 ? 0 : c < 1 ? 16.666667 : c < 1.5 ? 33.333333 : 49.9999999; }
function congCu(days) { let bu = 0; days.forEach((d) => { if (d.ht === "PN") return; if (d.tan > 0 || d.bt > 0) { const pay = (d.tan || 0) * GIA, th = step(d.bt, d.sun) * GIA; bu += Math.max(pay, th) - pay; } }); return Math.round(bu); }
function app(days, mode) {
  const db = baseDb(); db.nhansu = [staff({ "Mã tiền lương 1": "SP", "Mã PB": "02.02" })];
  const rows = {}; db.sanluong = [];
  days.forEach((d) => { const ht = d.ht || "BT"; const r = rows[ht] || (rows[ht] = { "Kỳ": "2026-09", "Mã NV": "NV", "Hình thức công": ht }); r[String(d.day).padStart(2, "0")] = String(d.bt);
    if (d.tan) db.sanluong.push({ "Phiếu cân": "P" + d.day, "Ngày cân": "2026-09-" + String(d.day).padStart(2, "0"), "KL hàng (Tấn)": String(d.tan), "Mã NV": "NV" }); });
  db.chamcong = Object.values(rows);
  return E.tinhBangLuong(db, 2026, 9, mode).bangluong[0]["Lương bù SL"];
}
test("U-PA-05 bù theo ngày bậc thang (Đại Hiệp) = đúng công thức mọi trường hợp (lẻ công, Chủ nhật, ngày không SL = 0, ngày CL lễ, ngày PN)", () => {
  const cases = [
    [{ day: 1, bt: 1, tan: 20 }], [{ day: 1, bt: 0.7, tan: 20 }], [{ day: 1, bt: 0.5, tan: 5 }], [{ day: 1, bt: 0.3, tan: 5 }],
    [{ day: 1, bt: 1, tan: 0 }], [{ day: 1, bt: 1, tan: 0, ht: "CL" }], [{ day: 1, bt: 1, tan: 10, ht: "CL" }], [{ day: 2, bt: 1, tan: 0, ht: "PN" }], [{ day: 1, bt: 1, tan: 40 }],
    [{ day: 6, bt: 1.5, tan: 40, sun: true }], [{ day: 6, bt: 1.2, tan: 10, sun: true }], [{ day: 6, bt: 2, tan: 10, sun: true }], [{ day: 1, bt: 1.5, tan: 10 }],
    [{ day: 1, bt: 1, tan: 10 }, { day: 2, bt: 0.5, tan: 1 }, { day: 6, bt: 1.5, tan: 5, sun: true }, { day: 7, bt: 1, tan: 0 }, { day: 8, bt: 1, tan: 0, ht: "CL" }]
  ];
  cases.forEach((c) => assert.equal(app(c, "daihiep"), congCu(c), JSON.stringify(c)));
});

test("U-PA-06 bù theo bình quân tổ như công cụ: (mức sàn − tiền SL tổ / số ngày tháng / số người) × công BT, chỉ người đủ ngưỡng công", () => {
  const db = baseDb();
  const mk = (ma, cong) => { const r = { "Kỳ": "2026-09", "Mã NV": ma, "Hình thức công": "BT" }; for (let d = 1; d <= cong; d++) r[String(d).padStart(2, "0")] = "1"; return r; };
  db.nhansu = [staff({ "Mã nhân viên": "A", "Mã tiền lương 1": "SP", "Mã PB": "02.02" }), staff({ "Mã nhân viên": "B", "Mã tiền lương 1": "SP", "Mã PB": "02.02" }), staff({ "Mã nhân viên": "C", "Mã tiền lương 1": "SP", "Mã PB": "02.02" }), staff({ "Mã nhân viên": "X", "Mã tiền lương 1": "SP", "Mã PB": "02.01" })];
  db.chamcong = [mk("A", 20), mk("B", 10), mk("C", 16), mk("X", 20)];
  db.sanluong = [{ "Phiếu cân": "1", "Ngày cân": "2026-09-01", "KL hàng (Tấn)": "600", "Mã NV": "A" }, { "Phiếu cân": "2", "Ngày cân": "2026-09-01", "KL hàng (Tấn)": "300", "Mã NV": "B" }, { "Phiếu cân": "3", "Ngày cân": "2026-09-01", "KL hàng (Tấn)": "2000", "Mã NV": "X" }];
  const bl = E.tinhBangLuong(db, 2026, 9, "to").bangluong, bu = Object.fromEntries(bl.map((r) => [r["Mã NV"], r["Lương bù SL"]]));
  const bq = (900 * 6000) / 30 / 3; // 60.000 đ/người/ngày
  assert.equal(bu.A, Math.round((200000 - bq) * 20)); assert.equal(bu.B, 0, "10 công < ngưỡng 15"); assert.equal(bu.C, Math.round((200000 - bq) * 16));
  assert.equal(bu.X, 0, "tổ 02.01: 2000 t × 6000 / 30 / 1 = 400.000 ≥ mức sàn");
});

test("U-PA-07 2 cách bù cũ (theo tháng / theo ngày liên tục) KHÔNG đổi số", () => {
  const c = [{ day: 1, bt: 0.7, tan: 20 }, { day: 2, bt: 1, tan: 0 }];
  // danh mục chuẩn chưa đặt 'ĐK_Bù lương' → 2 cách cũ không bù (như trước α19)
  assert.equal(app(c, false), 0); assert.equal(app(c, true), 0);
});

test("U-PA-08 đọc file theo mẫu công cụ: bỏ dòng tiêu đề, nhận 'Ngày cân 1', 'Biển số 1', 'Mã phòng ban', 'NV vắng'; bơm dăm nhận 'Số xe'", () => {
  const cols = ["Phiếu cân", "Ngày cân", "Biển số", "KL hàng (Tấn)", "Mã NV", "Mã phòng ban", "NV vắng", "Cân lần 1", "Cân lần 2"];
  const aoa = [["CÔNG TY — MẪU BẢNG KHỐI LƯỢNG"], ["Kỳ báo cáo: Tháng 6"], [], ["Phiếu cân", "Ngày cân 1", "Biển số 1", "Cân lần 1", "Cân lần 2", "KL hàng (Tấn)", "Mã phòng ban", "NV vắng"], [4979, "01/06/2026", "43A", 7540, 4410, 3.13, "02.02", "Kiểu, Long"], ["", "", "", "", "", "", "", ""]];
  const r = IMP.rowsFromAoa(aoa, "sanluong", cols);
  assert.equal(r.headerRow, 4); assert.equal(r.rows.length, 1);
  assert.deepEqual(r.rows[0], { "Phiếu cân": 4979, "Ngày cân": "01/06/2026", "Biển số": "43A", "Cân lần 1": 7540, "Cân lần 2": 4410, "KL hàng (Tấn)": 3.13, "Mã phòng ban": "02.02", "NV vắng": "Kiểu, Long" });
  const b = IMP.rowsFromAoa([["Phiếu", "Ngày", "Biển số", "Cân lần 1", "Cân lần 2", "Số xe", "Mã phòng ban", "NV vắng"], [201, "01/06/2026", "43A", "", "", 1, "02.02", ""]], "bandam", cols);
  assert.equal(b.rows[0]["KL hàng (Tấn)"], 1); assert.equal(b.rows[0]["Phiếu cân"], 201); assert.equal(b.rows[0]["Ngày cân"], "01/06/2026");
  const p = IMP.plan(baseDb(), "sanluong", cols, r.rows.concat([{ "Phiếu cân": 9, "Ngày cân": "2026-06-02", "KL hàng (Tấn)": 1, "Mã phòng ban": "77.77" }]), {});
  assert.equal(p.items[0].action, "add"); assert.equal(p.items[0].row["Ngày cân"], "2026-06-01"); assert.equal(p.items[0].line, 5, "báo đúng dòng Excel");
  assert.match(p.items[1].warn, /77\.77 chưa có trong Danh mục phòng ban/);
});

test("U-PA-09 NV vắng so CÓ DẤU trước: 'Tưởng' vắng không kéo theo 'Tường'; gõ không dấu vẫn nhận (trùng thì giữ phiếu PENDING_IDENTITY)", () => {
  const mem = [{ ma: "A", hoTen: "Lê Văn Tường" }, { ma: "B", hoTen: "Trần Tưởng" }, { ma: "C", hoTen: "Ngô Đào" }];
  const r1 = PA.allocate([{ phieu: "1", ngay: "2026-07-01", kl: 30, maPB: "02.02", vang: "Tưởng" }], () => mem);
  const got = {}; r1.shares.forEach((x) => { got[x.ma] = x.kl; });
  assert.deepStrictEqual(got, { A: 15, C: 15 });
  const r2 = PA.allocate([{ phieu: "2", ngay: "2026-07-01", kl: 30, maPB: "02.02", vang: "tuong" }], () => mem); // không dấu → khớp 2 người (Tường, Tưởng) → mơ hồ, giữ phiếu chờ xác nhận
  assert.deepStrictEqual(r2.shares, []); assert.equal(r2.unallocated, 30);
  assert.ok(r2.warnings.some((w) => /PENDING_IDENTITY/.test(w)));
});

test("U-PA-10 tên vắng không khớp ai (người đã nghỉ việc / chuyển tổ) → 1 cảnh báo gộp cho cả tổ, ghi đúng tên CÓ DẤU, số phiếu, khoảng ngày; phiếu vẫn chia cho người có mặt", () => {
  const rows = ["2026-09-03", "2026-09-04", "2026-09-05"].map((d, i) => ({ phieu: 12806 + i, ngay: d, kl: 8, maPB: "02.02", vang: "Đức" }));
  const r = PA.allocate(rows, mem);
  const w = r.warnings.filter((x) => /Đức/.test(x));
  assert.equal(w.length, 1, r.warnings.join("\n"));
  assert.match(w[0], /Tổ 02\.02: NV vắng "Đức" không khớp ai đang làm trong tổ — 3 phiếu \(ngày 03\/09 → 05\/09; phiếu 12806, 12807, 12808\)/);
  assert.ok(!/"duc"/.test(r.warnings.join("\n")), "không in dạng bỏ dấu");
  assert.equal(r.shares.filter((x) => x.phieu === 12806).length, 4); // vẫn chia đủ 4 người có mặt
  assert.match(r.audit[0].note, /"Đức" không khớp/); // chi tiết từng phiếu vẫn còn ở bảng đối soát
});

// Chủ sở hữu 12/10/2026: "ông Đức xin nghỉ không lương … phải có giải pháp với người nghỉ không lương" — duyệt: mọi loại nghỉ đã duyệt
test("U-PA-11 người có đơn nghỉ ĐÃ DUYỆT (không lương, chưa biết ngày về) → tự loại khỏi tổ ngày nghỉ; phiếu ghi vắng người đó không cảnh báo; đơn chờ duyệt / từ chối không loại", () => {
  const db = hrDb();
  db.nhanvien.push({ "Mã NV": "D", "Họ và tên": "Trần Văn Đức" });
  db.hopdong.push({ "Mã NV": "D", "Số HĐLĐ": "D/H", "Ngày vào làm": "2025-01-01", "Ngày chấm dứt": "" });
  db.chitiethd.push({ "Mã NV": "D", "Số HĐLĐ": "D/H", "Hiệu lực từ": "2025-01-01", "Phòng ban": "02.02", "Mã lương": "SP" });
  db.nghiphep = [{ "Mã NV": "D", "Số HĐLĐ": "D/H", "Loại nghỉ": "Nghỉ không hưởng lương", "Từ ngày": "2026-10-03", "Đến ngày": "", "Trạng thái duyệt": "Đã duyệt" },
    { "Mã NV": "T1", "Số HĐLĐ": "T1/H", "Loại nghỉ": "Nghỉ hằng năm", "Từ ngày": "2026-10-04", "Đến ngày": "2026-10-04", "Trạng thái duyệt": "Chờ duyệt" }];
  db.nghiom = [{ "Mã NV": "T1", "Số HĐLĐ": "T1/H", "Từ ngày": "2026-10-09", "Đến ngày": "2026-10-09", "Trạng thái duyệt": "Đã duyệt" }];
  // Mục IX: phải có chấm công BT đúng ngày mới được chia — thêm cho mọi người ở các ngày phiếu dùng
  // tới; đơn nghỉ đã duyệt vẫn loại người ra khỏi tổ TRƯỚC khi xét chấm công (nghiNgay() check trước),
  // nên không ảnh hưởng các trường hợp loại trừ đang kiểm thử ở đây.
  db.chamcong = ["D", "T1", "T2", "T3", "T4"].map((ma) => ({ "Kỳ": "2026-10", "Mã NV": ma, "Hình thức công": "BT", "02": "1", "03": "1", "04": "1", "09": "1", "20": "1" }));
  db.sanluong = [
    { "Phiếu cân": "P1", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": "30", "Mã phòng ban": "02.02", "NV vắng": "" },     // T1 T2 T4 D (D chưa nghỉ)
    { "Phiếu cân": "P2", "Ngày cân": "2026-10-03", "KL hàng (Tấn)": "30", "Mã phòng ban": "02.02", "NV vắng": "" },     // T1 T2 T3 T4 — D nghỉ, phiếu không ghi vắng
    { "Phiếu cân": "P3", "Ngày cân": "2026-10-04", "KL hàng (Tấn)": "40", "Mã phòng ban": "02.02", "NV vắng": "Đức" },  // T1 T2 T3 T4 — đơn T1 chờ duyệt: vẫn chia
    { "Phiếu cân": "P4", "Ngày cân": "2026-10-20", "KL hàng (Tấn)": "10", "Mã phòng ban": "02.02", "NV vắng": "" },     // T1 T3 — D nghỉ (chưa biết ngày về)
    { "Phiếu cân": "P5", "Ngày cân": "2026-10-09", "KL hàng (Tấn)": "8", "Mã phòng ban": "02.02", "NV vắng": "" }      // T3 — T1 nghỉ ốm đã duyệt
  ];
  const k = HR.sanLuongKy(db, 2026, 10, "sanluong"), by = {};
  k.rows.forEach((r) => { by[r["Mã NV"]] = (by[r["Mã NV"]] || 0) + Number(r["KL hàng (Tấn)"]); });
  assert.equal(by.D, 7.5, "chỉ nhận phiếu trước ngày nghỉ (30 / 4)");
  assert.equal(by.T1, 7.5 + 7.5 + 10 + 5, "T1: P1 + P2 + P3 (đơn chờ duyệt không loại) + P4; P5 nghỉ ốm");
  assert.equal(by.T3, 7.5 + 10 + 5 + 8);
  assert.ok(!k.alloc.warnings.some((w) => /Đức/.test(w)), k.alloc.warnings.join("\n"));
  assert.match(k.alloc.audit.find((a) => a.phieu === "P3").note, /"Đức" đang nghỉ \(Nghỉ không hưởng lương, đơn đã duyệt\)/);
  const d = k.alloc.nghi.find((x) => x.ma === "D");
  assert.deepEqual([d.loai, d.ngay], ["Nghỉ không hưởng lương", ["2026-10-03", "2026-10-04", "2026-10-09", "2026-10-20"]]);
  assert.deepEqual(HR.nghiNgay(db, "D", "2026-12-31"), { loai: "Nghỉ không hưởng lương", tu: "2026-10-03", den: "" });
  assert.equal(HR.nghiNgay(db, "D", "2026-10-02"), null);
});

// Chủ sở hữu 12/10/2026 (R-73): "1. công > 0 thì chia sản lượng (không quan tâm 0,5 hay 0,3) …; 2. công
// = 0 thì cảnh báo, coi như nghỉ nguyên ngày, không được chia". Phần 3 của R-73 ("ngày cả tổ chưa chấm
// công → vẫn chia theo NV vắng") đã bị GHI ĐÈ 13/10/2026 bởi Master Prompt mục IX (chủ sở hữu xác nhận
// lại qua yêu cầu nâng cấp Formula Engine): không có BT hợp lệ ngày nào → KHÔNG phân bổ ngày đó, giữ
// phiếu ở trạng thái chờ (PENDING_ATTENDANCE) — xem docs/PAYROLL_BUSINESS_VALIDATION.md PV-16.
test("U-PA-12 (R-73 + mục IX) chia theo chấm công: công > 0 (kể cả 0,3) → chia ĐỀU; công 0 / trống → không chia + báo; vẫn trừ NV vắng trên phiếu; ngày cả tổ CHƯA CÓ chấm công → KHÔNG phân bổ (PENDING_ATTENDANCE), không tự chia theo NV vắng", () => {
  const db = hrDb(); // tổ 02.02 ngày 01/10: T1 Long, T2 Định, T4 Minh (T3 chưa vào làm)
  const cc = (ma, ht, days) => { const r = { "Kỳ": "2026-10", "Mã NV": ma, "Hình thức công": ht }; Object.keys(days).forEach((d) => { r[String(d).padStart(2, "0")] = days[d]; }); return r; };
  db.chamcong = [cc("T1", "BT", { 1: "0,3", 2: "1" }), cc("T2", "BT", { 1: "1", 2: "0" }), cc("T4", "PN", { 1: "1" }), cc("T4", "BT", { 2: "1" })];
  db.sanluong = [
    { "Phiếu cân": "P1", "Ngày cân": "2026-10-01", "KL hàng (Tấn)": "30", "Mã phòng ban": "02.02", "NV vắng": "" },     // T1 (0,3) + T2; T4 chỉ có PN = nghỉ
    { "Phiếu cân": "P2", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": "20", "Mã phòng ban": "02.02", "NV vắng": "Minh" }, // T1; T2 công 0; T4 có công nhưng phiếu ghi vắng
    { "Phiếu cân": "P3", "Ngày cân": "2026-10-03", "KL hàng (Tấn)": "9", "Mã phòng ban": "02.02", "NV vắng": "" }       // cả tổ CHƯA CÓ chấm công ngày 03 → PENDING_ATTENDANCE, 9 tấn chưa phân bổ
  ];
  const k = HR.sanLuongKy(db, 2026, 10, "sanluong"), by = {};
  k.rows.forEach((r) => { by[r["Mã NV"]] = (by[r["Mã NV"]] || 0) + Number(r["KL hàng (Tấn)"]); });
  assert.deepEqual(by, { T1: 15 + 20, T2: 15 }); // P3 ngày 03: cả tổ chưa chấm công → KHÔNG phân bổ (T3/T4 không nhận gì)
  assert.equal(k.alloc.unallocated, 9, "9 tấn của P3 giữ ở trạng thái chờ phân bổ, không mất khối lượng");
  const kc = k.alloc.nghi.filter((x) => x.khongCong).map((x) => [x.ma, x.ngay]);
  assert.deepEqual(kc, [["T4", ["2026-10-01"]], ["T2", ["2026-10-02"]]]);
  assert.match(k.alloc.warnings.join("\n"), /Tổ 02\.02: chưa có chấm công 1 ngày có phiếu \(03\/10\).*CHỜ PHÂN BỔ \(PENDING_ATTENDANCE\)/);
  assert.match(k.alloc.warnings.join("\n"), /Phiếu P3.*CHƯA CÓ CHẤM CÔNG BT \(PENDING_ATTENDANCE\)/);
  const p3 = k.alloc.audit.find((a) => a.phieu === "P3");
  assert.equal(p3.pending, true); assert.equal(p3.soNguoi, 0);
  assert.match(p3.note, /PENDING_ATTENDANCE/);
  assert.ok(!/không khớp ai/.test(k.alloc.warnings.join("\n")), "NV vắng Minh vẫn khớp");
});

test("U-PA-13 phiếu ghi vắng \"Tưởng\" mà Tưởng không có công (đã loại) → KHÔNG bắt nhầm sang \"Tường\" (so có dấu trên cả người đã loại)", () => {
  const TO2 = { "02.02": Object.assign([{ ma: "A", hoTen: "Nguyễn Văn Tường" }, { ma: "C", hoTen: "Lê Hùng" }], { nghi: [{ ma: "B", hoTen: "Trần Tưởng", loai: "Không có công (chấm công = 0 / trống)", khongCong: true }] }) };
  const r = PA.allocate([{ phieu: 1, ngay: "2026-07-01", kl: 10, maPB: "02.02", vang: "Tưởng" }], (d, pb) => TO2[pb] || null);
  assert.deepEqual(r.shares.map((x) => [x.ma, x.kl]), [["A", 5], ["C", 5]]);
  assert.deepEqual(r.warnings, []); assert.deepEqual(r.nghi, []); // đã ghi vắng → không báo thêm
});


test("Team topup excludes zero-BT staff but retains positive BT below threshold", () => {
  const db = baseDb();
  db.nhansu = ['A','B','ZERO','MISSING'].map(ma => staff({'Mã nhân viên':ma,'Mã tiền lương 1':'SP','Mã PB':'02.02'}));
  db.chamcong = [
    {'Kỳ':'2026-09','Mã NV':'A','Hình thức công':'BT','01':20},
    {'Kỳ':'2026-09','Mã NV':'B','Hình thức công':'BT','01':10},
    {'Kỳ':'2026-09','Mã NV':'ZERO','Hình thức công':'PN','01':20},
    {'Kỳ':'2026-10','Mã NV':'MISSING','Hình thức công':'BT','01':20}
  ];
  db.sanluong = [{'Ngày cân':'2026-09-01','KL hàng (Tấn)':900,'Mã NV':'A'}];
  const rows = E.tinhBangLuong(db,2026,9,'to',{quyChe:'2026'}).bangluong;
  const get = ma => rows.find(r=>r['Mã NV']===ma);
  assert.equal(get('A')['Lương bù SL'],(200000-900*6000/30/2)*20);
  for (const ma of ['B','ZERO','MISSING']) assert.equal(get(ma)['Lương bù SL'],0);
  db.chamcong = [];
  assert.ok(E.tinhBangLuong(db,2026,9,'to').bangluong.every(r=>r['Lương bù SL']===0));
});

test('Reports zero OR blank attendance per receipt unless already listed absent (R-73: công = 0 / trống → cảnh báo)', () => {
  const db = hrDb();
  db.chamcong = [{ "Kỳ": "2026-10", "Mã NV": "T1", "Hình thức công": "BT", "01": 1, "02": 0 },
    { "Kỳ": "2026-10", "Mã NV": "T2", "Hình thức công": "BT", "01": "0,0" }];
  const receipt = { "Ngày cân": "2026-10-01", "KL hàng (Tấn)": 12, "Mã phòng ban": "02.02" };
  db.sanluong = [
    { ...receipt, "Phiếu cân": "A" },
    { ...receipt, "Phiếu cân": "B", "NV vắng": "Định" },
    { ...receipt, "Phiếu cân": "C", "Ngày cân": "2026-10-02" },
    { ...receipt, "Phiếu cân": "D", "Ngày cân": "2026-10-02", "NV vắng": "T1" }
  ];
  const { alloc } = HR.sanLuongKy(db, 2026, 10, "sanluong");
  // 01/10: T1 có công (nhận); T2 ghi 0,0 và T4 KHÔNG có dòng chấm công nào (= trống) → đối chiếu; phiếu B đã ghi T2 vắng → chỉ còn T4
  // 02/10: T1 ghi 0, T2 và T4 để trống → cả ba cần đối chiếu; phiếu D đã ghi T1 vắng → còn T2, T4
  assert.deepEqual(alloc.attendanceReview.map(r => [r.phieu, r.soNguoi, r.employees.map(e => e.ma).sort()]),
    [["A", 1, ["T2", "T4"]], ["B", 1, ["T4"]], ["C", 0, ["T1", "T2", "T4"]], ["D", 0, ["T2", "T4"]]]);
  assert.deepEqual(alloc.shares.map(r => [r.phieu, r.ma, r.kl]), [["A", "T1", 12], ["B", "T1", 12]]);
});

test('Blank cell is treated exactly like 0: reported even when the same day has PN / CL / CC; going to work clears it', () => {
  const db = hrDb();
  // Ngày 01: T1 chỉ có PN = 1 (nghỉ phép), T2 chỉ có CC = 1 (suất cơm), T4 không có dòng nào. Không ai có công BT → cả ba đều là "không có công"
  db.chamcong = [
    { "Kỳ": "2026-10", "Mã NV": "T1", "Hình thức công": "BT", "02": 1 }, { "Kỳ": "2026-10", "Mã NV": "T1", "Hình thức công": "PN", "01": 1 },
    { "Kỳ": "2026-10", "Mã NV": "T2", "Hình thức công": "BT", "02": 1 }, { "Kỳ": "2026-10", "Mã NV": "T2", "Hình thức công": "CC", "01": 1 }];
  db.sanluong = [{ "Phiếu cân": "A", "Ngày cân": "2026-10-01", "KL hàng (Tấn)": 12, "Mã phòng ban": "02.02" }];
  const who = () => HR.sanLuongKy(db, 2026, 10, "sanluong").alloc.attendanceReview.map(r => r.employees.map(e => e.ma).sort());
  assert.deepEqual(who(), [["T1", "T2", "T4"]]);
  db.chamcong[1]["Hình thức công"] = "CL"; // nghỉ lễ cũng vậy
  assert.deepEqual(who(), [["T1", "T2", "T4"]]);
  db.chamcong[2]["01"] = 1;                 // T2 đi làm ngày 01 (BT = 1) → hết báo
  assert.deepEqual(who(), [["T1", "T4"]]);
  db.sanluong[0]["NV vắng"] = "T1";         // ghi T1 vắng trên phiếu → hết báo T1; chỉ còn T4 (không có dòng chấm công)
  assert.deepEqual(who(), [["T4"]]);
});

test("Employee allocation keeps each department separately including directly assigned receipts", () => {
  const result = PA.allocate([{ phieu: "P1", ngay: "2026-10-01", maPB: "T1", kl: 10 }],
    () => [{ ma: "A", hoTen: "A" }]);
  PA.withDirect(result, [{ phieu: "P2", ngay: "2026-10-02", ma: "A", kl: 11 }],
    () => "T2", ma => ma, pb => pb);
  assert.deepEqual(Object.values(result.byEmpDept).map(r => [r.maPB, r.total]), [["T1", 10], ["T2", 11]]);
  assert.equal(result.byEmp.A.total, 21);
});

test("Xác nhận ca dài chỉ chia phiếu hợp lệ và giữ công BT", () => {
  const A = require("../../core/production-attendance");
  const db = hrDb();
  db.chamcong = [{ "Kỳ": "2026-10", "Mã NV": "T1", "Hình thức công": "BT", "01": 1 }];
  const base = { "Ngày cân": "2026-10-01", "KL hàng (Tấn)": 12, "Mã phòng ban": "02.02" };
  db.sanluong = [{ ...base, "Phiếu cân": "A" }, { ...base, "Phiếu cân": "B", "NV vắng": "T2" },
    { ...base, "Phiếu cân": "C", "Ngày cân": "2026-10-02" }];
  const row = { date: "2026-10-01", team: "02.02", employee: "T2", reason: "Làm ca dài", user: "admin" };
  const user = { user: "admin", perms: ["input.edit"] };
  const changed = { ...db, productionAttendance: [row] };
  assert.equal(A.checkChanges(db, changed, user), "");
  assert.deepEqual(A.affected(db, [row]).map(match => match.receipt.phieu), ["A"]);
  const result = HR.sanLuongKy(changed, 2026, 10, "sanluong").alloc;
  assert.deepEqual(result.shares.map(part => [part.phieu, part.ma, part.kl]), [["A", "T1", 6], ["A", "T2", 6], ["B", "T1", 12]]);
  assert.deepEqual(changed.chamcong, db.chamcong);
  assert.match(A.checkChanges(db, { ...db, productionAttendance: [{ ...row, date: "2026-10-02" }] }, user), /tổ có chấm công/);
  assert.match(A.checkChanges({ ...db, kyluong: [{ ky: "2026-10" }] }, changed, user), /đã khóa/);
});
