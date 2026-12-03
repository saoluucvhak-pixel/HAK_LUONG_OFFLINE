"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require("playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { createService } = require("../../main/license/service");
const { createStore, plainProtector } = require("../../main/license/store");
const machine = require("../../main/license/machine");
const { newIssuer, issue } = require("../helpers/license-issuer");

const [, , dataRoot, imagePath, scenario] = process.argv;
const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-qa-external-813-"));
const appDir = path.join(__dirname, "../..");
const marker = "WS813 durable before volume detach";
const rejected = "WS813 must not acknowledge absent-volume write";
const image = {
  dismount: "Dismount-DiskImage -ImagePath $env:HAK_QA_IMAGE -ErrorAction Stop",
  mount: "Mount-DiskImage -ImagePath $env:HAK_QA_IMAGE -ErrorAction Stop | Out-Null"
};
function runVhd(action) {
  execFileSync("pwsh", ["-NoProfile", "-Command", image[action]], {
    env: { ...process.env, HAK_QA_IMAGE: imagePath }, timeout: 30000, stdio: "inherit"
  });
}
const append = (window, event) => window.evaluate((action) => {
  const loaded = window.hakStore.load();
  if (!loaded?.ok || !loaded.text) return loaded?.error || "load refused";
  const data = JSON.parse(loaded.text);
  data.auditlog.push({ luc: new Date().toISOString(), nguoi: "#local", thaoTac: action });
  return window.hakStore.save(JSON.stringify(data), window.hakStore.sig());
}, event);

(async () => {
  const reg = createCompanyRegistry(root);
  const row = reg.registerCompany({
    name: "Công ty thử ổ rời", mst: "0100000001", profileDir: dataRoot, dataDir: dataRoot, accessMode: "direct"
  });
  assert.equal(row.ok, true, JSON.stringify(row));
  const co = row.company;
  const internal = reg.registerCompany({ name: "Công ty trên ổ trong", mst: "0100000002", accessMode: "direct" });
  assert.equal(internal.ok, true);
  // Launcher can render the missing external row using a still-available default context.
  // The explicit external company process below still opens the SQLite database on the VHD.
  if (scenario !== "--missing-active") assert.equal(reg.switchCompany(internal.company.id).ok, true);
  const licenseDir = path.join(co.profileDir, "license");
  const issuer = newIssuer();
  const localService = createService({
    publicKey: issuer.x,
    store: createStore(licenseDir, plainProtector),
    machine: () => machine.fingerprint()
  });
  const { wire } = localService.request({ fresh: true });
  const out = issue(issuer, wire, { config: { TenCty: co.name, MST: co.mst } });
  localService.activate(out.response, Buffer.from(out.file));

  const env = {
    ...process.env, HAK_USER_DATA: root, HAK_LICENSE_TEST: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x,
    HAK_LICENSE_PROTECTOR: "plain", HAK_LICENSE_DIR: licenseDir, HAK_NO_SHELL: "1",
    HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0"
  };
  const launch = (active) => _electron.launch({
    executablePath: require("electron"), args: [...(active ? ["--company-id=" + co.id] : []), appDir], env
  });
  let app;
  let detached = false;
  try {
    app = await launch(true);
    let page = await app.firstWindow();
    await page.locator("#main > *").first().waitFor();
    const skip = page.getByRole("button", { name: /Bỏ qua/ });
    if (await skip.count()) await skip.first().click();
    await page.locator("#nav button[data-k=home]").waitFor();
    assert.equal(await append(page, marker), true);
    assert.ok(fs.existsSync(path.join(dataRoot, "data.sqlite")));

    runVhd("dismount");
    detached = true;
    assert.ok(!fs.existsSync(dataRoot), "Drive must actually be unavailable");
    let save;
    try { save = await append(page, rejected); }
    catch (error) { save = error.message; }
    assert.notEqual(save, true, "App acknowledged a write after dismount");
    await app.close();

    try {
      app = await launch(false);
      page = await app.firstWindow({ timeout: 12000 });
      await page.locator('[data-launcher="1"]').waitFor({ timeout: 12000 });
    } catch (err) {
      const cause = err?.message || String(err);
      throw new Error("Cold launch must open Launcher when the default profile is unavailable: " + cause);
    }
    const missing = await page.evaluate(async (id) => (await window.hakCompany.launcherList()).companies.find((company) => company.id === id)?.dirMissing, co.id);
    assert.equal(missing, true);
    await page.getByText("Tìm lại thư mục", { exact: false }).first().waitFor();
    await app.close();

    runVhd("mount");
    detached = false;
    assert.ok(fs.existsSync(dataRoot), "Fixture VHD did not return under the same drive letter");
    app = await launch(true);
    page = await app.firstWindow();
    await page.locator("#nav button[data-k=home]").waitFor();
    const audit = await page.evaluate(() => JSON.parse(window.hakStore.load().text).auditlog.map(row => row.thaoTac));
    assert.ok(audit.includes(marker));
    assert.ok(!audit.includes(rejected));
    const db = new DatabaseSync(path.join(dataRoot, "data.sqlite"), { readOnly: true });
    try {
      assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    } finally {
      db.close();
    }
    console.log("PASS TC-18 virtual attach/detach: live SQLite unavailable, refused save, launcher detected missing data, reattached with valid durable records");
  } finally {
    if (detached) runVhd("mount");
    if (app) await app.close().catch(() => {});
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch(err => { console.error(err); process.exit(1); });
