"use strict";

// TC-08 Windows probe. Use only a fresh GitHub-hosted runner and the test-issuer Setup EXE.
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require("playwright");
const { createO04Recovery } = require("../../main/license/recovery-o04");
const { defaultDir } = require("../../main/license/store");
const { fromPem, issue } = require("../helpers/license-issuer");

function install(setup, destination, phase) {
  const run = cp.spawnSync(setup, ["/S", "/D=" + destination], {
    windowsHide: true, windowsVerbatimArguments: true, timeout: 300000
  });
  assert.equal(run.status, 0, phase + " failed: " + (run.error || run.status));
}

async function main() {
  assert.equal(process.platform, "win32");
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
  const setup = path.resolve(process.argv[2]);
  assert.ok(fs.statSync(setup).isFile());
  const issuer = fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8"));
  const env = { ...process.env, HAK_NO_SHELL: "1" };
  delete env.HAK_LICENSE_DIR; // Use the same Windows location as Setup itself.
  const licenseDir = defaultDir(env);
  const licenseFile = path.join(licenseDir, "license.haklic");
  const marker = path.join(licenseDir, "install-pending");
  const pending = path.join(licenseDir, "pending.hakreq");
  for (const file of [licenseFile, marker, pending]) assert.equal(fs.existsSync(file), false, "Runner state must start clean");

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-activated-repair-"));
  const destination = path.join(root, "program");
  const profile = path.join(root, "profile");
  fs.mkdirSync(profile);
  env.HAK_USER_DATA = profile;
  const executable = path.join(destination, "Tinh Luong HAK.exe");
  const installationFile = path.join(profile, "installation-id");
  let app;
  try {
    install(setup, destination, "Fresh QA Setup");
    app = await _electron.launch({ executablePath: executable, env });
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true);
    const activation = await app.firstWindow();
    assert.match(activation.url(), /license\.html$/);
    await activation.locator("#wire").waitFor();
    const out = issue(issuer, await activation.locator("#wire").inputValue());
    await activation.locator("#response").fill(out.response);
    await activation.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out.file) });
    await activation.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
    const next = app.waitForEvent("window", { timeout: 60000, predicate: win => win !== activation });
    await activation.locator("#activate").click();
    const beforeWindow = await next;
    await beforeWindow.waitForSelector("#main > *");
    const before = await beforeWindow.evaluate(() => window.hakLicenseInfo.get());
    assert.equal(before.ok, true);
    assert.equal(await app.evaluate(({ safeStorage }) => safeStorage.isEncryptionAvailable()), true);
    await app.close();
    app = null;

    const licenseBytes = fs.readFileSync(licenseFile);
    assert.ok(licenseBytes.length > 0);
    assert.notEqual(licenseBytes.subarray(0, 6).toString(), "PLAIN:");
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(pending), false);
    // Packaged RC2 is disabled. Create a genuine persisted predecessor ID with the
    // real QA Recovery generator against the same profile, leaving the EXE unchanged.
    const recovery = () => createO04Recovery({
      enabled: true, publicKey: issuer.x, machine: () => before.machine, stateDir: profile
    });
    const requestedId = state => {
      const wire = state.request({ scope: "INSTALL_ADMIN", accountId: "qa-repair-fixture" });
      return JSON.parse(Buffer.from(wire.split(".")[1], "base64url")).installationId;
    };
    assert.equal(fs.existsSync(installationFile), false);
    const idBefore = requestedId(recovery());
    const idBytes = fs.readFileSync(installationFile);
    assert.equal(idBytes.toString("utf8").trim(), idBefore);

    install(setup, destination, "Same-version QA Repair");
    assert.deepEqual(fs.readFileSync(licenseFile), licenseBytes);
    assert.deepEqual(fs.readFileSync(installationFile), idBytes);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(pending), false);

    app = await _electron.launch({ executablePath: executable, env });
    const afterWindow = await app.firstWindow();
    assert.match(afterWindow.url(), /index\.html$/, "Repair must reopen without re-activation");
    await afterWindow.waitForSelector("#main > *");
    const after = await afterWindow.evaluate(() => window.hakLicenseInfo.get());
    assert.equal(after.ok, true);
    for (const field of ["product", "machine", "issuedAt", "expiresAt"]) assert.equal(after[field], before[field]);
    assert.deepEqual(fs.readFileSync(licenseFile), licenseBytes);
    assert.deepEqual(fs.readFileSync(installationFile), idBytes);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(pending), false);
    assert.equal(requestedId(recovery()), idBefore);
    console.log("PASS TC-08 QA silent Repair: genuine app-generated installationId, protected DPAPI license bytes, expiry and direct access preserved; no re-activation.");
  } finally {
    if (app) await app.close();
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
