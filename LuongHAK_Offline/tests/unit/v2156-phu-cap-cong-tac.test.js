// v2.1.56 — Kiểm thử công thức phụ cấp trên cột "Phụ cấp công tác", quy tắc Công chuẩn = 0 (v2.1.54),
// cảnh báo mã cha thiếu "Số tiền" và báo rõ các khoản 0đ do mã chưa có / hết hiệu lực. Dữ liệu giả hoàn toàn.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../../engine.js");
const FAP = require("../../core/payroll/formula-approval.js");
const FM = require("../../core/payroll/formula-master.js");
const PCC = require("../../core/pre-close-checklist.js");
const F = require("../fixtures/build.js");

const PC = FM.forType("ALLOWANCE");
const CT = (o) => Object.assign({ "Loại": "ALLOWANCE", "Trạng thái": "Hiệu lực", "Hiệu lực từ": "2020-01-01", "Phiên bản": 1 }, o);

/** NV1 có 3 ngày mang nhãn công tác "CTX" (mã phụ cấp CTX, Loại công thức = PCCT); NV1 KHÔNG gán Mã phụ cấp = CTX. */
function ctDb(expr) {
  const d = F.baseDb();
  d.dm_phucap.push({ "Mã phụ cấp": "CTX", "Tên phụ cấp": "Công tác giả", "Số tiền": "50000", "Loại công thức": "PCCT", "Hiệu lực từ": "2020-01-01" });
  d.dm_congthuc = expr ? [CT({ _id: "f1", "Mã công thức": "PCCT", "Biểu thức": expr, "Mã phụ cấp cha": "CTX" })] : [];
  d.nhansu = [F.staff({ "Mã nhân viên": "NV1", "Họ và tên": "Người giả", "Mã tiền lương 1": "TG1", "Lương thỏa thuận": "9000000" })];
  const bt = F.ccRow("NV1", 2026, 9, "BT", 1, 24);
  bt["02"] = "1CTX"; bt["03"] = "1CTX"; bt["04"] = "1CTX";
  d.chamcong = [bt];
  return d;
}
const tinh = (d) => E.tinhBangLuong(d, 2026, 9, false);
const nv = (kq, ma) => kq.bangluong.find((r) => r["Mã NV"] === ma);

test("V2156-PC1 trialPC đối chiếu cột 'Phụ cấp công tác': tái lập đúng số engine rồi tính chênh lệch theo biểu thức thử", () => {
  const cur = "MUC_PHU_CAP * CONG_HUONG_PHU_CAP", d = ctDb(cur), kq = tinh(d), b = nv(kq, "NV1");
  assert.equal(b["Phụ cấp công tác"], 150000, "engine: 3 ngày × 50.000");
  const info = PC.allowanceLabels(d, "CTX", "PCCT", 2026, 9);
  assert.deepEqual(info.labels, ["CTX"]); assert.equal(info.holders.NV1, true);
  assert.deepEqual(PC.employeesOf(kq, "CTX", "PCCT").map((x) => x["Mã NV"]), [], "không truyền chấm công: chỉ người gán Mã phụ cấp");
  assert.deepEqual(PC.employeesOf(kq, "CTX", "PCCT", { db: d, nam: 2026, thang: 9 }).map((x) => x["Mã NV"]), ["NV1"], "có chấm công: thêm người mang nhãn");
  const o = { cot: "Phụ cấp công tác", ma: "CTX", key: "PCCT", db: d, nam: 2026, thang: 9 };
  const same = PC.trial(b, cur, cur, o);
  assert.equal(same.ok, true); assert.equal(same.tien0, 150000); assert.equal(same.tienN, 150000); assert.equal(same.chenh, 0);
  assert.equal(same.selfCheck, null, "phần tái lập không vượt số engine");
  const x2 = PC.trial(b, "MUC_PHU_CAP * CONG_HUONG_PHU_CAP * 2", cur, o);
  assert.equal(x2.tienN, 300000); assert.equal(x2.chenh, 150000);
  assert.equal(x2.rows.find((r) => /số ngày mang nhãn/.test(r.chiTieu)).cu, 3);
  // khớp engine khi biểu thức thử được kích hoạt thật
  assert.equal(nv(tinh(ctDb("MUC_PHU_CAP * CONG_HUONG_PHU_CAP * 2")), "NV1")["Phụ cấp công tác"], x2.tienN);
  // cột "Phụ cấp" (mặc định cũ) vẫn báo không có dữ liệu cho người không gán Mã phụ cấp
  assert.equal(PC.trial(b, cur, cur, Object.assign({}, o, { cot: "Phụ cấp" })).rows.length, 0);
});

test("V2156-PC2 trialPC 'Phụ cấp công tác' khi chưa có công thức hiện hành: phần cũ = Số tiền × số ngày (mặc định engine)", () => {
  const d = ctDb(""), kq = tinh(d), b = nv(kq, "NV1");
  assert.equal(b["Phụ cấp công tác"], 150000);
  const r = PC.trial(b, "MUC_PHU_CAP", "", { cot: "Phụ cấp công tác", ma: "CTX", key: "PCCT", db: d, nam: 2026, thang: 9 });
  assert.equal(r.tienN, 50000); assert.equal(r.chenh, -100000);
});

/** Công chuẩn = 0 (giảm trừ hết số ngày cơ sở), mã PCX → công thức PC99. */
function cc0Db(expr) {
  const d = F.baseDb();
  d.dm_phucap.push({ "Mã phụ cấp": "PCX", "Tên phụ cấp": "test", "Số tiền": "300000", "Tham chiếu": "5", "Loại công thức": "PC99", "Hiệu lực từ": "2020-01-01" });
  d.dm_congthuc = [CT({ _id: "f9", "Mã công thức": "PC99", "Biểu thức": expr, "Mã phụ cấp cha": "PCX" })];
  d.nhansu = [F.staff({ "Mã tiền lương 1": "TG1", "Lương thỏa thuận": "9000000", "Mã phụ cấp": "PCX" })];
  d.chamcong = [F.ccRow("NV", 2026, 9, "BT", 1, 20)];
  d.dm_luong.forEach((l) => { if (l["Mã lương"] === "TG1") { l["Số ngày cơ sở"] = "30"; l["Số ngày giảm trừ"] = "30"; } });
  return d;
}

test("V2156-PC3 trialPC công chuẩn = 0: biểu thức thử KHÔNG dùng CONG_CHUAN vẫn tính; có dùng CONG_CHUAN → 0đ (đúng engine v2.1.54)", () => {
  const cur = "MUC_PHU_CAP * CONG_HUONG_PHU_CAP / CONG_CHUAN", d = cc0Db(cur), b = nv(tinh(d), "NV");
  assert.equal(b["Phụ cấp"], 0); assert.equal(b._ct.nhanhPC, "CONG_CHUAN_0"); assert.equal(b._ct.bienPC, null);
  const o = { ma: "PCX", key: "PC99", db: d, nam: 2026, thang: 9 };
  const khong = PC.trial(b, "MUC_PHU_CAP", cur, o);
  assert.equal(khong.ok, true); assert.equal(khong.tienN, 300000); assert.equal(khong.chenh, 300000);
  assert.match(khong.ghiChuCC0, /vẫn tính/);
  assert.equal(nv(tinh(cc0Db("MUC_PHU_CAP")), "NV")["Phụ cấp"], khong.tienN, "khớp engine sau khi kích hoạt");
  const co = PC.trial(b, "MUC_PHU_CAP * 26 / CONG_CHUAN + 0 * CONG_CHUAN", cur, o);
  assert.equal(co.tienN, 0); assert.match(co.ghiChuCC0, /không tính \(0đ\)/);
  // không truyền chấm công: giữ thông điệp cũ nhưng nói đúng quy tắc mới
  const nd = PC.trial(b, "MUC_PHU_CAP", cur, {});
  assert.equal(nd.rows.length, 0); assert.match(nd.reason, /không dùng CONG_CHUAN/);
  // preActivation nói đúng quy tắc công chuẩn = 0
  const pre = (e) => PC.preActivation(d, CT({ "Mã công thức": "PC99", "Biểu thức": e, "Mã phụ cấp cha": "PCX" }), {}).find((x) => x.id === "cc0");
  assert.equal(pre("MUC_PHU_CAP").level, "info"); assert.match(pre("MUC_PHU_CAP").msg, /vẫn tính/);
  assert.equal(pre(cur).level, "warn"); assert.match(pre(cur).msg, /0đ/);
});

test("V2156-PC4 cảnh báo mã phụ cấp cha chỉ khai 'Tỷ lệ', bỏ trống 'Số tiền' mà trỏ tới công thức ALLOWANCE động", () => {
  const d = F.baseDb(), rec = CT({ "Mã công thức": "PCTL", "Biểu thức": "MUC_PHU_CAP * CONG_HUONG_PHU_CAP / 26", "Mã phụ cấp cha": "PTL" });
  d.dm_phucap.push({ "Mã phụ cấp": "PTL", "Tên phụ cấp": "Chỉ tỷ lệ", "Số tiền": "", "Tỷ lệ": "10%", "Loại công thức": "PCTL", "Hiệu lực từ": "2020-01-01" });
  d.dm_phucap.push({ "Mã phụ cấp": "PTR", "Tên phụ cấp": "Trống tiền", "Số tiền": "0", "Loại công thức": "PCTL", "Hiệu lực từ": "2020-01-01" });
  d.dm_phucap.push({ "Mã phụ cấp": "POK", "Tên phụ cấp": "Đủ tiền", "Số tiền": "200000", "Loại công thức": "PCTL", "Hiệu lực từ": "2020-01-01" });
  const w = FAP.allowanceParentWarnings(d, rec);
  assert.equal(w.length, 2);
  assert.match(w[0], /'PTL'.*chỉ khai 'Tỷ lệ'.*MUC_PHU_CAP = 0/);
  assert.match(w[1], /'PTR'.*bỏ trống 'Số tiền'/);
  const pre = PC.preActivation(d, rec, {}).filter((x) => /^amount/.test(x.id));
  assert.equal(pre.length, 2); pre.forEach((x) => { assert.equal(x.ok, true, "cảnh báo, không chặn kích hoạt"); assert.equal(x.level, "warn"); });
  assert.deepEqual(FAP.allowanceParentWarnings(d, Object.assign({}, rec, { "Loại": "SUPPORT" })), [], "chỉ áp dụng cho ALLOWANCE");
  // Tỷ lệ kèm Số tiền: báo Tỷ lệ bị bỏ qua
  d.dm_phucap.find((r) => r["Mã phụ cấp"] === "POK")["Tỷ lệ"] = "5%";
  assert.match(FAP.allowanceParentWarnings(d, rec)[2], /'POK'.*bị bỏ qua/);
});

test("V2156-PC5 khoản 0đ do mã chưa có / hết hiệu lực được gom rõ cột nào cho màn Tính lương và Chốt kỳ (không đổi số checklist)", () => {
  const d = ctDb("");
  d.nhansu[0]["Mã phụ cấp"] = "KHONG_CO"; d.nhansu[0]["Mã hỗ trợ"] = "HT_MAT";
  d.chamcong[0]["05"] = "1NHANLA";
  const kq = tinh(d), z = PCC.zeroCodeWarnings(kq);
  assert.equal(z.tong, 3);
  assert.deepEqual(z.nhom.map((g) => g.loai + ":" + g.ma + ":" + g.cot).sort(),
    ["Mã hỗ trợ:HT_MAT:Lương hỗ trợ / Tiền cơm", "Mã phụ cấp:KHONG_CO:Phụ cấp", "Nhãn công tác:NHANLA:Phụ cấp công tác"]);
  z.nhom.forEach((g) => assert.deepEqual(g.nv, ["NV1"]));
  assert.match(PCC.zeroCodeSummary(z), /^3 khoản đang tính 0đ/);
  assert.equal(PCC.zeroCodeSummary(PCC.zeroCodeWarnings({ canhbao: [] })), "");
  assert.equal(PCC.run({ db: d, kq }).items.length, 22, "checklist giữ 22 điểm");
});

test("V2156-PC6 màn 15/16/17 và formula-master hiện đúng thông tin mới", () => {
  const fs = require("fs"), path = require("path"), src = (f) => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
  assert.match(src("ui/formula-master.js"), /data-ot-test-cot/);
  assert.match(src("app-src/21-mau-bao-cao-rieng.js"), /data-zero-codes/);
  assert.match(src("app-src/17-chot-ky.js"), /data-zero-codes/);
  assert.match(src("app-src/17-chot-ky.js"), /zeroCodeSummary/);
  assert.doesNotMatch(src("core/payroll/formula-master.js"), /engine không tính phụ cấp theo công khi công chuẩn = 0/);
});
