// v2.1.54 — Khóa ghi kỳ đã chuyển sản lượng, thống nhất chống trùng Phiếu cân / Số chứng từ, làm sạch tầng công thức,
// phụ cấp công thức động khi Công chuẩn = 0 (engine.js, chủ sở hữu đồng ý 13/12/2026), tương phản màu cảnh báo. Chỉ dữ liệu giả.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const cp = require("node:child_process");

const ROOT = path.join(__dirname, "../..");
const V = require("../../core/validate.js");
const RP = require("../../core/repository.js");
const IMP = require("../../core/importer.js");
const IS = require("../../core/input-safety.js");
const IR = require("../../core/input-review.js");
const B = require("../../core/bandam-entry.js");
const E = require("../../engine.js");
const EVAL = require("../../core/payroll/formula-evaluator.js");
const TPL = require("../../core/payroll/formula-templates.js");
const F = require("../fixtures/build.js");
const { fixture } = require("../fixtures/production-carry");
const src = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

// ---------- II.1 Khóa ghi kỳ đã chuyển sản lượng (db.sl_chuyenky: source → target) ----------
function carried() { const d = fixture(); d.sl_chuyenky = [{ source: "2026-09", target: "2026-10" }]; return d; }
function repo(d) { return RP.createRepo({ db: () => d, can: () => true, uid: () => "t", audit: () => {}, user: () => "synthetic" }); }

test("V41-K1 carryLock: chấm công / sản lượng / ban dăm của kỳ NGUỒN bị khóa, kỳ chi trả và bảng khác không khóa", () => {
  const d = carried();
  assert.match(RP.carryLock(d, "sanluong", null, { "Phiếu cân": "X1", "Ngày cân": "2026-09-05" }), /đã chuyển sản lượng/);
  assert.match(RP.carryLock(d, "bandam", null, { "Phiếu cân": "X1", "Ngày cân": "05/09/2026" }), /Hủy chuyển/);
  assert.match(RP.carryLock(d, "chamcong", null, { "Kỳ": "2026-09", "Mã NV": "A" }), /đã khóa/);
  assert.equal(RP.carryLock(d, "sanluong", null, { "Phiếu cân": "X1", "Ngày cân": "2026-10-05" }), "");
  assert.equal(RP.carryLock(d, "psluong", null, { "Ngày": "2026-09-05" }), "");
  assert.equal(RP.carryLock(fixture(), "sanluong", null, { "Ngày cân": "2026-09-05" }), "", "không có chuyển kỳ thì không khóa");
});

test("V41-K2 REPO.plan chặn thêm / sửa / xóa ở kỳ đã chuyển, kể cả người có mọi quyền (code 'carried')", () => {
  const d = carried(), R = repo(d), sl = d.sanluong[0], cc = d.chamcong.find((r) => r["Kỳ"] === "2026-09");
  assert.equal(R.plan("insert", "sanluong", null, { "Phiếu cân": "PX", "Ngày cân": "2026-09-03", "KL hàng (Tấn)": 1, "Mã phòng ban": "02.01" }).code, "carried");
  assert.equal(R.plan("insert", "bandam", null, { "Phiếu cân": "BX", "Ngày cân": "2026-09-03", "KL hàng (Tấn)": 1, "Mã NV": "A" }).code, "carried");
  assert.equal(R.plan("update", "sanluong", sl, Object.assign({}, sl, { "KL hàng (Tấn)": 11 })).code, "carried");
  assert.equal(R.plan("update", "chamcong", cc, Object.assign({}, cc, { "05": "1" })).code, "carried");
  assert.equal(R.plan("remove", "sanluong", sl, null).code, "carried");
  // đổi ngày RA khỏi kỳ đã chuyển cũng bị chặn (dòng gốc thuộc kỳ khóa)
  assert.equal(R.plan("update", "sanluong", sl, Object.assign({}, sl, { "Ngày cân": "2026-10-02" })).code, "carried");
  // đổi ngày VÀO kỳ đã chuyển cũng bị chặn
  const d2 = carried(); d2.sanluong.push({ "Phiếu cân": "P10", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": 3, "Mã phòng ban": "02.01" });
  const r10 = d2.sanluong[d2.sanluong.length - 1];
  assert.equal(repo(d2).plan("update", "sanluong", r10, Object.assign({}, r10, { "Ngày cân": "2026-09-20" })).code, "carried");
  assert.notEqual(repo(d2).plan("update", "sanluong", r10, Object.assign({}, r10, { "KL hàng (Tấn)": 4 })).code, "carried", "kỳ chi trả vẫn sửa được");
});

test("V41-K3 giao diện: dán hàng loạt đếm riêng dòng kỳ đã chuyển, nhập Excel đánh dấu 'locked', nhãn thao tác đúng", () => {
  const s07 = src("app-src/07-bang-nhap-lieu.js"), s04 = src("app-src/04-excel-nhap-lieu.js");
  assert.match(s07, /rP\.code === "carried"\) carriedSkip\+\+/);
  assert.match(s07, /thuộc kỳ đã chuyển sản lượng \(đã khóa\)/);
  assert.match(s07, /action: theoKy \? "Sửa dữ liệu nhập" : "Sửa danh mục"/);
  assert.match(s04, /RP\.carryLock\(db, p\.table/);
});

// ---------- II.2 Một quy tắc chống trùng Phiếu cân cho mọi đường ghi (toàn dữ liệu, so bằng nearKey) ----------
test("V41-D1 V.ticketConflict: khác hoa/thường/khoảng trắng vẫn trùng; giao thẳng ↔ chia tổ là trộn; người khác thì được", () => {
  const rows = [{ "Phiếu cân": "BD-1", "Mã NV": "A" }, { "Phiếu cân": "T-9", "Mã NV": "" }];
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": " bd 1 ", "Mã NV": "a" }).kind, "dup");
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": "bd-1", "Mã NV": "" }).kind, "mix");
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": "t 9", "Mã NV": "B" }).kind, "mix");
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": "T-9", "Mã NV": "" }).kind, "dup");
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": "BD-1", "Mã NV": "B" }), null);
  assert.equal(V.ticketConflict(rows, rows[0], rows[0]), null, "bỏ qua chính dòng đang sửa");
  assert.equal(V.ticketConflict(rows, { "Phiếu cân": "", "Mã NV": "A" }), null);
});

test("V41-D2 bandam-entry: phiếu giao thẳng trùng phiếu chia tổ (khác hoa/thường, khác kỳ) đều bị chặn", () => {
  const d = fixture(); d.dm_luong[0]["Đơn giá bơm dăm"] = 30000;
  const inp = (o) => Object.assign({ mode: "direct", "Phiếu cân": "BD-1", "Ngày cân": "2026-09-01", "KL hàng (Tấn)": "2", "Mã NV": "A", "Mã phòng ban": "02.01", "NV vắng": "" }, o);
  d.bandam = [B.build(d, inp({ mode: "team" }))];
  assert.throws(() => B.build(d, inp({ "Phiếu cân": "bd 1" })), /trùng/);
  assert.throws(() => B.build(d, inp({ mode: "team", "Phiếu cân": " BD-1 ", "Ngày cân": "2026-10-03" })), /trùng/);
  assert.equal(B.build(d, inp({ "Phiếu cân": "BD-2" }))["Mã NV"], "A");
});

test("V41-D3 input-safety.mutation: trùng ở KỲ KHÁC cũng chặn; dòng cũ đã lỡ trùng vẫn sửa được ô khác", () => {
  const d = fixture(); d.sanluong = [{ "Phiếu cân": "PC-7", "Ngày cân": "2026-09-02", "KL hàng (Tấn)": 1, "Mã NV": "A" }];
  assert.match(IS.mutation(d, "sanluong", null, { "Phiếu cân": "pc 7", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": 1, "Mã NV": "A" }), /Phiếu trùng/);
  assert.match(IS.mutation(d, "sanluong", null, { "Phiếu cân": "PC-7", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": 1, "Mã phòng ban": "02.01" }), /trộn hai cách/);
  d.sanluong.push({ "Phiếu cân": "PC-7", "Ngày cân": "2026-10-02", "KL hàng (Tấn)": 1, "Mã NV": "A" }); // dữ liệu cũ đã lỡ trùng
  const old = d.sanluong[1];
  assert.equal(IS.mutation(d, "sanluong", old, Object.assign({}, old, { "KL hàng (Tấn)": 2 })), "");
});

test("V41-D4 nhập Excel (importNearDup): phiếu giao thẳng trùng phiếu chia tổ / trùng nhau trong file → Nghi trùng, không ghi", () => {
  const APP = src("app-src/04-excel-nhap-lieu.js");
  const i = APP.indexOf("// IMPORT-NEARDUP-BEGIN"), j = APP.indexOf("// IMPORT-NEARDUP-END");
  const c = { IMP: { LABEL: {} }, VAL: V }; vm.createContext(c); vm.runInContext(APP.slice(i, j) + "\nthis.fn = importNearDup;", c);
  const db = { bandam: [{ "Phiếu cân": "BD-5", "Ngày cân": "2026-09-01", "Mã NV": "", "Mã phòng ban": "02.01" }] };
  const p = { table: "bandam", summary: {}, items: [
    { action: "add", row: { "Phiếu cân": "bd 5", "Ngày cân": "2026-10-01", "Mã NV": "A" } },
    { action: "add", row: { "Phiếu cân": "BD-6", "Ngày cân": "2026-10-01", "Mã NV": "" } },
    { action: "add", row: { "Phiếu cân": "bd-6", "Ngày cân": "2026-10-01", "Mã NV": "B" } },
    { action: "add", row: { "Phiếu cân": "BD-7", "Ngày cân": "2026-10-01", "Mã NV": "B" } }
  ] };
  c.fn(db, [p]);
  assert.deepEqual(p.items.map((x) => x.action), ["neardup", "add", "neardup", "add"]);
  assert.match(p.items[0].reason, /chia theo tổ/);
  assert.equal(p.summary.neardup, 2);
});

test("V41-D5 Số chứng từ (psluong, ungluong): khóa importer gồm Số chứng từ + Mã NV, so nearKey ở mọi kỳ", () => {
  assert.deepEqual(V.NEAR_COLS.psluong, ["Số chứng từ", "Mã NV"]);
  assert.deepEqual(V.NEAR_COLS.ungluong, ["Số chứng từ", "Mã NV"]);
  assert.equal(V.nearKeyOf("psluong", { "Số chứng từ": "ct-01", "Mã NV": "a" }), V.nearKeyOf("psluong", { "Số chứng từ": "CT 01", "Mã NV": "A" }));
  assert.ok((IMP.KEYS.psluong || []).indexOf("Số chứng từ") >= 0);
});

test("V41-D6 input-review: đổi thứ tự cột/dòng hoặc ô trống ↔ không có ô KHÔNG thành 'Nháp'; đổi giá trị thì có", () => {
  const a = [{ "Mã NV": "A", "01": "1", "02": "" }, { "Mã NV": "B", "01": "1" }];
  assert.ok(IR.sameRows(a, [{ "01": "1", "Mã NV": "B" }, { "01": "1", "Mã NV": "A" }]));
  assert.ok(!IR.sameRows(a, [{ "Mã NV": "A", "01": "0,5" }, { "Mã NV": "B", "01": "1" }]));
  assert.equal(IR.canon({ b: 1, a: "x", c: "" }), IR.canon({ a: "x", b: 1 }));
});

// ---------- III. Ngày Excel gần 00:00 giờ Việt Nam (cellDates:true) ----------
test("V41-X1 XLSX.read(..., {cellDates:true}) + normDate cho đúng ngày ở Asia/Ho_Chi_Minh và UTC", () => {
  const code = [
    "const XLSX=require(" + JSON.stringify(path.join(ROOT, "xlsx.full.min.js")) + "),V=require(" + JSON.stringify(path.join(ROOT, "core/validate.js")) + ");",
    "const ws=XLSX.utils.aoa_to_sheet([['Ngày cân'],[46266],[46295],[46266.0000001],[46295.9999]]);",
    "for(let i=2;i<=5;i++)ws['A'+i].z='dd/mm/yyyy';",
    "const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'S');",
    "const r=XLSX.read(XLSX.write(wb,{type:'array',bookType:'xlsx'}),{type:'array',cellDates:true});",
    "process.stdout.write(JSON.stringify(XLSX.utils.sheet_to_json(r.Sheets.S,{header:1,raw:true,defval:''}).slice(1).map(x=>V.normDate(x[0]))));"
  ].join("\n");
  for (const TZ of ["Asia/Ho_Chi_Minh", "UTC"]) {
    const out = cp.execFileSync(process.execPath, ["-e", code], { env: Object.assign({}, process.env, { TZ }), encoding: "utf8" });
    assert.deepEqual(JSON.parse(out), ["2026-09-01", "2026-09-30", "2026-09-01", "2026-09-30"], TZ);
  }
});

// ---------- II.3 Tầng công thức ----------
test("V41-F1 Mẫu công thức: màn công thức dùng formulaTemplates.usable — ẩn mẫu chuaKetNoi; không ánh xạ DON_GIA_HO_TRO", () => {
  assert.ok(TPL.ofType("SUPPORT").some((x) => x.chuaKetNoi), "danh sách gốc có mẫu chưa kết nối");
  assert.ok(!TPL.usable("SUPPORT").some((x) => x.chuaKetNoi));
  const s15 = src("app-src/15-cong-thuc-luong.js");
  assert.match(s15, /formulaTemplates\.usable\(lo\[0\]\)/);
  assert.doesNotMatch(s15, /name === "DON_GIA_HO_TRO"/, "ctVarFromCode không gợi ý giá trị cho biến ngoài SCOPE.SUPPORT");
  assert.match(s15, /data-ct-warn": "comma"/);
  assert.match(s15, /data-ct-warn": "cc2"/);
  assert.match(s15, /Phụ cấp công tác/);
});

test("V41-F2 AND/OR có ngắn mạch thật (khóa hành vi, khớp chú thích sẽ sửa khi được duyệt)", () => {
  const ev = (s) => EVAL.evaluate(s, {});
  assert.equal(ev("0 > 1 AND 1/0 > 0"), 0);
  assert.equal(ev("1 > 0 OR 1/0 > 0"), 1);
  assert.throws(() => ev("1 > 0 AND 1/0 > 0"));
});

const CT = (o) => Object.assign({ "Trạng thái": "Hiệu lực", "Hiệu lực từ": "2020-01-01" }, o);
function pcDb(expr, zero) {
  const d = F.baseDb();
  d.dm_phucap.push({ "Mã phụ cấp": "PCX", "Tên phụ cấp": "test", "Số tiền": "300000", "Tham chiếu": "5", "Loại công thức": "PC99", "Hiệu lực từ": "2020-01-01" });
  d.dm_congthuc = [CT({ "Mã công thức": "PC99", "Loại": "ALLOWANCE", "Biểu thức": expr })];
  d.nhansu = [F.staff({ "Mã tiền lương 1": "TG1", "Lương thỏa thuận": "9000000", "Mã phụ cấp": "PCX" })];
  d.chamcong = [F.ccRow("NV", 2026, 9, "BT", 1, 20)];
  if (zero) d.dm_luong.forEach((l) => { if (l["Mã lương"] === "TG1") { l["Số ngày cơ sở"] = "30"; l["Số ngày giảm trừ"] = "30"; } });
  return d;
}
const pc = (d) => E.tinhBangLuong(d, 2026, 9, false).bangluong.find((r) => r["Mã NV"] === "NV")["Phụ cấp"];

test("V41-E1 engine (mở khóa có duyệt): Công chuẩn = 0, công thức ALLOWANCE KHÔNG dùng CONG_CHUAN → vẫn tính", () => {
  assert.equal(pc(pcDb("MUC_PHU_CAP", true)), 300000);
  assert.equal(pc(pcDb("MUC_PHU_CAP * CONG_HUONG_PHU_CAP / 26", true)), Math.round(300000 * 20 / 26));
  assert.equal(pc(pcDb("MUC_PHU_CAP * CONG_HUONG_PHU_CAP / 26", false)), Math.round(300000 * 20 / 26), "công chuẩn bình thường: không đổi");
});

test("V41-E2 engine: Công chuẩn = 0 mà công thức dùng CONG_CHUAN → giữ 0đ như cũ (không chia cho 0)", () => {
  assert.equal(pc(pcDb("MUC_PHU_CAP * CONG_HUONG_PHU_CAP / CONG_CHUAN", true)), 0);
});

test("V41-E3 engine: mã có Công chuẩn 2 + công thức động → tính 1 lần/kỳ, CONG_HUONG_PHU_CAP = số ngày BT mang nhãn, CONG_CHUAN = Công chuẩn 2", () => {
  function dq(expr) {
    const d = F.baseDb();
    d.nhansu = [F.staff({ "Mã nhân viên": "NV1", "Họ và tên": "A", "Mã tiền lương 1": "TG1", "Lương thỏa thuận": "9000000", "Mã tăng ca": "TC2", "Mã BHXH": "", "Mã TNCN": "MT00" })];
    const bt = { "Kỳ": "2026-09", "Mã NV": "NV1", "Hình thức công": "BT" };
    for (let i = 1; i <= 30; i++) bt[("0" + i).slice(-2)] = 1;
    bt["05"] = "1DQ"; bt["06"] = "1DQ"; d.chamcong = [bt];
    d.dm_phucap.forEach((r) => { if (r["Mã phụ cấp"] === "DQ") r["Loại công thức"] = "PCDQ"; });
    d.dm_congthuc = [CT({ "Mã công thức": "PCDQ", "Loại": "ALLOWANCE", "Biểu thức": expr })];
    return E.tinhBangLuong(d, 2026, 9, false).bangluong[0]["Phụ cấp công tác"];
  }
  assert.equal(dq("CONG_HUONG_PHU_CAP"), 2);
  assert.equal(dq("CONG_CHUAN"), 40);
  assert.equal(dq("MUC_PHU_CAP * CONG_HUONG_PHU_CAP / CONG_CHUAN"), 25000);
});

// ---------- II.4 Màu cứng → biến CSS; tương phản AA ở sáng / tối / luxe / luxe-tối (đúng thứ tự cascade) ----------
test("V41-C1 sáu màn không còn mã màu cứng cảnh báo/nhạt", () => {
  const files = ["app-src/07-bang-nhap-lieu.js", "app-src/10-bao-cao-nhan-su.js", "app-src/15-cong-thuc-luong.js", "app-src/21-mau-bao-cao-rieng.js", "app-src/screens/tabNhanSu.js", "ui/formula-master.js"];
  const bad = files.filter((f) => /#(d97706|dc2626|c0362c|6c7a74|d3dcc7|a15c00)\b/i.test(src(f)));
  assert.deepEqual(bad, []);
});

test("V41-C2 --warn / --red / --mut trên --card, --field và --warnFg trên --warnBg đạt ≥ 4,5:1 ở mọi giao diện", () => {
  const CSS = src("style.css");
  const ex = (sel) => { const i = CSS.indexOf(sel + "{"); assert.ok(i >= 0, sel); const b = CSS.slice(i, CSS.indexOf("}", i)), v = {}; for (const m of b.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;}\n]+)/g)) v[m[1]] = m[2].trim(); return v; };
  const hex = (h) => { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const x = L(hex(a)), y = L(hex(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const base = ex(":root"), dark = Object.assign({}, base, ex('[data-theme="dark"]'));
  // luxe-tối = :root + tối + luxe + luxe-tối (khối luxe đứng sau khối tối, cùng độ ưu tiên)
  const themes = { "sáng": base, "tối": dark, "luxe": Object.assign({}, base, ex('[data-skin="luxe"]')), "luxe tối": Object.assign({}, dark, ex('[data-skin="luxe"]'), ex('[data-skin="luxe"][data-theme="dark"]')) };
  const fails = [];
  for (const [n, v] of Object.entries(themes)) {
    for (const fg of ["--warn", "--red", "--mut"]) for (const bg of ["--card", "--field"]) { const r = cr(v[fg], v[bg]); if (r < 4.5) fails.push(n + " " + fg + "/" + bg + "=" + r.toFixed(2)); }
    const r2 = cr(v["--warnFg"], v["--warnBg"]); if (r2 < 4.5) fails.push(n + " --warnFg/--warnBg=" + r2.toFixed(2));
    const r3 = cr(v["--infoFg"], v["--infoBg"]); if (r3 < 4.5) fails.push(n + " --infoFg/--infoBg=" + r3.toFixed(2));
  }
  assert.deepEqual(fails, []);
});
