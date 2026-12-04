"use strict";

// Chạy với HTML RC2 QA của FSC riêng, không sao chép issuer vào ứng dụng Lương.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { _electron, chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { createCompanyRegistry } = require("../../v33/company-registry");
const { createStore, plainProtector } = require("../../main/license/store");
const { createService } = require("../../main/license/service");
const { hashPassword, verifyPassword } = require("../../v33/password-kdf");
const { newIssuer, issue } = require("../helpers/license-issuer");

const appPath = path.resolve(__dirname, "../..");
const username = "qa-admin", otherUser = "qa-payroll";
const oldPassword = "OldCompanyQA2026", newPassword = "NewCompanyQA2026", otherPassword = "OtherCompanyQA2026";
const vaultPassword = "VaultFixtureOnly2026";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "hak-o04-company-exp-"));

const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const user = (tenDangNhap, vaiTro, password) => {
  const salt = crypto.randomBytes(16).toString("hex");
  return { id: tenDangNhap, tenDangNhap, vaiTro, salt, hash: hashPassword(password, salt), khoa: false };
};

async function main() {
  assert(process.env.FSC_RC2_HTML, "Cần đường dẫn HTML RC2 QA trong worktree FSC");
  const html = fs.readFileSync(process.env.FSC_RC2_HTML);
  const server = http.createServer((_, res) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html));
  const issuer = newIssuer(), machine = crypto.randomBytes(16).toString("base64url");
  const registry = createCompanyRegistry(root);
  assert.equal(registry.setupInstallAdmin("qa-install", "InstallFixture2026").ok, true);
  const installAdminFile = path.join(root, "install-admin.json");
  const installAdminBefore = sha256(installAdminFile);
  const company = (name, mst, expiresAt) => {
    const result = registry.registerCompany({ name, mst, accessMode: "account" });
    assert.equal(result.ok, true);
    const d = result.company, license = path.join(d.profileDir, "license");
    const svc = createService({ publicKey: issuer.x, store: createStore(license, plainProtector), machine: () => machine });
    const { wire } = svc.request({ fresh: true });
    const setup = issue(issuer, wire, { config: { TenCty: name, MST: mst }, ...(expiresAt ? { expiresAt } : {}) });
    assert.equal(svc.activate(setup.response, Buffer.from(setup.file)).ok, true);
    const doc = path.join(d.profileDir, "data.json");
    fs.writeFileSync(doc, JSON.stringify({
      schemaVersion: 2,
      congty: [{ "Tên công ty": name, "Mã số thuế": mst }],
      nguoidung: [user(username, "admin", oldPassword), user(otherUser, "ketoanluong", otherPassword)],
      nhanvien: [{ "Mã NV": "QA001", "Họ và tên": "Nhân sự giả lập" }],
      kyluong: [{ ky: "2026-11", trangThai: "closed", kq: { bangluong: [{ "Mã NV": "QA001", "Thực lĩnh": 1000000 }] } }],
      auditlog: []
    }));
    return { ...d, doc, lic: path.join(license, "license.haklic") };
  };
  const a = company("Công ty QA A", "0100000001", Math.floor(Date.now() / 1000) + 8), b = company("Công ty QA B", "0200000002");
  const bBefore = sha256(b.doc), aLicenseBefore = sha256(a.lic), bLicenseBefore = sha256(b.lic);
  let browser, app;
  try {
    await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
    const issuerPage = await browser.newPage({ acceptDownloads: true });
    await issuerPage.goto("http://127.0.0.1:" + server.address().port + "/#recovery");
    const at = (id) => issuerPage.locator("#" + id);
    await at("rqNew").fill(vaultPassword);
    await at("rqRepeat").fill(vaultPassword);
    await at("rqKeyForm").getByRole("button").click();
    await at("rqPublic").waitFor();
    const download = issuerPage.waitForEvent("download");
    await at("rqPublic").click();
    const keyFile = path.join(root, "public-fixture.jwk");
    await (await download).saveAs(keyFile);
    const recoveryKey = read(keyFile).x;

    await new Promise((r) => setTimeout(r, 9000)); // giấy phép công ty A đã hết hạn
    app = await _electron.launch({
      executablePath: process.env.ELECTRON_PATH || require("electron"),
      args: ["--no-sandbox", "--company-id=" + a.id, appPath],
      env: {
        ...process.env, HAK_USER_DATA: root, HAK_LICENSE_TEST: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x,
        HAK_O04_QA_PUBLIC_KEY: recoveryKey, HAK_O04_QA: "1", HAK_LICENSE_PROTECTOR: "plain",
        HAK_LICENSE_MACHINE_OVERRIDE: machine, HAK_SQLITE_EXPORT_SYNC: "1", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_NO_SHELL: "1"
      }
    });
    const gate = await app.firstWindow();
    assert.match(gate.url(), /license\.html$/, "hết hạn → cổng kích hoạt");
    await gate.locator("#recovery").waitFor({ state: "visible" });
    const nextWindow = app.waitForEvent("window", { timeout: 60000, predicate: (w) => w !== gate });
    await gate.locator("#recovery").click();
    const page = await nextWindow;
    page.setDefaultTimeout(10000);
    await page.waitForSelector("#main [data-expired-recovery]");
    const status = await page.evaluate(() => window.hakRecoveryO04.companyStatus());
    assert.equal(status.enabled, true, JSON.stringify(status));
    assert.equal(await page.evaluate(() => window.hakRecoveryO04.requestCompany("qa-payroll")).then(r => r.ok), false);
    const priorSession = await page.evaluate(({ username, oldPassword }) => window.hakStore.login(username, oldPassword), { username, oldPassword });
    assert.equal(priorSession.ok, false, "hết hạn: không đăng nhập được kể cả đúng mật khẩu");
    const before = read(a.doc);
    await page.getByRole("button", { name: "Quên mật khẩu quản trị công ty (QA)" }).click();
    await page.locator('#main [data-f="u"]').fill(username);
    await page.getByRole("button", { name: "Tạo mã yêu cầu" }).click();
    const wire = await page.locator("[data-o04-company-wire]").inputValue();
    assert.match(wire, /^HAKR1\./);
    const { scope } = JSON.parse(Buffer.from(wire.split(".")[1], "base64url"));
    assert.deepEqual(scope, { accountId: username, companyId: a.id, databaseId: a.databaseId, kind: "COMPANY_ADMIN", mst: a.mst });

    await at("rqWire").fill(wire);
    await at("rqInspect").click();
    await at("rqChannel").selectOption({ index: 1 });
    await at("rqOperator").fill("Nhân viên kiểm thử");
    await at("rqReason").fill("Đối chiếu Company Admin QA");
    await at("rqVerified").setChecked(true);
    await at("rqPassword").fill(vaultPassword);
    await at("rqSign").click();
    await at("rqReply").waitFor();
    const response = await at("rqReply").inputValue();
    assert.match(response, /^HAKRA1\./);

    await page.locator('#main [data-f="r"]').fill(response);
    await page.locator('#main [data-f="p"]').fill(newPassword);
    await page.locator('#main [data-f="p2"]').fill("KhongKhop2026");
    await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
    await page.getByText(/Hai lần nhập mật khẩu không khớp/).waitFor();
    assert(verifyPassword(oldPassword, read(a.doc).nguoidung[0]));
    await page.locator('#main [data-f="p2"]').fill(newPassword);
    await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
    await page.waitForSelector("#main [data-expired-recovery]");

    assert.equal(await page.evaluate(() => window.hakStore.authState().ok), false, "Không có phiên nào");
    assert.equal(await page.evaluate(({ username, oldPassword }) => window.hakStore.login(username, oldPassword).ok, { username, oldPassword }), false);
    assert.equal(await page.evaluate(({ username, newPassword }) => window.hakStore.login(username, newPassword).ok, { username, newPassword }), false, "đặt lại xong vẫn chưa mở nghiệp vụ khi hết hạn");
    const replay = await page.evaluate(({ response, username, newPassword }) => window.hakRecoveryO04.applyCompany({
      response, username, password: newPassword, confirmPassword: newPassword
    }), { response, username, newPassword });
    assert.equal(replay.ok, false);
    assert.match(replay.error, /đã được sử dụng/);
    assert(verifyPassword(newPassword, read(a.doc).nguoidung.find(u => u.tenDangNhap === username)), "mật khẩu mới đã được lưu");
    assert.equal(Object.hasOwn(read(a.doc), "_o04CompanyReceipts"), false, "Journal phục hồi tách khỏi kho dữ liệu");
    const after = read(a.doc);
    assert.deepEqual(after.nguoidung.find(u => u.tenDangNhap === otherUser), before.nguoidung.find(u => u.tenDangNhap === otherUser));
    for (const table of ["nhanvien", "kyluong", "congty"]) assert.deepEqual(after[table], before[table]);
    assert.equal(after.auditlog.filter(r => r.thaoTac === "AUTH_RESET_BY_O04").length, 1);
    assert.equal(sha256(a.lic), aLicenseBefore);
    assert.equal(sha256(b.lic), bLicenseBefore);
    assert.equal(sha256(b.doc), bBefore);
    assert.equal(sha256(installAdminFile), installAdminBefore);
    console.log("PASS RC-44/TC-54/LC-23 COMPANY_ADMIN khi giấy phép hết hạn: Electron → HTML FSC RC2 QA → Electron; mật khẩu đổi, nghiệp vụ vẫn khóa, replay bị chặn, giấy phép/đồng hồ/hồ sơ ngoài phạm vi giữ nguyên.");
    await app.close();
    app = null;
  } finally {
    if (app) await app.close();
    if (browser) await browser.close();
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(root, { recursive: true, force: true }));
