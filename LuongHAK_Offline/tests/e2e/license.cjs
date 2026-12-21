"use strict";
// Kiểm thử cấp phép HAK v4 trên Electron THẬT: mở trực tiếp khi chưa kích hoạt, kích hoạt qua giao diện, mở lại, các ca từ chối, Setup (--hak-enroll-install).
// Khóa thử được tạo mới mỗi lần chạy và chỉ vào app qua HAK_LICENSE_TEST_PUBKEY (app chưa đóng gói). Khóa chính thức không bao giờ bị thay.
// Chạy: xvfb-run -a node tests/e2e/license.cjs   (Windows: node tests/e2e/license.cjs)
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { newIssuer, issue } = require("../helpers/license-issuer");
const P = require("../../main/license/protocol");

const appPath = path.resolve(__dirname, "../..");
const issuer = newIssuer(), stranger = newIssuer();
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-lic-" + name + "-"));
const LIC = tmp("store"), DATA = tmp("data");
const OTHER_MACHINE = Buffer.alloc(16, 7).toString("base64url");
const results = [];
const ok = (name) => { results.push(name); console.log("PASS " + name); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmpFile = (name, content) => { const f = path.join(tmp("f"), name); fs.writeFileSync(f, content); return f; };

async function launch(extra) {
  const env = { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1", ...(extra && extra.env) };
  const app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", ...((extra && extra.args) || []), appPath], env });
  const exited = new Promise((resolve) => app.process().once("exit", (code) => resolve(code)));
  return { app, exited, page: await app.firstWindow() };
}
const isLicensePage = (page) => /license\.html$/.test(page.url());
const close = async (h) => { try { await Promise.race([h.app.close(), sleep(15000)]); } catch (e) { /* đã thoát */ } try { h.app.process().kill("SIGKILL"); } catch (e) { /* đã thoát */ } };
const wireOf = (page) => page.locator("#wire").inputValue();
async function submit(page, response, file) {
  await page.fill("#response", response);
  await page.setInputFiles("#file", file ? { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(file) } : []);
  if (file) await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await page.click("#activate");
}
const errorText = async (page) => { await page.waitForSelector("#error:not([hidden])"); return page.locator("#error").innerText(); };
const noWorkWindow = async (h) => { const urls = h.app.windows().map((w) => w.url()); assert.ok(urls.every((u) => /license\.html$/.test(u)), "chỉ được có cửa sổ kích hoạt, thấy: " + urls.join(", ")); };
const noData = () => assert.deepEqual(fs.readdirSync(DATA).filter((f) => /^data\.|^backups$/.test(f)), [], "chưa kích hoạt thì không được mở/tạo kho dữ liệu");
async function mainWindowOpens(h) {
  const t0 = Date.now();
  for (;;) {
    const w = h.app.windows().find((x) => /index\.html$/.test(x.url()));
    if (w) { await w.waitForSelector("#main > *", { timeout: 30000 }); return w; }
    if (Date.now() - t0 > 40000) throw new Error("cửa sổ làm việc không mở: " + h.app.windows().map((x) => x.url()).join(","));
    await sleep(300);
  }
}

(async () => {
  // 1. Mở trực tiếp khi chưa kích hoạt → chỉ có màn kích hoạt, không có cửa sổ/ dữ liệu làm việc
  let h = await launch();
  await h.page.waitForSelector("#wire");
  assert.ok(isLicensePage(h.page));
  await noWorkWindow(h); noData();
  const wire1 = await wireOf(h.page);
  assert.ok(wire1.startsWith("HAK4."));
  const request = P.readRequest(wire1);
  assert.equal(request.product, "com.hakgroup.luongoffline");
  assert.match(await h.page.locator("#app-name").innerText(), /Tinh Luong HAK/);
  assert.equal(await h.page.locator("#machine").innerText(), request.machine);
  ok("Mở trực tiếp khi chưa kích hoạt: chỉ hiện màn kích hoạt, tên app + mã yêu cầu HAK4, không mở dữ liệu");

  // 2. Nút sao chép
  await h.page.click("#copy");
  assert.equal(await h.app.evaluate(({ clipboard }) => clipboard.readText()), wire1);
  ok("Nút sao chép đưa đúng mã yêu cầu vào clipboard");

  // 3. Mã yêu cầu ổn định khi mở lại khi chưa duyệt; "Tạo mã mới" đổi nonce + khóa
  await close(h);
  h = await launch(); await h.page.waitForSelector("#wire");
  assert.equal(await wireOf(h.page), wire1);
  await h.page.click("#renew");
  await h.page.waitForFunction((old) => document.getElementById("wire").value !== old, wire1);
  const wire2 = await wireOf(h.page);
  assert.notEqual(P.readRequest(wire2).nonce, request.nonce);
  assert.notEqual(P.readRequest(wire2).key, request.key);
  ok("Yêu cầu chờ duyệt được giữ qua lần mở lại; tạo mã mới sinh nonce và khóa X25519 mới");

  // 4. Các ca từ chối ngay trên giao diện
  const good = issue(issuer, wire2), old = issue(issuer, wire1), t = Math.floor(Date.now() / 1000);
  const cases = [
    ["yêu cầu cũ", old.response, old.file, /mã yêu cầu khác|chữ ký/],
    ["máy khác", issue(issuer, P.newSession("AAAAAAAAAAAAAAAAAAAAAA").wire).response, issue(issuer, P.newSession("AAAAAAAAAAAAAAAAAAAAAA").wire).file, /chữ ký|yêu cầu khác/],
    ["khóa người cấp lạ", issue(stranger, wire2).response, issue(stranger, wire2).file, /chữ ký/],
    ["phản hồi bị sửa", good.response.slice(0, 20) + (good.response[20] === "A" ? "B" : "A") + good.response.slice(21), good.file, /chữ ký/],
    ["file bị sửa", good.response, good.file.replace(/"signature":"(.)/, (m, c) => '"signature":"' + (c === "A" ? "B" : "A")), /chữ ký|không hợp lệ/],
    ["file hết hạn", issue(issuer, wire2, { issuedAt: t - 200, expiresAt: t - 100 }).response, issue(issuer, wire2, { issuedAt: t - 200, expiresAt: t - 100 }).file, /hết hạn|chữ ký/],
    ["sai định dạng", good.response, good.file.replace("haksetup-ed25519-v4", "haksetup-ed25519-v3"), /haksetup/],
    ["thiếu file", good.response, null, /haksetup/],
    ["thiếu phản hồi", "", good.file, /HAKA4/]
  ];
  for (const [name, response, file, pattern] of cases) {
    await h.page.evaluate(() => { document.getElementById("error").hidden = true; });
    await submit(h.page, response, file);
    assert.match(await errorText(h.page), pattern, name);
    await noWorkWindow(h); noData();
  }
  // HAKA4 đúng nhưng file thuộc yêu cầu khác (cả hai bắt buộc khớp)
  await submit(h.page, good.response, old.file);
  assert.match(await errorText(h.page), /yêu cầu khác|chữ ký/);
  // file đúng nhưng mã HAKA4 của yêu cầu khác
  await submit(h.page, old.response, good.file);
  assert.match(await errorText(h.page), /chữ ký/);
  await noWorkWindow(h); noData();
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), false);
  ok("Từ chối: yêu cầu cũ, máy khác, khóa lạ, phản hồi/file bị sửa, hết hạn, sai định dạng, thiếu mã hoặc file, chỉ một trong hai hợp lệ");

  // 5. Kích hoạt thành công → mở cửa sổ làm việc
  await submit(h.page, good.response, good.file);
  const work = await mainWindowOpens(h);
  assert.ok(await work.locator("#main").count());
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), true);
  assert.equal(fs.existsSync(path.join(LIC, "pending.hakreq")), false);
  ok("Kích hoạt đúng cặp HAKA4 + .haksetup: mở app làm việc, lưu giấy phép, xóa yêu cầu chờ");
  await close(h);

  // 6. Mở lại sau khi tắt (khởi động lại) → vào thẳng, không hỏi kích hoạt
  h = await launch();
  await mainWindowOpens(h);
  assert.ok(h.app.windows().every((w) => !isLicensePage(w)));
  ok("Mở lại sau khởi động: vào thẳng app, không hỏi kích hoạt");
  await close(h);

  // 7. Đổi máy (mã máy khác) → bị chặn, hiện lại màn kích hoạt với yêu cầu MỚI
  h = await launch({ env: { HAK_LICENSE_MACHINE_OVERRIDE: OTHER_MACHINE, HAK_LICENSE_TEST: "1" } });
  await h.page.waitForSelector("#wire");
  assert.ok(isLicensePage(h.page)); await noWorkWindow(h);
  assert.equal(P.readRequest(await wireOf(h.page)).machine, OTHER_MACHINE);
  assert.match(await h.page.locator("#error").innerText(), /không còn hợp lệ/);
  ok("Giấy phép của máy A không mở được trên máy khác (mã máy hiện tại khác)");
  await close(h);
  fs.rmSync(path.join(LIC, "pending.hakreq"), { force: true });

  // 8. File giấy phép bị sửa / chép đè bằng rác → bị chặn
  const licFile = path.join(LIC, "license.haklic"), backup = fs.readFileSync(licFile);
  const broken = Buffer.from(backup); broken[broken.length - 8] ^= 0x55;
  fs.writeFileSync(licFile, broken);
  h = await launch(); await h.page.waitForSelector("#wire");
  assert.ok(isLicensePage(h.page)); await noWorkWindow(h);
  ok("File giấy phép lưu bị sửa → bị chặn, yêu cầu kích hoạt lại");
  await close(h);
  fs.writeFileSync(licFile, backup); fs.rmSync(path.join(LIC, "pending.hakreq"), { force: true });

  // 9. Setup: --hak-enroll-install luôn yêu cầu phê duyệt MỚI dù máy đã có giấy phép; hủy → mã thoát 1, giữ giấy phép cũ
  h = await launch({ args: ["--hak-enroll-install"] });
  await h.page.waitForSelector("#wire");
  assert.match(await h.page.locator("#app-sub").innerText(), /khi cài đặt/);
  const installWire = await wireOf(h.page);
  assert.notEqual(installWire, wire2);
  assert.equal(h.app.windows().filter((w) => /index\.html$/.test(w.url())).length, 0);
  // Electron can exit before Playwright receives the acknowledgement of the click.
  const [exitCode] = await Promise.all([
    h.exited,
    h.page.click("#cancel").catch((error) => {
      if (!error.message.includes("Target page, context or browser has been closed")) throw error;
    }),
  ]);
  assert.equal(exitCode, 1);
  assert.equal(fs.readFileSync(licFile).equals(backup), true, "hủy Setup không đụng giấy phép cũ");
  ok("Setup (--hak-enroll-install): luôn tạo yêu cầu mới, hủy → mã thoát 1 và giữ nguyên giấy phép cũ");

  // 10. Setup thành công → mã thoát 0, giấy phép mới thay thế, không mở cửa sổ làm việc
  h = await launch({ args: ["--hak-enroll-install"] });
  await h.page.waitForSelector("#wire");
  const wire3 = await wireOf(h.page);
  assert.notEqual(wire3, installWire, "mỗi lần cài là một yêu cầu mới");
  const setupOut = issue(issuer, wire3);
  await submit(h.page, setupOut.response, setupOut.file);
  assert.equal(await h.exited, 0);
  assert.equal(h.app.windows().filter((w) => /index\.html$/.test(w.url())).length, 0);
  assert.equal(fs.readFileSync(licFile).equals(backup), false, "giấy phép được thay bằng bản của lần cài mới");
  ok("Setup: phản hồi đúng → mã thoát 0, giấy phép mới thay thế, không mở app làm việc");

  // 11. Hết hạn khi đang dùng: cấp hạn ~6 giây, đợi qua hạn, mở lại phải bị chặn
  fs.rmSync(licFile); fs.rmSync(path.join(LIC, "pending.hakreq"), { force: true });
  h = await launch(); await h.page.waitForSelector("#wire");
  const wire4 = await wireOf(h.page), shortLived = issue(issuer, wire4, { expiresAt: Math.floor(Date.now() / 1000) + 8 });
  await submit(h.page, shortLived.response, shortLived.file);
  await mainWindowOpens(h);
  await close(h);
  await sleep(9000);
  h = await launch(); await h.page.waitForSelector("#wire");
  assert.ok(isLicensePage(h.page)); await noWorkWindow(h);
  assert.match(await h.page.locator("#error").innerText(), /hết hạn/);
  ok("Giấy phép hết hạn: lần mở sau bị chặn và báo hết hạn");
  await close(h);

  console.log("\n" + results.length + " kịch bản cấp phép đạt.");
  fs.writeFileSync(path.join(__dirname, "last-license-result.json"), JSON.stringify({ pass: results.length, results }, null, 1));
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
