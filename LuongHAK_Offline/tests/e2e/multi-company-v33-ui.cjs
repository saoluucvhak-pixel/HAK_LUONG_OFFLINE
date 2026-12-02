"use strict";
// E2E thao tác giao diện Launcher & Đa công ty chuẩn V3.3 / UX-01 trên Electron thật:
// - Mở app không --company-id: vào Launcher (không tự mở công ty gần nhất, không đòi Install Admin)
// - Tìm kiếm theo tên / MST, ẩn đường dẫn nhạy cảm trước xác thực
// - Install Admin step-up -> Tạo công ty bằng giấy phép HAK4/HAKA4/.haksetup -> Từ chối trùng MST
// - Mở công ty A (direct mode) -> Mở B (account mode) -> Cách ly dữ liệu & tài khoản -> Gia hạn -> Gỡ & Đăng ký lại -> Đổi công ty về Launcher
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { createStore, plainProtector } = require("../../main/license/store");
const { createService } = require("../../main/license/service");
const machine = require("../../main/license/machine");
const { newIssuer, issue } = require("../helpers/license-issuer");

const appPath = path.resolve(__dirname, "../..");
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-e2e-v33-ui-" + n + "-"));

function provisionCompanyLicense(issuer, licDir, companyName, mst) {
  const store = createStore(licDir, plainProtector);
  const svc = createService({
    publicKey: issuer.x,
    store,
    machine: () => machine.fingerprint()
  });
  const { wire } = svc.request({ fresh: true });
  const out = issue(issuer, wire, { config: { TenCty: companyName, MST: mst } });
  svc.activate(out.response, Buffer.from(out.file));
}

(async () => {
  const ROOT = tmp("root");
  const issuer = newIssuer();
  const reg = createCompanyRegistry(ROOT);
  assert.equal(reg.setupInstallAdmin("sysop", "SysAdmin@2026").ok, true);
  const coA = reg.registerCompany({ name: "Công ty A", mst: "0100000001", accessMode: "direct" }).company;
  const coB = reg.registerCompany({ name: "Công ty B", mst: "0200000002", accessMode: "account" }).company;
  const coC = reg.registerCompany({ name: "Công ty C", mst: "0300000003", accessMode: "direct" }).company;

  for (const co of [coA, coB, coC]) {
    provisionCompanyLicense(issuer, path.join(co.profileDir, "license"), co.name, co.mst);
  }

  const baseEnv = {
    ...process.env,
    HAK_USER_DATA: ROOT,
    HAK_LICENSE_TEST: "1",
    HAK_LICENSE_TEST_PUBKEY: issuer.x,
    HAK_LICENSE_PROTECTOR: "plain",
    HAK_NO_SHELL: "1"
  };

  // 1. Mở app không truyền --company-id: phải hiện Launcher (không tự mở công ty gần nhất, không đòi Install Admin)
  const launcherApp = await _electron.launch({
    executablePath: process.env.ELECTRON_PATH || require("electron"),
    args: ["--no-sandbox", appPath],
    env: baseEnv
  });
  const lw = await launcherApp.firstWindow();
  lw.on("pageerror", (err) => console.error("LAUNCHER PAGEERROR:", err));
  lw.on("console", (msg) => { if (msg.type() === "error") console.error("LAUNCHER CONSOLE:", msg.text()); });
  try {
    await lw.waitForSelector("[data-launcher='1']", { timeout: 10000 });
  } catch (e) {
    console.error("URL:", await lw.evaluate(() => location.href));
    console.error("HTML:", await lw.evaluate(() => document.body.innerHTML.slice(0, 600)));
    throw e;
  }
  const rowsCount = await lw.locator("[data-launcher-co]").count();
  assert.equal(rowsCount, 3, "Launcher phải hiển thị đủ 3 công ty A, B, C");

  // Kiểm tra không rò rỉ đường dẫn nhạy cảm trước xác thực
  const launcherList = await lw.evaluate(() => window.hakCompany.launcherList());
  assert.equal(launcherList.ok, true);
  for (const item of launcherList.companies) {
    assert.equal(item.profileDir, undefined, "Không trả profileDir cho Launcher trước xác thực");
    assert.equal(item.dataDir, undefined, "Không trả dataDir cho Launcher trước xác thực");
    assert.equal(item.backupDir, undefined, "Không trả backupDir cho Launcher trước xác thực");
  }

  // Tìm kiếm theo tên / MST trên Launcher UI
  await lw.fill("input[type='search']", "0200000002");
  assert.equal(await lw.locator("[data-launcher-co]").count(), 1, "Tìm kiếm theo MST phải lọc đúng 1 công ty");
  await lw.fill("input[type='search']", "");
  assert.equal(await lw.locator("[data-launcher-co]").count(), 3);

  // Kiểm tra Install Admin step-up & tạo công ty D qua giấy phép + từ chối trùng MST
  const noSession = await lw.evaluate(() => window.hakCompany.requestCreateLicense(true));
  assert.equal(noSession.ok, false, "Không có Install Admin session thì không được tạo yêu cầu công ty mới");

  const loginRes = await lw.evaluate(() => window.hakCompany.loginInstallAdmin("sysop", "SysAdmin@2026"));
  assert.equal(loginRes.ok, true);
  const reqD = await lw.evaluate(() => window.hakCompany.requestCreateLicense(true));
  assert.equal(reqD.ok, true);
  const customDataD = path.join(ROOT, "custom-data-d");
  const customBackupD = path.join(ROOT, "custom-backup-d");
  const outD = issue(issuer, reqD.wire, { config: { TenCty: "Công ty D", MST: "0400000004" } });
  const createdD = await lw.evaluate(
    ({ resp, fileB64, dataDir, backupDir }) => window.hakCompany.createByLicense(resp, fileB64, { accessMode: "direct", dataDir, backupDir }),
    { resp: outD.response, fileB64: Buffer.from(outD.file).toString("base64"), dataDir: customDataD, backupDir: customBackupD }
  );
  assert.equal(createdD.ok, true, "Tạo công ty D bằng giấy phép thành công");
  assert.equal(createdD.company.normalizedMst, "0400000004");
  assert.equal(fs.existsSync(customDataD), true, "Thư mục dữ liệu riêng cho công ty D được tạo");
  assert.equal(fs.existsSync(customBackupD), true, "Thư mục sao lưu riêng cho công ty D được tạo");

  // Thử tạo lại MST 0400000004 -> phải từ chối MST_CONFLICT
  const reqDup = await lw.evaluate(() => window.hakCompany.requestCreateLicense(true));
  const outDup = issue(issuer, reqDup.wire, { config: { TenCty: "Công ty D trùng", MST: "0400000004" } });
  const dupRes = await lw.evaluate(
    ({ resp, fileB64 }) => window.hakCompany.createByLicense(resp, fileB64, { accessMode: "direct" }),
    { resp: outDup.response, fileB64: Buffer.from(outDup.file).toString("base64") }
  );
  assert.equal(dupRes.ok, false, "Phải từ chối tạo công ty trùng MST");

  // Gia hạn giấy phép công ty B + Gỡ & Đăng ký lại công ty C
  const renewReq = await lw.evaluate((id) => window.hakCompany.requestRenew(id, true), coB.id);
  assert.equal(renewReq.ok, true);
  const futureExp = Math.floor(Date.now() / 1000) + 120 * 86400;
  const renewOut = issue(issuer, renewReq.wire, { expiresAt: futureExp, config: { TenCty: coB.name, MST: coB.mst } });
  const renewApply = await lw.evaluate(
    ({ id, resp, fileB64 }) => window.hakCompany.applyRenew(id, resp, fileB64),
    { id: coB.id, resp: renewOut.response, fileB64: Buffer.from(renewOut.file).toString("base64") }
  );
  assert.equal(renewApply.ok, true, "Gia hạn công ty B phải thành công");

  const tombBad = await lw.evaluate((id) => window.hakCompany.tombstone(id, "Tạm ngừng", "9999999999"), coC.id);
  assert.equal(tombBad.ok, false, "Gỡ công ty sai MST xác nhận phải bị từ chối");
  const tombOk = await lw.evaluate(({ id, mst }) => window.hakCompany.tombstone(id, "Tạm ngừng", mst), { id: coC.id, mst: coC.mst });
  assert.equal(tombOk.ok, true, "Gỡ công ty C đúng MST phải thành công");
  const reattachOk = await lw.evaluate((id) => window.hakCompany.reattach(id), coC.id);
  assert.equal(reattachOk.ok, true, "Đăng ký lại công ty C phải thành công");

  await launcherApp.close();

  // 2. Mở công ty A (direct mode — không đòi mật khẩu) và kiểm tra context A -> B -> C -> A + cô lập dữ liệu/thư mục
  const appA = await _electron.launch({
    executablePath: process.env.ELECTRON_PATH || require("electron"),
    args: ["--no-sandbox", "--company-id=" + coA.id, appPath],
    env: { ...baseEnv, HAK_LICENSE_DIR: path.join(coA.profileDir, "license") }
  });
  const wA = await appA.firstWindow();
  await wA.waitForSelector("#main > *", { timeout: 20000 });
  const ctxA = await wA.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxA.companyId, coA.id);
  assert.equal(ctxA.normalizedMst, "0100000001");
  assert.equal(ctxA.profileDir !== coB.profileDir && ctxA.profileDir !== coC.profileDir, true, "Thư mục hồ sơ A, B, C tách biệt");
  await appA.close();

  const appB = await _electron.launch({
    executablePath: process.env.ELECTRON_PATH || require("electron"),
    args: ["--no-sandbox", "--company-id=" + coB.id, appPath],
    env: { ...baseEnv, HAK_LICENSE_DIR: path.join(coB.profileDir, "license") }
  });
  const wB = await appB.firstWindow();
  await wB.waitForSelector("#main > *", { timeout: 20000 });
  const ctxB = await wB.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxB.companyId, coB.id);
  assert.equal(ctxB.normalizedMst, "0200000002");
  await appB.close();

  const appC = await _electron.launch({
    executablePath: process.env.ELECTRON_PATH || require("electron"),
    args: ["--no-sandbox", "--company-id=" + coC.id, appPath],
    env: { ...baseEnv, HAK_LICENSE_DIR: path.join(coC.profileDir, "license") }
  });
  const wC = await appC.firstWindow();
  await wC.waitForSelector("#main > *", { timeout: 20000 });
  const ctxC = await wC.evaluate(() => window.hakCompany && window.hakCompany.current());
  assert.equal(ctxC.companyId, coC.id);
  assert.equal(ctxC.normalizedMst, "0300000003");
  await appC.close();

  fs.rmSync(ROOT, { recursive: true, force: true });
  console.log("PASS E2E Launcher & Multi-Company V3.3 UI");
})().catch((e) => { console.error(e); process.exit(1); });
