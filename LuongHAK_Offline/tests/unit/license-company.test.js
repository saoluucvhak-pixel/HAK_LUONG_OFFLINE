"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const C = require("../../main/license/company");
const P = require("../../main/license/protocol");
const { createService, CLOCK_TOLERANCE_S } = require("../../main/license/service");
const { createStore, plainProtector } = require("../../main/license/store");
const { newIssuer, issue } = require("../helpers/license-issuer");

const FULL = { TenCty: "Công ty TNHH HAK Quảng Nam", MaCty: "HAKQN", DiaChi: "1 Đường A, Quảng Nam", MST: "4000123456", SDT: "0235 123 456", NguoiDaiDien: "Nguyễn Văn A" };
const MACHINE = Buffer.alloc(16, 5).toString("base64url");

test("parse: đủ trường → hồ sơ theo tên cột của app; {} hoặc rỗng → chưa có công ty; trường lạ bị bỏ qua", () => {
  const r = C.parse(FULL);
  assert.equal(r.ok, true);
  assert.deepEqual(r.profile, { "Tên công ty": FULL.TenCty, "Mã công ty": "HAKQN", "Địa chỉ": FULL.DiaChi, "Mã số thuế": "4000123456", "Số điện thoại": FULL.SDT, "Người đại diện pháp luật": FULL.NguoiDaiDien });
  assert.deepEqual(C.parse({}), { ok: true, profile: null });
  assert.deepEqual(C.parse({ TenCty: "", MaCty: "" }), { ok: true, profile: null });
  assert.deepEqual(C.parse(null), { ok: true, profile: null });
  assert.equal(C.parse({ ...FULL, GhiChuLa: "x" }).ok, true);
  assert.equal(C.parse({ TenCty: " A ", MaCty: "AB", MST: "1234567890" }).profile["Tên công ty"], "A", "cắt khoảng trắng");
  assert.equal(C.parse({ TenCty: "A", MaCty: "AB", MST: "1234567890" }).profile["Địa chỉ"], "", "trường không cấp → rỗng (cấp lại để xóa)");
  assert.match(C.parse({ TenCty: "A", MaCty: "AB" }).error, /mã số thuế/);
});

test("parse: từ chối thiếu tên/mã, sai kiểu, ký tự điều khiển, quá dài, mã sai định dạng", () => {
  assert.match(C.parse({ MaCty: "HAKQN" }).error, /tên công ty/);
  assert.match(C.parse({ TenCty: "A" }).error, /mã số thuế/);
  assert.match(C.parse({ ...FULL, MST: "" }).error, /mã số thuế/);
  assert.match(C.parse({ ...FULL, MST: 123 }).error, /MST/);
  assert.match(C.parse({ ...FULL, DiaChi: "a\nb" }).error, /ký tự không hợp lệ/);
  assert.match(C.parse({ ...FULL, TenCty: "x".repeat(201) }).error, /quá dài/);
  assert.match(C.parse({ ...FULL, MaCty: "H" }).error, /Mã công ty 2–20/);
  assert.match(C.parse({ ...FULL, MaCty: "có dấu" }).error, /Mã công ty 2–20/);
  assert.equal(C.validate(FULL), "");
  assert.match(C.validate({ ...FULL, MaCty: "!" }), /Mã công ty/);
});

const dbWith = (co) => ({ schemaVersion: 2, congty: [co], nhanvien: [{ "Mã NV": "A" }], auditlog: [] });
test("apply: đè tên/địa chỉ/MST/SĐT/người đại diện theo giấy phép, giữ trường ngoài (Quy chế), ghi nhật ký; không sửa dữ liệu gốc", () => {
  const db = dbWith({ "Mã công ty": "HAKQN", "Tên công ty": "Tên tay", "Địa chỉ": "Cũ", "Quy chế tính lương": "1.7" }), before = JSON.stringify(db);
  const r = C.apply(db, C.parse(FULL).profile);
  assert.equal(JSON.stringify(db), before);
  const co = r.next.congty[0];
  assert.equal(co["Tên công ty"], FULL.TenCty); assert.equal(co["Địa chỉ"], FULL.DiaChi); assert.equal(co["Mã số thuế"], FULL.MST);
  assert.equal(co["Quy chế tính lương"], "1.7"); assert.equal(co["Mã công ty"], "HAKQN");
  assert.deepEqual(r.changed.sort(), ["Mã số thuế", "Người đại diện pháp luật", "Số điện thoại", "Tên công ty", "Địa chỉ"].sort());
  const log = r.next.auditlog.at(-1);
  assert.equal(log.thaoTac, "COMPANY_SYNC_BY_LICENSE"); assert.equal(log.nguoi, "#license");
  assert.deepEqual(r.next.nhanvien, db.nhanvien);
});
test("apply: không đổi gì thì trả nguyên dữ liệu (không ghi nhật ký); chưa có hồ sơ công ty thì không tạo", () => {
  const p = C.parse(FULL).profile, once = C.apply(dbWith({ "Mã công ty": "HAKQN" }), p).next;
  const again = C.apply(once, p);
  assert.equal(again.next, once); assert.deepEqual(again.changed, []);
  assert.equal(once.auditlog.length, 1);
  const empty = { schemaVersion: 2, congty: [] };
  assert.equal(C.apply(empty, p).next, empty);
  assert.equal(C.apply({ schemaVersion: 2 }, p).changed.length, 0);
});
test("apply: Mã công ty đang gắn vào dữ liệu KHÔNG bị đè (báo codeKept); hồ sơ chưa có mã thì điền mã", () => {
  const p = C.parse({ ...FULL, MaCty: "MOI" }).profile;
  const kept = C.apply(dbWith({ "Mã công ty": "HAKQN", "Tên công ty": "A" }), p);
  assert.equal(kept.next.congty[0]["Mã công ty"], "HAKQN"); assert.equal(kept.codeKept, "HAKQN");
  const filled = C.apply(dbWith({ "Tên công ty": "A" }), p);
  assert.equal(filled.next.congty[0]["Mã công ty"], "MOI"); assert.ok(filled.changed.includes("Mã công ty"));
});
test("sync: đọc giấy phép, ghi vào kho khi có thay đổi; giấy phép {} hoặc kho lỗi không làm gì và không ném lỗi", () => {
  const saved = []; let text = JSON.stringify(dbWith({ "Mã công ty": "HAKQN", "Tên công ty": "Tên tay" }));
  const storage = { load: () => ({ ok: true, text }), save: (t, doc, rows, sig) => { saved.push({ t, sig }); text = t; return true; } };
  const svc = (config) => ({ status: () => ({ ok: true, config }) });
  const r = C.sync({ service: svc(FULL), storage, sig: () => "sig1" });
  assert.equal(r.ok, true); assert.ok(r.changed.includes("Tên công ty")); assert.equal(saved[0].sig, "sig1");
  assert.equal(JSON.parse(text).congty[0]["Tên công ty"], FULL.TenCty);
  assert.deepEqual(C.sync({ service: svc(FULL), storage, sig: () => "s" }).changed, [], "lần hai không ghi lại");
  assert.equal(saved.length, 1);
  assert.deepEqual(C.sync({ service: svc({}), storage, sig: () => "s" }).changed, []);
  assert.equal(C.sync({ service: { status: () => ({ ok: false }) }, storage, sig: () => "s" }).ok, false);
  assert.equal(C.sync({ service: svc(FULL), storage: { load: () => { throw new Error("hỏng"); } }, sig: () => "s" }).ok, false);
  const failing = { load: () => ({ ok: true, text }), save: () => "đầy đĩa" };
  const r2 = C.sync({ service: svc({ ...FULL, TenCty: "Khác" }), storage: failing, sig: () => "s" });
  assert.equal(r2.ok, false, "ghi lỗi → ok:false"); assert.deepEqual(r2.changed, []);
});

function mk(validate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-lic-co-")), issuer = newIssuer(), c = { t: Math.floor(Date.now() / 1000) };
  const store = createStore(dir, plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => MACHINE, now: () => c.t, validateConfig: validate });
  return { issuer, c, store, svc, dir };
}
test("kích hoạt: tải trọng công ty sai định dạng bị từ chối và KHÔNG lưu giấy phép; đúng thì lưu và status trả cấu hình", () => {
  const m = mk(C.validate), { wire } = m.svc.request();
  const bad = issue(m.issuer, wire, { config: { ...FULL, MaCty: "!!" } });
  assert.throws(() => m.svc.activate(bad.response, Buffer.from(bad.file)), /Mã công ty/);
  assert.equal(m.svc.status().ok, false);
  const good = issue(m.issuer, wire, { config: FULL });
  m.svc.activate(good.response, Buffer.from(good.file));
  assert.deepEqual(m.svc.status().config, FULL);
});
test("cấp lại với thông tin công ty mới: giấy phép cũ giữ nguyên tới khi bản mới hợp lệ, rồi được thay thế", () => {
  const m = mk(C.validate), first = m.svc.request(), a = issue(m.issuer, first.wire, { config: FULL });
  m.svc.activate(a.response, Buffer.from(a.file));
  const second = m.svc.request({ fresh: true }), b = issue(m.issuer, second.wire, { config: { ...FULL, TenCty: "Tên mới" } });
  assert.throws(() => m.svc.activate(a.response, Buffer.from(b.file)), P.LicenseError);
  assert.equal(m.svc.status().config.TenCty, FULL.TenCty, "hỏng thì giữ bản cũ");
  m.svc.activate(b.response, Buffer.from(b.file));
  assert.equal(m.svc.status().config.TenCty, "Tên mới");
});
test("chống chỉnh lùi đồng hồ: lùi quá 1 ngày so với lần chạy trước → chặn; trong dung sai thì cho; cấp phép mới reset", () => {
  const m = mk(), { wire } = m.svc.request(), out = issue(m.issuer, wire, { expiresAt: m.c.t + 30 * 86400 });
  m.svc.activate(out.response, Buffer.from(out.file));
  m.c.t += 5 * 86400; assert.equal(m.svc.status().ok, true);
  m.c.t -= CLOCK_TOLERANCE_S - 60; assert.equal(m.svc.status().ok, true, "lùi trong dung sai");
  m.c.t -= 2 * 86400; const s = m.svc.status(); assert.deepEqual([s.ok, s.reason], [false, "clock"]);
  m.c.t += 3 * 86400; assert.equal(m.svc.status().ok, true, "chỉnh lại đúng giờ thì chạy lại được");
  m.c.t -= 3 * 86400 + CLOCK_TOLERANCE_S + 60; assert.equal(m.svc.status().reason, "clock");
  const r2 = m.svc.request({ fresh: true }), o2 = issue(m.issuer, r2.wire, { issuedAt: m.c.t - 5, expiresAt: m.c.t + 30 * 86400 });
  m.svc.activate(o2.response, Buffer.from(o2.file));
  assert.equal(m.svc.status().ok, true, "giấy phép mới xóa dấu thời gian cũ");
});
test("đồng hồ đặt nhầm sang ngày xa rồi sửa lại không khóa oan (dấu thời gian không vượt hạn dùng)", () => {
  const m = mk(), { wire } = m.svc.request(), exp = m.c.t + 10 * 86400, out = issue(m.issuer, wire, { expiresAt: exp });
  m.svc.activate(out.response, Buffer.from(out.file));
  const t0 = m.c.t; m.c.t = exp - 5; assert.equal(m.svc.status().ok, true);
  m.c.t = exp + 100 * 86400; assert.equal(m.svc.status().reason, "expired");
  m.c.t = t0; assert.equal(m.svc.status().ok, false, "đã lùi quá dung sai so với lần chạy gần hạn");
  m.c.t = exp - 5 - CLOCK_TOLERANCE_S + 120; assert.equal(m.svc.status().ok, true);
});

test("mstEqual/mstConflict: bỏ dấu cách/chấm/gạch, không phân biệt hoa thường, 13 số so theo 10 số đầu; một bên trống thì không đối chiếu", () => {
  assert.equal(C.mstEqual("4000123456", "4000 123 456"), true);
  assert.equal(C.mstEqual("4000123456-001", "4000123456"), true);
  assert.equal(C.mstEqual("4000123456-001", "4000123456-002"), true);
  assert.equal(C.mstEqual("4000123456", "4000123457"), false);
  assert.equal(C.mstEqual("", "4000123456"), null);
  assert.equal(C.mstEqual("4000123456", undefined), null);
  assert.equal(C.mstConflict(FULL, "4000123456"), "");
  assert.match(C.mstConflict(FULL, "0999888777"), /khác mã số thuế của dữ liệu hiện có \(0999888777\)/);
  assert.equal(C.mstConflict(FULL, ""), "", "dữ liệu chưa có MST");
  assert.equal(C.mstConflict({}, "0999888777"), "", "giấy phép cũ {} không có gì để so");
  assert.equal(C.mstConflict({ TenCty: "A", MaCty: "AB" }, "0999888777"), "", "giấy phép không có MST (không hợp lệ ở khâu kích hoạt)");
});
test("nhật ký đồng bộ ghi MST cũ → mới khi MST đổi", () => {
  const r = C.apply(dbWith({ "Mã công ty": "HAKQN", "Mã số thuế": "111" }), C.parse(FULL).profile);
  assert.match(r.next.auditlog.at(-1).chiTiet, /MST 111 → 4000123456/);
});

test("MaCty tùy chọn (HTML cấp phép dùng chung không có ô này): tự suy ra từ MST, ổn định giữa các cách viết MST", () => {
  const h = { TenCty: "Công ty A", DiaChi: "x", MST: "4000123456", SDT: "", DiaChiThuMua: "", MaHS: "", NhaMay: "", PhieuCan: "", DNTT: "", HDNCC: "", Hosokeo: "", XuatHang: "" };
  const r = C.parse(h);
  assert.equal(r.ok, true); assert.equal(r.profile["Mã công ty"], "C4000123456");
  assert.equal(r.profile["Người đại diện pháp luật"], "");
  assert.equal(C.parse({ ...h, MST: "4000 123 456" }).profile["Mã công ty"], "C4000123456");
  assert.equal(C.parse({ ...h, MST: "4000123456-001" }).profile["Mã công ty"], "C4000123456");
  assert.equal(C.parse({ ...h, MaCty: "HAKQN" }).profile["Mã công ty"], "HAKQN", "có MaCty thì dùng MaCty");
  assert.match(C.parse({ ...h, MST: "" }).error, /mã số thuế/, "MST vẫn bắt buộc");
  assert.match(C.deriveCode("ABC-1"), /^[A-Za-z0-9_-]{2,20}$/);
  assert.ok(C.deriveCode("1".repeat(40)).length <= 20);
});

test("trường trùng theo giấy phép, trường còn lại sửa tay: chỉ đè trường giấy phép CÓ giá trị, không xóa trường người dùng đã nhập tay", () => {
  const p = C.parse({ TenCty: "Công ty A", DiaChi: "Địa chỉ mới", MST: "4000123456", SDT: "" }).profile;
  assert.deepEqual(C.lockedFields(p).sort(), ["Mã số thuế", "Tên công ty", "Địa chỉ"].sort(), "SĐT trống và người đại diện không có → không khóa");
  const db = dbWith({ "Mã công ty": "X", "Tên công ty": "Tên tay", "Địa chỉ": "Cũ", "Số điện thoại": "0901 tay", "Người đại diện pháp luật": "Gõ tay" });
  const r = C.apply(db, p).next.congty[0];
  assert.equal(r["Tên công ty"], "Công ty A"); assert.equal(r["Địa chỉ"], "Địa chỉ mới"); assert.equal(r["Mã số thuế"], "4000123456");
  assert.equal(r["Số điện thoại"], "0901 tay", "giấy phép không có SĐT → giữ SĐT gõ tay");
  assert.equal(r["Người đại diện pháp luật"], "Gõ tay", "người đại diện không thuộc giấy phép → giữ");
  assert.deepEqual(C.lockedFields(null), []);
  assert.deepEqual(C.lockedFields(C.parse(FULL).profile).length, 5, "giấy phép đủ trường → khóa cả 5");
});

test("sync: MST giấy phép khác MST dữ liệu → KHÔNG ghi, báo mismatch; chỉ ghi khi người dùng đã xác nhận đổi công ty (confirmedMst khớp)", () => {
  let text = JSON.stringify(dbWith({ "Mã công ty": "HAKQN", "Tên công ty": "Công ty cũ", "Mã số thuế": "0999888777" })), writes = 0;
  const storage = { load: () => ({ ok: true, text }), save: (t) => { writes++; text = t; return true; } };
  const svc = { status: () => ({ ok: true, config: FULL }) };
  const r = C.sync({ service: svc, storage, sig: () => "s" });
  assert.deepEqual(r.mismatch, { license: "4000123456", data: "0999888777" });
  assert.deepEqual(r.changed, []); assert.equal(writes, 0, "không đè dữ liệu của công ty khác");
  assert.equal(JSON.parse(text).congty[0]["Tên công ty"], "Công ty cũ");
  const wrong = C.sync({ service: svc, storage, confirmedMst: "1111111111", sig: () => "s" });
  assert.ok(wrong.mismatch && writes === 0, "xác nhận cho MST khác thì không áp dụng");
  const ok = C.sync({ service: svc, storage, confirmedMst: "4000 123 456", sig: () => "s" });
  assert.equal(ok.mismatch, undefined); assert.ok(ok.changed.includes("Mã số thuế")); assert.equal(writes, 1);
  assert.equal(JSON.parse(text).congty[0]["Mã số thuế"], "4000123456");
  assert.match(JSON.parse(text).auditlog.at(-1).chiTiet, /MST 0999888777 → 4000123456/);
  const none = dbWith({ "Mã công ty": "X", "Tên công ty": "Chưa có MST" }); let t2 = JSON.stringify(none);
  const st2 = { load: () => ({ ok: true, text: t2 }), save: (t) => { t2 = t; return true; } };
  assert.ok(C.sync({ service: svc, storage: st2, sig: () => "s" }).changed.length, "dữ liệu chưa có MST thì vẫn đồng bộ bình thường");
});
