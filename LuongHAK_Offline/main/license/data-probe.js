"use strict";
// Đọc CHỈ-ĐỌC hồ sơ công ty trong dữ liệu của app (SQLite data.sqlite hoặc data.json) để đối chiếu mã số thuế với giấy phép,
// kể cả khi kho dữ liệu chưa được mở (lúc kích hoạt trong Setup / trước khi app khởi động). Không ghi, không tạo file, không ném lỗi.
const fs = require("node:fs");
const path = require("node:path");

function fromSqlite(file) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const row = db.prepare("SELECT json FROM records WHERE tbl = 'congty' ORDER BY rowid LIMIT 1").get();
    return row ? JSON.parse(row.json) : null;
  } finally { db.close(); }
}
/** → { found:boolean, company:object|null }. found=false: chưa có dữ liệu để đối chiếu. */
function readCompany(dir) {
  try {
    const sqlite = path.join(dir, "data.sqlite");
    if (fs.existsSync(sqlite)) { const c = fromSqlite(sqlite); if (c) return { found: true, company: c }; }
  } catch (e) { /* thử data.json */ }
  try {
    const json = path.join(dir, "data.json");
    if (fs.existsSync(json)) { const d = JSON.parse(fs.readFileSync(json, "utf8")); const c = Array.isArray(d.congty) ? d.congty[0] : null; if (c) return { found: true, company: c }; }
  } catch (e) { /* coi như chưa có */ }
  return { found: false, company: null };
}
module.exports = { readCompany };
