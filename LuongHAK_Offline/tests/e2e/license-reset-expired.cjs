"use strict";
// LU-D07 / TC-54 / LC-23 / RC-44: giấy phép HẾT HẠN → chỉ đặt lại mật khẩu quản trị (cơ chế HAK V4 hiện hành); không đăng nhập, không gia hạn.
// Khóa người cấp THỬ tạo mới mỗi lần chạy; app nhận qua HAK_LICENSE_TEST_PUBKEY (chỉ khi chưa đóng gói).
// Chạy: xvfb-run -a node tests/e2e/license-reset-expired.cjs
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { newIssuer, fromPem, issue } = require("../helpers/license-issuer");
const M = require("../../main/license/machine"), S = require("../../main/license/store"), { createService } = require("../../main/license/service");

const appPath = path.resolve(__dirname, "../..");
const exeIndex = process.argv.indexOf("--exe");
const packagedExe = exeIndex === -1 ? "" : process.argv[exeIndex + 1];
const issuer = packagedExe ? fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8")) : newIssuer();
const stranger = newIssuer();
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-reset-exp-" + n + "-"));
const LIC = tmp("lic"), DATA = tmp("data"), CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" }, OLD = "MatKhauCu2026", NEWPW = "MatKhauMoi2026", OTHERPW = "KeToan2026ok";
const ok = (n) => console.log("PASS " + n);
const { DatabaseSync } = require("node:sqlite");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const account = (user, role, pw, extra) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return Object.assign({ id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }, extra); };

(async () => {
  if (!packagedExe) {
    const store = S.createStore(LIC, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => M.fingerprint() });
    const act = issue(issuer, svc.request({ fresh: true }).wire, { config: CO, expiresAt: Math.floor(Date.now() / 1000) + 4 });
    svc.activate(act.response, Buffer.from(act.file));
  }
  const seeded = [account("admin", "admin", OLD, { khoa: true, phaiDoiMK: true }), account("ketoan", "ketoanluong", OTHERPW)];
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": "RESET-FIXTURE", "Họ và tên": "Nhân viên kiểm thử" }], auditlog: [], nguoidung: seeded, baomat: [], congty: [{ "Mã công ty": "HAKQN", "Tên công ty": "Công ty TNHH HAK", "Mã số thuế": "4000123456" }] }));
  const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
  const licFiles = () => fs.readdirSync(LIC).filter((n) => !/pending|\.tmp|\.hakreq$/.test(n)).sort();
  if (packagedExe) { // bản đóng gói (khóa QA + DPAPI thật): kích hoạt bằng giao diện với giấy phép sống ngắn, rồi chờ hết hạn
    const first = await _electron.launch({ executablePath: packagedExe, args: [], env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1" } });
    const w = await first.firstWindow();
    await w.waitForSelector("#wire");
    const act = issue(issuer, await w.locator("#wire").inputValue(), { config: CO, expiresAt: Math.floor(Date.now() / 1000) + 25 });
    await w.fill("#response", act.response);
    await w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(act.file) });
    await w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
    await w.click("#activate");
    for (const t0 = Date.now(); !first.windows().some((x) => /index\.html$/.test(x.url())); await sleep(400)) if (Date.now() - t0 > 60000) throw new Error("không vào được app sau kích hoạt (QA)");
    await Promise.race([first.close(), sleep(20000)]).catch(() => {});
    try { require("node:child_process").execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ }
    await sleep(30000);
  } else await sleep(5500); // giấy phép đã hết hạn
  const licBefore = Object.fromEntries(licFiles().map((n) => [n, sha(path.join(LIC, n))]));
  const dataBefore = JSON.parse(fs.readFileSync(path.join(DATA, "data.json"), "utf8"));

  const launch = async () => {
    const app = await _electron.launch(packagedExe
      ? { executablePath: packagedExe, args: [], env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1" } }
      : { executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
        env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1", HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain" } });
    const gate = await app.firstWindow();
    assert.match(gate.url(), /license\.html$/, "hết hạn → màn kích hoạt");
    await gate.locator("#recovery").waitFor({ state: "visible" });
    const next = app.waitForEvent("window", { timeout: 60000, predicate: (w) => w !== gate });
    await gate.locator("#recovery").click();
    const page = await next;
    const dialogs = [];
    page.on("dialog", (d) => { dialogs.push(d.message()); d.accept().catch(() => {}); });
    await page.waitForSelector("#main [data-expired-recovery]");
    return { app, page, dialogs };
  };
  const field = (page, k) => page.locator('#main [data-f="' + k + '"]');
  const openReset = async (page) => { await page.getByRole("button", { name: /Quên mật khẩu quản trị \(HAK phục hồi\)/ }).click(); await page.waitForSelector("[data-hak-request]"); return page.locator("[data-hak-request]").inputValue(); };
  const pickFile = (page, text) => page.setInputFiles("[data-hak-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(text) });
  const fill = async (page, response, user, pw, pw2) => { await field(page, "r").fill(response); await field(page, "u").fill(user); await field(page, "p").fill(pw); await field(page, "p2").fill(pw2 === undefined ? pw : pw2); };
  const submit = (page) => page.locator("#main button.big").click();
  const warn = async (page) => { await page.waitForFunction(() => [...document.querySelectorAll("#main .warn")].some((e) => e.style.display !== "none" && e.textContent.trim())); return page.locator("#main .warn").last().innerText(); };

  let h = await launch();
  assert.equal(await h.page.locator('#main [data-f="u"]').count(), 0, "không có ô đăng nhập khi hết hạn");
  assert.equal(await h.page.evaluate(() => window.hakExpiredRecovery.active()), true);
  const forcedLogin = await h.page.evaluate(() => window.hakStore.login("ketoan", "KeToan2026ok"));
  assert.equal(forcedLogin.ok, false, "đăng nhập cưỡng bức qua IPC bị từ chối");
  const ld = await h.page.evaluate(() => window.hakStore.load());
  const writeResult = await h.page.evaluate((sig) => window.hakStore.save(JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": "GHI-TRAI-PHEP" }], nguoidung: [] }), sig), ld.baseSig);
  assert.notEqual(writeResult, true, "không ghi được khi hết hạn (baseSig hợp lệ)");
  assert.ok(writeResult === null || /hết hạn|giấy phép/i.test(String(writeResult)), "bị chặn ở tầng tin cậy (null) hoặc vì giấy phép, không phải vì baseSig");
  const deltaResult = await h.page.evaluate((sig) => window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [{ "Mã NV": "GHI-TRAI-PHEP" }] }, sig), ld.baseSig);
  assert.notEqual(deltaResult && deltaResult.ok, true, "ghi delta cũng bị chặn");
  ok("Hết hạn: chỉ có màn khôi phục, đăng nhập (kể cả gọi IPC trực tiếp) và ghi dữ liệu đều bị từ chối");

  const wire = await openReset(h.page);
  assert.ok(wire.startsWith("HAK4."));
  const forged = issue(stranger, wire, { config: CO }), good = issue(issuer, wire, { config: CO });
  await pickFile(h.page, forged.file); await fill(h.page, forged.response, "admin", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /chữ ký/);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "ketoan", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /quản trị/);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "khong-co", NEWPW); await submit(h.page);
  assert.ok(await warn(h.page));
  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", NEWPW, "khac"); await submit(h.page);
  assert.match(await warn(h.page), /không khớp/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(DATA, "data.json"), "utf8")).nguoidung, dataBefore.nguoidung, "từ chối thì không ghi gì (data.json)");
  ok("Hết hạn: khóa lạ, sai phạm vi, sai tài khoản, mật khẩu xác nhận không khớp đều bị từ chối, dữ liệu không đổi");

  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", NEWPW); await submit(h.page);
  await h.page.waitForSelector("#main [data-expired-recovery]", { timeout: 20000 });
  await sleep(500);
  assert.ok(h.dialogs.some((d) => /Đã đặt lại mật khẩu quản trị admin/.test(d)));
  const rows = (tbl) => { const db = new DatabaseSync(path.join(DATA, "data.sqlite"), { readOnly: true }); try { return db.prepare("SELECT json FROM records WHERE tbl = ?").all(tbl).map((r) => JSON.parse(r.json)); } finally { db.close(); } };
  const after = { nguoidung: rows("nguoidung"), nhanvien: rows("nhanvien") };
  const admin = after.nguoidung.find((u) => u.tenDangNhap === "admin");
  assert.notEqual(admin.hash, dataBefore.nguoidung[0].hash, "mật khẩu admin đã đổi");
  assert.deepEqual(after.nguoidung.find((u) => u.tenDangNhap === "ketoan"), dataBefore.nguoidung[1], "tài khoản khác giữ nguyên");
  assert.deepEqual(after.nhanvien, dataBefore.nhanvien, "dữ liệu nghiệp vụ giữ nguyên");
  assert.equal((await h.page.evaluate(() => window.hakStore.login("admin", "MatKhauMoi2026"))).ok, false, "đặt lại xong vẫn không đăng nhập được khi hết hạn");
  assert.deepEqual(Object.fromEntries(licFiles().map((n) => [n, sha(path.join(LIC, n))])), licBefore, "giấy phép và đồng hồ không đổi (không gia hạn)");
  ok("Hết hạn: đặt lại thành công; giấy phép, đồng hồ, tài khoản khác và dữ liệu nghiệp vụ giữ nguyên; vẫn chưa đăng nhập được");

  // Phát lại phản hồi đã dùng
  await openReset(h.page);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", "LanBaMoi2026"); await submit(h.page);
  assert.match(await warn(h.page), /chữ ký|yêu cầu khác/);
  await Promise.race([h.app.close(), sleep(15000)]).catch(() => {});

  // Mở lại: vẫn ở cổng hết hạn, mật khẩu mới chỉ có tác dụng sau khi HAK cấp giấy phép mới
  h = await launch();
  assert.equal(await h.page.evaluate(() => window.hakExpiredRecovery.active()), true);
  ok("Mở lại sau đặt lại: vẫn ở cổng hết hạn, không có đường vào nghiệp vụ; phản hồi đã dùng không phát lại được");
  await Promise.race([h.app.close(), sleep(15000)]).catch(() => {});
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
