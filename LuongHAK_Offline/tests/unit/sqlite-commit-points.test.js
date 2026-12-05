// TC-64: gián đoạn tiến trình (SIGKILL) ĐÚNG các điểm của giao dịch SQLite: giữa giao dịch, ngay trước COMMIT, ngay sau COMMIT. Dữ liệu GIẢ.
// Chứng minh: sau khởi động lại SQLite toàn vẹn, dữ liệu là NGUYÊN phiên bản 1 (trước/giữa) hoặc NGUYÊN phiên bản 2 (sau COMMIT), không bao giờ ghi một phần;
// bảng lương, kỳ lương đã chốt và lịch sử nghiệp vụ không đổi; kho ghi tiếp được.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
delete process.env.HAK_SQLITE_EXPORT_SYNC; delete process.env.HAK_SQLITE_ADOPT_EXTERNAL;
const { createSqliteStorage } = require("../../main/sqlite-storage.js");
const store = require("../../main/sqlite-store.js");
const { regressionDataset } = require("../fixtures/build.js");
const CHILD = path.resolve(__dirname, "../fixtures/sqlite-commit-kill.cjs");

function seedV1(dir) {
  const d = regressionDataset(400);
  d.nhanvien.forEach((r) => { r["Nhãn lưu"] = 1; }); d.hopdong.forEach((r) => { r["Nhãn lưu"] = 1; });
  d.kyluong = [{ ky: "2026-10", trangThai: "closed", kq: { bangluong: d.nhanvien.slice(0, 50).map((r, i) => ({ "Mã NV": r["Mã NV"], "Thực lĩnh": 1000000 + i })) }, "Nhãn lưu": 1 },
    { ky: "2026-11", trangThai: "closed", kq: { bangluong: d.nhanvien.slice(0, 50).map((r, i) => ({ "Mã NV": r["Mã NV"], "Thực lĩnh": 2000000 + i })) }, "Nhãn lưu": 1 }];
  d.auditlog = [{ luc: "2026-11-30T00:00:00Z", nguoi: "admin", thaoTac: "Chốt kỳ", chiTiet: "2026-11" }];
  const s = createSqliteStorage(dir, { exportDelayMs: 60000 });
  assert.equal(s.save(JSON.stringify(d)), true); s.close();
  return d;
}
const tables = (d) => ({ nhanvien: d.nhanvien, hopdong: d.hopdong, kyluong: d.kyluong, auditlog: d.auditlog });
for (const point of ["mid", "before-commit", "after-commit"]) {
  test("U-TC64-" + point + ": SIGKILL " + (point === "mid" ? "giữa giao dịch SQLite" : point === "before-commit" ? "ngay trước COMMIT" : "ngay sau COMMIT") + " → mở lại toàn vẹn, không ghi một phần", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-commit-")); const v1 = seedV1(dir);
    const r = cp.spawnSync(process.execPath, ["--no-warnings", CHILD, dir, point], { encoding: "utf8", timeout: 120000 });
    assert.ok(r.signal === "SIGKILL" || r.status === null || r.status !== 0, "tiến trình con phải bị kill giữa lúc lưu, không tự kết thúc: " + JSON.stringify({ s: r.status, sig: r.signal, out: r.stdout }));
    assert.ok(!/SURVIVED/.test(r.stdout), "kill phải xảy ra trước khi save() hoàn tất");
    const db0 = store.open(path.join(dir, "data.sqlite"), { readonly: true });
    try { assert.equal(db0.prepare("PRAGMA integrity_check").get().integrity_check, "ok", "integrity_check sau kill"); } finally { store.close(db0); }
    const s = createSqliteStorage(dir, { exportDelayMs: 60000 }), ld = s.load();
    assert.equal(ld.ok, true, "mở lại sau kill: " + JSON.stringify(ld).slice(0, 200));
    const d = JSON.parse(ld.text), tag = (arr) => new Set(arr.map((x) => x["Nhãn lưu"]));
    const expect = point === "after-commit" ? 2 : 1;
    for (const t of ["nhanvien", "hopdong", "kyluong"]) assert.deepEqual([...tag(d[t])], [expect], t + " lẫn phiên bản hoặc sai phiên bản (kỳ vọng " + expect + ")");
    if (expect === 1) {
      assert.equal(JSON.stringify(tables(d)), JSON.stringify(tables(v1)), "phiên bản 1 phải còn nguyên từng dòng (bảng lương, kỳ đã chốt, nhật ký)");
      assert.equal(d.kyluong.length, 2, "dòng kỳ 2026-12 của giao dịch dở không được lọt vào");
    } else {
      assert.equal(d.kyluong.length, 3); assert.ok(d.kyluong.some((k) => k.ky === "2026-12"));
      for (const k of v1.kyluong) assert.deepEqual(d.kyluong.find((x) => x.ky === k.ky).kq, k.kq, "kỳ đã chốt " + k.ky + " giữ nguyên bảng lương");
      assert.equal(JSON.stringify(d.auditlog), JSON.stringify(v1.auditlog), "lịch sử nghiệp vụ giữ nguyên");
    }
    d.nhanvien.forEach((x) => { x["Nhãn lưu"] = 9; }); d.hopdong.forEach((x) => { x["Nhãn lưu"] = 9; }); d.kyluong.forEach((x) => { x["Nhãn lưu"] = 9; });
    assert.equal(s.save(JSON.stringify(d)), true, "ghi tiếp được sau sự cố"); s.close();
    const db = store.open(path.join(dir, "data.sqlite"), { readonly: true });
    try { assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); } finally { store.close(db); }
  });
}
