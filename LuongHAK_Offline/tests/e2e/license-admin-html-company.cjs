"use strict";
// Liên thông với bản ĐỀ XUẤT của HTML quản trị (docs/hak-capphep/HAK-CapPhep.TinhLuong.html: thêm thông tin công ty cho Tinh Luong HAK):
// HTML cấp HAKA4 + .haksetup có công ty → app nhận, tạo hồ sơ công ty, khóa sửa. Kiểm cả đường Báo cáo ngày không bị đổi.
// Khóa người cấp THỬ tạo trong chính HTML. Chạy: xvfb-run -a node tests/e2e/license-admin-html-company.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron, chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const P = require("../../main/license/protocol");

const HTML = path.resolve(__dirname, "../../../docs/hak-capphep/HAK-CapPhep.TinhLuong.html");
const appPath = path.resolve(__dirname, "../..");
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-admco-" + n + "-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PW = "MatKhauThu-HAK-2026";

(async () => {
  const browser = await chromium.launch(), context = await browser.newContext({ acceptDownloads: true }), admin = await context.newPage();
  await admin.goto("file://" + HTML);
  await admin.locator("#issuerDetails summary").click();
  await admin.fill("#newIssuerPassword", PW); await admin.fill("#repeatIssuerPassword", PW);
  await Promise.all([admin.waitForEvent("download"), admin.click("#initializeIssuer button[type=submit]")]);
  const publicX = await admin.evaluate(() => JSON.parse(localStorage.getItem("hak-ed25519-issuer-v1")).publicKey.x);
  const issue = async (wire) => {
    await admin.fill("#requestCode", wire);
    const [download] = await Promise.all([admin.waitForEvent("download"), admin.click("#issueForm button[type=submit]")]);
    const reply = await admin.locator("#replyCode").inputValue();
    return { file: fs.readFileSync(await download.path(), "utf8"), reply };
  };

  // Đường Báo cáo ngày giữ nguyên: ô công ty/Google Sheets hiện, ô Tinh Luong ẩn, thiếu thông tin thì từ chối
  const MACHINE = Buffer.alloc(16, 9).toString("base64url");
  await admin.fill("#requestCode", P.newSession(MACHINE, "com.hakgroup.baocaongay").wire);
  assert.equal(await admin.locator("#companyDetails").isVisible(), true); assert.equal(await admin.locator("#luongDetails").isHidden(), true);
  await admin.click("#issueForm button[type=submit]");
  await admin.waitForFunction(() => /công ty/i.test(document.getElementById("issueStatus").textContent));
  console.log("PASS Đường Báo cáo ngày không đổi (ô Google Sheets hiện, ô Tinh Luong ẩn, vẫn đòi thông tin công ty)");

  // Tinh Luong: ô công ty hiện; thiếu tên/mã thì từ chối; mã sai định dạng từ chối
  await admin.fill("#requestCode", P.newSession(MACHINE, "com.hakgroup.luongoffline").wire);
  assert.equal(await admin.locator("#luongDetails").isVisible(), true); assert.equal(await admin.locator("#companyDetails").isHidden(), true);
  await admin.click("#issueForm button[type=submit]");
  await admin.waitForFunction(() => /Nhập tên công ty/.test(document.getElementById("issueStatus").textContent));
  await admin.fill("#L_TenCty", "Công ty TNHH HAK Quảng Nam"); await admin.fill("#L_MaCty", "sai ma!");
  await admin.click("#issueForm button[type=submit]");
  await admin.waitForFunction(() => /Mã công ty 2–20/.test(document.getElementById("issueStatus").textContent));
  console.log("PASS HTML đề xuất: ô công ty Tinh Luong hiện, từ chối thiếu tên hoặc mã sai định dạng");

  // Lưu công ty vào danh sách riêng của Tinh Luong rồi chọn lại
  await admin.fill("#L_MaCty", "HAKQN"); await admin.fill("#L_DiaChi", "1 Đường A, Quảng Nam"); await admin.fill("#L_MST", "4000123456");
  await admin.fill("#L_SDT", "0235 123 456"); await admin.fill("#L_NguoiDaiDien", "Nguyễn Văn A");
  await admin.click("#luongSave");
  await admin.waitForFunction(() => /Đã lưu/.test(document.getElementById("issueStatus").textContent));
  assert.equal(await admin.evaluate(() => JSON.parse(localStorage.getItem("hak-luong-company-profiles-v1")).length), 1);
  console.log("PASS Lưu công ty Tinh Luong vào danh sách riêng (không lẫn danh sách Báo cáo ngày)");

  const LIC = tmp("lic"), DATA = tmp("data");
  const launch = () => _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: publicX, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1" } });
  let app = await launch(), page = await app.firstWindow();
  await page.waitForSelector("#wire");
  const wire = await page.locator("#wire").inputValue();
  const out = await issue(wire);
  await page.fill("#response", out.reply);
  await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out.file) });
  await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await page.click("#activate");
  let work; const t0 = Date.now();
  while (!work) { work = app.windows().find((w) => /index\.html$/.test(w.url())); if (!work && Date.now() - t0 > 40000) throw new Error("app không mở sau khi duyệt"); await sleep(300); }
  await work.waitForSelector("#main > *", { timeout: 30000 });
  assert.match(await work.locator("#main").innerText(), /Công ty TNHH HAK Quảng Nam \(HAKQN\)/);
  await work.locator("[data-access-skip]").click();
  await work.waitForSelector("#nav button[data-k=home]");
  const data = await work.evaluate(() => JSON.parse(window.hakStore.load().text));
  assert.deepEqual(["Tên công ty", "Mã công ty", "Địa chỉ", "Mã số thuế", "Số điện thoại", "Người đại diện pháp luật"].map((k) => data.congty[0][k]),
    ["Công ty TNHH HAK Quảng Nam", "HAKQN", "1 Đường A, Quảng Nam", "4000123456", "0235 123 456", "Nguyễn Văn A"]);
  console.log("PASS HTML đề xuất cấp file có công ty → app kích hoạt, tạo hồ sơ công ty đúng từng trường, khóa sửa");

  // HAK đổi thông tin ở HTML → cấp lại → app cập nhật giấy phép và đổi hồ sơ công ty
  await work.locator("#nav button[data-k=backup]").click(); await work.locator('[data-sl-tab="gp"]').click();
  await work.getByRole("button", { name: "Cập nhật giấy phép…" }).click();
  await work.waitForSelector("[data-license-request]");
  const wire2 = await work.locator("[data-license-request]").inputValue();
  await admin.fill("#L_DiaChi", "99 Đường B, Đà Nẵng");
  const out2 = await issue(wire2);
  await work.fill("[data-license-response]", out2.reply);
  await work.setInputFiles("[data-license-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out2.file) });
  work.on("dialog", (d) => d.accept());
  await work.locator("#modal footer button.pri").click();
  await work.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  await sleep(500);
  assert.equal((await work.evaluate(() => JSON.parse(window.hakStore.load().text))).congty[0]["Địa chỉ"], "99 Đường B, Đà Nẵng");
  console.log("PASS HAK đổi địa chỉ ở HTML, cấp lại mã + file → app cập nhật giấy phép và đổi hồ sơ công ty");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
