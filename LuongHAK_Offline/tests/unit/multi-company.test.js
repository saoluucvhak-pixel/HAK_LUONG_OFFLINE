"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { normalizeMst, isValidMst, createCompanyRegistry } = require("../../v33/company-registry");

test("company-registry: normalizeMst and MST conflict detection", () => {
  assert.equal(normalizeMst(" 0312.345.678 "), "0312345678");
  assert.equal(normalizeMst("0312345678001"), "0312345678-001");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-"));
  const reg = createCompanyRegistry(tmp);

  const a = reg.registerCompany({ name: "Công ty A", mst: "0312-345.678" });
  assert.equal(a.ok, true);
  const dup = reg.registerCompany({ name: "Công ty A2", mst: "0312345678" });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "MST_CONFLICT");

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("company-registry: external data is bound in SQLite and old dataDir settings retain their actual profile location", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-external-binding-"));
  try {
    const reg = createCompanyRegistry(tmp);
    const a = reg.registerCompany({ name: "Công ty ổ ngoài A", mst: "0100000071", dataDir: path.join(tmp, "drive-a") }).company;
    const b = reg.registerCompany({ name: "Công ty ổ ngoài B", mst: "0100000072", dataDir: path.join(tmp, "drive-b") }).company;
    const legacy = reg.registerCompany({ name: "Hồ sơ cũ", mst: "0100000073" }).company;
    assert.ok(a.externalData && b.externalData);
    assert.equal(reg.resolveActiveContext(a.id).dataDir, a.dataDir);
    assert.equal(fs.existsSync(path.join(a.profileDir, "data.sqlite")), false);
    assert.equal(reg.registerCompany({ name: "Trùng thư mục", mst: "0100000074", dataDir: a.dataDir }).code, "DATA_DIR_CONFLICT");

    const aDb = path.join(a.dataDir, "data.sqlite");
    fs.renameSync(aDb, aDb + ".original");
    fs.copyFileSync(path.join(b.dataDir, "data.sqlite"), aDb);
    assert.equal(reg.switchCompany(a.id).code, "DATABASE_ID_MISMATCH");
    fs.renameSync(aDb + ".original", aDb);
    assert.equal(reg.switchCompany(a.id).ok, true);

    // Registries written by earlier builds stored a chosen dataDir but used profileDir.
    const prior = path.join(tmp, "previous-unused-selection");
    assert.equal(reg.updateCompanyInfo(legacy.id, { dataDir: prior }).ok, true);
    assert.equal(reg.resolveActiveContext(legacy.id).dataDir, legacy.profileDir);
    assert.equal(fs.existsSync(prior), false);
    fs.renameSync(legacy.profileDir, legacy.profileDir + ".disconnected");
    assert.equal(reg.resolveActiveContext(legacy.id).invalidContext, true);
    assert.equal(fs.existsSync(legacy.profileDir), false, "Must not recreate a missing profile");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("company-registry: A->B->C->A lifecycle, isolated profileDirs, tombstone/reattach, and Install Admin", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-e2e-"));
  const reg = createCompanyRegistry(tmp);

  // Install Admin (LU-D01)
  assert.equal(reg.hasInstallAdmin(), false);
  assert.equal(reg.setupInstallAdmin("sysop", "short").ok, false);
  assert.equal(reg.setupInstallAdmin("sysop", "SysAdmin@2026").ok, true);
  assert.equal(reg.hasInstallAdmin(), true);
  assert.equal(reg.verifyInstallAdmin("sysop", "wrong").ok, false);
  assert.equal(reg.verifyInstallAdmin("sysop", "SysAdmin@2026").ok, true);

  // Register A, B, C
  const a = reg.registerCompany({ name: "Công ty A", mst: "0100000001" }).company;
  const b = reg.registerCompany({ name: "Công ty B", mst: "0200000002" }).company;
  const c = reg.registerCompany({ name: "Công ty C", mst: "0300000003" }).company;

  assert.notEqual(a.profileDir, b.profileDir);
  assert.notEqual(b.profileDir, c.profileDir);
  assert.notEqual(a.databaseId, b.databaseId);
  assert.ok(fs.existsSync(path.join(a.profileDir, "backups")));
  assert.ok(fs.existsSync(path.join(b.profileDir, "license")));
  assert.ok(fs.existsSync(path.join(c.profileDir, "ocr_library")));

  // Switch A -> B -> C -> A
  assert.equal(reg.resolveActiveContext().companyId, a.id);
  const swB = reg.switchCompany(b.id);
  assert.equal(swB.ok, true);
  assert.deepEqual(swB.relaunchArgs, ["--company-id=" + b.id]);
  assert.equal(reg.resolveActiveContext().companyId, b.id);

  assert.equal(reg.switchCompany(c.id).ok, true);
  assert.equal(reg.resolveActiveContext().companyId, c.id);

  assert.equal(reg.switchCompany(a.id).ok, true);
  assert.equal(reg.resolveActiveContext().companyId, a.id);

  // Tombstone B and reattach B
  assert.equal(reg.tombstoneCompany(b.id, "Tạm ngưng").ok, true);
  assert.equal(reg.listCompanies().length, 2);
  assert.equal(reg.listCompanies({ includeTombstoned: true }).length, 3);
  assert.equal(reg.switchCompany(b.id).ok, false);
  assert.equal(reg.reattachCompany(b.id).ok, true);
  assert.equal(reg.listCompanies().length, 3);

  fs.rmSync(tmp, { recursive: true, force: true });
});

test("company-registry: legacy single-company root directory remains backward-compatible", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-legacy-"));
  fs.writeFileSync(path.join(tmp, "data.sqlite"), "placeholder", "utf8");
  const reg = createCompanyRegistry(tmp);
  const ctx = reg.resolveActiveContext();
  assert.equal(ctx.isLegacySingleCompany, true);
  assert.equal(ctx.profileDir, tmp);
  const b = reg.registerCompany({ name: "Công ty B", mst: "0200000002", legacyInfo: { name: "Công ty Gốc", mst: "0100000001" } });
  assert.equal(b.ok, true);
  const list = reg.listCompanies();
  assert.equal(list.length, 2);
  assert.equal(list[0].id, "default-legacy");
  assert.equal(list[0].name, "Công ty Gốc");
  assert.equal(reg.switchCompany("default-legacy").ok, true);
  assert.equal(reg.resolveActiveContext().profileDir, tmp);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("company-registry: head office vs branch MST distinct, tombstoned MST conflict, LKG/corrupt registry, invalid context, Install Admin corrupt & durable lockout", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-hard-"));
  const reg = createCompanyRegistry(tmp);

  // Leading zero preserved + head office != branch
  assert.equal(isValidMst("0100000001"), true);
  assert.equal(isValidMst("0100000001-001"), true);
  assert.equal(isValidMst("12345"), false);
  const hq = reg.registerCompany({ name: "Trụ sở", mst: "0100000001" });
  const br = reg.registerCompany({ name: "Chi nhánh 1", mst: "0100000001-001" });
  assert.equal(hq.ok, true);
  assert.equal(br.ok, true);

  // Tombstone requires matching confirmMst, preserves files, and blocks duplicate MST even while tombstoned
  fs.writeFileSync(path.join(br.company.profileDir, "data.sqlite"), "keep-me", "utf8");
  assert.equal(reg.tombstoneCompany(br.company.id, "Ngừng", { confirmMst: "9999999999" }).code, "MST_CONFIRM_MISMATCH");
  assert.equal(reg.tombstoneCompany(br.company.id, "Ngừng", { confirmMst: "0100000001-001" }).ok, true);
  assert.equal(fs.existsSync(path.join(br.company.profileDir, "data.sqlite")), true);
  assert.equal(reg.registerCompany({ name: "Trùng CN1", mst: "0100000001-001" }).code, "MST_CONFLICT");

  // Invalid requested context does NOT fall back to default-legacy
  const badCtx = reg.resolveActiveContext("co-does-not-exist");
  assert.equal(badCtx.ok, false);
  assert.equal(badCtx.invalidContext, true);
  assert.equal(badCtx.isLegacySingleCompany, false);

  // Corrupt primary registry recovers from LKG; corrupting both throws REGISTRY_CORRUPT
  fs.writeFileSync(path.join(tmp, "companies.json"), "{bad-json", "utf8");
  const recovered = reg.loadRegistry();
  assert.equal(recovered.companies.length, 2);
  fs.writeFileSync(path.join(tmp, "companies.json"), "{bad-json", "utf8");
  fs.writeFileSync(path.join(tmp, "companies.json.lkg"), "{bad-lkg", "utf8");
  assert.throws(() => reg.loadRegistry(), { code: "REGISTRY_CORRUPT" });

  // Install Admin durable lockout across instances + audit log
  assert.equal(reg.setupInstallAdmin("sysop", "SysAdmin@2026").ok, true);
  for (let i = 0; i < 5; i++) reg.verifyInstallAdmin("sysop", "wrong-" + i, () => 1000000);
  const reg2 = createCompanyRegistry(tmp);
  const locked = reg2.verifyInstallAdmin("sysop", "SysAdmin@2026", () => 1005000);
  assert.equal(locked.ok, false);
  assert.equal(locked.locked, true);
  assert.ok(reg2.readAdminAudit(10).some((a) => a.action === "LOCKED"));

  // Corrupt install-admin.json is NOT treated as unconfigured
  fs.writeFileSync(path.join(tmp, "install-admin.json"), "{corrupt", "utf8");
  assert.equal(reg2.installAdminStatus().corrupt, true);
  assert.equal(reg2.setupInstallAdmin("newop", "NewAdmin@2026").corrupt, true);

  // Strict MST validation: preserves leading 0, normalizes 13-digit to 10-3, rejects invalid chars
  assert.equal(normalizeMst(" 0123456789 "), "0123456789");
  assert.equal(normalizeMst("0123456789001"), "0123456789-001");
  assert.equal(normalizeMst("0123456789-001"), "0123456789-001");
  assert.equal(normalizeMst("0123456789abc"), "");
  assert.equal(normalizeMst("01234#56789"), "");
  assert.equal(isValidMst("0123456789abc"), false);
  assert.equal(isValidMst("123456789"), false);
  assert.equal(reg.registerCompany({ name: "Bad MST", mst: "0123456789abc" }).code, "INVALID_MST");

  fs.rmSync(tmp, { recursive: true, force: true });
});
