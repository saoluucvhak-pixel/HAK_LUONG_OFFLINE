"use strict";
// Tiến trình con cho tests/e2e/tc68-full-restore-kill.cjs (TC-68). Chạy ĐÚNG main/restore.js trên dữ liệu giả.
// Tự SIGKILL tại điểm `killAt` để mô phỏng mất điện/treo giữa luồng khôi phục:
//   journal:N  — ngay sau lần ghi thứ N của nhật ký restore-journal.json (rename đã xong)
//   asset:N    — ngay sau khi tạo (wx) tệp tài sản thứ N (chứng từ / mẫu OCR), trước khi ghi nội dung
//   swap       — sau khi nhật ký ASSETS_DONE đã ghi, và dữ liệu sống ĐÃ được thay (giả lập giao diện)
//   postcheck  — như swap nhưng sau postcheck, trước finish
//   none       — chạy hết, không kill (đối chứng; vẫn thay dữ liệu sống như app)
const fs = require("node:fs"), path = require("node:path");
const [userData, pkgFile, killAt, docsDir, libDir, liveFile, stagePlanFile] = process.argv.slice(2);
// HAK_APP_ROOT: thư mục ứng dụng cần kiểm (mặc định mã nguồn; với EXE đóng gói là <cài đặt>/resources/app.asar)
const APP = process.env.HAK_APP_ROOT || path.resolve(__dirname, "../..");
const { createVault } = require(path.join(APP, "main/documents"));
const { createStore } = require(path.join(APP, "main/ocr-library.js"));
const { createRestorer } = require(path.join(APP, "main/restore"));
const { createSqliteStorage } = require(path.join(APP, "main/sqlite-storage.js"));
// Dữ liệu sống nằm trong SQLite THẬT (data.sqlite ở userData); không đóng kho trước khi bị kill để thử độ bền WAL/giao dịch
const live = createSqliteStorage(userData, { exportDelayMs: 600000 });
const kill = () => { process.kill(process.pid, "SIGKILL"); };
let jn = 0, assets = 0;
const journalName = "restore-journal.json";
const origRename = fs.renameSync;
fs.renameSync = function (from, to) {
  const r = origRename.apply(this, arguments);
  if (String(to).endsWith(journalName)) { jn++; if (killAt === "journal:" + jn) kill(); }
  return r;
};
const origOpen = fs.openSync;
fs.openSync = function (p, flags) {
  const fd = origOpen.apply(this, arguments);
  if (flags === "wx" && (String(p).startsWith(docsDir) || String(p).startsWith(libDir))) { assets++; if (killAt === "asset:" + assets) kill(); }
  return fd;
};
const v = createVault(docsDir, { now: () => new Date(2026, 9, 13, 9, 0, 0) });
const lib = createStore(libDir, { spoolDir: path.join(path.dirname(docsDir), "spool") });
const rs = createRestorer({ userData, getVault: () => v, getOcrLib: () => lib, readData: () => { const r = live.load(); return { ok: r.ok !== false, text: r.text }; }, maxSchema: 5 });
const st = rs.stage(pkgFile); if (!st.ok) { console.log("STAGE_FAIL " + st.error); process.exit(3); }
const c = rs.commitAssets(st.rid); if (!c.ok) { console.log("COMMIT_FAIL " + c.error); process.exit(3); }
if (killAt === "swap" || killAt === "postcheck" || killAt === "none") {
  // Giao diện thay dữ liệu sống bằng dữ liệu đã kiểm (đúng thứ tự của app: ASSETS_DONE → thay dữ liệu → postcheck)
  if (live.save(st.text) !== true) { console.log("LIVE_SAVE_FAIL"); process.exit(3); }
  if (killAt === "swap") kill();
}
const pc = rs.postcheck(st.rid); if (!pc.ok) { console.log("POSTCHECK_FAIL " + JSON.stringify(pc.checks || pc)); process.exit(3); }
if (killAt === "postcheck") kill();
const fin = rs.finish(st.rid); if (!fin.ok) { console.log("FINISH_FAIL " + fin.error); process.exit(3); }
try { live.close(); } catch (e) { /* đã đóng */ }
console.log("DONE " + st.rid);
