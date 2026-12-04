"use strict";

// Không lặp lại issuer RC2 E2E. Bài này chỉ dùng chữ ký fixture để đưa đúng yêu cầu
// đang chờ vào cửa sổ Electron thật và ép lỗi từng đích ghi trên kho QA riêng.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { canon, kidOfPublicKey, DOMAIN_RESPONSE } = require("../../main/license/recovery-o04");
const { verifyPassword } = require("../../v33/password-kdf");
const { newIssuer } = require("../helpers/license-issuer");

const appPath = path.resolve(__dirname, "../..");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-install-faults-"));
const username = "qa-install", oldPassword = "OldInstall2026", newPassword = "NewInstall2026", lastPassword = "LastInstall2026";
const admin = path.join(root, "install-admin.json"), pending = path.join(root, "o04-pending.json");
const consumed = path.join(root, "o04-consumed.json"), journal = path.join(root, "o04-journal.jsonl");
const issuer = newIssuer();

function sign(wire) {
  const req = JSON.parse(Buffer.from(wire.split(".")[1], "base64url"));
  assert.equal(req.scope.kind, "INSTALL_ADMIN");
  assert.equal(req.scope.accountId, username);
  const t = Math.floor(Date.now() / 1000);
  const body = canon({
    v: 1, type: "recovery-response", kid: kidOfPublicKey(issuer.x), responseId: crypto.randomBytes(16).toString("base64url"),
    requestHash: crypto.createHash("sha256").update(wire).digest("base64url"),
    product: req.product, purpose: req.purpose, machine: req.machine, installationId: req.installationId, requestId: req.requestId,
    scope: req.scope, issuedAt: t, expiresAt: t + 600
  });
  const sig = crypto.sign(null, Buffer.from(DOMAIN_RESPONSE + body), issuer.privateKey);
  return "HAKRA1." + Buffer.from(body).toString("base64url") + "." + sig.toString("base64url");
}

async function main() {
  const registry = createCompanyRegistry(root);
  assert.equal(registry.setupInstallAdmin(username, oldPassword).ok, true);
  assert.equal(registry.registerCompany({ name: "Company fixture", mst: "0100000001" }).ok, true);
  const read = file => fs.readFileSync(file, "utf8");
  let app, page;
  try {
    const start = async () => {
      app = await _electron.launch({
        executablePath: process.env.ELECTRON_PATH || require("electron"),
        args: ["--no-sandbox", "--hak-launcher", appPath],
        env: {
          ...process.env, HAK_USER_DATA: root, HAK_LICENSE_DIR: path.join(root, "qa-license"),
          HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain", HAK_O04_QA: "1",
          HAK_LICENSE_MACHINE_OVERRIDE: "install-admin-fault-fixture", HAK_NO_SHELL: "1"
        }
      });
      page = await app.firstWindow();
      await page.waitForSelector("[data-launcher]");
    };
    const restart = async () => {
      await app.close();
      app = null;
      await start();
    };
    const fault = (target) => app.evaluate((_, fullPath) => {
      const nativeFs = process.getBuiltinModule("node:fs"), rename = nativeFs.renameSync;
      nativeFs.renameSync = function (from, to) {
        if (to === fullPath) throw Object.assign(new Error("ENOSPC fixture"), { code: "ENOSPC" });
        return rename.call(this, from, to);
      };
    }, target);
    const request = async () => {
      const req = await page.evaluate(() => window.hakRecoveryO04.request("INSTALL_ADMIN", ""));
      assert.equal(req.ok, true, req.error);
      return sign(req.request);
    };
    const apply = (response, password, confirmation) => page.evaluate(({ response, password, confirmation, username }) =>
      window.hakRecoveryO04.resetInstallAdmin(response, username, password, confirmation), { response, password, confirmation, username });
    const login = (password) => page.evaluate(({ username, password }) =>
      window.hakCompany.loginInstallAdmin(username, password), { username, password });
    const hasSession = () => page.evaluate(() => window.hakCompany.installAdminSession()).then(r => r.active);

    await start();
    await page.locator("[data-launcher]").getByRole("button", { name: /Thêm công ty/ }).click();
    await page.getByRole("button", { name: /Quên mật khẩu Install Admin/ }).click();
    const recovery = page.locator("#modal");
    const first = sign(await recovery.locator("textarea[readonly]").inputValue());
    const initialAdmin = read(admin), initialPending = read(pending);
    const recoveryFiles = [admin, pending, consumed, journal, ...["o04-grants.json", "o04-recovery-audit.jsonl", "o04-clock.json"].map(name => path.join(root, name))];
    const snapshot = () => recoveryFiles.map(file => fs.existsSync(file) ? read(file) : null);
    const beforeConfirmation = snapshot();
    await recovery.getByPlaceholder(/Dán phản hồi HAKRA1/).fill(first);
    await recovery.getByLabel("Mật khẩu Install Admin mới").fill(newPassword);
    await recovery.getByLabel("Nhập lại mật khẩu mới").fill(lastPassword);
    await recovery.getByRole("button", { name: "Đặt lại mật khẩu" }).click();
    await recovery.getByText(/Hai lần nhập mật khẩu không khớp/).waitFor();
    assert.deepEqual(snapshot(), beforeConfirmation, "Giao diện phải giữ nguyên trạng thái khi nhập lệch");
    for (const confirmation of [lastPassword, undefined]) {
      const rejected = await apply(first, newPassword, confirmation);
      assert.equal(rejected.ok, false);
      assert.match(rejected.error, /Hai lần nhập mật khẩu không khớp/);
      assert.deepEqual(snapshot(), beforeConfirmation, "IPC phải giữ nguyên trạng thái nếu xác nhận lệch hoặc thiếu");
    }
    console.log("PASS RC-34 INSTALL_ADMIN: nhập lệch tại giao diện hoặc nhập lệch, thiếu xác nhận tại IPC đều giữ nguyên hồ sơ và phản hồi vẫn dùng được.");
    await fault(admin);
    const failedCredential = await apply(first, newPassword, newPassword);
    assert.equal(failedCredential.ok, false);
    assert.match(failedCredential.error, /ENOSPC/);
    assert.equal(read(admin), initialAdmin, "Lỗi credential phải giữ mật khẩu cũ");
    assert.equal(read(pending), initialPending, "Lỗi credential phải giữ yêu cầu đang chờ");
    assert.equal(fs.existsSync(consumed), false);
    assert.equal(fs.readdirSync(root).some(name => name.startsWith("install-admin.json.tmp-")), false);

    await restart();
    assert.equal((await login(oldPassword)).ok, true);
    const firstRetry = await apply(first, newPassword, newPassword);
    assert.equal(firstRetry.ok, true, firstRetry.error);
    assert.equal(firstRetry.cleanupPending, false);
    assert.equal(await hasSession(), false);
    assert.equal((await login(oldPassword)).ok, false);
    assert.equal((await login(newPassword)).ok, true);
    console.log("PASS RC-38 INSTALL_ADMIN credential ENOSPC: hồ sơ cũ giữ nguyên, khởi động lại dùng cùng phản hồi thành công.");

    const second = await request(), indexBefore = read(consumed);
    await fault(consumed);
    const partialCleanup = await apply(second, lastPassword, lastPassword);
    assert.equal(partialCleanup.ok, true, partialCleanup.error);
    assert.equal(partialCleanup.cleanupPending, true);
    assert.equal(await hasSession(), false);
    assert.equal(read(consumed), indexBefore);
    const committedAdmin = read(admin);
    assert(verifyPassword(lastPassword, JSON.parse(committedAdmin)));
    assert.match(read(journal), /"state":"COMMITTED"/);

    await restart();
    const replay = await apply(second, "ReplayRejected2026", "ReplayRejected2026");
    assert.equal(replay.ok, false);
    assert.match(replay.error, /đã được sử dụng/);
    assert.equal(read(admin), committedAdmin, "Không ghi đè credential đã commit khi sửa chỉ mục consume");
    assert.notEqual(read(consumed), indexBefore);
    assert.equal((await login(newPassword)).ok, false);
    assert.equal((await login(lastPassword)).ok, true);
    console.log("PASS RC-38 INSTALL_ADMIN consume ENOSPC: khởi động lại hoàn tất chỉ mục, chống replay, mật khẩu đã commit giữ nguyên.");
  } finally {
    if (app) await app.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(root, { recursive: true, force: true }));
