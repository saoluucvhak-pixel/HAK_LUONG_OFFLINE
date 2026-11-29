"use strict";
// Kiểm BẢN PHÁT HÀNH đã đóng gói (khóa HAK chính thức): chưa kích hoạt thì chặn, khóa thử/biến môi trường không mở được, policy.json trong asar là bản phát hành.
// Chạy: node tests/e2e/license-packaged.cjs --exe <đường dẫn exe của app đã đóng gói / đã cài>    (CI Windows; không cần khóa riêng của HAK)
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { newIssuer, issue } = require("../helpers/license-issuer");

const argv = process.argv.slice(2), exe = path.resolve(argv[argv.indexOf("--exe") + 1] || "");
const OFFICIAL_X = "aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E";
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-pkg-" + n + "-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (n) => console.log("PASS " + n);

(async () => {
  assert.ok(fs.existsSync(exe), "không thấy exe: " + exe);
  // 1. policy.json trong bản đóng gói phải là bản phát hành
  const asarFile = path.join(path.dirname(exe), "resources", "app.asar");
  if (fs.existsSync(asarFile)) {
    const policy = JSON.parse(require("@electron/asar").extractFile(asarFile, path.join("main", "license", "policy.json")).toString("utf8"));
    assert.deepEqual(policy, { publicKey: OFFICIAL_X, qa: false });
    ok("policy.json trong app.asar: khóa công khai HAK, qa=false");
  }
  const DATA = tmp("data"), LIC = tmp("lic"), tester = newIssuer();
  // Cố tình đặt các biến "thử nghiệm": bản đóng gói phải bỏ qua hết
  const env = { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: tester.x, HAK_LICENSE_PROTECTOR: "plain", HAK_LICENSE_TEST: "1", HAK_LICENSE_MACHINE_OVERRIDE: "AAAAAAAAAAAAAAAAAAAAAA", HAK_NO_SHELL: "1" };
  const app = await _electron.launch({ executablePath: exe, args: [], env });
  const page = await app.firstWindow();
  await page.waitForSelector("#app-name");
  assert.match(page.url(), /license\.html$/);
  if (process.platform !== "win32" && await page.locator("#fatal").isVisible({ timeout: 4000 }).catch(() => false)) {
    // Linux không có kho bảo vệ (keyring): app phải TỪ CHỐI (fail-closed), không hạ xuống lưu dạng rõ. Windows (DPAPI) luôn có nên không vào nhánh này.
    assert.match(await page.locator("#fatal").innerText(), /kho lưu trữ bảo vệ/);
    assert.ok(app.windows().every((w) => /license\.html$/.test(w.url())));
    assert.deepEqual(fs.readdirSync(DATA).filter((f) => /^data\.|^backups$/.test(f)), []);
    assert.deepEqual(fs.existsSync(LIC) ? fs.readdirSync(LIC) : [], [], "không ghi gì ra đĩa khi không có kho bảo vệ");
    ok("Không có kho bảo vệ của hệ điều hành: app từ chối kích hoạt, không lưu dạng rõ, không mở dữ liệu (Linux)");
    await Promise.race([app.close(), sleep(15000)]).catch(() => {});
    process.exit(0);
  }
  await page.waitForSelector("#wire");
  assert.ok(app.windows().every((w) => /license\.html$/.test(w.url())), "chỉ có màn kích hoạt");
  assert.deepEqual(fs.readdirSync(DATA).filter((f) => /^data\.|^backups$/.test(f)), [], "chưa kích hoạt thì không mở kho dữ liệu");
  const wire = await page.locator("#wire").inputValue();
  assert.ok(wire.startsWith("HAK4."));
  const request = JSON.parse(Buffer.from(wire.slice(5), "base64url").toString("utf8"));
  assert.equal(request.product, "com.hakgroup.luongoffline");
  assert.notEqual(request.machine, "AAAAAAAAAAAAAAAAAAAAAA", "bản đóng gói bỏ qua HAK_LICENSE_MACHINE_OVERRIDE");
  assert.match(await page.locator("#app-name").innerText(), /Tinh Luong HAK/);
  ok("Mở trực tiếp bản đóng gói chưa kích hoạt: chỉ màn kích hoạt, mã HAK4 đúng mã app, không mở dữ liệu");

  // 2. Phản hồi ký bằng khóa thử (không phải khóa HAK) phải bị từ chối dù đã đặt HAK_LICENSE_TEST_PUBKEY
  const forged = issue(tester, wire);
  await page.fill("#response", forged.response);
  await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(forged.file) });
  await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await page.click("#activate");
  await page.waitForSelector("#error:not([hidden])");
  assert.match(await page.locator("#error").innerText(), /chữ ký/);
  assert.ok(app.windows().every((w) => /license\.html$/.test(w.url())));
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), false);
  ok("Bản phát hành từ chối giấy phép ký bằng khóa lạ/khóa thử");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
