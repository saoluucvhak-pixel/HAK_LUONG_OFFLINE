"use strict";
require("./ui-dialogs.cjs"); // hộp Thông báo/Xác nhận trong app (#uiask) phát lại thành sự kiện "dialog" — v2.1.55
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { newIssuer, issue } = require("../helpers/license-issuer");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-tc18-"));
const appDir = path.resolve(__dirname, "../..");
const [, , volume, imagePath] = process.argv;
const dataDir = volume || path.join(root, "external-volume");
const dbFile = path.join(dataDir, "data.sqlite");
const off = path.join(root, "unmounted");
const marker = "TC-18 saved before disconnect";
const rejected = "TC-18 rejected after disconnect";

function changeVolume(attach) {
  if (imagePath) {
    assert.equal(process.platform, "win32");
    execFileSync("pwsh", ["-NoProfile", "-Command", attach
      ? "Mount-DiskImage -ImagePath $env:HAK_QA_VHD -ErrorAction Stop | Out-Null"
      : "Dismount-DiskImage -ImagePath $env:HAK_QA_VHD -ErrorAction Stop"], {
      env: { ...process.env, HAK_QA_VHD: imagePath }, timeout: 30000, stdio: "inherit"
    });
    return;
  }
  fs.renameSync(attach ? off : dataDir, attach ? dataDir : off);
}

const saveEvent = (page, event, baseline) => page.evaluate(({ action, baseline }) => {
  const loaded = baseline || window.hakStore.load();
  assertLoaded(loaded);
  const data = JSON.parse(loaded.text);
  data.auditlog.push({ luc: new Date().toISOString(), nguoi: "#local", thaoTac: action });
  return window.hakStore.save(JSON.stringify(data), loaded.baseSig);
  function assertLoaded(result) {
    if (!result?.ok || !result.text) throw new Error(result?.error || "Missing loaded data");
  }
}, { action: event, baseline });

async function run() {
  if (!volume) fs.mkdirSync(dataDir);
  const reg = createCompanyRegistry(root);
  const installAdmin = { username: "tc18-qa", password: "ExternalVolume@2026" };
  assert.equal(reg.setupInstallAdmin(installAdmin.username, installAdmin.password).ok, true);
  const issuer = newIssuer();
  const env = {
    ...process.env, HAK_USER_DATA: root, HAK_PICK_DIR: dataDir,
    HAK_LICENSE_TEST: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain",
    HAK_LICENSE_DIR: path.join(root, "install-license"),
    HAK_NO_SHELL: "1", HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0"
  };
  const launch = (id) => _electron.launch({
    executablePath: process.env.ELECTRON_PATH || require("electron"),
    args: ["--no-sandbox", ...(id ? ["--company-id=" + id] : ["--hak-launcher"]), appDir],
    env
  });
  let app;
  let detached = false;
  try {
    app = await launch();
    let page = await app.firstWindow();
    page.on("pageerror", (error) => console.error("TC-18 renderer:", error.message));
    page.on("dialog", (dialog) => { console.error("TC-18 dialog:", dialog.message()); void dialog.dismiss(); });
    await page.locator('[data-launcher="1"]').waitFor();
    await page.getByRole("button", { name: "+ Thêm công ty", exact: true }).click();
    await page.locator("[data-ia-user]").fill(installAdmin.username);
    await page.locator("[data-ia-pass]").fill(installAdmin.password);
    await page.getByRole("button", { name: "Xác nhận", exact: true }).click();
    const wireBox = page.locator(".dlg textarea");
    await wireBox.waitFor({ timeout: 10000 });
    const wire = await wireBox.inputValue();
    const license = issue(issuer, wire, { config: { TenCty: "Công ty gắn ổ ngoài", MST: "0100000001" } });
    await page.getByPlaceholder(/Dán mã phản hồi HAKA4/).fill(license.response);
    await page.locator('input[type="file"][accept=".haksetup"]').setInputFiles({
      name: "tc18-qa.haksetup", mimeType: "application/octet-stream", buffer: Buffer.from(license.file)
    });
    await page.getByRole("button", { name: "Chọn thư mục…", exact: true }).first().click();
    await page.getByText(dataDir, { exact: true }).waitFor();
    await page.locator(".dlg select").selectOption("direct");
    await page.locator('.dlg input[type="checkbox"]').uncheck();
    await page.getByRole("button", { name: "Tạo công ty từ giấy phép", exact: true }).click();
    await page.locator("[data-launcher-co]").waitFor();

    const [company] = reg.listCompanies();
    assert.equal(fs.realpathSync(company.dataDir), fs.realpathSync(dataDir));
    assert.notEqual(company.profileDir, company.dataDir);
    assert.ok(fs.existsSync(dbFile), "SQLite must be created in the directory selected in the wizard");
    assert.ok(!fs.existsSync(path.join(company.profileDir, "data.sqlite")), "Registry profile must not contain a shadow DB");
    assert.ok(fs.existsSync(path.join(company.profileDir, "license", "license.haklic")), "License remains in the profile");
    await app.close();

    app = await launch(company.id);
    page = await app.firstWindow();
    const home = page.locator("#nav button[data-k=home]");
    const skip = page.getByRole("button", { name: /Bỏ qua/ });
    await home.or(skip.first()).waitFor();
    if (await skip.count()) await skip.first().click();
    await home.waitFor();
    assert.equal(await saveEvent(page, marker), true);
    const baseline = await page.evaluate(() => window.hakStore.load());

    changeVolume(false);
    detached = true;
    assert.equal(fs.existsSync(dataDir), false);
    assert.match(await saveEvent(page, rejected, baseline), /thư mục dữ liệu/i);
    const lost = await page.evaluate(() => window.hakStore.load());
    assert.equal(lost?.ok, false, "Do not return cached company data as readable after detach");
    assert.ok(!fs.existsSync(dataDir), "App must not recreate the absent data directory");
    await app.close();

    app = await launch();
    page = await app.firstWindow();
    await page.locator('[data-launcher="1"]').waitFor();
    const row = page.locator("[data-launcher-co]").filter({ hasText: "Công ty gắn ổ ngoài" });
    await row.getByRole("button", { name: "Kiểm tra lại ổ dữ liệu" }).waitFor();
    assert.equal(await row.getByRole("button", { name: "Mở công ty" }).count(), 0);
    const open = await page.evaluate((id) => window.hakCompany.open(id), company.id);
    assert.equal(open.ok, false, "Main must also refuse the missing volume");
    assert.ok(!fs.existsSync(path.join(root, "data.sqlite")), "No blank fallback store");
    assert.ok(!fs.existsSync(path.join(company.profileDir, "data.sqlite")), "No profile directory fallback");
    await app.close();

    changeVolume(true);
    detached = false;
    assert.ok(fs.existsSync(dbFile));
    app = await launch(company.id);
    page = await app.firstWindow();
    await page.locator("#nav button[data-k=home]").waitFor();
    const audit = await page.evaluate(() => JSON.parse(window.hakStore.load().text).auditlog.map((row) => row.thaoTac));
    assert.ok(audit.includes(marker));
    assert.ok(!audit.includes(rejected));
    await app.close();
    app = null;
    const db = new DatabaseSync(dbFile, { readOnly: true });
    try { assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); }
    finally { db.close(); }
    console.log("PASS TC-18 " + (imagePath ? "Windows VHD" : "filesystem disconnect simulation")
      + " · wizard bound SQLite to selected directory, live save blocked on detach, launcher refused missing active store, reattach restored original records");
  } finally {
    if (detached) changeVolume(true);
    if (app) await app.close().catch(() => {});
  }
}

run().catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => fs.rmSync(root, { recursive: true, force: true }));
