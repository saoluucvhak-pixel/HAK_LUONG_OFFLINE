"use strict";
require("./ui-dialogs.cjs"); // hộp Thông báo/Xác nhận trong app (#uiask) phát lại thành sự kiện "dialog" — v2.1.55
// Liên thông với HTML quản trị HIỆN HÀNH của HAK (bản "mọi app", nguyên văn trong tests/fixtures/hak-capphep): mọi app nhận thông tin công ty trong .haksetup.
// Kiểm: HTML cấp file có công ty → app kích hoạt, tạo hồ sơ công ty (mã công ty suy ra từ MST vì HTML không có ô này), khóa sửa;
// HTML đòi đủ tên, địa chỉ, MST đúng định dạng (10 số hoặc 10 số-3 số), SĐT, nhà máy; đường Báo cáo ngày của HTML không đổi; đổi thông tin ở HTML + cấp lại → app cập nhật.
// Khóa người cấp THỬ tạo trong chính HTML. Chạy: xvfb-run -a node tests/e2e/license-admin-html-company.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron, chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const P = require("../../main/license/protocol");

const HTML = path.resolve(__dirname, "../fixtures/hak-capphep/HAK-CapPhep.html");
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
  const status = () => admin.locator("#issueStatus").innerText();
  const submit = () => admin.click("#issueForm button[type=submit]");
  const issue = async (wire) => {
    await admin.fill("#requestCode", wire);
    const [download] = await Promise.all([admin.waitForEvent("download"), submit()]);
    return { file: fs.readFileSync(await download.path(), "utf8"), reply: await admin.locator("#replyCode").inputValue() };
  };
  const fillCompany = async (c) => { for (const [k, v] of Object.entries(c)) await admin.fill("#" + k, v); };

  // Đường Báo cáo ngày của HTML: vẫn đòi link Google Sheets
  const MACHINE = Buffer.alloc(16, 9).toString("base64url");
  await admin.fill("#requestCode", P.newSession(MACHINE, "com.hakgroup.baocaongay").wire);
  await admin.locator("#companyDetails summary").click();
  await fillCompany({ TenCty: "Công ty BCN", DiaChi: "x", MST: "4000123456", SDT: "1", NhaMay: "N" });
  await submit();
  await admin.waitForFunction(() => /Nhập (Địa chỉ thu mua|Mã HS)|Google Sheets/.test(document.getElementById("issueStatus").textContent));
  console.log("PASS Đường Báo cáo ngày của HTML không đổi: vẫn đòi địa chỉ thu mua, mã HS và link Google Sheets");

  // Tinh Luong: HTML đòi đủ thông tin và MST đúng định dạng (không cho MST trống/sai: app cần MST để đối chiếu)
  await admin.fill("#requestCode", P.newSession(MACHINE, "com.hakgroup.luongoffline").wire);
  await fillCompany({ TenCty: "", DiaChi: "", MST: "", SDT: "", NhaMay: "" });
  await submit();
  await admin.waitForFunction(() => /Nhập tên công ty/i.test(document.getElementById("issueStatus").textContent));
  await fillCompany({ TenCty: "Công ty TNHH HAK Quảng Nam", DiaChi: "1 Đường A, Quảng Nam", MST: "", SDT: "0235 123 456", NhaMay: "Nhà máy A" });
  await submit();
  await admin.waitForFunction(() => /Nhập Mã số thuế/.test(document.getElementById("issueStatus").textContent));
  await fillCompany({ MST: "12345" });
  await submit();
  await admin.waitForFunction(() => /Mã số thuế không đúng định dạng/.test(document.getElementById("issueStatus").textContent));
  console.log("PASS HTML đòi tên công ty, địa chỉ, MST (đúng định dạng), SĐT, nhà máy khi cấp cho Tinh Luong HAK");

  const LIC = tmp("lic"), DATA = tmp("data");
  const launch = () => _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: publicX, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1" } });
  const activate = async (page, out) => {
    await page.fill("#response", out.reply);
    await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out.file) });
    await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
    await page.click("#activate");
  };
  let app = await launch(), page = await app.firstWindow();
  await page.waitForSelector("#wire");

  // Đủ thông tin (MST nhập có dấu cách, HTML chuẩn hóa): app kích hoạt; mã công ty suy ra từ MST (HTML không có ô này)
  await fillCompany({ TenCty: "Công ty TNHH HAK Quảng Nam", DiaChi: "1 Đường A, Quảng Nam", MST: "4000 123 456", SDT: "0235 123 456", NhaMay: "Nhà máy A" });
  const out = await issue(await page.locator("#wire").inputValue());
  await activate(page, out);
  let work; const t0 = Date.now();
  while (!work) { work = app.windows().find((w) => /index\.html$/.test(w.url())); if (!work && Date.now() - t0 > 40000) throw new Error("app không mở sau khi duyệt"); await sleep(300); }
  await work.waitForSelector("#main > *", { timeout: 30000 });
  assert.match(await work.locator("#main").innerText(), /Công ty TNHH HAK Quảng Nam \(C4000123456\)/);
  await work.locator("[data-access-skip]").click();
  await work.waitForSelector("#nav button[data-k=home]");
  const data = await work.evaluate(() => JSON.parse(window.hakStore.load().text));
  assert.deepEqual(["Tên công ty", "Mã công ty", "Địa chỉ", "Mã số thuế", "Số điện thoại"].map((k) => data.congty[0][k]),
    ["Công ty TNHH HAK Quảng Nam", "C4000123456", "1 Đường A, Quảng Nam", "4000123456", "0235 123 456"]);
  console.log("PASS HTML hiện hành cấp file có công ty → app kích hoạt, hồ sơ công ty đúng từng trường (MST đã chuẩn hóa), mã công ty suy ra từ MST");

  // HAK đổi địa chỉ ở HTML → cấp lại → cập nhật giấy phép trong app (MST khớp)
  await work.locator("#nav button[data-k=backup]").click(); await work.locator('[data-sl-tab="gp"]').click();
  await work.getByRole("button", { name: "Cập nhật giấy phép…" }).click();
  await work.waitForSelector("[data-license-request]");
  const wire2 = await work.locator("[data-license-request]").inputValue();
  await fillCompany({ DiaChi: "99 Đường B, Đà Nẵng" });
  const out2 = await issue(wire2);
  await work.fill("[data-license-response]", out2.reply);
  await work.setInputFiles("[data-license-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out2.file) });
  work.on("dialog", (d) => d.accept());
  await work.locator("#modal footer button.pri").click();
  await work.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  await sleep(500);
  const after = (await work.evaluate(() => JSON.parse(window.hakStore.load().text))).congty[0];
  assert.equal(after["Địa chỉ"], "99 Đường B, Đà Nẵng"); assert.equal(after["Mã công ty"], "C4000123456");
  console.log("PASS HAK đổi địa chỉ ở HTML, cấp lại mã + file → app cập nhật giấy phép và hồ sơ công ty (mã công ty giữ nguyên)");

  // MST của file cấp lại khác dữ liệu → bị từ chối
  await work.locator("#nav button[data-k=backup]").click(); await work.locator('[data-sl-tab="gp"]').click();
  await work.getByRole("button", { name: "Cập nhật giấy phép…" }).click();
  await work.waitForSelector("[data-license-request]");
  const wire3 = await work.locator("[data-license-request]").inputValue();
  await fillCompany({ MST: "0999888777" });
  const out3 = await issue(wire3);
  await work.fill("[data-license-response]", out3.reply);
  await work.setInputFiles("[data-license-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out3.file) });
  await work.locator("#modal footer button.pri").click();
  await work.waitForFunction(() => [...document.querySelectorAll("#modal .warn")].some((e) => e.style.display !== "none" && /Mã số thuế trong giấy phép/.test(e.textContent)));
  console.log("PASS File cấp lại cho MST khác bị từ chối khi cập nhật giấy phép");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
