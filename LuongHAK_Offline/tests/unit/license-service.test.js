"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const P = require("../../main/license/protocol");
const { createService } = require("../../main/license/service");
const { createStore, plainProtector, defaultDir } = require("../../main/license/store");
const { newIssuer, issue } = require("../helpers/license-issuer");

const MACHINE = Buffer.alloc(16, 1).toString("base64url"), OTHER = Buffer.alloc(16, 2).toString("base64url");
const mk = (opts) => {
  const o = opts || {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-lic-svc-")), issuer = o.issuer || newIssuer();
  const clock = { t: Math.floor(Date.now() / 1000) }, machine = { id: MACHINE };
  const store = createStore(dir, o.protector || plainProtector);
  const svc = createService({ publicKey: issuer.x, store, machine: () => machine.id, now: () => clock.t });
  return { dir, issuer, clock, machine, store, svc };
};
const approve = (c, opts) => { const { wire } = c.svc.request(); const out = issue(c.issuer, wire, opts); return c.svc.activate(out.response, Buffer.from(out.file)); };
const license = (c) => path.join(c.dir, "license.haklic");

test("chưa kích hoạt → không ok; yêu cầu chờ được giữ ổn định, tạo mới đổi mã", () => {
  const c = mk();
  assert.equal(c.svc.status().ok, false); assert.equal(c.svc.status().reason, "none");
  const a = c.svc.request(), b = c.svc.request();
  assert.equal(a.wire, b.wire);
  assert.equal(a.machine, MACHINE);
  const n = c.svc.request({ fresh: true });
  assert.notEqual(n.wire, a.wire);
  assert.equal(c.svc.request().wire, n.wire);
});

test("kích hoạt đủ cặp → status ok, cấu hình {}, kiểm lại được nhiều lần; yêu cầu chờ bị xóa", () => {
  const c = mk(); approve(c);
  for (let i = 0; i < 3; i++) { const s = c.svc.status(); assert.equal(s.ok, true); assert.deepEqual(s.config, {}); }
  assert.equal(c.store.readPending(), null);
  assert.throws(() => c.svc.activate("HAKA4.x", Buffer.from("{}")), /Chưa có mã yêu cầu/);
});
test("kích hoạt lần hai cần yêu cầu mới (không dùng lại phản hồi cũ)", () => {
  const c = mk(), first = c.svc.request(), out = issue(c.issuer, first.wire);
  c.svc.activate(out.response, Buffer.from(out.file));
  assert.throws(() => c.svc.activate(out.response, Buffer.from(out.file)), /Chưa có mã yêu cầu/);
});

test("từ chối khi thiếu một trong hai, hoặc khi yêu cầu cũ / máy khác / sửa file", () => {
  const c = mk(), r1 = c.svc.request(), old = issue(c.issuer, r1.wire);
  const r2 = c.svc.request({ fresh: true }), cur = issue(c.issuer, r2.wire);
  assert.throws(() => c.svc.activate(old.response, Buffer.from(old.file)), P.LicenseError);
  assert.throws(() => c.svc.activate(cur.response, Buffer.from(old.file)), P.LicenseError);
  assert.throws(() => c.svc.activate(old.response, Buffer.from(cur.file)), P.LicenseError);
  assert.throws(() => c.svc.activate(cur.response, Buffer.from(cur.file.replace(/"body":"./, '"body":"_'))), P.LicenseError);
  assert.throws(() => c.svc.activate("", Buffer.from(cur.file)), /HAKA4/);
  assert.throws(() => c.svc.activate(cur.response, Buffer.alloc(0)), /haksetup/);
  assert.equal(fs.existsSync(license(c)), false);
  assert.equal(c.svc.status().ok, false);
  assert.ok(c.svc.activate(cur.response, Buffer.from(cur.file)).ok);
});

test("mỗi lần chạy kiểm lại: hết hạn theo đồng hồ, đổi máy, sửa file lưu, đổi khóa người cấp", () => {
  const c = mk(); approve(c, { expiresAt: c.clock.t + 1000 });
  assert.equal(c.svc.status().ok, true);
  c.clock.t += 999; assert.equal(c.svc.status().ok, true);
  c.clock.t += 2; assert.deepEqual([c.svc.status().ok, c.svc.status().reason], [false, "expired"]);
  c.clock.t -= 1001;
  c.machine.id = OTHER; assert.deepEqual([c.svc.status().ok, c.svc.status().reason], [false, "device"]);
  c.machine.id = MACHINE; assert.equal(c.svc.status().ok, true);
  const swapped = createService({ publicKey: newIssuer().x, store: c.store, machine: () => MACHINE, now: () => c.clock.t });
  assert.deepEqual([swapped.status().ok, swapped.status().reason], [false, "signature"]);
  const raw = fs.readFileSync(license(c)); raw[raw.length - 5] ^= 1; fs.writeFileSync(license(c), raw);
  assert.equal(c.svc.status().ok, false);
  fs.writeFileSync(license(c), Buffer.from("rác"));
  assert.equal(c.svc.status().ok, false);
  fs.writeFileSync(license(c), "");
  assert.equal(c.svc.status().ok, false);
});

test("yêu cầu chờ hết hạn sau 14 ngày hoặc khác máy thì được tạo lại", () => {
  const c = mk(), a = c.svc.request();
  c.clock.t += 15 * 86400; assert.notEqual(c.svc.request().wire, a.wire);
  const b = c.svc.request(); c.machine.id = OTHER; assert.notEqual(c.svc.request().wire, b.wire);
});

test("dấu Setup: cài lại buộc kích hoạt lại và yêu cầu mới, dù giấy phép cũ còn hạn", () => {
  const c = mk(); approve(c);
  assert.equal(c.svc.status().ok, true);
  const before = c.svc.request().wire;
  fs.writeFileSync(path.join(c.dir, "install-pending"), "");
  const later = new Date(Date.now() + 5000); fs.utimesSync(path.join(c.dir, "install-pending"), later, later);
  c.clock.t += 5;
  assert.deepEqual([c.svc.status().ok, c.svc.status().reason], [false, "reinstall"]);
  assert.notEqual(c.svc.request().wire, before);
  approve(c);
  assert.equal(c.store.installMarkerTime(), 0, "phê duyệt xong thì xóa dấu");
  assert.equal(c.svc.status().ok, true);
});

test("giấy phép trên đĩa đi qua bộ bảo vệ: không lộ mã yêu cầu hay khóa riêng ở dạng rõ", () => {
  const xor = { name: "xor", protect: (b) => Buffer.from(b.map((x) => x ^ 0x5a)), unprotect: (b) => Buffer.from(b.map((x) => x ^ 0x5a)) };
  const c = mk({ protector: xor }), pre = c.svc.request(); approve(c);
  const saved = fs.readFileSync(license(c)).toString("latin1");
  assert.ok(!saved.includes("HAK4.") && !saved.includes(P.readRequest(pre.wire).key));
  assert.equal(c.svc.status().ok, true);
  const wrong = createService({ publicKey: c.issuer.x, store: createStore(c.dir, plainProtector), machine: () => MACHINE, now: () => c.clock.t });
  assert.equal(wrong.status().ok, false, "bộ bảo vệ khác (máy/người dùng khác) không đọc được");
});

test("thư mục lưu: biến môi trường, Windows LocalAppData, mặc định Linux/macOS", () => {
  assert.equal(defaultDir({ HAK_LICENSE_DIR: "/x/y" }), path.resolve("/x/y"));
  assert.equal(defaultDir({ LOCALAPPDATA: "C:\\U\\AppData\\Local" }, "win32"), path.join("C:\\U\\AppData\\Local", "HAK", "LuongOffline"));
  assert.ok(defaultDir({ XDG_DATA_HOME: "/d" }, "linux").endsWith(path.join("HAK", "LuongOffline")));
});

test("tên hiển thị trong màn kích hoạt khớp build.productName và mã app khớp giao thức", () => {
  const pkg = require("../../package.json");
  assert.equal(require("../../main/license/runtime").DISPLAY_NAME, pkg.build.productName);
  assert.equal(P.PRODUCT, "com.hakgroup.luongoffline");
});

test("validateConfig trả { message, code }: từ chối kèm mã; truyền opts để người dùng xác nhận", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-lic-conf-")), issuer = newIssuer();
  const store = createStore(dir, plainProtector);
  const validate = (config, opts) => (opts && opts.confirm ? "" : { code: "mst-confirm", message: "CẢNH BÁO thử" });
  const svc = createService({ publicKey: issuer.x, store, machine: () => MACHINE, validateConfig: validate });
  const { wire } = svc.request(), out = issue(issuer, wire);
  assert.throws(() => svc.activate(out.response, Buffer.from(out.file)), (e) => e instanceof P.LicenseError && e.code === "mst-confirm" && /CẢNH BÁO thử/.test(e.message));
  assert.equal(svc.status().ok, false, "chưa xác nhận thì chưa lưu");
  svc.activate(out.response, Buffer.from(out.file), { confirm: true });
  assert.equal(svc.status().ok, true);
});
