// Đọc CHỈ-ĐỌC chế độ truy cập (setup / local = direct / legacy / account / invalid) của một thư mục hồ sơ, không mở kho để ghi và không migrate.
// Kho chính là data.sqlite (bảng `records` cho từng dòng nghiệp vụ, `top_value` cho khóa cấp ngoài); data.json chỉ là bản xuất dẫn xuất → chỉ dùng khi chưa có data.sqlite.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

function tableExists(db, name) {
  return !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);
}

/** Dựng phần tài liệu mà core/access-mode cần (`accessSettings`, `nguoidung`, `baomat`) từ data.sqlite. Trả null nếu không có kho đọc được. */
function docFromSqlite(dbPath) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const doc = {};
    if (tableExists(db, "top_value")) {
      const row = db.prepare("SELECT kind, json FROM top_value WHERE key = ?").get("accessSettings");
      if (row) doc.accessSettings = row.kind === "array" ? [] : (row.json == null ? null : JSON.parse(row.json));
      const bm = db.prepare("SELECT kind, json FROM top_value WHERE key = ?").get("baomat");
      if (bm && bm.kind !== "array" && bm.json != null) { try { const v = JSON.parse(bm.json); if (Array.isArray(v)) doc.baomat = v; } catch (e) { /* bỏ qua */ } }
    }
    if (tableExists(db, "records")) {
      doc.nguoidung = db.prepare("SELECT json FROM records WHERE tbl = 'nguoidung' ORDER BY pos").all().map((r) => JSON.parse(r.json));
      if (doc.baomat === undefined) {
        const rows = db.prepare("SELECT json FROM records WHERE tbl = 'baomat' ORDER BY pos").all();
        if (rows.length) doc.baomat = rows.map((r) => JSON.parse(r.json));
      }
    }
    return doc;
  } finally { db.close(); }
}

/** `accessMode` = core/access-mode (hàm `mode(doc)`). Trả "setup" khi chưa có dữ liệu hoặc không đọc được. */
function peekAccessModeForDir(profileDir, accessMode) {
  try {
    const dbPath = path.join(profileDir, "data.sqlite");
    if (fs.existsSync(dbPath) && fs.statSync(dbPath).size > 0) return accessMode.mode(docFromSqlite(dbPath));
    const jsonPath = path.join(profileDir, "data.json");
    if (fs.existsSync(jsonPath)) return accessMode.mode(JSON.parse(fs.readFileSync(jsonPath, "utf8")));
  } catch (e) { /* chưa có dữ liệu hoặc chưa thiết lập */ }
  return "setup";
}

module.exports = { peekAccessModeForDir, docFromSqlite };
