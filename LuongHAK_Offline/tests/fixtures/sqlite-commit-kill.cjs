"use strict";
// Tiến trình con cho TC-64: lưu phiên bản 2 rồi tự kill -9 (SIGKILL) ĐÚNG điểm chỉ định của giao dịch SQLite:
//   before-commit : sau khi đã ghi dở các dòng trong giao dịch, NGAY TRƯỚC lệnh COMMIT
//   mid           : giữa giao dịch, sau lần ghi dòng thứ 3 (chưa tới COMMIT)
//   after-commit  : NGAY SAU khi COMMIT trả về, trước mọi bước còn lại của save()
// Dữ liệu GIẢ. Chạy bởi tests/unit/sqlite-commit-points.test.js.
const { DatabaseSync } = require("node:sqlite");
const { createSqliteStorage } = require("../../main/sqlite-storage.js");
const dir = process.argv[2], point = process.argv[3];
const s = createSqliteStorage(dir, { exportDelayMs: 60000 });
const ld = s.load(); const d = JSON.parse(ld.text);
const V2 = 2;
d.nhanvien.forEach((r) => { r["Nhãn lưu"] = V2; }); d.hopdong.forEach((r) => { r["Nhãn lưu"] = V2; });
d.kyluong.forEach((k) => { k["Nhãn lưu"] = V2; });
d.kyluong.push({ ky: "2026-12", trangThai: "closed", kq: { bangluong: [{ "Mã NV": "NEW", "Thực lĩnh": 1 }] }, "Nhãn lưu": V2 });
const kill = () => { process.kill(process.pid, "SIGKILL"); };
const StatementSync = new DatabaseSync(":memory:").prepare("select 1").constructor;
let inTx = false, runs = 0;
const origExec = DatabaseSync.prototype.exec;
DatabaseSync.prototype.exec = function (sql) {
  const q = String(sql).trim().toUpperCase();
  if (q.startsWith("BEGIN")) { inTx = true; runs = 0; }
  if (q === "COMMIT" && point === "before-commit") kill();
  const r = origExec.call(this, sql);
  if (q === "COMMIT") { inTx = false; if (point === "after-commit") kill(); }
  return r;
};
const origRun = StatementSync.prototype.run;
StatementSync.prototype.run = function (...a) { const r = origRun.apply(this, a); if (inTx && ++runs === 3 && point === "mid") kill(); return r; };
console.log("SAVING"); s.save(JSON.stringify(d)); console.log("SURVIVED");
