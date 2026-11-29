"use strict";
// Liên thông với HTML quản trị THẬT của HAK (HAK-CapPhep.html, bản sao nguyên văn trong tests/fixtures/hak-capphep) trên Chromium:
// tạo khóa người cấp THỬ trong trình duyệt → app (Electron) nhận khóa công khai thử → HTML cấp phản hồi + file .haksetup cho mã yêu cầu của app → app mở sau khi duyệt.
// Không dùng khóa HAK thật. Chạy: xvfb-run -a node tests/e2e/license-admin-html.cjs
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron, chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const HTML = path.resolve(__dirname, "../fixtures/hak-capphep/HAK-CapPhep.html");
const PINNED_SHA256 = "c6137861d324f33d7cc4b610c54c9a33425e1809606ad4d01a90dd3649f94713";
const appPath = path.resolve(__dirname, "../..");
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-admin-" + n + "-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  assert.equal(crypto.createHash("sha256").update(fs.readFileSync(HTML)).digest("hex"), PINNED_SHA256, "HTML quản trị đã đổi so với bản đã ghim — cập nhật bản sao + SHA-256 sau khi HAK xác nhận");
  const browser = await chromium.launch(), context = await browser.newContext({ acceptDownloads: true }), admin = await context.newPage();
  await admin.goto("file://" + HTML);
  // Tạo khóa người cấp THỬ bằng chính giao diện của HTML (mật khẩu ≥ 12 ký tự)
  await admin.locator("#issuerDetails summary").click();
  await admin.fill("#newIssuerPassword", "MatKhauThu-HAK-2026");
  await admin.fill("#repeatIssuerPassword", "MatKhauThu-HAK-2026");
  const [keyDownload] = await Promise.all([admin.waitForEvent("download"), admin.click("#initializeIssuer button[type=submit]")]);
  assert.match(keyDownload.suggestedFilename(), /\.hakkey$/);
  const publicX = await admin.evaluate(() => JSON.parse(localStorage.getItem("hak-ed25519-issuer-v1")).publicKey.x);
  assert.equal(Buffer.from(publicX, "base64url").length, 32);
  assert.notEqual(publicX, "aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E", "đây là khóa THỬ, không phải khóa HAK");
  console.log("PASS HTML quản trị tạo khóa người cấp thử (Ed25519)");

  const LIC = tmp("lic"), DATA = tmp("data");
  const launch = () => _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: publicX, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1" } });
  let app = await launch(), page = await app.firstWindow();
  await page.waitForSelector("#wire");
  const wire = await page.locator("#wire").inputValue();

  // Dán mã yêu cầu của app vào HTML quản trị và cấp phép
  if (await admin.locator("#unlockIssuerPassword").isVisible()) await admin.fill("#unlockIssuerPassword", "MatKhauThu-HAK-2026"); // khóa vừa tạo đã mở sẵn trong phiên
  await admin.fill("#requestCode", wire);
  assert.match(await admin.locator("#requestSummary").innerText(), /com\.hakgroup\.luongoffline/);
  // HTML hiện hành (bản "mọi app"): mọi app đều nhận thông tin công ty trong .haksetup; tên công ty bắt buộc, MST để app đối chiếu dữ liệu
  assert.equal(await admin.locator("#companyDetails").isVisible(), true);
  await admin.locator("#companyDetails summary").click();
  for (const [k, v] of Object.entries({ TenCty: "Công ty TNHH HAK Thử", DiaChi: "1 Đường A", MST: "4000123456", SDT: "0235123456", NhaMay: "Nhà máy A" })) await admin.fill("#" + k, v); // HTML đòi đủ các ô này cho mọi app
  const [download] = await Promise.all([admin.waitForEvent("download"), admin.click('#issueForm button[type=submit]')]);
  assert.equal(download.suggestedFilename(), "HAK-CaiDat.haksetup");
  const file = fs.readFileSync(await download.path(), "utf8");
  await admin.waitForSelector("#replyPanel:not([hidden])");
  const reply = await admin.locator("#replyCode").inputValue();
  assert.ok(reply.startsWith("HAKA4."));
  console.log("PASS HTML quản trị cấp HAKA4 + .haksetup cho mã yêu cầu của app");

  // Từ chối: mã phản hồi + file của người cấp này nhưng cho yêu cầu khác (cấp cho wire mới rồi dùng nhầm cho wire cũ)
  await page.click("#renew");
  await page.waitForFunction((old) => document.getElementById("wire").value !== old, wire);
  await page.fill("#response", reply);
  await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(file) });
  await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await page.click("#activate");
  await page.waitForSelector("#error:not([hidden])");
  assert.equal(app.windows().filter((w) => /index\.html$/.test(w.url())).length, 0);
  console.log("PASS Phản hồi cấp cho mã yêu cầu cũ bị từ chối sau khi tạo mã mới");

  // Cấp lại cho mã mới và kích hoạt thật
  const wire2 = await page.locator("#wire").inputValue();
  await admin.fill("#requestCode", wire2);
  const [download2] = await Promise.all([admin.waitForEvent("download"), admin.click('#issueForm button[type=submit]')]);
  const file2 = fs.readFileSync(await download2.path(), "utf8");
  await admin.waitForFunction((old) => document.getElementById("replyCode").value !== old, reply);
  const reply2 = await admin.locator("#replyCode").inputValue();
  await page.fill("#response", reply2);
  await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(file2) });
  await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await page.click("#activate");
  const t0 = Date.now();
  let work;
  while (!work) { work = app.windows().find((w) => /index\.html$/.test(w.url())); if (!work && Date.now() - t0 > 40000) throw new Error("app không mở sau khi duyệt"); await sleep(300); }
  await work.waitForSelector("#main > *", { timeout: 30000 });
  console.log("PASS App mở sau khi HAK duyệt bằng HTML quản trị thật");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});

  // Mở lại sau khởi động
  app = await launch();
  const t1 = Date.now(); let again;
  while (!again) { again = app.windows().find((w) => /index\.html$/.test(w.url())); if (!again && Date.now() - t1 > 40000) throw new Error("không mở lại được sau khởi động"); await sleep(300); }
  assert.equal(app.windows().filter((w) => /license\.html$/.test(w.url())).length, 0);
  console.log("PASS Mở lại sau khởi động: không hỏi kích hoạt");
  await Promise.race([app.close(), sleep(15000)]).catch(() => {});
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
