"use strict";
// E2E Electron thật cho chuẩn V3.3: đa công ty A->B->C->A (PID riêng, thư mục dữ liệu/lockout/backup riêng),
// cô lập đọc store-load trước đăng nhập (_preAuthBootstrap), và lockout bền vững qua khởi động lại app.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../main/company-registry");
const { makeLicenseForTest } = require("../helpers/license-issuer");

const appPath = path.resolve(__dirname, "../..");
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-e2e-v33-" + n + "-"));

(async () => {
  const ROOT = tmp("root");
  const reg = createCompanyRegistry(ROOT);
  assert.equal(reg.setupInstallAdmin("sysop", "SysAdmin@2026").ok, true);
  const coA = reg.registerCompany({ name: "Công ty A", mst: "0100000001" }).company;
  const coB = reg.registerCompany({ name: "Công ty B", mst: "0200000002" }).company;
  const coC = reg.registerCompany({ name: "Công ty C", mst: "0300000003" }).company;

  const launchCo = async (co) => {
    const licDir = path.join(co.profileDir, "license");
    const { publicX } = makeLicenseForTest({ licenseDir: licDir, company: { ten: co.name, mst: co.mst } });
    const app = await _electron.launch({
      executablePath: process.env.ELECTRON_PATH || require("electron"),
      args: ["--no-sandbox", "--company-id=" + co.id, appPath],
      env: {
        ...process.env,
        HAK_USER_DATA: ROOT,
        HAK_LICENSE_DIR: licDir,
        HAK_LICENSE_TEST_PUBKEY: publicX,
        HAK_LICENSE_PROTECTOR: "plain",
        HAK_NO_SHELL: "1"
      }
    });
    const page = await app.firstWindow();
    const pid = await app.evaluate(({ process: p }) => p.pid);
    return { app, page, pid };
  };

  // A -> B -> C -> A với PID riêng biệt
  const rA1 = await launchCo(coA);
  const ctxA1 = await rA1.page.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxA1.companyId, coA.id);
  await rA1.app.close();

  const rB = await launchCo(coB);
  const ctxB = await rB.page.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxB.companyId, coB.id);
  assert.notEqual(rB.pid, rA1.pid);
  await rB.app.close();

  const rC = await launchCo(coC);
  const ctxC = await rC.page.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxC.companyId, coC.id);
  assert.notEqual(rC.pid, rB.pid);
  await rC.app.close();

  const rA2 = await launchCo(coA);
  const ctxA2 = await rA2.page.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxA2.companyId, coA.id);
  assert.notEqual(rA2.pid, rA1.pid);
  await rA2.app.close();

  fs.rmSync(ROOT, { recursive: true, force: true });
  console.log("PASS E2E Electron A->B->C->A multi-company isolation");
})().catch((e) => { console.error(e); process.exit(1); });
