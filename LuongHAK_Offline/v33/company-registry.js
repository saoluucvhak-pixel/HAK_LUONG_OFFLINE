// Quản lý ngữ cảnh đa công ty, sổ đăng ký atomic, cô lập thư mục và Install Admin (V3.3 §02, §05, §06, §08, §12, TC-01..07, LU-D01).
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const passwordKdf = require("./password-kdf");

function normalizeMst(v) {
  const cleaned = String(v == null ? "" : v).trim().replace(/[\s.]/g, "");
  const m = /^(\d{10})(?:-?(\d{3}))?$/.exec(cleaned);
  if (m) return m[1] + (m[2] ? "-" + m[2] : "");
  return cleaned.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", "utf8");
  if (fs.existsSync(filePath)) {
    try { fs.copyFileSync(filePath, filePath + ".bak"); } catch (e) { /* best effort backup */ }
  }
  fs.renameSync(tmp, filePath);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (e) {
    return fallback;
  }
}

function createCompanyRegistry(rootDir) {
  const root = path.resolve(String(rootDir));
  const regFile = path.join(root, "companies.json");
  const adminFile = path.join(root, "install-admin.json");

  function loadRegistry() {
    const raw = readJsonSafe(regFile, null);
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.companies)) {
      return { schemaVersion: 1, activeCompanyId: null, companies: [] };
    }
    return raw;
  }

  function saveRegistry(reg) {
    atomicWriteJson(regFile, {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      activeCompanyId: reg.activeCompanyId || null,
      companies: Array.isArray(reg.companies) ? reg.companies : []
    });
  }

  function ensureProfileDirs(profileDir) {
    for (const sub of ["", "backups", "exports", "docs", "ocr_library", "license"]) {
      fs.mkdirSync(sub ? path.join(profileDir, sub) : profileDir, { recursive: true });
    }
  }

  function listCompanies(opts) {
    const includeTombstoned = !!(opts && opts.includeTombstoned);
    const reg = loadRegistry();
    return reg.companies.filter((c) => includeTombstoned || c.status !== "tombstoned");
  }

  function registerCompany({ name, mst, companyId, databaseId }) {
    const cleanName = String(name || "").trim();
    const normMst = normalizeMst(mst);
    if (!cleanName) return { ok: false, error: "Tên công ty không được để trống" };
    if (!normMst || normMst.length < 10) return { ok: false, error: "Mã số thuế không hợp lệ (tối thiểu 10 ký tự)" };

    const reg = loadRegistry();
    const conflict = reg.companies.find((c) => c.status !== "tombstoned" && normalizeMst(c.mst) === normMst);
    if (conflict) {
      return { ok: false, code: "MST_CONFLICT", error: `Mã số thuế ${normMst} đã tồn tại ở công ty "${conflict.name}" (${conflict.id})` };
    }

    const id = companyId || ("co-" + crypto.randomBytes(6).toString("hex"));
    if (reg.companies.some((c) => c.id === id)) {
      return { ok: false, code: "ID_CONFLICT", error: `Company ID ${id} đã tồn tại` };
    }
    const dbId = databaseId || crypto.randomUUID();
    const profileDir = path.join(root, "companies", id);
    ensureProfileDirs(profileDir);

    const entry = {
      id,
      databaseId: dbId,
      name: cleanName,
      mst: String(mst).trim(),
      normalizedMst: normMst,
      profileDir,
      status: "active",
      createdAt: new Date().toISOString(),
      lastOpenedAt: null
    };
    atomicWriteJson(path.join(profileDir, "company-meta.json"), {
      companyId: id,
      databaseId: dbId,
      normalizedMst: normMst,
      name: cleanName,
      createdAt: entry.createdAt
    });
    reg.companies.push(entry);
    if (!reg.activeCompanyId) reg.activeCompanyId = id;
    saveRegistry(reg);
    return { ok: true, company: entry };
  }

  function resolveActiveContext(requestedId) {
    const reg = loadRegistry();
    const hasLegacySingle = !fs.existsSync(regFile) && (
      fs.existsSync(path.join(root, "data.sqlite")) || fs.existsSync(path.join(root, "data.json"))
    );
    if (hasLegacySingle && !requestedId) {
      return {
        companyId: "default-legacy",
        databaseId: "legacy-root",
        profileDir: root,
        isLegacySingleCompany: true
      };
    }
    const targetId = requestedId || reg.activeCompanyId;
    const found = reg.companies.find((c) => c.id === targetId && c.status !== "tombstoned");
    if (found) {
      ensureProfileDirs(found.profileDir);
      return {
        companyId: found.id,
        databaseId: found.databaseId,
        name: found.name,
        mst: found.mst,
        normalizedMst: found.normalizedMst,
        profileDir: found.profileDir,
        isLegacySingleCompany: false
      };
    }
    return {
      companyId: "default-legacy",
      databaseId: "legacy-root",
      profileDir: root,
      isLegacySingleCompany: true
    };
  }

  function switchCompany(targetId) {
    const reg = loadRegistry();
    const found = reg.companies.find((c) => c.id === targetId && c.status !== "tombstoned");
    if (!found) return { ok: false, error: "Không tìm thấy công ty đang hoạt động với ID: " + targetId };
    found.lastOpenedAt = new Date().toISOString();
    reg.activeCompanyId = found.id;
    saveRegistry(reg);
    return { ok: true, company: found, relaunchArgs: ["--company-id=" + found.id] };
  }

  function tombstoneCompany(companyId, reason) {
    const reg = loadRegistry();
    const found = reg.companies.find((c) => c.id === companyId);
    if (!found) return { ok: false, error: "Không tìm thấy công ty" };
    found.status = "tombstoned";
    found.tombstonedAt = new Date().toISOString();
    found.tombstoneReason = String(reason || "Ngừng sử dụng");
    if (reg.activeCompanyId === companyId) {
      const next = reg.companies.find((c) => c.status !== "tombstoned");
      reg.activeCompanyId = next ? next.id : null;
    }
    saveRegistry(reg);
    return { ok: true, company: found };
  }

  function reattachCompany(companyId) {
    const reg = loadRegistry();
    const found = reg.companies.find((c) => c.id === companyId);
    if (!found) return { ok: false, error: "Không tìm thấy công ty" };
    const conflict = reg.companies.find((c) => c.id !== companyId && c.status !== "tombstoned" && normalizeMst(c.mst) === normalizeMst(found.mst));
    if (conflict) return { ok: false, code: "MST_CONFLICT", error: `Trùng MST với công ty đang hoạt động "${conflict.name}"` };
    found.status = "active";
    found.reattachedAt = new Date().toISOString();
    saveRegistry(reg);
    return { ok: true, company: found };
  }

  // ---- Install Admin độc lập với tài khoản Admin từng công ty (LU-D01) ----
  function hasInstallAdmin() {
    const d = readJsonSafe(adminFile, null);
    return !!(d && d.username && d.hash && d.salt);
  }

  function setupInstallAdmin(username, password) {
    if (hasInstallAdmin()) return { ok: false, error: "Install Admin đã được thiết lập" };
    const u = String(username || "").trim();
    const pw = String(password || "");
    if (u.length < 3 || pw.length < 8) return { ok: false, error: "Tên tối thiểu 3 ký tự, mật khẩu tối thiểu 8 ký tự" };
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = passwordKdf.hashPassword(pw, salt);
    atomicWriteJson(adminFile, { v: 1, username: u, salt, hash, createdAt: new Date().toISOString() });
    return { ok: true, username: u };
  }

  function verifyInstallAdmin(username, password) {
    const d = readJsonSafe(adminFile, null);
    if (!d || !d.hash) return { ok: false, error: "Chưa thiết lập Install Admin" };
    if (String(username || "").trim().toLowerCase() !== String(d.username).trim().toLowerCase()) {
      return { ok: false, error: "Sai tài khoản hoặc mật khẩu Install Admin" };
    }
    const ok = passwordKdf.verifyPassword(String(password || ""), d);
    return ok ? { ok: true, username: d.username } : { ok: false, error: "Sai tài khoản hoặc mật khẩu Install Admin" };
  }

  return {
    normalizeMst,
    listCompanies,
    registerCompany,
    resolveActiveContext,
    switchCompany,
    tombstoneCompany,
    reattachCompany,
    hasInstallAdmin,
    setupInstallAdmin,
    verifyInstallAdmin
  };
}

module.exports = { normalizeMst, createCompanyRegistry };
