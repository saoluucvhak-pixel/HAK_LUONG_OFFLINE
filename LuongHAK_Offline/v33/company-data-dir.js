"use strict";

const fs = require("node:fs");
const path = require("node:path");

const marker = "hak-company-data.json";
const bindingKey = "company_binding";

function rootOf(company) {
  return company.externalData ? company.dataDir : company.profileDir;
}

function bindingOf(company) {
  return { v: 1, product: company.product, companyId: company.id || company.companyId,
    databaseId: company.databaseId, normalizedMst: company.normalizedMst };
}

function unavailable(code, error) {
  return { ok: false, code, error };
}

function matches(company, binding) {
  return !!binding && Object.entries(bindingOf(company)).every(([key, expected]) => binding[key] === expected);
}

function assertDbBinding(company, db) {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(bindingKey);
  if (!row || !matches(company, JSON.parse(row.value))) throw new Error("Cơ sở dữ liệu không khớp định danh công ty.");
}

/**
 * Hồ sơ NỘI BỘ (không externalData): nếu data.sqlite có dòng `company_binding` thì PHẢI khớp công ty đang mở (chặn chép nhầm kho của công ty khác vào thư mục hồ sơ).
 * Chưa có dòng binding (dữ liệu cũ / công ty mới tạo trong app, chưa từng ghi binding) thì chấp nhận — không chặn migrate và không đổi tệp dữ liệu.
 * Lỗi mở/đọc khác (kho hỏng, không có node:sqlite) không thuộc kiểm tra này: để các bước mở kho và phục hồi xử lý như trước. Chỉ trả "mismatch" khi chắc chắn.
 */
function internalBindingMismatch(company, file) {
  let opened;
  try {
    if (!fs.lstatSync(file).isFile()) return false;
    const { DatabaseSync } = require("node:sqlite");
    opened = new DatabaseSync(file, { readOnly: true });
    const row = opened.prepare("SELECT value FROM meta WHERE key = ?").get(bindingKey);
    if (!row) return false;
    let binding; try { binding = JSON.parse(row.value); } catch (e) { return true; }
    return !matches(company, binding);
  } catch (e) { return false; } finally { try { if (opened) opened.close(); } catch (e) { /* đã đóng */ } }
}

function inspect(company, verifyDatabase = false) {
  const dir = rootOf(company);
  try {
    const st = fs.statSync(dir, { bigint: true });
    if (!st.isDirectory()) throw new Error("Not a directory");
    if (!company.externalData) {
      if (verifyDatabase && internalBindingMismatch(company, path.join(dir, "data.sqlite"))) {
        return unavailable("DATABASE_ID_MISMATCH", "Cơ sở dữ liệu trong hồ sơ không thuộc công ty đã chọn. Hãy kiểm tra lại hồ sơ hoặc khôi phục từ bản sao lưu.");
      }
      return { ok: true, dir, dev: st.dev, ino: st.ino };
    }
    let binding;
    try {
      const file = path.join(dir, marker);
      const ms = fs.lstatSync(file);
      if (!ms.isFile() || ms.size > 4096) throw new Error("Invalid marker");
      binding = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (err) {
      return unavailable("BINDING_UNKNOWN", "Không xác minh được định danh thư mục dữ liệu. Hãy gắn lại đúng ổ của công ty.");
    }
    if (!matches(company, binding)) {
      return unavailable("BINDING_MISMATCH", "Thư mục hoặc ổ đĩa này không thuộc hồ sơ công ty đã chọn.");
    }
    const file = path.join(dir, "data.sqlite");
    const db = fs.lstatSync(file, { bigint: true });
    if (!db.isFile() || !db.size) return unavailable("DATABASE_MISSING", "Thiếu cơ sở dữ liệu của công ty. Hãy kiểm tra ổ hoặc khôi phục từ bản sao lưu.");
    if (verifyDatabase) {
      try {
        const { DatabaseSync } = require("node:sqlite");
        const opened = new DatabaseSync(file, { readOnly: true });
        try { assertDbBinding(company, opened); }
        finally { opened.close(); }
      } catch (err) {
        return unavailable("DATABASE_ID_MISMATCH", "Không xác minh được định danh trong SQLite. Hãy kiểm tra lại ổ dữ liệu của công ty.");
      }
    }
    return { ok: true, dir, dev: st.dev, ino: st.ino, dbDev: db.dev, dbIno: db.ino };
  } catch (err) {
    return unavailable("DATA_DIR_MISSING", "Không truy cập được thư mục dữ liệu của công ty. Hãy gắn lại đúng ổ và mở lại hồ sơ.");
  }
}

function ensureEmpty(dir) {
  if (fs.readdirSync(dir).length) {
    const error = new Error("Chọn thư mục dữ liệu trống dành riêng cho công ty mới.");
    error.code = "DATA_DIR_CONFLICT";
    throw error;
  }
}

function provision(company) {
  const dir = rootOf(company);
  ensureEmpty(dir);
  const tmp = fs.mkdtempSync(path.join(dir, ".hak-company-"));
  const sqlite = require("../main/sqlite-store");
  const staged = path.join(tmp, "data.sqlite");
  try {
    const db = sqlite.open(staged, { synchronous: "FULL" });
    try {
      sqlite.migrate(db);
      sqlite.tx(db, () => {
        const put = db.prepare("INSERT INTO meta (key, value) VALUES (?, ?)");
        put.run("primary", "1");
        put.run(bindingKey, JSON.stringify(bindingOf(company)));
      });
      if (sqlite.pragma(db, "quick_check") !== "ok") throw new Error("SQLite không đạt quick_check");
    } finally { sqlite.close(db); }

    const file = path.join(dir, "data.sqlite");
    const identity = path.join(dir, marker);
    const created = [];
    try {
      writeNew(file, fs.readFileSync(staged), created);
      writeNew(identity, JSON.stringify(bindingOf(company)) + "\n", created);
    } catch (err) {
      for (const { file: written, dev, ino } of created.reverse()) {
        try {
          const current = fs.lstatSync(written, { bigint: true });
          if (current.dev === dev && current.ino === ino) fs.unlinkSync(written);
        } catch (cleanupError) { /* Không xóa tệp nếu không còn xác minh được nó. */ }
      }
      throw err;
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function writeNew(file, contents, created) {
  const fd = fs.openSync(file, "wx", 0o600);
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    created.push({ file, dev: stat.dev, ino: stat.ino });
    fs.writeFileSync(fd, contents);
    fs.fsyncSync(fd);
  }
  finally { fs.closeSync(fd); }
}

function guardedFileSystem(assertAvailable) {
  const guarded = Object.create(fs);
  // Kho JSON dùng các lệnh theo tên đường dẫn dưới đây cho cả bản xuất và bản sao lưu.
  // File descriptor đã mở giữ nguyên liên kết với tệp trên ổ nguồn đến khi đóng.
  for (const method of ["mkdirSync", "openSync", "readFileSync", "readdirSync", "renameSync", "statSync", "unlinkSync"]) {
    guarded[method] = (...args) => {
      assertAvailable();
      return fs[method](...args);
    };
  }
  return guarded;
}

module.exports = {
  internalBindingMismatch, rootOf, inspect, assertDbBinding, marker, provision, guardedFileSystem };
