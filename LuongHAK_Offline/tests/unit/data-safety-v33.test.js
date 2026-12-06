"use strict";
// Section VII & VIII: DATA & INSTALLER safety tests (TC-14 / LC-46, TC-18, TC-58, TC-64, Backup Manifest V2 + Restore)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const P = require("../../main/license/protocol");
const M = require("../../main/license/machine");
const storeLib = require("../../main/license/store");
const runtimeLib = require("../../main/license/runtime");
const { newIssuer, issue } = require("../helpers/license-issuer");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { createVault } = require("../../main/documents");
const { createStore: createOcrStore } = require("../../main/ocr-library");
const fullBackup = require("../../main/fullbackup");
const { createRestorer } = require("../../main/restore");

const MACHINE = M.fingerprint({ identity: { machine: "DATA-SAFETY-M1", serial: "DATA-SAFETY-S1" } });

function makeRuntimeEnv(tmpRoot, issuer) {
  const userDataDir = path.join(tmpRoot, "userData");
  const defaultLicDir = path.join(tmpRoot, "default-license");
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(defaultLicDir, { recursive: true });
  const appMock = { isPackaged: false, getPath: () => userDataDir };
  const rt = runtimeLib.create({
    app: appMock,
    BrowserWindow: function () {},
    ipcMain: { handle: () => {}, removeHandler: () => {} },
    clipboard: { writeText: () => {} },
    safeStorage: { isEncryptionAvailable: () => false },
    env: {
      HAK_LICENSE_TEST: "1",
      HAK_LICENSE_PROTECTOR: "plain",
      HAK_LICENSE_TEST_PUBKEY: issuer.x,
      HAK_LICENSE_MACHINE_OVERRIDE: MACHINE
    },
    platform: "win32",
    licenseDir: defaultLicDir
  });
  return { rt, userDataDir, defaultLicDir };
}

function seedCompanyLicense(companyProfileDir, issuer, mst, expiresAt) {
  const licDir = path.join(companyProfileDir, "license");
  const st = storeLib.createStore(licDir, storeLib.plainProtector);
  const sess = P.newSession(MACHINE);
  const issued = issue(issuer, sess.wire, {
    expiresAt,
    config: { company: { "Tên công ty": "Công ty Test", "Mã số thuế": mst } }
  });
  st.saveLicense(sess, Buffer.from(issued.file, "utf8"));
  st.writeLastSeen(Math.floor(Date.now() / 1000));
  return { licDir, st, issued };
}

test("TC-14 / LC-46: renewCompanyLicense fault-injection in each phase preserves old license, DB, and pending", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-tc14-"));
  try {
    const issuer = newIssuer();
    const { rt } = makeRuntimeEnv(tmp, issuer);
    const companyDir = path.join(tmp, "companies", "co-1");
    const mst = "0101234567";
    const now = Math.floor(Date.now() / 1000);
    const oldExp = now + 86400 * 30;
    const newExp = now + 86400 * 365;

    const { licDir, st } = seedCompanyLicense(companyDir, issuer, mst, oldExp);
    const dbFile = path.join(companyDir, "data.sqlite");
    fs.writeFileSync(dbFile, "SQLITE_SENTINEL_V1", "utf8");

    const req = rt.requestRenewCompany(companyDir, false);
    assert.ok(req.wire && req.wire.startsWith("HAK4."));
    const pendingPath = path.join(licDir, "renew-pending.hakreq");
    assert.equal(fs.existsSync(pendingPath), true);
    const pendingBefore = fs.readFileSync(pendingPath);
    const licBefore = fs.readFileSync(path.join(licDir, "license.haklic"));

    // Phase 1 fault: invalid response / MST mismatch throws before touching disk
    const badMstOut = issue(issuer, req.wire, {
      expiresAt: newExp,
      config: { TenCty: "Công ty Khác", MST: "0999999999" }
    });
    assert.throws(
      () => rt.renewCompanyLicense(companyDir, false, mst, badMstOut.response, Buffer.from(badMstOut.file, "utf8")),
      P.LicenseError
    );
    assert.deepEqual(fs.readFileSync(path.join(licDir, "license.haklic")), licBefore);
    assert.deepEqual(fs.readFileSync(pendingPath), pendingBefore);
    assert.equal(fs.readFileSync(dbFile, "utf8"), "SQLITE_SENTINEL_V1");

    // Phase 2 fault: renewal-journal.json blocked by a directory -> throws before saveLicense
    const goodOut = issue(issuer, req.wire, {
      expiresAt: newExp,
      config: { company: { "Tên công ty": "Công ty Test", "Mã số thuế": mst } }
    });
    const journalPath = path.join(licDir, "renewal-journal.json");
    fs.mkdirSync(journalPath);
    assert.throws(() =>
      rt.renewCompanyLicense(companyDir, false, mst, goodOut.response, Buffer.from(goodOut.file, "utf8"))
    );
    assert.deepEqual(fs.readFileSync(path.join(licDir, "license.haklic")), licBefore);
    assert.deepEqual(fs.readFileSync(pendingPath), pendingBefore);
    assert.equal(fs.readFileSync(dbFile, "utf8"), "SQLITE_SENTINEL_V1");
    fs.rmSync(journalPath, { recursive: true, force: true });

    // Phase 3 fault: post-write verification fails (clock tamper via lastseen.hakclk) -> ROLLED_BACK in journal
    st.writeLastSeen(now + 200000);
    const legacyLicPath = path.join(licDir, "license.hak");
    fs.writeFileSync(legacyLicPath, "OLD_HAK_SENTINEL", "utf8");
    assert.throws(
      () => rt.renewCompanyLicense(companyDir, false, mst, goodOut.response, Buffer.from(goodOut.file, "utf8")),
      P.LicenseError
    );
    const rolledJournal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    assert.equal(rolledJournal.state, "ROLLED_BACK");
    assert.equal(fs.readFileSync(legacyLicPath, "utf8"), "OLD_HAK_SENTINEL");
    assert.deepEqual(fs.readFileSync(pendingPath), pendingBefore);
    assert.equal(fs.readFileSync(dbFile, "utf8"), "SQLITE_SENTINEL_V1");

    // Happy path with valid current lastseen -> COMMITTED, pending cleared, bak cleaned
    st.writeLastSeen(now);
    const okRes = rt.renewCompanyLicense(companyDir, false, mst, goodOut.response, Buffer.from(goodOut.file, "utf8"));
    assert.equal(okRes.ok, true);
    assert.equal(okRes.expiresAt, newExp);
    assert.equal(JSON.parse(fs.readFileSync(journalPath, "utf8")).state, "COMMITTED");
    assert.equal(fs.existsSync(pendingPath), false);
    assert.equal(fs.existsSync(path.join(licDir, "license.hak.bak")), false);
    assert.equal(rt.inspectCompanyLicense(companyDir, false).expiresAt, newExp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("TC-58: registerCompany fault-injection when dataDir or backupDir is unwritable leaves companies.json untouched", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-tc58-"));
  try {
    const reg = createCompanyRegistry(tmp);
    const ok1 = reg.registerCompany({ name: "Công ty A", mst: "0100000001" });
    assert.equal(ok1.ok, true);

    const regPath = path.join(tmp, "companies.json");
    const lkgPath = path.join(tmp, "companies.json.lkg");
    const journalPath = path.join(tmp, "companies.journal.jsonl");
    const snapReg = fs.readFileSync(regPath, "utf8");
    const snapLkg = fs.readFileSync(lkgPath, "utf8");
    const snapJournal = fs.readFileSync(journalPath, "utf8");

    const fileBlocker = path.join(tmp, "not-a-directory");
    fs.writeFileSync(fileBlocker, "blocker", "utf8");

    // Unwritable dataDir
    assert.throws(() => reg.registerCompany({ name: "Công ty B", mst: "0100000002", dataDir: fileBlocker }));
    assert.equal(fs.existsSync(path.join(tmp, "companies.lock")), false);
    assert.equal(fs.readFileSync(regPath, "utf8"), snapReg);
    assert.equal(fs.readFileSync(lkgPath, "utf8"), snapLkg);
    assert.equal(fs.readFileSync(journalPath, "utf8"), snapJournal);

    // Unwritable backupDir
    const validDataDir = path.join(tmp, "valid-data-b");
    assert.throws(() =>
      reg.registerCompany({ name: "Công ty B", mst: "0100000002", dataDir: validDataDir, backupDir: fileBlocker })
    );
    assert.equal(fs.existsSync(path.join(tmp, "companies.lock")), false);
    assert.equal(fs.readFileSync(regPath, "utf8"), snapReg);
    assert.equal(fs.readFileSync(lkgPath, "utf8"), snapLkg);
    assert.equal(fs.readFileSync(journalPath, "utf8"), snapJournal);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("TC-18: external/missing dataDir/profileDir detection and reattachCompany recovery", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-tc18-"));
  try {
    const regRoot = path.join(tmp, "registry");
    const extProfile = path.join(tmp, "external-drive", "co-ext");
    const extData = path.join(extProfile, "data");
    const reg = createCompanyRegistry(regRoot);

    const created = reg.registerCompany({
      name: "Công ty Ngoài",
      mst: "0301234567",
      profileDir: extProfile,
      dataDir: extData
    });
    assert.equal(created.ok, true);
    const coId = created.company.id;

    const tomb = reg.tombstoneCompany(coId, "Tháo ổ rời", { confirmMst: "0301234567" });
    assert.equal(tomb.ok, true);

    // Missing profileDir -> PROFILE_MISSING
    const movedProfile = path.join(tmp, "external-drive", "co-ext-detached");
    fs.renameSync(extProfile, movedProfile);
    const miss = reg.reattachCompany(coId);
    assert.equal(miss.ok, false);
    assert.equal(miss.code, "PROFILE_MISSING");

    // Restore directory with mismatched company-meta.json -> rejects
    fs.renameSync(movedProfile, extProfile);
    const metaPath = path.join(extProfile, "company-meta.json");
    const origMeta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    fs.writeFileSync(metaPath, JSON.stringify({ ...origMeta, databaseId: "wrong-db-id" }), "utf8");
    assert.equal(reg.reattachCompany(coId).code, "DATABASE_ID_MISMATCH");

    fs.writeFileSync(metaPath, JSON.stringify({ ...origMeta, normalizedMst: "0999999999" }), "utf8");
    assert.equal(reg.reattachCompany(coId).code, "MST_MISMATCH");

    fs.writeFileSync(metaPath, JSON.stringify({ ...origMeta, product: "com.other.product" }), "utf8");
    assert.equal(reg.reattachCompany(coId).code, "PRODUCT_MISMATCH");

    // Restore valid meta, requireLicense without license.hak -> LICENSE_MISSING
    fs.writeFileSync(metaPath, JSON.stringify(origMeta), "utf8");
    assert.equal(reg.reattachCompany(coId, { requireLicense: true }).code, "LICENSE_MISSING");

    // Add license marker and reattach -> active
    fs.writeFileSync(path.join(extProfile, "license", "license.hak"), "VALID_LIC", "utf8");
    const okRe = reg.reattachCompany(coId, { requireLicense: true });
    assert.equal(okRe.ok, true);
    assert.equal(okRe.company.status, "active");
    assert.equal(reg.listCompanies().some((c) => c.id === coId), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("TC-64: concurrent lock contention blocks writes cleanly and stale lock is safely cleaned up", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-tc64-"));
  try {
    const reg = createCompanyRegistry(tmp);
    const a = reg.registerCompany({ name: "Công ty A", mst: "0100000011" });
    const b = reg.registerCompany({ name: "Công ty B", mst: "0100000022" });
    assert.equal(a.ok && b.ok, true);

    const lockFile = path.join(tmp, "companies.lock");
    const regBefore = fs.readFileSync(path.join(tmp, "companies.json"), "utf8");

    // Fresh lock blocks concurrent write with REGISTRY_LOCKED
    fs.writeFileSync(lockFile, JSON.stringify({ pid: 99999, at: Date.now() }), "utf8");
    assert.throws(
      () => reg.switchCompany(b.company.id),
      (err) => err && err.code === "REGISTRY_LOCKED"
    );
    assert.equal(fs.readFileSync(path.join(tmp, "companies.json"), "utf8"), regBefore);

    // Stale lock (> 30s old) is safely cleaned up and write succeeds
    const oldTime = new Date(Date.now() - 60000);
    fs.utimesSync(lockFile, oldTime, oldTime);
    const sw = reg.switchCompany(b.company.id);
    assert.equal(sw.ok, true);
    assert.equal(reg.getActiveCompanyId(), b.company.id);
    assert.equal(fs.existsSync(lockFile), false);

    // Verify build/installer.nsh Setup<->App lock & non-forceful process check
    const nsh = fs.readFileSync(path.join(__dirname, "..", "..", "build", "installer.nsh"), "utf8");
    assert.match(nsh, /setup-running\.lock/);
    assert.match(nsh, /!macro customInit/);
    assert.match(nsh, /Diagnostics\.Process\]::GetProcessesByName/);
    assert.doesNotMatch(nsh, /taskkill\s+\/F/i);
    assert.match(nsh, /Function \.onInstFailed/);
    assert.match(nsh, /Function \.onGUIEnd/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("Backup Manifest V2 + fullbackup.inspect + restore: cross-company/db, ENOSPC, corrupt journal, preserves license/credentials/clock & closed periods", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-fb-restore-"));
  try {
    const srcRoot = path.join(tmp, "src");
    const dstRoot = path.join(tmp, "dst");
    const ud = path.join(dstRoot, "userData");
    fs.mkdirSync(srcRoot, { recursive: true });
    fs.mkdirSync(ud, { recursive: true });

    const srcVault = createVault(path.join(srcRoot, "documents"));
    const doc = srcVault.add(Buffer.from("%PDF-1.4 chungtu"), { name: "ct.pdf" });
    const srcOcr = createOcrStore(path.join(srcRoot, "ocr_library"), { spoolDir: path.join(srcRoot, "spool") });

    const dataObj = {
      schemaVersion: 2,
      congty: [{ "Tên công ty": "Công ty Chuẩn", "Mã số thuế": "0108889999" }],
      nhanvien: [{ "Mã NV": "NV01", "Họ và tên": "Trần Văn A" }],
      chamcong: [{ "Kỳ": "2026-10", "Mã NV": "NV01", "01": "1" }],
      kyluong: [{ "Kỳ": "2026-09", chot: true, tongLuong: 15000000 }],
      chungtu: [{ id: doc.id }]
    };
    const dataText = JSON.stringify(dataObj);

    const created = fullBackup.create({
      dataText,
      vault: srcVault,
      ocrLib: srcOcr,
      destDir: path.join(srcRoot, "backups"),
      appVersion: "2.1.41",
      user: "admin",
      productId: "com.hakgroup.luongoffline",
      companyId: "co-main",
      databaseId: "db-main",
      mst: "0108889999"
    });
    assert.equal(created.ok, true);

    // Cross-company & cross-db rejection
    const crossCo = fullBackup.inspect(created.file, null, {
      expectedProductId: "com.hakgroup.luongoffline",
      expectedMst: "0200000000",
      expectedDatabaseId: "db-main"
    });
    assert.equal(crossCo.ok, false);
    assert.ok(crossCo.problems.some((p) => /chéo công ty/.test(p)));

    const crossDb = fullBackup.inspect(created.file, null, {
      expectedProductId: "com.hakgroup.luongoffline",
      expectedMst: "0108889999",
      expectedDatabaseId: "db-other"
    });
    assert.equal(crossDb.ok, false);
    assert.ok(crossDb.problems.some((p) => /databaseId/.test(p)));

    // Preserved files outside payroll data swap
    const licFile = path.join(ud, "license", "license.haklic");
    const clockFile = path.join(ud, "license", "lastseen.hakclk");
    const adminFile = path.join(ud, "install-admin.json");
    fs.mkdirSync(path.dirname(licFile), { recursive: true });
    fs.writeFileSync(licFile, "LICENSE_KEEP", "utf8");
    fs.writeFileSync(clockFile, "CLOCK_KEEP", "utf8");
    fs.writeFileSync(adminFile, JSON.stringify({ username: "instadmin", hash: "abc" }), "utf8");

    const dstVault = createVault(path.join(dstRoot, "documents"));
    const dstOcr = createOcrStore(path.join(dstRoot, "ocr_library"), { spoolDir: path.join(dstRoot, "spool") });
    let liveText = null;

    // ENOSPC during stage()
    const noSpaceRestorer = createRestorer({
      userData: ud,
      getVault: () => dstVault,
      getOcrLib: () => dstOcr,
      readData: () => (liveText ? { ok: true, text: liveText } : { ok: false }),
      maxSchema: 5,
      statfs: () => ({ bavail: 0, bsize: 4096 })
    });
    const noSpaceStage = noSpaceRestorer.stage(created.file);
    assert.equal(noSpaceStage.ok, false);
    assert.equal(noSpaceStage.phase, "PRECHECK");

    // Nhật ký hỏng phải chặn giao dịch và giữ bản ghi cùng staging để kiểm tra.
    const createForData = () => createRestorer({
      userData: ud,
      getVault: () => dstVault,
      getOcrLib: () => dstOcr,
      readData: () => (liveText ? { ok: true, text: liveText } : { ok: false }),
      maxSchema: 5
    });
    const blocked = createForData();
    fs.writeFileSync(blocked.journalFile, "{corrupt-json", "utf8");
    const orphanStage = path.join(ud, "restore-staging", "RS-20261201123000-ABCDE");
    fs.mkdirSync(orphanStage, { recursive: true });
    assert.equal(blocked.recover().ok, false);
    assert.equal(blocked.stage(created.file).ok, false);
    assert.equal(fs.readFileSync(blocked.journalFile, "utf8"), "{corrupt-json");
    assert.equal(fs.existsSync(orphanStage), true);

    // Dữ liệu thử chưa có nhật ký, thư mục staging do app tạo có thể dọn.
    fs.unlinkSync(blocked.journalFile);
    const restorer = createForData();
    assert.equal(restorer.recover().note, "");
    assert.equal(fs.existsSync(orphanStage), false);

    // Full restore preserves license, credentials, clock, and closed payroll periods
    const stg = restorer.stage(created.file);
    assert.equal(stg.ok, true, stg.error);
    assert.equal(stg.closedPeriods, 1);

    const cmt = restorer.commitAssets(stg.rid);
    assert.equal(cmt.ok, true, cmt.error);
    liveText = stg.text;

    const post = restorer.postcheck(stg.rid);
    assert.equal(post.ok, true, JSON.stringify(post.checks));
    restorer.finish(stg.rid);

    assert.equal(fs.readFileSync(licFile, "utf8"), "LICENSE_KEEP");
    assert.equal(fs.readFileSync(clockFile, "utf8"), "CLOCK_KEEP");
    assert.equal(JSON.parse(fs.readFileSync(adminFile, "utf8")).username, "instadmin");
    const restoredData = JSON.parse(liveText);
    assert.equal(restoredData.kyluong.length, 1);
    assert.equal(restoredData.kyluong[0].chot, true);
    assert.equal(restoredData.kyluong[0].tongLuong, 15000000);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
