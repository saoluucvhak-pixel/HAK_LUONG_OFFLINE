"use strict";
// Electron QA trên Linux. Dùng /dev/full chỉ cho journal trong hồ sơ tạo riêng để nhận ENOSPC thật.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { newIssuer } = require("../helpers/license-issuer");

const appPath = path.resolve(__dirname, "../..");
const fullDevice = "/dev/full";

async function run() {
  if (process.platform !== "linux" || !fs.existsSync(fullDevice)) {
    console.log("SKIP RC-38: cần Linux và /dev/full");
    return;
  }

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-rc38-enospc-"));
  let app;
  try {
    const registry = createCompanyRegistry(root);
    assert.equal(registry.setupInstallAdmin("qa-rc38", "RecoveryQA@2026").ok, true);
    assert.equal(registry.registerCompany({ name: "QA RC-38", mst: "0100000001", accessMode: "direct" }).ok, true);
    app = await _electron.launch({
      executablePath: process.env.ELECTRON_PATH || require("electron"),
      args: ["--no-sandbox", "--hak-launcher", appPath],
      env: {
        ...process.env,
        HAK_USER_DATA: root,
        HAK_LICENSE_DIR: path.join(root, "qa-license"),
        HAK_LICENSE_TEST: "1",
        HAK_LICENSE_TEST_PUBKEY: newIssuer().x,
        HAK_LICENSE_PROTECTOR: "plain",
        HAK_O04_QA: "1",
        HAK_NO_SHELL: "1"
      }
    });

    const page = await app.firstWindow();
    await page.waitForSelector("[data-launcher='1']");
    const prepared = await page.evaluate(() => window.hakRecoveryO04.request("INSTALL_ADMIN", ""));
    assert.equal(prepared?.ok, true);
    const pendingFile = path.join(root, "o04-pending.json");
    const adminFile = path.join(root, "install-admin.json");
    const registryFile = path.join(root, "companies.json");
    const journalFile = path.join(root, "o04-journal.jsonl");
    const savedJournal = journalFile + ".before";
    const [oldPending, oldAdmin, oldRegistry, oldJournal] = [pendingFile, adminFile, registryFile, journalFile].map((file) => fs.readFileSync(file));
    fs.renameSync(journalFile, savedJournal);
    fs.symlinkSync(fullDevice, journalFile);

    await page.getByRole("button", { name: "Thêm công ty" }).click();
    await page.getByRole("button", { name: "Quên mật khẩu Install Admin (O04 HAKR1)" }).click();
    await page.getByText(/ENOSPC|no space left/).waitFor();
    assert.equal(await page.getByText("Mã yêu cầu HAKR1 (hiệu lực 24h)").count(), 0);
    assert.deepEqual(fs.readFileSync(adminFile), oldAdmin, "Mật khẩu thay đổi dù yêu cầu thất bại");
    assert.deepEqual(fs.readFileSync(registryFile), oldRegistry, "Danh sách công ty thay đổi dù yêu cầu thất bại");
    assert.deepEqual(fs.readFileSync(savedJournal), oldJournal, "Nhật ký trước lỗi bị thay đổi");
    assert.deepEqual(fs.readFileSync(pendingFile), oldPending, "Yêu cầu đã phát bị ghi đè khi chuẩn bị yêu cầu mới thất bại");
    assert.equal(fs.readdirSync(root).some((name) => name.startsWith("o04-pending.json.tmp-")), false);

    fs.unlinkSync(journalFile);
    fs.renameSync(savedJournal, journalFile);
    const replacement = await page.evaluate(() => window.hakRecoveryO04.request("INSTALL_ADMIN", ""));
    assert.equal(replacement?.ok, true);
    assert.notEqual(replacement.request, prepared.request);
    console.log("PASS RC-38 Electron: ENOSPC khi ghi journal O04 không hủy yêu cầu trước và cho phép thử lại");
  } finally {
    if (app) await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

run().catch((err) => { console.error(err); process.exitCode = 1; });
