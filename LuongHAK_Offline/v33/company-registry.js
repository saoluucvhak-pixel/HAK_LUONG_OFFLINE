// Quản lý ngữ cảnh đa công ty, sổ đăng ký atomic + LKG + Journal, khóa liên tiến trình, cô lập thư mục và Install Admin (V3.3 §02, §05, §06, §08, §12, TC-01..07, LU-D01).
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const passwordKdf = require("./password-kdf");
const companyData = require("./company-data-dir");

const PRODUCT_ID = "com.hakgroup.luongoffline";
const LOCK_STALE_MS = 30000;
const ADMIN_MAX_FAILS = 5;
const ADMIN_LOCK_MS = 30000;

function canonicalPath(p) {
  const abs = path.resolve(String(p));
  try { return fs.realpathSync(abs); } catch (e) { return abs; }
}

function contains(parent, child) {
  const rel = path.relative(parent, child);
  return !rel || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

function normalizeMst(v) {
  const raw = String(v == null ? "" : v).trim();
  if (!/^[0-9.\-\s]+$/.test(raw)) return "";
  const digits = raw.replace(/[\s.-]/g, "");
  if (/^\d{10}$/.test(digits)) return digits;
  if (/^\d{13}$/.test(digits)) return digits.slice(0, 10) + "-" + digits.slice(10);
  return "";
}

function isValidMst(v) {
  return /^\d{10}(?:-\d{3})?$/.test(normalizeMst(v));
}

function atomicWriteJson(filePath, data, durable = false) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", flush: durable });
    if (!durable && fs.existsSync(filePath)) {
      try { fs.copyFileSync(filePath, filePath + ".bak"); } catch (e) { /* best effort backup */ }
    }
    fs.renameSync(tmp, filePath);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (cleanupError) { /* giữ lỗi ghi ban đầu */ }
    throw e;
  }
}

function readJsonStrict(filePath) {
  if (!fs.existsSync(filePath)) return { exists: false, ok: false, data: null };
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return { exists: true, ok: true, data: raw };
  } catch (e) {
    return { exists: true, ok: false, data: null, error: e.message || String(e) };
  }
}

function readJsonSafe(filePath, fallback) {
  const r = readJsonStrict(filePath);
  return r.ok ? r.data : fallback;
}

function createCompanyRegistry(rootDir) {
  const root = canonicalPath(rootDir);
  const regFile = path.join(root, "companies.json");
  const lkgFile = path.join(root, "companies.json.lkg");
  const journalFile = path.join(root, "companies.journal.jsonl");
  const lockFile = path.join(root, "companies.lock");
  const adminFile = path.join(root, "install-admin.json");
  const adminLockoutFile = path.join(root, "install-admin-lockout.json");
  const adminAuditFile = path.join(root, "install-admin-audit.jsonl");

  function withLock(fn) {
    fs.mkdirSync(root, { recursive: true });
    let acquired = false;
    const deadline = Date.now() + 5000;
    while (!acquired) {
      try {
        const fd = fs.openSync(lockFile, "wx");
        fs.writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }), "utf8");
        fs.closeSync(fd);
        acquired = true;
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
        try {
          const st = fs.statSync(lockFile);
          if (Date.now() - st.mtimeMs > LOCK_STALE_MS) {
            fs.unlinkSync(lockFile);
            continue;
          }
        } catch (e2) { /* lock may have been released */ }
        if (Date.now() > deadline) {
          const err = new Error("Registry đang bị khóa bởi tiến trình khác");
          err.code = "REGISTRY_LOCKED";
          throw err;
        }
        const waitUntil = Date.now() + 15;
        while (Date.now() < waitUntil) { /* brief spin */ }
      }
    }
    try {
      return fn();
    } finally {
      try { fs.unlinkSync(lockFile); } catch (e) { /* already removed */ }
    }
  }

  function appendJournal(op, detail) {
    try {
      fs.mkdirSync(root, { recursive: true });
      fs.appendFileSync(journalFile, JSON.stringify({ ts: new Date().toISOString(), pid: process.pid, op, detail }) + "\n", "utf8");
    } catch (e) { /* best effort journal */ }
  }

  function appendAdminAudit(action, detail) {
    try {
      fs.mkdirSync(root, { recursive: true });
      fs.appendFileSync(adminAuditFile, JSON.stringify({ ts: new Date().toISOString(), pid: process.pid, action, detail: detail || {} }) + "\n", "utf8");
    } catch (e) { /* best effort audit */ }
  }

  function readAdminAudit(limit) {
    if (!fs.existsSync(adminAuditFile)) return [];
    try {
      const lines = fs.readFileSync(adminAuditFile, "utf8").trim().split(/\r?\n/).filter(Boolean);
      const parsed = lines.map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
      return limit ? parsed.slice(-limit) : parsed;
    } catch (e) { return []; }
  }

  function isValidRegistryShape(raw) {
    return !!(raw && typeof raw === "object" && !Array.isArray(raw) && Array.isArray(raw.companies));
  }

  function loadRegistry() {
    const main = readJsonStrict(regFile);
    if (!main.exists && !fs.existsSync(lkgFile)) {
      return { schemaVersion: 1, activeCompanyId: null, companies: [] };
    }
    if (main.ok && isValidRegistryShape(main.data)) {
      return main.data;
    }
    // Primary missing or corrupt -> attempt Last Known Good (LKG) recovery
    const lkg = readJsonStrict(lkgFile);
    if (lkg.ok && isValidRegistryShape(lkg.data)) {
      atomicWriteJson(regFile, lkg.data);
      appendJournal("RECOVER_LKG", { reason: main.error || "primary missing/invalid" });
      return lkg.data;
    }
    const err = new Error("Sổ đăng ký công ty (companies.json) bị hỏng và không có bản dự phòng LKG hợp lệ");
    err.code = "REGISTRY_CORRUPT";
    throw err;
  }

  function saveRegistry(reg, op, detail) {
    const payload = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      activeCompanyId: reg.activeCompanyId || null,
      companies: Array.isArray(reg.companies) ? reg.companies : []
    };
    atomicWriteJson(regFile, payload);
    atomicWriteJson(lkgFile, payload);
    if (op) appendJournal(op, detail || {});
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

  function getActiveCompanyId() {
    const reg = loadRegistry();
    return reg.activeCompanyId || null;
  }

  function registerCompany({ name, mst, companyId, databaseId, profileDir: customProfileDir, dataDir, backupDir, accessMode, legacyInfo }) {
    const cleanName = String(name || "").trim();
    const normMst = normalizeMst(mst);
    if (!cleanName) return { ok: false, error: "Tên công ty không được để trống" };
    if (!isValidMst(normMst)) return { ok: false, code: "INVALID_MST", error: "Mã số thuế không hợp lệ (cần 10 số hoặc 10-3 số, giữ số 0 đầu)" };

    return withLock(() => {
      const hasLegacySingle = !fs.existsSync(regFile) && !fs.existsSync(lkgFile) && (
        fs.existsSync(path.join(root, "data.sqlite")) || fs.existsSync(path.join(root, "data.json"))
      );
      const reg = loadRegistry();
      if (hasLegacySingle && !reg.companies.some((c) => c.id === "default-legacy")) {
        const legName = String((legacyInfo && legacyInfo.name) || "").trim() || "Công ty mặc định";
        const legMst = String((legacyInfo && legacyInfo.mst) || "").trim();
        const legNormMst = legMst ? normalizeMst(legMst) : "";
        reg.companies.push({
          id: "default-legacy",
          databaseId: "legacy-root",
          name: legName,
          mst: legMst,
          normalizedMst: legNormMst,
          profileDir: root,
          status: "active",
          isLegacyRoot: true,
          createdAt: new Date().toISOString(),
          lastOpenedAt: new Date().toISOString()
        });
        if (!reg.activeCompanyId) reg.activeCompanyId = "default-legacy";
      }

      // Kiểm tra trùng MST trên TẤT CẢ công ty, kể cả công ty đã gỡ (tombstoned)
      const conflict = reg.companies.find((c) => normalizeMst(c.mst) === normMst && normMst !== "");
      if (conflict) {
        return {
          ok: false,
          code: "MST_CONFLICT",
          status: conflict.status,
          error: conflict.status === "tombstoned"
            ? `Mã số thuế ${normMst} đã tồn tại ở công ty đã ngừng sử dụng "${conflict.name}" (${conflict.id}) — hãy dùng chức năng Đăng ký lại`
            : `Mã số thuế ${normMst} đã tồn tại ở công ty "${conflict.name}" (${conflict.id})`
        };
      }

      const id = companyId || ("co-" + crypto.randomBytes(6).toString("hex"));
      if (reg.companies.some((c) => c.id === id)) {
        return { ok: false, code: "ID_CONFLICT", error: `Company ID ${id} đã tồn tại` };
      }
      const dbId = databaseId || crypto.randomUUID();
      const targetProfileDir = customProfileDir ? canonicalPath(customProfileDir) : path.join(root, "companies", id);
      const canonDataDir = dataDir ? canonicalPath(dataDir) : "";
      const canonBackupDir = backupDir ? canonicalPath(backupDir) : "";
      const overlaps = (a, b) => a && b && (contains(a, b) || contains(b, a));
      const dataConflict = canonDataDir && (
        contains(canonDataDir, root) || contains(canonDataDir, targetProfileDir) || overlaps(canonBackupDir, canonDataDir)
        || reg.companies.some((co) => overlaps(co.isLegacyRoot ? "" : co.profileDir, canonDataDir) || overlaps(co.dataDir, canonDataDir) || overlaps(co.backupDir, canonDataDir))
      );
      if (dataConflict || (customProfileDir && (reg.companies.some((co) => canonicalPath(co.profileDir) === targetProfileDir || (co.dataDir && contains(co.dataDir, targetProfileDir)))
        || fs.existsSync(path.join(targetProfileDir, companyData.marker))))) {
        return { ok: false, code: "DATA_DIR_CONFLICT", error: "Thư mục đã thuộc hồ sơ khác hoặc trùng với thư mục chương trình hoặc sao lưu." };
      }
      for (const dirToCheck of [canonDataDir, canonBackupDir]) {
        if (!dirToCheck) continue;
        fs.mkdirSync(dirToCheck, { recursive: true });
        const probe = path.join(dirToCheck, ".hak-probe-" + process.pid + "-" + Date.now());
        fs.writeFileSync(probe, "1", "utf8");
        fs.unlinkSync(probe);
      }

      const entry = {
        id,
        product: PRODUCT_ID,
        databaseId: dbId,
        name: cleanName,
        mst: String(mst).trim(),
        normalizedMst: normMst,
        profileDir: canonicalPath(targetProfileDir),
        dataDir: canonDataDir,
        ...(canonDataDir ? { externalData: true } : {}),
        backupDir: canonBackupDir,
        accessMode: accessMode || "account",
        status: "active",
        createdAt: new Date().toISOString(),
        lastOpenedAt: null
      };
      if (entry.externalData) {
        try { companyData.provision(entry); }
        catch (err) {
          if (err.code === "DATA_DIR_CONFLICT") return { ok: false, code: err.code, error: err.message };
          throw err;
        }
      }
      ensureProfileDirs(targetProfileDir);
      atomicWriteJson(path.join(entry.profileDir, "company-meta.json"), {
        product: PRODUCT_ID,
        companyId: id,
        databaseId: dbId,
        normalizedMst: normMst,
        name: cleanName,
        createdAt: entry.createdAt
      });
      reg.companies.push(entry);
      if (!reg.activeCompanyId) reg.activeCompanyId = id;
      saveRegistry(reg, "REGISTER_COMPANY", { id, mst: normMst, name: cleanName, databaseId: dbId });
      return { ok: true, company: entry };
    });
  }

  function companyContext(entry) {
    const state = companyData.inspect(entry);
    if (!state.ok) return { ...state, invalidContext: true, isLegacySingleCompany: false };
    return {
      ok: true,
      companyId: entry.id,
      databaseId: entry.databaseId,
      product: entry.product,
      name: entry.name,
      mst: entry.mst,
      normalizedMst: entry.normalizedMst,
      profileDir: canonicalPath(entry.profileDir),
      dataDir: state.dir,
      externalData: !!entry.externalData,
      backupDir: entry.backupDir || "",
      accessMode: entry.accessMode || "",
      isLegacySingleCompany: !!entry.isLegacyRoot
    };
  }

  function resolveActiveContext(requestedId) {
    let reg;
    try {
      reg = loadRegistry();
    } catch (e) {
      return {
        ok: false,
        corrupt: true,
        error: e.message,
        companyId: null,
        databaseId: null,
        profileDir: null,
        isLegacySingleCompany: false
      };
    }

    const regExists = fs.existsSync(regFile) || fs.existsSync(lkgFile);
    if (!regExists && !requestedId) {
      return {
        ok: true,
        companyId: "default-legacy",
        databaseId: "legacy-root",
        profileDir: root,
        isLegacySingleCompany: true
      };
    }

    if (requestedId) {
      const explicit = reg.companies.find((c) => c.id === requestedId && c.status !== "tombstoned");
      if (!explicit) {
        return {
          ok: false,
          invalidContext: true,
          error: "Không tìm thấy công ty đang hoạt động với ID: " + requestedId,
          companyId: null,
          databaseId: null,
          profileDir: null,
          isLegacySingleCompany: false
        };
      }
      return companyContext(explicit);
    }

    const targetId = reg.activeCompanyId;
    const found = targetId ? reg.companies.find((c) => c.id === targetId && c.status !== "tombstoned") : null;
    if (found) return companyContext(found);

    if (regExists && reg.companies.length > 0) {
      return {
        ok: false,
        invalidContext: true,
        error: "Không có công ty đang hoạt động hợp lệ trong sổ đăng ký",
        companyId: null,
        databaseId: null,
        profileDir: null,
        isLegacySingleCompany: false
      };
    }

    return {
      ok: true,
      companyId: "default-legacy",
      databaseId: "legacy-root",
      profileDir: root,
      isLegacySingleCompany: true
    };
  }

  function switchCompany(targetId) {
    return withLock(() => {
      const reg = loadRegistry();
      const found = reg.companies.find((c) => c.id === targetId && c.status !== "tombstoned");
      if (!found) return { ok: false, error: "Không tìm thấy công ty đang hoạt động với ID: " + targetId };
      const status = companyData.inspect(found, true);
      if (!status.ok) return status;
      found.lastOpenedAt = new Date().toISOString();
      reg.activeCompanyId = found.id;
      saveRegistry(reg, "SWITCH_COMPANY", { id: found.id, mst: found.normalizedMst });
      return { ok: true, company: found, relaunchArgs: ["--company-id=" + found.id] };
    });
  }

  function updateCompanyInfo(companyId, patch) {
    return withLock(() => {
      const reg = loadRegistry();
      const found = reg.companies.find((c) => c.id === companyId);
      if (!found) return { ok: false, error: "Không tìm thấy công ty" };
      if (patch && patch.name) found.name = String(patch.name).trim();
      if (patch && patch.accessMode) found.accessMode = String(patch.accessMode);
      if (patch && patch.dataDir !== undefined && found.externalData) {
        return { ok: false, code: "DATA_DIR_BOUND", error: "Thư mục đã gắn với cơ sở dữ liệu. Cần quy trình chuyển dữ liệu có xác minh." };
      }
      if (patch && patch.dataDir !== undefined) found.dataDir = patch.dataDir ? canonicalPath(patch.dataDir) : "";
      if (patch && patch.backupDir !== undefined) found.backupDir = patch.backupDir ? canonicalPath(patch.backupDir) : "";
      saveRegistry(reg, "UPDATE_COMPANY", { id: companyId });
      return { ok: true, company: found };
    });
  }

  function tombstoneCompany(companyId, reason, opts) {
    return withLock(() => {
      const reg = loadRegistry();
      const found = reg.companies.find((c) => c.id === companyId);
      if (!found) return { ok: false, error: "Không tìm thấy công ty" };
      if (found.status === "tombstoned") return { ok: false, error: "Công ty này đã ở trạng thái ngừng sử dụng" };
      if (opts && opts.confirmMst !== undefined) {
        if (normalizeMst(opts.confirmMst) !== normalizeMst(found.mst)) {
          return { ok: false, code: "MST_CONFIRM_MISMATCH", error: "Mã số thuế xác nhận không khớp với công ty cần gỡ" };
        }
      }
      found.status = "tombstoned";
      found.tombstonedAt = new Date().toISOString();
      found.tombstoneReason = String(reason || "Ngừng sử dụng");
      if (reg.activeCompanyId === companyId) {
        const next = reg.companies.find((c) => c.status !== "tombstoned");
        reg.activeCompanyId = next ? next.id : null;
      }
      saveRegistry(reg, "TOMBSTONE_COMPANY", { id: companyId, mst: found.normalizedMst, reason: found.tombstoneReason });
      return { ok: true, company: found };
    });
  }

  function reattachCompany(companyId, opts) {
    return withLock(() => {
      const reg = loadRegistry();
      const found = reg.companies.find((c) => c.id === companyId);
      if (!found) return { ok: false, error: "Không tìm thấy công ty" };
      const conflict = reg.companies.find((c) => c.id !== companyId && c.status !== "tombstoned" && normalizeMst(c.mst) === normalizeMst(found.mst));
      if (conflict) return { ok: false, code: "MST_CONFLICT", error: `Trùng MST với công ty đang hoạt động "${conflict.name}"` };

      // Xác minh thư mục, company-meta.json (product, MST, databaseId) trước khi đăng ký lại
      if (!fs.existsSync(found.profileDir)) {
        return { ok: false, code: "PROFILE_MISSING", error: "Thư mục dữ liệu của công ty không còn tồn tại trên đĩa: " + found.profileDir };
      }
      const metaPath = path.join(found.profileDir, "company-meta.json");
      const meta = readJsonStrict(metaPath);
      if (meta.exists) {
        if (!meta.ok || !meta.data) return { ok: false, code: "META_CORRUPT", error: "File company-meta.json của công ty bị hỏng" };
        if (meta.data.product && meta.data.product !== PRODUCT_ID) {
          return { ok: false, code: "PRODUCT_MISMATCH", error: "Dữ liệu không thuộc sản phẩm Tính Lương HAK" };
        }
        if (meta.data.databaseId && found.databaseId && meta.data.databaseId !== found.databaseId) {
          return { ok: false, code: "DATABASE_ID_MISMATCH", error: "databaseId không khớp với hồ sơ công ty" };
        }
        if (meta.data.normalizedMst && found.normalizedMst && normalizeMst(meta.data.normalizedMst) !== normalizeMst(found.normalizedMst)) {
          return { ok: false, code: "MST_MISMATCH", error: "Mã số thuế trong company-meta.json không khớp" };
        }
      }
      if (found.externalData || !found.isLegacyRoot) {
        const status = companyData.inspect(found, true);
        if (!status.ok) return status;
      }
      if (opts && opts.requireLicense && !fs.existsSync(path.join(found.profileDir, "license", "license.hak"))) {
        return { ok: false, code: "LICENSE_MISSING", error: "Công ty chưa có giấy phép hợp lệ để đăng ký lại" };
      }

      found.status = "active";
      found.reattachedAt = new Date().toISOString();
      saveRegistry(reg, "REATTACH_COMPANY", { id: companyId, mst: found.normalizedMst });
      return { ok: true, company: found };
    });
  }

  // ---- Install Admin độc lập với tài khoản Admin từng công ty (LU-D01) ----
  function installAdminStatus() {
    const r = readJsonStrict(adminFile);
    if (!r.exists) return { configured: false, corrupt: false };
    const d = r.data;
    if (!r.ok || !d || typeof d !== "object" || !d.username || !d.hash || !d.salt) {
      return { configured: false, corrupt: true, error: "File quản trị bản cài (install-admin.json) bị hỏng — không coi là chưa thiết lập" };
    }
    return { configured: true, corrupt: false, username: d.username };
  }

  function hasInstallAdmin() {
    return installAdminStatus().configured;
  }

  function setupInstallAdmin(username, password) {
    return withLock(() => {
      const st = installAdminStatus();
      if (st.corrupt) return { ok: false, corrupt: true, error: st.error };
      if (st.configured) return { ok: false, error: "Install Admin đã được thiết lập" };
      const u = String(username || "").trim();
      const pw = String(password || "");
      if (u.length < 3 || pw.length < 8) return { ok: false, error: "Tên tối thiểu 3 ký tự, mật khẩu tối thiểu 8 ký tự" };
      const salt = crypto.randomBytes(16).toString("hex");
      const hash = passwordKdf.hashPassword(pw, salt);
      atomicWriteJson(adminFile, { v: 1, username: u, salt, hash, createdAt: new Date().toISOString() });
      appendAdminAudit("SETUP", { username: u });
      return { ok: true, username: u };
    });
  }

  function readAdminLockout() {
    const r = readJsonSafe(adminLockoutFile, null);
    return (r && typeof r === "object") ? { n: Number(r.n) || 0, until: Number(r.until) || 0 } : { n: 0, until: 0 };
  }

  function writeAdminLockout(state) {
    atomicWriteJson(adminLockoutFile, { v: 1, n: state.n, until: state.until, updatedAt: Date.now() });
  }

  function verifyInstallAdmin(username, password, nowFn) {
    const now = nowFn ? nowFn() : Date.now();
    const st = installAdminStatus();
    if (st.corrupt) return { ok: false, corrupt: true, error: st.error };
    if (!st.configured) return { ok: false, error: "Chưa thiết lập Install Admin" };

    const lock = readAdminLockout();
    if (lock.n >= ADMIN_MAX_FAILS && lock.until > now) {
      const waitSec = Math.ceil((lock.until - now) / 1000);
      return { ok: false, locked: true, waitSec, error: `Sai quá ${ADMIN_MAX_FAILS} lần — chờ ${waitSec} giây` };
    }

    const d = readJsonStrict(adminFile).data;
    const nameMatch = String(username || "").trim().toLowerCase() === String(d.username).trim().toLowerCase();
    const ok = nameMatch && passwordKdf.verifyPassword(String(password || ""), d);
    if (!ok) {
      const nextN = (lock.until && lock.until <= now) ? 1 : lock.n + 1;
      const nextUntil = nextN >= ADMIN_MAX_FAILS ? now + ADMIN_LOCK_MS : 0;
      writeAdminLockout({ n: nextN, until: nextUntil });
      appendAdminAudit(nextUntil ? "LOCKED" : "LOGIN_FAIL", { username: String(username || "").trim(), fails: nextN });
      if (nextUntil) {
        return { ok: false, locked: true, waitSec: Math.ceil(ADMIN_LOCK_MS / 1000), error: `Sai quá ${ADMIN_MAX_FAILS} lần — khóa ${Math.ceil(ADMIN_LOCK_MS / 1000)} giây` };
      }
      return { ok: false, error: "Sai tài khoản hoặc mật khẩu Install Admin" };
    }
    writeAdminLockout({ n: 0, until: 0 });
    appendAdminAudit("LOGIN_OK", { username: d.username });
    return { ok: true, username: d.username };
  }

  function recoverInstallAdmin({ username, newPassword, authorizedBy, commit }) {
    return withLock(() => {
      if (!authorizedBy) return { ok: false, error: "Thiếu xác thực phục hồi quản trị bản cài" };
      const st = installAdminStatus();
      if (st.corrupt) return { ok: false, corrupt: true, error: st.error };
      if (!st.configured) return { ok: false, error: "Chưa thiết lập Install Admin" };
      const d = readJsonStrict(adminFile).data;
      if (username && String(username).trim().toLowerCase() !== String(d.username).trim().toLowerCase()) {
        return { ok: false, error: "Tên tài khoản Install Admin không khớp" };
      }
      const pw = String(newPassword || "");
      if (pw.length < 8) return { ok: false, error: "Mật khẩu mới tối thiểu 8 ký tự" };
      function stageCredential(now) {
        const salt = crypto.randomBytes(16).toString("hex");
        const hash = passwordKdf.hashPassword(pw, salt);
        const next = { v: 1, username: d.username, salt, hash, createdAt: d.createdAt, recoveredAt: new Date(now * 1000).toISOString() };
        return {
          fingerprint: passwordKdf.credentialFingerprint(next),
          save: () => atomicWriteJson(adminFile, next, !!commit)
        };
      }

      let cleanupPending = false;
      if (commit) {
        const result = commit(d.username, { currentFingerprint: passwordKdf.credentialFingerprint(d), stageCredential });
        cleanupPending = result.cleanupPending;
      } else {
        stageCredential(Date.now() / 1000).save();
      }
      try { writeAdminLockout({ n: 0, until: 0 }); }
      catch (err) {
        if (!commit) throw err;
        cleanupPending = true;
      }
      appendAdminAudit("RECOVER_PASSWORD", { username: d.username, authorizedBy });
      return commit ? { ok: true, username: d.username, cleanupPending } : { ok: true, username: d.username };
    });
  }

  return {
    PRODUCT_ID,
    canonicalPath,
    normalizeMst,
    isValidMst,
    loadRegistry,
    getActiveCompanyId,
    listCompanies,
    registerCompany,
    resolveActiveContext,
    switchCompany,
    updateCompanyInfo,
    tombstoneCompany,
    reattachCompany,
    installAdminStatus,
    hasInstallAdmin,
    setupInstallAdmin,
    verifyInstallAdmin,
    recoverInstallAdmin,
    appendAdminAudit,
    readAdminAudit
  };
}

module.exports = { normalizeMst, isValidMst, canonicalPath, createCompanyRegistry };
