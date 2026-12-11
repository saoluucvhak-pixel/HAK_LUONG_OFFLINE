// V4.0 — v2.1.49: chặn vượt quyền qua dropTables/top, giữ schemaVersion, peek access-mode từ SQLite, IPC công ty có kiểm tra nguồn, khóa tạm hết hạn/stepUp, ZIP biên.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const { createSqliteStorage } = require("../../main/sqlite-storage.js");
const { applyMutationToDoc, syncMergedDeltaMutation } = require("../../v33/mutation-apply.js");
const { peekAccessModeForDir } = require("../../v33/peek-access-mode.js");
const accessMode = require("../../core/access-mode.js");
const { createGuard } = require("../../main/ipc-guard.js");
const Z = require("../../main/zip.js");
const APP = path.resolve(__dirname, "../..");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hak-v2149-"));
const read = (f) => fs.readFileSync(path.join(APP, f), "utf8");

const D = (st) => JSON.parse(st.load().text);
const USERS = [{ tenDangNhap: "admin", vaiTro: "admin", hash: "h", salt: "s", iter: 1 }];
function seed(dir, extra) {
  const st = createSqliteStorage(dir, { exportSync: true });
  assert.equal(st.save(JSON.stringify(Object.assign({ schemaVersion: 4, nguoidung: USERS, baomat: { k: 1 }, ungluong: [{ _id: "a", "Mã NV": "NV1" }] }, extra || {}))), true);
  return st;
}

test("V2149-01 syncMergedDeltaMutation gỡ dropTables nhạy cảm và khôi phục top.baomat/nguoidung; dữ liệu SQLite còn nguyên", () => {
  const dir = tmp(), st = seed(dir), base = D(st);
  const evil = { tables: { ungluong: [{ _id: "b", "Mã NV": "NV2" }] }, dropTables: ["nguoidung", "baomat", "ungluong_x"], top: { baomat: { hacked: 1 }, nguoidung: [], other: 5 } };
  const merged = applyMutationToDoc(base, evil);
  const safe = syncMergedDeltaMutation(evil, merged, ["baomat"], base);
  assert.ok(!(safe.dropTables || []).includes("nguoidung") && !(safe.dropTables || []).includes("baomat"));
  const after = applyMutationToDoc(base, safe);
  assert.deepEqual(after.nguoidung, base.nguoidung);
  assert.deepEqual(after.baomat, base.baomat);
  const r = st.saveDelta(Object.assign({ baseSig: st.sig() }, safe));
  assert.equal(r.ok, true, JSON.stringify(r));
  const d = D(st);
  assert.deepEqual(d.nguoidung, USERS); assert.deepEqual(d.baomat, { k: 1 });
});

test("V2149-02 schemaVersion không bị hạ 5→4 và không bị nâng 5 khi thiếu _inputReviews", () => {
  const dir = tmp(), st = seed(dir, { _inputReviews: [] });
  st.load();
  let r = st.saveDelta({ schemaVersion: 5, table: "_inputReviews", action: "saveRows", delta: [], baseSig: st.sig() });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(D(st).schemaVersion, 5);
  const d2 = tmp(), s2 = seed(d2, { _inputReviews: [] }); s2.load();
  r = s2.saveDelta({ schemaVersion: 5, tables: { _inputReviews: [] }, baseSig: s2.sig() });
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(D(s2).schemaVersion, 5);
  // doc v4 không có _inputReviews: mutation đòi v5 nhưng không tạo bảng → vẫn v4
  const base = { schemaVersion: 4, ungluong: [] };
  assert.equal(applyMutationToDoc(base, { schemaVersion: 5, table: "ungluong", action: "saveRows", delta: [] }).schemaVersion, 4);
  assert.equal(applyMutationToDoc({ schemaVersion: 5, _inputReviews: [], x: [] }, { schemaVersion: 5, tables: { x: [] }, dropTables: ["_inputReviews"] }).schemaVersion, 4);
  assert.equal(applyMutationToDoc({ schemaVersion: 4, _inputReviews: [] }, { schemaVersion: 5, tables: { _inputReviews: [] } }).schemaVersion, 5);
});

test("V2149-03 peekAccessModeForDir đọc data.sqlite (chỉ có sqlite, không data.json)", () => {
  const dir = tmp(); assert.equal(peekAccessModeForDir(dir, accessMode), "setup");
  const st = seed(dir, { accessSettings: { mode: "account" } });
  assert.ok(fs.existsSync(path.join(dir, "data.sqlite")));
  fs.rmSync(path.join(dir, "data.json"), { force: true });
  const m = peekAccessModeForDir(dir, accessMode);
  assert.equal(m, accessMode.mode({ nguoidung: USERS, accessSettings: { mode: "account" } }));
  const d2 = tmp(); seed(d2, { nguoidung: [], accessSettings: { mode: "local" } }); fs.rmSync(path.join(d2, "data.json"), { force: true });
  assert.equal(peekAccessModeForDir(d2, accessMode), accessMode.mode({ nguoidung: [], accessSettings: { mode: "local" } }));
  void st;
});

test("V2149-04 registerCompanyIpc: mọi kênh company-*/app-quit qua guard.trusted; không còn company-create; peek không kéo dài phiên", () => {
  const main = read("main.js"), pre = read("preload.js");
  const i = main.indexOf("function registerCompanyIpc"); assert.ok(i > 0);
  const body = main.slice(i, main.indexOf("\nfunction ", i + 10) > 0 ? main.indexOf("\nfunction ", i + 10) : undefined);
  const bare = body.split("\n").filter((l) => /ipcMain\.(on|handle)\(\s*"/.test(l));
  assert.deepEqual(bare, [], "kênh trần trong registerCompanyIpc: " + bare.join("|"));
  assert.match(body, /guard\.trusted\(e\)/);
  assert.ok(!/"company-create"/.test(main) && !/company-create"/.test(pre.replace(/company-create-/g, "")), "company-create phải bị gỡ");
  const peek = main.match(/function peekInstallAdminSession[\s\S]*?\n\}/);
  assert.ok(peek && !/expiresAt\s*=/.test(peek[0]), "peek không được kéo dài expiresAt");
  assert.match(main, /function getInstallAdminSession[\s\S]*?expiresAt\s*=/);
});

const crypto2 = crypto;
const mkUser = (pw) => { const salt = crypto2.randomBytes(8).toString("hex"); return { tenDangNhap: "admin", vaiTro: "admin", khoa: false, salt, iter: 1000, hash: crypto2.pbkdf2Sync(pw, Buffer.from(salt, "hex"), 1000, 32, "sha256").toString("hex") }; };
function genv(o) {
  let t = 1000; const users = [mkUser("Abcd1234")];
  const g = createGuard(APP, Object.assign({ readUsers: () => users, rolePerms: () => ["hr.view"], now: () => t, maxFails: 3, lockMs: 1000,
    verify: (pw, u) => crypto2.pbkdf2Sync(pw, Buffer.from(u.salt, "hex"), u.iter, 32, "sha256").toString("hex") === u.hash }, o || {}));
  return { g, tick: (ms) => { t += ms; } };
}
const E = { sender: { id: 1 }, senderFrame: { url: require("url").pathToFileURL(path.join(APP, "index.html")).href } };

test("V2149-05a login: khóa hết hạn thì lần sai kế tiếp tính là 1, không khóa ngay", () => {
  const { g, tick } = genv();
  for (let i = 0; i < 3; i++) g.login(E, "admin", "sai");
  assert.match(g.login(E, "admin", "Abcd1234").error || "", /chờ/);
  tick(1500);
  const r = g.login(E, "admin", "sai"); assert.match(r.error, /Sai tên/);
  assert.match(g.login(E, "admin", "sai").error, /Sai tên/, "lần 2 chưa khóa");
  assert.equal(g.login(E, "admin", "Abcd1234").ok, true);
});

test("V2149-05b stepUp khóa sau maxFails lần sai và xóa đếm khi đúng", () => {
  const { g, tick } = genv();
  assert.equal(g.login(E, "admin", "Abcd1234").ok, true);
  assert.equal(g.stepUp(E, "x").ok, false); assert.equal(g.stepUp(E, "x").ok, false);
  assert.equal(g.stepUp(E, "Abcd1234").ok, true, "đúng → xóa đếm");
  for (let i = 0; i < 3; i++) g.stepUp(E, "x");
  assert.match(g.stepUp(E, "Abcd1234").error, /chờ/, "đã khóa dù mật khẩu đúng");
  tick(1500);
  assert.equal(g.stepUp(E, "Abcd1234").ok, true);
});

test("V2149-05c reset-ipc dùng revokeUser, không logout phiên người gọi", () => {
  const s = read("main/license/reset-ipc.js");
  assert.match(s, /guard\.revokeUser\(result\.user\)/); assert.ok(!/guard\.logout\(e\)/.test(s));
  const { g } = genv(); assert.equal(g.login(E, "admin", "Abcd1234").ok, true);
  g.revokeUser("admin"); assert.equal(g.current(E), null);
});

test("V2149-06 zip: header cục bộ vượt biên bị từ chối; extractTo dọn dest khi lỗi", () => {
  const d = tmp(), f = path.join(d, "a.zip"), w = Z.createWriter(f);
  w.addBuffer("a.txt", Buffer.from("hello world hello world"), { store: true }); w.finish();
  const z0 = Z.openZip(f); assert.equal(z0.readBuffer(z0.byName["a.txt"]).toString(), "hello world hello world");
  const out0 = path.join(d, "ok.txt"); z0.extractTo(z0.byName["a.txt"], out0); assert.ok(fs.existsSync(out0)); z0.close();
  // làm hỏng độ dài tên trong header cục bộ (offset 26) → dữ liệu trỏ ra ngoài file
  const buf = fs.readFileSync(f); buf.writeUInt16LE(60000, 26); const bad = path.join(d, "bad.zip"); fs.writeFileSync(bad, buf);
  const z = Z.openZip(bad), e = z.byName["a.txt"], out = path.join(d, "x.txt");
  assert.throws(() => z.readBuffer(e), /vượt ngoài|hỏng|Mục/);
  assert.throws(() => z.extractTo(e, out));
  assert.equal(fs.existsSync(out), false, "dest phải bị xóa sau lỗi"); z.close();
});
