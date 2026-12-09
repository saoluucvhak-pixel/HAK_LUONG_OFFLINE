// V4.0 — rà soát logic: tên bảng cô lập đọc, mutation lũy tiến, đồng bộ nguoidung, bù mặc định ở cổng lương, opts.parsed khi chốt kỳ, binding hồ sơ nội bộ.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const ri = require("../../v33/read-isolation");
const { applyMutationToDoc, withMergedNguoidung } = require("../../v33/mutation-apply");
const gate = require("../../main/payroll-gate");
const { createPolicy } = require("../../main/write-policy.js");
const companyData = require("../../v33/company-data-dir");
const { baseDb, ccRow } = require("../fixtures/build.js");

const REAL = { nhanvien: [{ "Mã NV": "NV1" }], nhanthan: [{ "Mã NV": "NV1" }], nghiepvu_nhansu: [{ "Mã phiếu": "P1" }], hopdong: [{ "Mã NV": "NV1" }],
  ttluong: [{ a: 1 }], kyluong: [{ ky: "2026-09" }], kyluong_lichsu: [{ ky: "2026-08" }],
  psluong: [{ "Mã NV": "NV1" }], ungluong: [{ "Mã NV": "NV1" }], tiencom: [{ "Mã NV": "NV1" }], chamcong: [{ "Mã NV": "NV1" }], sanluong: [{ "Mã NV": "NV1" }], bandam: [{ "Mã NV": "NV1" }], _inputReviews: [], schemaVersion: 5,
  nguoidung: [{ tenDangNhap: "admin", hash: "h", salt: "s", iter: 1 }, { tenDangNhap: "u1", hash: "h2", salt: "s2", iter: 1 }] };

test("V40-01 phiên không quyền không đọc được bảng thật nhanvien/nhanthan/nghiepvu_nhansu/hopdong, ttluong/kyluong, psluong/ungluong/tiencom/bandam/chamcong", () => {
  const f = ri.filterDocForSession(REAL, { user: "x", perms: [] });
  for (const t of ["nhanvien", "nhanthan", "nghiepvu_nhansu", "hopdong", "ttluong", "kyluong", "kyluong_lichsu", "psluong", "ungluong", "tiencom", "chamcong", "sanluong", "bandam", "_inputReviews"]) assert.equal(f[t], undefined, t);
  const m = ri.mergePreservingHidden(f, REAL, { user: "x", perms: [] });
  for (const t of ["nhanvien", "nhanthan", "psluong", "ungluong", "tiencom", "bandam"]) assert.deepEqual(m[t], REAL[t], "lưu toàn phần phải giữ " + t);
});
test("V40-02 phân nhóm quyền: hr.view thấy nhân sự; input.view thấy nhập liệu; payroll.view thấy kỳ lương + thưởng/tạm ứng/cơm nhưng không thấy nhân sự/chấm công", () => {
  const hr = ri.filterDocForSession(REAL, { user: "x", perms: ["hr.view"] });
  assert.ok(hr.nhanvien && hr.nhanthan && hr.hopdong && !hr.ttluong && !hr.psluong && !hr.chamcong);
  const inp = ri.filterDocForSession(REAL, { user: "x", perms: ["input.view"] });
  assert.ok(inp.chamcong && inp.psluong && inp.ungluong && inp.tiencom && inp.bandam && !inp.nhanvien && !inp.kyluong);
  const pay = ri.filterDocForSession(REAL, { user: "x", perms: ["payroll.view"] });
  assert.ok(pay.kyluong && pay.ttluong && pay.psluong && pay.ungluong && pay.tiencom && !pay.nhanvien && !pay.chamcong && !pay.bandam);
});

test("V40-03 applyMutationToDoc: nhiều thao tác nối tiếp trên cùng một bảng được áp lũy tiến (không ghi đè nhau); không đổi bản gốc", () => {
  const doc = { schemaVersion: 4, ungluong: [{ _id: "a", "Mã NV": "NV1", "Tạm ứng": 1 }] };
  const out = applyMutationToDoc(doc, { mutations: [
    { table: "ungluong", action: "insert", delta: { _id: "b", "Mã NV": "NV2", "Tạm ứng": 2 } },
    { table: "ungluong", action: "insert", delta: { _id: "c", "Mã NV": "NV3", "Tạm ứng": 3 } },
    { table: "ungluong", action: "update", keys: { _id: "b" }, delta: { "Tạm ứng": 20 } },
    { table: "ungluong", action: "delete", keys: { _id: "a" } }] });
  assert.deepEqual(out.ungluong.map((r) => [r._id, r["Tạm ứng"]]), [["b", 20], ["c", 3]]);
  assert.equal(doc.ungluong.length, 1);
});
test("V40-04 withMergedNguoidung: giữ tài khoản ẩn cho cả ba dạng payload (tables, table, mutations); payload không liên quan giữ nguyên", () => {
  const merged = [{ tenDangNhap: "admin", hash: "h" }, { tenDangNhap: "u1", hash: "h2" }];
  assert.deepEqual(withMergedNguoidung({ tables: { nguoidung: [{ tenDangNhap: "u1" }] } }, merged).tables.nguoidung, merged);
  const one = withMergedNguoidung({ table: "nguoidung", action: "update", keys: { tenDangNhap: "u1" }, delta: { khoa: true }, baseSig: "s" }, merged);
  assert.equal(one.action, "replace"); assert.deepEqual(one.delta, merged); assert.equal(one.keys, undefined); assert.equal(one.baseSig, "s");
  const many = withMergedNguoidung({ mutations: [{ table: "chamcong", action: "insert", delta: {} }, { table: "nguoidung", action: "insert", delta: { tenDangNhap: "n" } }] }, merged);
  assert.equal(many.mutations.length, 3); assert.deepEqual(many.mutations[2], { table: "nguoidung", action: "replace", delta: merged });
  const other = { table: "chamcong", action: "insert", delta: {} };
  assert.equal(withMergedNguoidung(other, merged), other);
  // kết hợp với mergePreservingHidden: payload cập nhật không có hash → bản đã gộp vẫn có hash trên đĩa
  const disk = { nguoidung: [{ tenDangNhap: "admin", hash: "h", salt: "s", iter: 1 }, { tenDangNhap: "u1", hash: "h2", salt: "s2", iter: 1 }] };
  const sess = { user: "u1", perms: ["hr.edit"] };
  const mut = { table: "nguoidung", action: "replace", delta: [{ tenDangNhap: "admin" }, { tenDangNhap: "u1", hash: "h2", salt: "s2", iter: 1 }] };
  const next = ri.mergePreservingHidden(applyMutationToDoc(disk, mut), disk, sess);
  assert.equal(withMergedNguoidung(mut, next.nguoidung).delta[0].hash, "h");
});

test("V40-05 payroll-gate: không truyền opts.bu → lấy Quy chế bù CHÍNH THỨC của kỳ (to/daihiep), không có → false; opts.bu truyền vào được tôn trọng", () => {
  const db = baseDb(); db.dm_quychebu = [{ "Trạng thái": "Hiệu lực", "Hiệu lực từ": "2026-01-01", "Cách bù": "daihiep" }];
  assert.equal(gate.defaultBu(db, { nam: 2026, thang: 9 }), "daihiep");
  db.dm_quychebu = [{ "Trạng thái": "Nháp", "Hiệu lực từ": "2026-01-01", "Cách bù": "to" }];
  assert.equal(gate.defaultBu(db, { nam: 2026, thang: 9 }), false);
  assert.equal(gate.defaultBu({}, { nam: 2026, thang: 9 }), false);
  const E = require("../../engine.js"), real = E.tinhBangLuong, got = [];
  E.tinhBangLuong = function (db, nam, thang, bu, o) { got.push(bu); return real.apply(this, arguments); };
  try {
    const d2 = baseDb(); d2.nhanvien = []; d2.hopdong = []; d2.chitiethd = []; d2.chamcong = []; d2.dm_quychebu = [{ "Trạng thái": "Hiệu lực", "Hiệu lực từ": "2026-01-01", "Cách bù": "to" }];
    gate.computeKy(JSON.parse(JSON.stringify(d2)), "2026-09", {});
    gate.computeKy(JSON.parse(JSON.stringify(d2)), "2026-09", { bu: "daihiep" });
    const d3 = JSON.parse(JSON.stringify(d2)); d3.dm_quychebu = [];
    gate.computeKy(d3, "2026-09", {});
  } finally { E.tinhBangLuong = real; }
  assert.deepEqual(got, ["to", "daihiep", false]);
  void ccRow;
});

test("V40-06 write-policy: đóng kyluong với opts.parsed và text rỗng không gọi JSON.parse(text); cổng nhận bản sao của bản đã parse", () => {
  const seen = [];
  const fakeGate = { blockers: (d, ky) => { seen.push(["blockers", ky, d]); d.__mutated = true; return []; }, verifySnapshot: (d, snap) => { seen.push(["verify", snap.ky, d]); return []; } };
  const old = { schemaVersion: 4, kyluong: [], kyluong_lichsu: [], congty: [{}], nguoidung: [{ tenDangNhap: "kt", vaiTro: "ketoanluong", salt: "s", iter: 1, hash: "h" }] };
  const snap = { ky: "2026-09", version: 1, quyChe: "2026", buTheoNgay: "to" };
  const next = JSON.parse(JSON.stringify(old)); next.kyluong = [snap];
  const pol = createPolicy({ readText: () => JSON.stringify(old), readObj: () => JSON.parse(JSON.stringify(old)), sigOf: () => "x", gate: fakeGate });
  const who = { user: "kt", perms: ["payroll.close", "payroll.calc", "input.edit", "hr.edit"] };
  const r = pol.check("", who, { parsed: next });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(seen.map((s) => s[0] + ":" + s[1]), ["blockers:2026-09", "verify:2026-09"]);
  assert.equal(next.__mutated, undefined, "bản đã parse không bị cổng làm đổi");
  assert.equal(seen[0][2].kyluong[0].ky, "2026-09");
});

test("V40-07 hồ sơ nội bộ: kho có company_binding khác công ty → từ chối; khớp hoặc chưa có binding (dữ liệu cũ/công ty mới) → chấp nhận", (t) => {
  let sqlite; try { sqlite = require("node:sqlite"); } catch (e) { return t.skip("không có node:sqlite"); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-int-bind-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const company = { product: "luong", id: "C1", databaseId: "D1", normalizedMst: "123", profileDir: dir, externalData: false };
  assert.equal(companyData.inspect(company, true).ok, true, "chưa có data.sqlite");
  const db = new sqlite.DatabaseSync(path.join(dir, "data.sqlite")); db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)");
  assert.equal(companyData.inspect(company, true).ok, true, "có kho nhưng chưa có binding (dữ liệu cũ)");
  db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)").run("company_binding", JSON.stringify({ v: 1, product: "luong", companyId: "C1", databaseId: "D1", normalizedMst: "123" })); db.close();
  assert.equal(companyData.inspect(company, true).ok, true, "binding khớp");
  const other = Object.assign({}, company, { id: "C2", databaseId: "D2" });
  const bad = companyData.inspect(other, true);
  assert.equal(bad.ok, false); assert.equal(bad.code, "DATABASE_ID_MISMATCH");
  assert.equal(companyData.inspect(other, false).ok, true, "không verifyDatabase thì giữ hành vi cũ");
});

test("V40-08 kho SQLite: saveDelta với 2+ thao tác trên cùng bảng ghi đúng kết quả lũy tiến (khớp bản MAIN đã kiểm), phần còn lại giữ nguyên", () => {
  const { createSqliteStorage } = require("../../main/sqlite-storage.js");
  const { fixture } = require("../fixtures/production-carry");
  delete process.env.HAK_SQLITE_EXPORT_SYNC; delete process.env.HAK_SQLITE_ADOPT_EXTERNAL;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-v40-")), s = createSqliteStorage(dir, { exportDelayMs: 20 });
  try {
    const d = JSON.parse(JSON.stringify(fixture())); d.ungluong = [{ _id: "a", "Mã NV": "NV1", "Tạm ứng": 1 }];
    assert.equal(s.save(JSON.stringify(d)), true);
    const mutation = { mutations: [
      { table: "ungluong", action: "insert", delta: { _id: "b", "Mã NV": "NV2", "Tạm ứng": 2 } },
      { table: "ungluong", action: "insert", delta: { _id: "c", "Mã NV": "NV3", "Tạm ứng": 3 } },
      { table: "ungluong", action: "update", keys: { _id: "b" }, delta: { "Tạm ứng": 20 } }] };
    const expected = applyMutationToDoc(JSON.parse(s.load().text), mutation).ungluong;
    const r = s.saveDelta(mutation); assert.equal(r.ok, true, JSON.stringify(r));
    const got = JSON.parse(s.load().text).ungluong;
    assert.deepEqual(got.map((x) => x._id).sort(), ["a", "b", "c"]);
    assert.equal(got.find((x) => x._id === "b")["Tạm ứng"], 20);
    assert.deepEqual(got.map((x) => x._id).sort(), expected.map((x) => x._id).sort());
  } finally { s.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---- V40-09..14: khép kín cô lập đọc (canhan/chitiethd/thanhtoan), company_binding hồ sơ nội bộ, bảo vệ delta baomat/bảng ẩn ----
const { syncMergedDeltaMutation } = require("../../v33/mutation-apply");
const { createCompanyRegistry } = require("../../v33/company-registry");
const SENS = Object.assign({}, REAL, {
  canhan: [{ "Mã NV": "NV1", CCCD: "001099000001" }], chitiethd: [{ "Mã NV": "NV1", "Số HĐLĐ": "H1", "Lương CB": 1 }], thanhtoan: [{ "Mã NV": "NV1", "Số TK": "0123" }],
  baomat: [{ id: 1, khoiPhuc: { hash: "secret", taoLuc: "t" } }] });
function sqliteOrSkip(t) { try { return require("node:sqlite"); } catch (e) { t.skip("không có node:sqlite"); return null; } }

test("V40-09 canhan chỉ hr.view; chitiethd/thanhtoan cần hr.view HOẶC payroll.view/payroll.calc; thiếu cả hai thì ẩn", () => {
  const dm = ri.filterDocForSession(SENS, { user: "x", perms: ["dm.view"] });
  for (const k of ["canhan", "chitiethd", "thanhtoan"]) assert.equal(dm[k], undefined, k + " phải ẩn với dm.view");
  const pay = ri.filterDocForSession(SENS, { user: "x", perms: ["payroll.view"] });
  assert.ok(pay.chitiethd && pay.thanhtoan, "payroll.view đọc được chitiethd/thanhtoan");
  assert.equal(pay.canhan, undefined, "payroll.view KHÔNG đọc được canhan (CCCD)");
  const calc = ri.filterDocForSession(SENS, { user: "x", perms: ["payroll.calc"] });
  assert.ok(calc.chitiethd && calc.thanhtoan && !calc.canhan);
  const hr = ri.filterDocForSession(SENS, { user: "x", perms: ["hr.view"] });
  assert.ok(hr.canhan && hr.chitiethd && hr.thanhtoan);
  const legacy = ri.filterDocForSession({ nhansu: [{ a: 1 }] }, { user: "x", perms: [] });
  assert.equal(legacy.nhansu, undefined, "bảng cũ nhansu cũng ẩn");
});

test("V40-10 mergePreservingHidden bảo toàn canhan/chitiethd/thanhtoan khi phiên thiếu quyền lưu toàn phần", () => {
  const incoming = ri.filterDocForSession(SENS, { user: "x", perms: ["dm.view"] });
  incoming.canhan = [{ "Mã NV": "NV1", CCCD: "GIẢ" }]; incoming.thanhtoan = []; // phiên cố ghi đè
  const m = ri.mergePreservingHidden(incoming, SENS, { user: "x", perms: ["dm.view"] });
  assert.deepEqual(m.canhan, SENS.canhan); assert.deepEqual(m.chitiethd, SENS.chitiethd); assert.deepEqual(m.thanhtoan, SENS.thanhtoan);
  const mPay = ri.mergePreservingHidden(Object.assign({}, ri.filterDocForSession(SENS, { user: "x", perms: ["payroll.view"] }), { canhan: [] }), SENS, { user: "x", perms: ["payroll.view"] });
  assert.deepEqual(mPay.canhan, SENS.canhan, "payroll.view không ghi đè được canhan");
});

test("V40-11 hồ sơ nội bộ có quản lý tự đóng dấu company_binding; kho thiếu bảng meta (mới) cho qua; binding hỏng/lệch bị chặn", (t) => {
  const sqlite = sqliteOrSkip(t); if (!sqlite) return;
  const company = { product: "luong", id: "C1", databaseId: "D1", normalizedMst: "123", externalData: false };
  const mk = () => new sqlite.DatabaseSync(":memory:");
  const fresh = mk(); assert.doesNotThrow(() => companyData.assertDbBinding(company, fresh), "chưa có bảng meta: cho qua"); fresh.close();
  const db = mk(); db.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)");
  assert.doesNotThrow(() => companyData.assertDbBinding(company, db));
  const row = db.prepare("SELECT value FROM meta WHERE key='company_binding'").get();
  assert.deepEqual(JSON.parse(row.value), { v: 1, product: "luong", companyId: "C1", databaseId: "D1", normalizedMst: "123" }, "đã tự đóng dấu");
  assert.doesNotThrow(() => companyData.assertDbBinding(company, db), "đóng dấu rồi vẫn khớp");
  assert.throws(() => companyData.assertDbBinding(Object.assign({}, company, { id: "C2", databaseId: "D2" }), db), /không khớp định danh/);
  db.prepare("UPDATE meta SET value=? WHERE key='company_binding'").run("{hỏng");
  assert.throws(() => companyData.assertDbBinding(company, db), /không khớp định danh/, "binding hỏng JSON bị chặn");
  db.close();
  // hồ sơ legacy / không databaseId: giữ hành vi cũ, không tự đóng dấu
  const legacyDb = mk(); legacyDb.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)");
  assert.equal(companyData.isManagedInternal({ id: "default-legacy", databaseId: "legacy-root", isLegacyRoot: true }), false);
  assert.equal(companyData.isManagedInternal({ id: "C1", databaseId: "D1", externalData: true }), false);
  legacyDb.close();
});

test("V40-12 tráo data.sqlite giữa hai công ty nội bộ và giả mạo company-meta.json bị chặn ở inspect; hồ sơ mới/legacy vẫn mở", (t) => {
  const sqlite = sqliteOrSkip(t); if (!sqlite) return;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-v40-12-")); t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const reg = createCompanyRegistry(path.join(tmp, "registry"));
  const a = reg.registerCompany({ name: "HAK ĐN", mst: "0301234567" }), b = reg.registerCompany({ name: "HAK QN", mst: "0309876543" });
  assert.ok(a.ok && b.ok, JSON.stringify([a, b]));
  const A = a.company, B = b.company;
  const bind = (c) => ({ v: 1, product: c.product, companyId: c.id, databaseId: c.databaseId, normalizedMst: c.normalizedMst });
  const makeDb = (dir, c) => { fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, "data.sqlite"); fs.rmSync(f, { force: true }); const d = new sqlite.DatabaseSync(f); d.exec("CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)"); d.prepare("INSERT INTO meta VALUES (?,?)").run("company_binding", JSON.stringify(bind(c))); d.close(); return f; };
  assert.equal(companyData.inspect(A, true).ok, true, "hồ sơ mới chưa có kho: mở được");
  makeDb(A.profileDir, A); makeDb(B.profileDir, B);
  assert.equal(companyData.inspect(A, true).ok, true); assert.equal(companyData.inspect(B, true).ok, true);
  // tráo: chép kho của A vào hồ sơ của B
  fs.copyFileSync(path.join(A.profileDir, "data.sqlite"), path.join(B.profileDir, "data.sqlite"));
  const swapped = companyData.inspect(B, true);
  assert.equal(swapped.ok, false); assert.equal(swapped.code, "DATABASE_ID_MISMATCH");
  assert.equal(companyData.inspect(B, false).ok, true, "không verifyDatabase: không mở kho");
  // reattach (sau khi gỡ) cũng phải chặn
  assert.ok(reg.tombstoneCompany(B.id, "kiểm thử", { confirmMst: "0309876543" }).ok);
  assert.equal(reg.reattachCompany(B.id).code, "DATABASE_ID_MISMATCH");
  // trả lại kho đúng → đăng ký lại được
  makeDb(B.profileDir, B);
  assert.equal(reg.reattachCompany(B.id).ok, true);
  // giả mạo company-meta.json (databaseId của công ty khác) → BINDING_MISMATCH; hỏng → BINDING_UNKNOWN
  const metaFile = path.join(A.profileDir, "company-meta.json");
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8"));
  fs.writeFileSync(metaFile, JSON.stringify(Object.assign({}, meta, { databaseId: B.databaseId })));
  assert.equal(companyData.inspect(A, true).code, "BINDING_MISMATCH");
  fs.writeFileSync(metaFile, "{hỏng");
  assert.equal(companyData.inspect(A, true).code, "BINDING_UNKNOWN");
  fs.writeFileSync(metaFile, JSON.stringify(meta));
  assert.equal(companyData.inspect(A, true).ok, true, "khôi phục meta đúng thì mở lại được");
  // không có file định danh (hồ sơ cũ) vẫn mở; hồ sơ legacy không bị ảnh hưởng
  fs.rmSync(metaFile);
  assert.equal(companyData.inspect(A, true).ok, true);
  assert.equal(companyData.inspect({ id: "default-legacy", databaseId: "legacy-root", isLegacyRoot: true, profileDir: tmp, product: "luong" }, true).ok, true);
});

test("V40-13 kho SQLite nội bộ: lần mở GHI đầu tiên đóng dấu binding rồi lần sau chặn kho của công ty khác (đường createSqliteStorage thật)", (t) => {
  const sqlite = sqliteOrSkip(t); if (!sqlite) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-v40-13-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const { createSqliteStorage } = require("../../main/sqlite-storage");
  const A = { product: "luong", id: "A", databaseId: "DA", normalizedMst: "111", externalData: false };
  const B = { product: "luong", id: "B", databaseId: "DB", normalizedMst: "222", externalData: false };
  const open = (c, d) => createSqliteStorage(d, { assertDatabase: (db) => companyData.assertDbBinding(c, db) });
  const s1 = open(A, dir); assert.equal(s1.load().ok, true);
  assert.equal(s1.save(JSON.stringify(Object.assign(baseDb(), { schemaVersion: 4 }))), true);
  if (s1.close) s1.close();
  const s2 = open(A, dir); assert.equal(s2.load().ok, true); if (s2.close) s2.close(); // lần mở sau: kho đã có meta → đóng dấu A
  const d = new sqlite.DatabaseSync(path.join(dir, "data.sqlite"), { readOnly: true });
  const row = d.prepare("SELECT value FROM meta WHERE key='company_binding'").get(); d.close();
  assert.equal(JSON.parse(row.value).companyId, "A", "đã đóng dấu công ty A");
  const s3 = open(B, dir); const r3 = s3.load();
  assert.equal(r3.ok === false || r3.error != null || false, true, "công ty B không mở được kho của A: " + JSON.stringify(r3).slice(0, 120));
});

test("V40-14 syncMergedDeltaMutation: payload (tables / table / mutations[]) ghi baomat hoặc bảng ẩn bị thay bằng bản đã bảo toàn; payload không liên quan giữ nguyên", () => {
  const perms = ["dm.view"], sess = { user: "x", perms };
  const names = [...ri.hiddenTablesForPerms(perms), "baomat"];
  const forged = { canhan: [{ x: "giả" }], baomat: [], psluong: [] };
  const merged = ri.mergePreservingHidden(Object.assign({}, SENS, forged), SENS, sess);
  // dạng tables
  let m = syncMergedDeltaMutation({ tables: { canhan: forged.canhan, baomat: [], dm_x: [1] } }, merged, names);
  assert.deepEqual(m.tables.canhan, SENS.canhan); assert.deepEqual(m.tables.baomat, SENS.baomat); assert.deepEqual(m.tables.dm_x, [1]);
  // dạng một bảng
  m = syncMergedDeltaMutation({ table: "baomat", action: "insert", delta: { id: 9 }, keys: { id: 1 } }, merged, names);
  assert.equal(m.action, "replace"); assert.deepEqual(m.delta, SENS.baomat); assert.equal(m.keys, undefined);
  // dạng mutations[]: thêm thao tác replace cuối cho từng bảng bị đụng
  m = syncMergedDeltaMutation({ mutations: [{ table: "canhan", action: "delete", keys: { "Mã NV": "NV1" } }, { table: "dm_x", action: "insert", delta: { a: 1 } }] }, merged, names);
  const tail = m.mutations.slice(2); assert.equal(tail.length, 1); assert.deepEqual(tail[0], { table: "canhan", action: "replace", delta: SENS.canhan });
  const out = applyMutationToDoc(SENS, m); assert.deepEqual(out.canhan, SENS.canhan, "kết quả cuối giữ bản trên đĩa");
  // payload không đụng bảng được bảo vệ → nguyên vẹn
  const plain = { table: "dm_x", action: "insert", delta: { a: 1 } };
  assert.equal(syncMergedDeltaMutation(plain, merged, names), plain);
});
