"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const P = require("../../main/license/protocol");
const { createReset, makeCredential, AUDIT_ACTION, RESET_MAX_AGE_S } = require("../../main/license/reset");
const { createStore, plainProtector } = require("../../main/license/store");
const { newIssuer, issue } = require("../helpers/license-issuer");

const MACHINE = Buffer.alloc(16, 3).toString("base64url"), OTHER = Buffer.alloc(16, 4).toString("base64url");
const GOOD = "MatKhauMoi2026";
const verify = (u, pw) => crypto.pbkdf2Sync(pw, Buffer.from(u.salt, "hex"), u.iter, 32, "sha256").toString("hex") === u.hash;
const user = (name, role, pw, extra) => Object.assign({ id: name.toUpperCase(), tenDangNhap: name, hoTen: name, vaiTro: role, khoa: false }, makeCredential(pw), extra);
const CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" };
const legacyDb = () => ({ schemaVersion: 2, nhanvien: [{ "Mã NV": "A" }], auditlog: [{ luc: "x", nguoi: "a", thaoTac: "cũ" }], congty: [{ "Mã công ty": "HAKQN", "Tên công ty": "Công ty TNHH HAK", "Mã số thuế": "4000123456" }],
  nguoidung: [user("admin", "admin", "MatKhauCu2026", { khoa: true, phaiDoiMK: true }), user("admin2", "admin", "KhacHan2026"), user("ketoan", "ketoanluong", "KeToan2026")] });
function mk(opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-reset-")), issuer = (opts && opts.issuer) || newIssuer(), c = { t: Math.floor(Date.now() / 1000), machine: MACHINE };
  const store = createStore(dir, plainProtector, { pending: "reset-pending.hakreq" });
  const reset = createReset({ publicKey: issuer.x, store, machine: () => c.machine, now: () => c.t });
  return { dir, issuer, c, store, reset };
}
const grant = (m, db, over, issueOpts) => {
  const { wire } = m.reset.request(), out = issue(m.issuer, wire, Object.assign({ config: CO }, issueOpts));
  return m.reset.apply(db, Object.assign({ response: out.response, file: Buffer.from(out.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD }, over));
};

test("mỗi lần yêu cầu là một mã HAK4 mới, lưu riêng với yêu cầu kích hoạt", () => {
  const m = mk(), a = m.reset.request(), b = m.reset.request();
  assert.ok(a.wire.startsWith("HAK4."));
  assert.notEqual(a.wire, b.wire);
  assert.equal(P.readRequest(b.wire).product, "com.hakgroup.luongoffline");
  assert.equal(a.machine, MACHINE);
  assert.deepEqual(fs.readdirSync(m.dir).filter((f) => /hakreq$/.test(f)), ["reset-pending.hakreq"]);
  const activation = createStore(m.dir, plainProtector);
  assert.equal(activation.readPending(), null, "yêu cầu kích hoạt (pending.hakreq) không bị đụng tới");
});

test("thành công: đặt mật khẩu Admin mới, mở khóa, giữ nguyên tài khoản/dữ liệu khác, ghi AUTH_RESET_BY_LICENSE, không đổi dữ liệu gốc", () => {
  const m = mk(), db = legacyDb(), before = JSON.stringify(db);
  const r = grant(m, db);
  assert.equal(r.ok, true, r.error);
  assert.equal(JSON.stringify(db), before, "không sửa tại chỗ");
  const admin = r.next.nguoidung.find((u) => u.tenDangNhap === "admin");
  assert.ok(verify(admin, GOOD) && !verify(admin, "MatKhauCu2026"));
  assert.equal(admin.khoa, false); assert.equal(admin.phaiDoiMK, false); assert.ok(admin.doiMKLuc);
  assert.equal(admin.id, "ADMIN"); assert.equal(admin.vaiTro, "admin");
  assert.deepEqual(r.next.nguoidung.filter((u) => u.tenDangNhap !== "admin"), db.nguoidung.filter((u) => u.tenDangNhap !== "admin"));
  assert.deepEqual(r.next.nhanvien, db.nhanvien);
  const log = r.next.auditlog;
  assert.equal(log.length, 2); assert.equal(log[0].thaoTac, "cũ");
  assert.equal(log[1].thaoTac, AUDIT_ACTION); assert.equal(AUDIT_ACTION, "AUTH_RESET_BY_LICENSE");
  assert.match(log[1].chiTiet, /admin/);
  assert.ok(!JSON.stringify(log[1]).includes(GOOD));
});

test("dùng một lần: xong là hết quyền, phản hồi cũ không dùng lại được", () => {
  const m = mk(), db = legacyDb(), { wire } = m.reset.request(), out = issue(m.issuer, wire, { config: CO });
  const input = { response: out.response, file: Buffer.from(out.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD };
  assert.equal(m.reset.apply(db, input).ok, true);
  assert.equal(m.store.readPending(), null);
  assert.match(m.reset.apply(db, input).error, /Chưa có mã yêu cầu/);
  m.reset.request(); // yêu cầu mới → phản hồi của yêu cầu trước vẫn không khớp
  assert.match(m.reset.apply(db, input).error, /chữ ký|yêu cầu khác/);
});

test("đầu vào sai KHÔNG tiêu hao quyền: tên không phải Admin, mật khẩu yếu, không khớp, sai chế độ", () => {
  const m = mk(), db = legacyDb(), { wire } = m.reset.request(), out = issue(m.issuer, wire, { config: CO });
  const base = { response: out.response, file: Buffer.from(out.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD };
  assert.match(m.reset.apply(db, { ...base, username: "ketoan" }).error, /tài khoản quản trị/);
  assert.match(m.reset.apply(db, { ...base, username: "khong-co" }).error, /tài khoản quản trị/);
  assert.match(m.reset.apply(db, { ...base, password: "123", confirmPassword: "123" }).error, /.+/);
  assert.match(m.reset.apply(db, { ...base, confirmPassword: GOOD + "x" }).error, /không khớp/);
  assert.match(m.reset.apply(Object.assign(legacyDb(), { accessSettings: { mode: "direct" } }), base).error, /bật đăng nhập/);
  assert.match(m.reset.apply({ schemaVersion: 2 }, base).error, /bật đăng nhập/);
  assert.ok(m.store.readPending(), "yêu cầu chờ vẫn còn");
  assert.equal(m.reset.apply(db, base).ok, true, "sửa lại đầu vào thì phản hồi cũ vẫn dùng được");
});

test("chế độ một tài khoản: chỉ đặt lại được tài khoản chủ", () => {
  const m = mk(), db = Object.assign(legacyDb(), { accessSettings: { mode: "account", owner: "admin" } });
  assert.match(grant(m, db, { username: "admin2" }).error, /tài khoản quản trị/);
  assert.equal(grant(m, db).ok, true);
});

test("từ chối phản hồi không hợp lệ và không xóa yêu cầu chờ: khóa lạ, sửa file/mã, yêu cầu cũ, máy khác, hết hạn", () => {
  const m = mk(), db = legacyDb(), t = m.c.t;
  const stranger = newIssuer();
  const attempt = (mutate, issueOpts) => { const { wire } = m.reset.request(), out = issue(m.issuer, wire, Object.assign({ config: CO }, issueOpts)); const input = { response: out.response, file: Buffer.from(out.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD }; return m.reset.apply(db, mutate ? mutate(input, wire) : input); };
  assert.match(attempt((i, w) => { const o = issue(stranger, w, { config: CO }); return { ...i, response: o.response, file: Buffer.from(o.file).toString("base64") }; }).error, /chữ ký/);
  assert.match(attempt((i) => ({ ...i, response: i.response.slice(0, 20) + (i.response[20] === "A" ? "B" : "A") + i.response.slice(21) })).error, /chữ ký/);
  assert.match(attempt((i) => ({ ...i, file: Buffer.from(Buffer.from(i.file, "base64").toString().replace("haksetup-ed25519-v4", "haksetup-ed25519-v3")).toString("base64") })).error, /haksetup/);
  assert.match(attempt((i) => ({ ...i, file: "" })).error, /haksetup/);
  assert.match(attempt(null, { issuedAt: t - 200, expiresAt: t - 100 }).error, /hết hạn/);
  m.c.t += 31; // đã sai 5 lần ở trên → qua thời gian khóa để thử ca cuối
  assert.match(attempt((i, w) => { const o = issue(m.issuer, P.newSession(OTHER).wire, { config: CO }); void w; return { ...i, response: o.response, file: Buffer.from(o.file).toString("base64") }; }).error, /chữ ký|yêu cầu khác/);
  assert.ok(m.store.readPending(), "phản hồi sai không làm mất yêu cầu chờ");
});

test("giấy phép cấp cho máy khác không dùng được; mã yêu cầu quá 3 ngày bị từ chối", () => {
  const m = mk(), db = legacyDb(), { wire } = m.reset.request(), out = issue(m.issuer, wire, { config: CO });
  const input = { response: out.response, file: Buffer.from(out.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD };
  m.c.machine = OTHER;
  assert.match(m.reset.apply(db, input).error, /thiết bị khác/);
  m.c.machine = MACHINE; m.c.t += RESET_MAX_AGE_S + 5;
  assert.match(m.reset.apply(db, input).error, /hết hạn/);
  assert.equal(m.store.readPending(), null);
});

test("sai 5 lần thì khóa 30 giây", () => {
  const m = mk(), db = legacyDb(); m.reset.request();
  const bad = { response: "HAKA4.xxxx", file: Buffer.from("{}").toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD };
  for (let i = 0; i < 5; i++) assert.ok(m.reset.apply(db, bad).error);
  assert.match(m.reset.apply(db, bad).error, /chờ \d+ giây/);
  m.c.t += 31;
  assert.doesNotMatch(m.reset.apply(db, bad).error, /chờ \d+ giây/);
});

test("đối chiếu mã số thuế: file phục hồi của công ty khác bị từ chối và KHÔNG tiêu hao quyền", () => {
  const m = mk(), db = legacyDb(), { wire } = m.reset.request();
  const other = issue(m.issuer, wire, { config: { ...CO, MST: "0999888777" } });
  const input = { response: other.response, file: Buffer.from(other.file).toString("base64"), username: "admin", password: GOOD, confirmPassword: GOOD };
  const r = m.reset.apply(db, input);
  assert.match(r.error, /Mã số thuế trong giấy phép \(0999888777\) khác .*\(4000123456\)/);
  assert.ok(m.store.readPending(), "yêu cầu chờ còn nguyên");
  assert.equal(JSON.stringify(db.nguoidung).includes('"khoa":true'), true, "dữ liệu gốc không bị đổi");
  const ok = issue(m.issuer, wire, { config: CO });
  const good = m.reset.apply(db, { ...input, response: ok.response, file: Buffer.from(ok.file).toString("base64") });
  assert.equal(good.ok, true, good.error);
  assert.match(good.next.auditlog.at(-1).chiTiet, /MST khớp dữ liệu \(4000123456\)/);
});
test("đối chiếu mã số thuế: định dạng khác nhau vẫn khớp (dấu cách, chấm, hậu tố chi nhánh -001)", () => {
  for (const mst of ["4000 123 456", "4000.123.456", "4000123456-001"]) {
    const m = mk(), db = legacyDb();
    assert.equal(grant(m, db, null, { config: { ...CO, MST: mst } }).ok, true, mst);
  }
  const m2 = mk(), db2 = legacyDb(); db2.congty[0]["Mã số thuế"] = "4000123456-002";
  assert.equal(grant(m2, db2).ok, true, "chi nhánh khác của cùng doanh nghiệp (10 số đầu trùng)");
});
test("file phục hồi không có thông tin công ty/MST bị từ chối; dữ liệu chưa có MST thì cho nhưng ghi rõ chưa đối chiếu", () => {
  const m = mk(), db = legacyDb();
  assert.match(grant(m, db, null, { config: {} }).error, /thông tin công ty kèm mã số thuế/);
  assert.match(grant(m, db, null, { config: { TenCty: "A", MaCty: "AB" } }).error, /thông tin công ty kèm mã số thuế/);
  assert.ok(m.store.readPending());
  const empty = legacyDb(); delete empty.congty[0]["Mã số thuế"];
  const r = grant(mk(), empty);
  assert.equal(r.ok, true, r.error);
  assert.match(r.next.auditlog.at(-1).chiTiet, /MST dữ liệu trống nên chưa đối chiếu/);
  const none = legacyDb(); delete none.congty;
  assert.equal(grant(mk(), none).ok, true, "chưa có hồ sơ công ty: không có gì để đối chiếu");
});
