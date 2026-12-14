// HAK_MASTER_V4.0 — kiểm thử 5 điểm cứng hoá luồng dữ liệu (bản 2.1.48).
// Chỉ dùng dữ liệu giả + đọc mã nguồn; KHÔNG gọi mạng, KHÔNG chạm dữ liệu thật.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), vm = require("node:vm");
const { createSqliteStorage } = require("../../main/sqlite-storage.js");
const companyData = require("../../v33/company-data-dir.js");
const { fixture } = require("../fixtures/production-carry");

const MAIN_PATH = path.resolve(__dirname, "../../main.js");
const APP_PATH = path.resolve(__dirname, "../../app.js");
const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), "hak-v40-"));

function readDoc(storage) { return JSON.parse(storage.load().text); }

// ---------- 1. saveDelta: hồ sơ mới + quy tắc schemaVersion + chặn giảm dữ liệu ----------
test("U-V40-01 saveDelta trên hồ sơ MỚI (cur === null) ghi được thay vì đọc cur.doc", () => {
  const dir = tmpdir();
  try {
    const storage = createSqliteStorage(dir, { exportSync: true });
    const loaded = storage.load();
    assert.equal(loaded.ok, true);
    assert.equal(loaded.text, null, "hồ sơ mới: chưa có tài liệu");

    const res = storage.saveDelta({
      table: "benefitStandards", action: "saveRows",
      delta: [{ id: "std-1", code: "AN_TRUA", name: "Ăn trưa", amount: 35000, active: 1 }],
      baseSig: storage.sig()
    });
    assert.equal(res.ok, true, res.error);
    assert.equal(res.rev, 1);
    assert.deepEqual(readDoc(storage).benefitStandards.map((r) => r.code), ["AN_TRUA"]);
    storage.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("U-V40-02 saveDelta nâng schemaVersion 4→5 CHỈ khi thật sự có _inputReviews (khớp v33/mutation-apply.js)", () => {
  const dir = tmpdir();
  try {
    const storage = createSqliteStorage(dir, { exportSync: true });
    assert.equal(storage.save(JSON.stringify({ schemaVersion: 4, _inputReviews: [], nhanvien: [] })), true);
    const up = storage.saveDelta({
      table: "nhanvien", action: "insert", delta: { _id: "nv-1", "Mã NV": "0001" },
      schemaVersion: 5, baseSig: storage.sig()
    });
    assert.equal(up.ok, true, up.error);
    assert.equal(readDoc(storage).schemaVersion, 5, "có _inputReviews: được nâng lên 5");

    // Cùng payload nhưng tài liệu KHÔNG có _inputReviews → không được đánh dấu v5.
    const dir2 = tmpdir();
    try {
      const s2 = createSqliteStorage(dir2, { exportSync: true });
      assert.equal(s2.save(JSON.stringify({ schemaVersion: 4, nhanvien: [] })), true);
      const r2 = s2.saveDelta({ table: "nhanvien", action: "insert", delta: { _id: "nv-2", "Mã NV": "0002" }, schemaVersion: 5, baseSig: s2.sig() });
      assert.equal(r2.ok, true, r2.error);
      assert.equal(readDoc(s2).schemaVersion, 4, "thiếu _inputReviews: phải giữ 4");
      s2.close();
    } finally { fs.rmSync(dir2, { recursive: true, force: true }); }
    storage.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("U-V40-03 saveDelta xóa > 50% dữ liệu tạo bản sao lưu truoc-giam-du-lieu (chỉ khi nền > 2048 byte)", () => {
  const dir = tmpdir();
  try {
    const storage = createSqliteStorage(dir, { exportSync: true });
    const rows = [];
    for (let i = 0; i < 60; i++) rows.push({ _id: "nv-" + i, "Mã NV": String(i), "Họ và tên": "Nguyễn Văn " + i, "Ghi chú": "x".repeat(60) });
    assert.equal(storage.save(JSON.stringify({ schemaVersion: 5, _inputReviews: [], nhanvien: rows })), true);
    assert.ok(Buffer.byteLength(storage.load().text, "utf8") > 2048);

    const res = storage.saveDelta({ table: "nhanvien", action: "saveRows", delta: [], baseSig: storage.sig() });
    assert.equal(res.ok, true, res.error);
    const names = storage.list().map((b) => b.name);
    assert.ok(names.some((n) => n.startsWith("truoc-giam-du-lieu")), "phải có bản sao lưu trước khi giảm mạnh: " + names.join(", "));

    // Nền nhỏ (<= 2048 byte): không cần bản sao lưu giảm dữ liệu.
    const dir2 = tmpdir();
    try {
      const s2 = createSqliteStorage(dir2, { exportSync: true });
      assert.equal(s2.save(JSON.stringify({ schemaVersion: 5, _inputReviews: [], nhanvien: [{ _id: "a" }] })), true);
      assert.ok(Buffer.byteLength(s2.load().text, "utf8") <= 2048);
      s2.saveDelta({ table: "nhanvien", action: "saveRows", delta: [], baseSig: s2.sig() });
      assert.equal(s2.list().some((b) => b.name.startsWith("truoc-giam-du-lieu")), false);
      s2.close();
    } finally { fs.rmSync(dir2, { recursive: true, force: true }); }
    storage.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- 2. Đóng dấu company_binding ngay lần mở kho đầu tiên ----------
test("U-V40-04 hồ sơ nội bộ mới: company_binding có ngay trong data.sqlite, không cần mở lại app", () => {
  const dir = tmpdir();
  try {
    const company = { product: "HAK_LUONG_OFFLINE", id: "cty-1", databaseId: "db-cty-1", normalizedMst: "0101010101",
      profileDir: dir, externalData: false, isLegacySingleCompany: false, ok: true };
    assert.equal(companyData.isManagedInternal(company), true);
    const storage = createSqliteStorage(dir, { exportSync: true, assertDatabase: (db) => companyData.assertDbBinding(company, db) });
    assert.equal(storage.save(JSON.stringify(fixture())), true);
    storage.close();

    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(path.join(dir, "data.sqlite"), { readOnly: true });
    try {
      const row = db.prepare("SELECT value FROM meta WHERE key = 'company_binding'").get();
      assert.ok(row && row.value, "meta.company_binding phải được đóng dấu ngay lần mở đầu");
      const b = JSON.parse(row.value);
      assert.equal(b.databaseId, "db-cty-1");
      assert.equal(b.companyId, "cty-1");
      assert.equal(b.normalizedMst, "0101010101");
      assert.equal(b.product, "HAK_LUONG_OFFLINE");
    } finally { db.close(); }

    // Hồ sơ đơn công ty cũ không bị coi là hồ sơ quản lý → main.js không gắn assertDatabase (không phá legacy).
    assert.equal(companyData.isManagedInternal({ product: "P", id: "default-legacy", databaseId: "x", isLegacySingleCompany: true }), false);
    assert.equal(companyData.isManagedInternal({ product: "P", id: "c", databaseId: "x", externalData: true }), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// ---------- 3. Hàng rào IPC ----------
function extractBetween(start, end) {
  const src = fs.readFileSync(MAIN_PATH, "utf8");
  const i = src.indexOf(start), j = src.indexOf(end, i);
  assert.ok(i >= 0, "thiếu mốc bắt đầu: " + start);
  assert.ok(j > i, "thiếu mốc kết thúc: " + end);
  return src.slice(i, j);
}

function runIpcSnippet(code, scope) {
  const ipcMain = { handlers: {}, on(ch, fn) { this.handlers[ch] = fn; } };
  const keys = Object.keys(scope || {});
  const fn = new Function(...keys, "ipcMain", code);
  fn(...keys.map((k) => scope[k]), ipcMain);
  return ipcMain.handlers;
}

const BACKUP_SRC = () => extractBetween('// "truoc-nang-cap" chỉ được miễn quyền', 'ipcMain.on("store-has-data-file"');
const RESTORE_READ_SRC = () => extractBetween("const noCand = ", 'ipcMain.on("store-restore-candidate"');
const SCHEDULE_GET_SRC = () => extractBetween('ipcMain.on("backup-schedule-get"', 'ipcMain.on("backup-schedule-set"');
const FILES_INFO_SRC = () => extractBetween('ipcMain.on("files-info"', 'ipcMain.on("files-open"');

test("U-V40-05 store-backup: chỉ miễn quyền truoc-nang-cap khi dữ liệu trên đĩa thật sự < schemaVersion 2", () => {
  let backups = 0;
  const storageV5 = { load: () => ({ ok: true, text: JSON.stringify({ schemaVersion: 5 }) }), backup: () => { backups++; return "x"; } };
  const deny = () => "Bạn không có quyền thực hiện thao tác này";

  let h = runIpcSnippet(BACKUP_SRC(), { storage: storageV5, syncGuard: deny, syncWriteBusy: () => "" });
  let e = {};
  h["store-backup"](e, "truoc-nang-cap");
  assert.equal(e.returnValue, null);
  assert.equal(backups, 0, "DB v5 không được miễn backup.restore");

  const storageLegacy = { load: () => ({ ok: true, text: JSON.stringify({ nhanvien: [] }) }), backup: () => { backups++; return "ok"; } };
  h = runIpcSnippet(BACKUP_SRC(), { storage: storageLegacy, syncGuard: deny, syncWriteBusy: () => "" });
  e = {};
  h["store-backup"](e, "truoc-nang-cap");
  assert.equal(e.returnValue, "ok");
  assert.equal(backups, 1, "bản legacy chưa có schemaVersion được miễn quyền");

  h = runIpcSnippet(BACKUP_SRC(), { storage: storageLegacy, syncGuard: deny, syncWriteBusy: () => "" });
  e = {};
  h["store-backup"](e, "manual");
  assert.equal(e.returnValue, null);
  assert.equal(backups, 1, "tag khác luôn cần backup.restore");
});

test("U-V40-06 kênh xem bản chụp khôi phục: chặn khi hết hạn/giấy phép; kho mở bình thường cần backup.restore", () => {
  let calls = 0;
  const storage = {
    listRestoreCandidates: () => { calls++; return { ok: true, items: [] }; },
    inspectCandidate: () => { calls++; return { ok: true }; },
    findBestCandidate: () => { calls++; return { ok: true }; }
  };
  const deny = () => "Bạn không có quyền thực hiện thao tác này";

  const run = (scope) => runIpcSnippet(RESTORE_READ_SRC(), Object.assign({ storage, syncGuard: deny, inRecovery: () => false, expiredRecovery: false, isMidSessionLicenseBlocked: () => false }, scope));

  let h = run({ expiredRecovery: true });
  for (const ch of ["store-restore-candidates", "store-inspect-candidate", "store-find-best-candidate"]) { const e = {}; h[ch](e, "id"); assert.equal(e.returnValue.ok, false, ch); }
  assert.equal(calls, 0);

  h = run({ isMidSessionLicenseBlocked: () => true });
  const e2 = {}; h["store-restore-candidates"](e2); assert.equal(e2.returnValue.ok, false); assert.equal(calls, 0);

  h = run({}); // kho mở bình thường, không có quyền
  const e3 = {}; h["store-restore-candidates"](e3); assert.equal(e3.returnValue.ok, false); assert.equal(calls, 0);

  h = run({ inRecovery: () => true, syncGuard: deny }); // màn khôi phục trước đăng nhập
  const e4 = {}; h["store-restore-candidates"](e4); assert.equal(e4.returnValue.ok, true); assert.equal(calls, 1);
});

test("U-V40-07 files-info: chưa đăng nhập không lộ danh sách file; backup-schedule-get không lộ dấu vết nội bộ", () => {
  let touched = 0;
  const exportsDir = {
    dir: () => { touched++; return "/tmp/xuat"; },
    openAfter: () => { touched++; return true; },
    list: () => { touched++; return [{ name: "a.xlsx" }]; }
  };
  let h = runIpcSnippet(FILES_INFO_SRC(), { guard: { userOf: () => "" }, syncGuard: () => "", exportsDir, lastShell: null });
  let e = {};
  h["files-info"](e);
  assert.deepEqual({ ok: e.returnValue.ok, error: e.returnValue.error, files: e.returnValue.files }, { ok: false, error: "Chưa đăng nhập", files: [] });
  assert.equal(touched, 0, "không chạm thư mục xuất khi chưa đăng nhập");

  h = runIpcSnippet(FILES_INFO_SRC(), { guard: { userOf: () => "admin" }, syncGuard: () => "phiên hết hạn", exportsDir, lastShell: null });
  e = {}; h["files-info"](e);
  assert.equal(e.returnValue.ok, false); assert.equal(e.returnValue.files.length, 0); assert.equal(touched, 0);

  h = runIpcSnippet(FILES_INFO_SRC(), { guard: { userOf: () => "admin" }, syncGuard: () => "", exportsDir, lastShell: null });
  e = {}; h["files-info"](e);
  assert.equal(e.returnValue.ok, true); assert.equal(e.returnValue.files[0].name, "a.xlsx");

  const schedule = { everyHours: 2, onClose: true, keepDaily: 60, lastAuto: "2026-12-10T01:00:00Z" };
  h = runIpcSnippet(SCHEDULE_GET_SRC(), { storage: { getSchedule: () => schedule }, guard: { userOf: () => "" }, expiredRecovery: false, isMidSessionLicenseBlocked: () => false });
  e = {}; h["backup-schedule-get"](e);
  assert.equal(e.returnValue.ok, true);
  assert.equal(e.returnValue.loginRequired, true);
  assert.equal(e.returnValue.lastAuto, undefined, "chưa đăng nhập: không trả dấu vết nội bộ");
  assert.equal(e.returnValue.everyHours, 2);

  h = runIpcSnippet(SCHEDULE_GET_SRC(), { storage: { getSchedule: () => schedule }, guard: { userOf: () => "" }, expiredRecovery: true, isMidSessionLicenseBlocked: () => false });
  e = {}; h["backup-schedule-get"](e);
  assert.equal(e.returnValue.ok, false);
});

// ---------- 4. txn()/saveFlush() không ghi toàn phần lần hai khi delta bị từ chối ----------
function setupAppEnv({ deltaResult = { ok: true, baseSig: "sqlite:2" }, saveNowResult = true } = {}) {
  const src = fs.readFileSync(APP_PATH, "utf8");
  const start = src.indexOf("  function isStale("), end = src.indexOf("  function backupNow(", start);
  assert.ok(start >= 0 && end > start, "app.js phải chứa khối lưu trữ");
  const events = [];
  const c = {
    db: { auditlog: [], nhanvien: [{ _id: "nv-01", "Mã NV": "0001" }], congty: [{ ten: "Cty" }], _inputReviews: [], schemaVersion: 5 },
    dirty: false, inputReviewsSaved: true, dbRev: 0, st: { kqStale: false }, baseSig: "sqlite:1",
    lastTxnError: "", lastSaveError: "", readOnly: false, staleDeclined: false, staleAsking: false, closingNow: false,
    lastSaveStale: false, saveTimer: null, KEY: "k", clearTimeout: () => {}, setTimeout: () => 1,
    toast: (m) => events.push("toast:" + m), uiNotice: () => {}, uiConfirm: (m, onYes, o) => { if (o && o.onNo) o.onNo(); },
    store: {
      save: () => { events.push("store.save"); return saveNowResult; },
      saveDelta: () => { events.push("store.saveDelta"); return typeof deltaResult === "function" ? deltaResult() : deltaResult; },
      sig: () => "sqlite:2"
    },
    session: null, window: { HAK_SAVE: "" }
  };
  vm.createContext(c);
  vm.runInContext(src.slice(start, end), c);
  return { c, events };
}

test("U-V40-08 txn(): saveDelta bị từ chối quyền/giấy phép/STALE → hoàn tác, KHÔNG gọi saveNow lần hai", () => {
  for (const denied of [
    { ok: false, code: "WRITE_POLICY", error: "Bạn không có quyền thực hiện thao tác này" },
    { ok: false, licenseBlocked: true, error: "Giấy phép không còn hiệu lực" },
    { ok: false, conflict: true, code: "STALE_BASE", error: "STALE_BASE: Bản nền đã cũ" }
  ]) {
    const { c, events } = setupAppEnv({ deltaResult: denied });
    const ok = c.txn(["nhanvien"], () => { c.db.nhanvien.push({ _id: "nv-99", "Mã NV": "0099" }); });
    assert.equal(ok, false, JSON.stringify(denied));
    assert.equal(c.db.nhanvien.length, 1, "phải hoàn tác bộ nhớ");
    assert.equal(events.includes("store.save"), false, "không được ghi toàn phần lần hai");
    assert.ok(c.lastTxnError, "phải giữ lý do thật");
  }
});

test("U-V40-09 txn()/saveFlush(): lỗi không-tương-thích delta vẫn được ghi toàn phần; fallback thật không gọi lặp", () => {
  let env = setupAppEnv({ deltaResult: { ok: false, error: "Nơi lưu không hỗ trợ delta" } });
  assert.equal(env.c.txn(["nhanvien"], () => { env.c.db.nhanvien.push({ _id: "nv-2" }); }), true);
  assert.ok(env.events.includes("store.save"), "lỗi không hỗ trợ delta: được ghi toàn phần");

  env = setupAppEnv({ deltaResult: { ok: false, code: "WRITE_POLICY", error: "Bạn không có quyền" } });
  env.c.dirty = true; env.c.dirtyTables = { nhanvien: true }; env.c.dirtyFull = false;
  assert.equal(env.c.saveFlush(), false);
  assert.equal(env.events.includes("store.save"), false, "saveFlush không được ghi toàn phần khi delta bị từ chối");

  env = setupAppEnv({ deltaResult: { ok: true } });
  env.c.dirty = true; env.c.dirtyTables = { nhanvien: true }; env.c.dirtyFull = false;
  assert.equal(env.c.saveFlush(), true);
  assert.equal(env.events.includes("store.save"), false);
});

// ---------- 5. post-merge-check: gộp check-run theo job + chế độ Stable ----------
const { evaluateRelease } = require("../../../scripts/post-merge-check.cjs");
const SHA = "a".repeat(40);
const relCheck = (over) => Object.assign({
  version: "2.1.47", tagCommit: SHA, mainCommit: SHA,
  checkRuns: [
    { name: "consolidation", status: "completed", conclusion: "success" },
    { name: "check", status: "completed", conclusion: "success" },
    { name: "electron-e2e", status: "completed", conclusion: "success" },
    { name: "publish-release", status: "completed", conclusion: "success" },
    { name: "Build bộ cài Windows", status: "completed", conclusion: "success" },
    { name: "publish-release", status: "completed", conclusion: "skipped" },
    { name: "Build bộ cài Windows", status: "completed", conclusion: "skipped" }
  ],
  release: { prerelease: false, draft: false, assets: [{ name: "TinhLuongHAK-V10.4-Setup-2.1.47.exe" }, { name: "SHA256SUMS.txt" }, { name: "BUILD_INFO.json" }] },
  sumsText: "c0ffee" + "0".repeat(58) + "  TinhLuongHAK-V10.4-Setup-2.1.47.exe\n",
  exeSha256: "c0ffee" + "0".repeat(58), buildInfo: { commit: SHA }
}, over || {});
const failedIds = (r) => r.checks.filter((c) => !c.ok).map((c) => c.id);

test("U-V40-10 mục 3: cùng job success ở lượt build + skipped ở publish-release là ĐẠT; failure bất kỳ vẫn FAIL", () => {
  const ok = evaluateRelease(relCheck({ allowStable: true }));
  assert.equal(ok.pass, true, JSON.stringify(ok.checks.filter((c) => !c.ok)));

  const bad = evaluateRelease(relCheck({ allowStable: true, checkRuns: relCheck().checkRuns.concat([{ name: "Build bộ cài Windows", status: "completed", conclusion: "failure" }]) }));
  assert.deepEqual(failedIds(bad), [3]);

  const never = evaluateRelease(relCheck({ allowStable: true, checkRuns: [{ name: "consolidation", status: "completed", conclusion: "skipped" }] }));
  assert.deepEqual(failedIds(never), [3]);
});

test("U-V40-11 mục 7: mặc định vẫn đòi Pre-release; --stable cho phép Stable nội bộ (không Draft)", () => {
  assert.deepEqual(failedIds(evaluateRelease(relCheck())), [7], "không có --stable: bản thường vẫn FAIL mục 7");
  assert.equal(evaluateRelease(relCheck({ allowStable: true })).pass, true);
  assert.deepEqual(failedIds(evaluateRelease(relCheck({ allowStable: true, release: Object.assign({}, relCheck().release, { draft: true }) }))), [7]);
});
