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

/** Hồ sơ nội bộ CÓ QUẢN LÝ: không phải kho ngoài, không phải hồ sơ đơn công ty cũ (legacy / default-legacy) và có databaseId. */
function isManagedInternal(company) {
  if (!company || company.externalData || company.isLegacySingleCompany || company.isLegacyRoot) return false;
  const id = company.id || company.companyId;
  return !!id && id !== "default-legacy" && !!company.databaseId;
}

const MISMATCH_MSG = "Cơ sở dữ liệu không khớp định danh công ty.";

function assertDbBinding(company, db) {
  if (isManagedInternal(company)) {
    // Hồ sơ nội bộ: kho mới (chưa có bảng meta, trước migrate) cho qua; đã có dòng binding thì PHẢI khớp; chưa có dòng thì tự đóng dấu.
    let hasMeta;
    try { hasMeta = !!db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get(); }
    catch (e) { throw new Error(MISMATCH_MSG); }
    if (!hasMeta) return;
    const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(bindingKey);
    if (row) {
      let binding; try { binding = JSON.parse(row.value); } catch (e) { throw new Error(MISMATCH_MSG); }
      if (!matches(company, binding)) throw new Error(MISMATCH_MSG);
      return;
    }
    try { db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)").run(bindingKey, JSON.stringify(bindingOf(company))); }
    catch (e) { /* kho mở chỉ-đọc hoặc bị khóa: không đóng dấu được thì bỏ qua, lần mở ghi sau sẽ đóng dấu */ }
    return;
  }
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get(bindingKey);
  if (!row || !matches(company, JSON.parse(row.value))) throw new Error(MISMATCH_MSG);
}

/** So bốn trường định danh (product, companyId, databaseId, normalizedMst); company-meta.json không có trường phiên bản `v`. */
function sameIdentity(company, data) {
  const b = bindingOf(company);
  return ["product", "companyId", "databaseId", "normalizedMst"].every((k) => data[k] === b[k]);
}

/** company-meta.json / hak-company-data.json của hồ sơ nội bộ: nếu có thì phải đọc được và khớp công ty. Trả null nếu ổn, hoặc kết quả unavailable(). */
function internalMetaFilesProblem(company, dir) {
  for (const name of ["company-meta.json", marker]) {
    const file = path.join(dir, name);
    let st;
    try { st = fs.lstatSync(file); } catch (e) { continue; } // không có thì bỏ qua (hồ sơ cũ / mới tạo)
    let data;
    try {
      if (!st.isFile() || st.size > 65536) throw new Error("Invalid");
      data = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!data || typeof data !== "object") throw new Error("Invalid");
    } catch (e) {
      return unavailable("BINDING_UNKNOWN", "Không xác minh được định danh hồ sơ công ty (" + name + " bị hỏng).");
    }
    if (!sameIdentity(company, data)) return unavailable("BINDING_MISMATCH", "Hồ sơ dữ liệu này không thuộc công ty đã chọn (" + name + " không khớp).");
  }
  return null;
}

function hasSqliteHeader(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const buf = Buffer.alloc(16);
    return fs.readSync(fd, buf, 0, 16, 0) === 16 && buf.toString("latin1") === "SQLite format 3\0";
  } catch (e) { return false; } finally { try { if (fd !== undefined) fs.closeSync(fd); } catch (e) { /* đã đóng */ } }
}

/**
 * Hồ sơ NỘI BỘ (không externalData): nếu data.sqlite có dòng `company_binding` thì PHẢI khớp công ty đang mở (chặn chép nhầm kho của công ty khác vào thư mục hồ sơ).
 * Chưa có dòng binding (dữ liệu cũ / công ty mới tạo trong app, chưa từng ghi binding) thì chấp nhận — không chặn migrate và không đổi tệp dữ liệu.
 * Lỗi mở/đọc khác (kho hỏng, không có node:sqlite) không thuộc kiểm tra này: để các bước mở kho và phục hồi xử lý như trước. Chỉ trả "mismatch" khi chắc chắn.
 */
function internalBindingMismatch(company, file) {
  let opened;
  try {
    if (!fs.lstatSync(file).isFile() || !hasSqliteHeader(file)) return false;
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
      if (isManagedInternal(company)) {
        const problem = internalMetaFilesProblem(company, dir);
        if (problem) return problem;
      }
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
  internalBindingMismatch, isManagedInternal, rootOf, inspect, assertDbBinding, marker, provision, guardedFileSystem };
