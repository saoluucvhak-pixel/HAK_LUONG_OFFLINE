"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { normalizeMst, createCompanyRegistry } = require("../../main/company-registry");

test("company-registry: normalizeMst and MST conflict detection", () => {
  assert.equal(normalizeMst(" 0312-345.678 "), "0312345678");
  assert.equal(normalizeMst("0312345678-001"), "0312345678001");

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-"));
  const reg = createCompanyRegistry(tmp);

  const a = reg.registerCompany({ name: "Công ty A", mst: "0312-345.678" });
  assert.equal(a.ok, true);
  const dup = reg.registerCompany({ name: "Công ty A2", mst: "0312345678" });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "MST_CONFLICT");

  fs.rmSync(tmp, { recursive: true, force: true });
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
  fs.rmSync(tmp, { recursive: true, force: true });
});
