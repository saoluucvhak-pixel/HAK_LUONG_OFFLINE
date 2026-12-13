"use strict";
require("./ui-dialogs.cjs"); // hộp Thông báo/Xác nhận trong app (#uiask) phát lại thành sự kiện "dialog" — v2.1.55
// Quên mật khẩu quản trị → HAK phục hồi bằng phản hồi cấp phép (HAKA4 + .haksetup) trên Electron THẬT, dữ liệu giả có nhiều tài khoản.
// Khóa người cấp THỬ tạo mới mỗi lần chạy; app nhận qua HAK_LICENSE_TEST_PUBKEY (chỉ khi chưa đóng gói).
// Chạy: xvfb-run -a node tests/e2e/license-reset.cjs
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
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-reset-" + n + "-"));
const LIC = tmp("lic"), DATA = tmp("data"), CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" }, OLD = "MatKhauCu2026", NEWPW = "MatKhauMoi2026", OTHERPW = "KeToan2026ok";
const ok = (n) => console.log("PASS " + n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const account = (user, role, pw, extra) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return Object.assign({ id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }, extra); };

(async () => {
  // Giấy phép thử còn hạn cho máy này (app phải được kích hoạt mới tới màn đăng nhập)
  if (!packagedExe) {
    const store = S.createStore(LIC, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => M.fingerprint() });
    const act = issue(issuer, svc.request({ fresh: true }).wire);
    svc.activate(act.response, Buffer.from(act.file));
  }
  const seeded = [account("admin", "admin", OLD, { khoa: true, phaiDoiMK: true }), account("ketoan", "ketoanluong", OTHERPW)];
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": "RESET-FIXTURE", "Họ và tên": "Nhân viên kiểm thử" }], auditlog: [], nguoidung: seeded, baomat: [], congty: [{ "Mã công ty": "HAKQN", "Tên công ty": "Công ty TNHH HAK", "Mã số thuế": "4000123456" }] }));

  const launch = async () => {
    const app = await _electron.launch({
      executablePath: packagedExe || process.env.ELECTRON_PATH || require("electron"),
      args: packagedExe ? [] : ["--no-sandbox", appPath],
      env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1",
        ...(packagedExe ? {} : { HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain" }) }
    });
    let page = await app.firstWindow();
    if (packagedExe) {
      assert.equal(await app.evaluate(({ app }) => app.isPackaged), true);
      if (/license\.html$/.test(page.url())) {
        const request = page.locator("#wire");
        await request.waitFor();
        const activation = issue(issuer, await request.inputValue(), { config: CO });
        await page.locator("#response").fill(activation.response);
        await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(activation.file) });
        await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
        const nextPage = app.waitForEvent("window", { timeout: 60000, predicate: (w) => w !== page });
        await page.locator("#activate").click();
        page = await nextPage;
      }
    }
    const dialogs = [];
    page.on("dialog", (d) => { dialogs.push(d.message()); d.accept().catch(() => {}); });
    await page.waitForSelector("#main > *");
    return { app, page, dialogs };
  };
  const field = (page, k) => page.locator('#main [data-f="' + k + '"]');
  const openReset = async (page) => { await page.getByRole("button", { name: /Quên mật khẩu quản trị \(HAK phục hồi\)/ }).click(); await page.waitForSelector("[data-hak-request]"); return page.locator("[data-hak-request]").inputValue(); };
  const pickFile = (page, text) => page.setInputFiles("[data-hak-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(text) });
  const fill = async (page, response, user, pw, pw2) => { await field(page, "r").fill(response); await field(page, "u").fill(user); await field(page, "p").fill(pw); await field(page, "p2").fill(pw2 === undefined ? pw : pw2); };
  const submit = (page) => page.locator("#main button.big").click();
  const warn = async (page) => { await page.waitForFunction(() => [...document.querySelectorAll("#main .warn")].some((e) => e.style.display !== "none" && e.textContent.trim())); return page.locator("#main .warn:visible").first().innerText(); };
  const login = async (page, user, pw) => { await field(page, "u").fill(user); await field(page, "p").fill(pw); await submit(page); };

  let h = await launch();
  assert.ok(await h.page.getByRole("button", { name: /Quên mật khẩu quản trị/ }).count(), "màn đăng nhập có nút Quên mật khẩu quản trị");
  assert.equal(await h.page.evaluate(() => Object.keys(window.hakStore).filter((k) => /reset/i.test(k)).length), 0, "không thêm lệnh đặt lại vào kênh hakStore chung");
  assert.deepEqual(await h.page.evaluate(() => Object.keys(window.hakReset).sort()), ["apply", "request"]);
  ok("Màn đăng nhập có nút Quên mật khẩu quản trị; đặt lại dùng kênh riêng hakReset, không nằm trong hakStore");

  // Mỗi lần bấm là một yêu cầu HAK4 mới
  const wire1 = await openReset(h.page);
  assert.ok(wire1.startsWith("HAK4."));
  await h.page.getByRole("button", { name: "Tạo mã yêu cầu mới" }).click();
  await h.page.waitForFunction((old) => document.querySelector("[data-hak-request]").value !== old, wire1);
  const wire = await h.page.locator("[data-hak-request]").inputValue();
  assert.notEqual(wire, wire1);
  ok("Mở màn Quên mật khẩu quản trị hiện mã HAK4 mới; tạo lại cho mã khác");

  // Phản hồi sai bị từ chối, dữ liệu không đổi
  const forged = issue(stranger, wire, { config: CO }), good = issue(issuer, wire, { config: CO }), old = issue(issuer, wire1, { config: CO });
  await pickFile(h.page, forged.file); await fill(h.page, forged.response, "admin", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /chữ ký/);
  await pickFile(h.page, old.file); await fill(h.page, old.response, "admin", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /chữ ký|yêu cầu khác/);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "ketoan", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /quản trị/);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", NEWPW, "khac"); await submit(h.page);
  assert.match(await warn(h.page), /không khớp/);
  assert.match(fs.readFileSync(path.join(DATA, "data.json"), "utf8"), /"khoa":true/, "chưa đổi gì trên đĩa");
  ok("Từ chối: khóa lạ, yêu cầu cũ, tài khoản không phải Admin, mật khẩu không khớp — không ghi gì");

  // Đối chiếu mã số thuế: file của công ty khác hoặc không có công ty/MST bị từ chối (không tiêu hao quyền)
  const otherCo = issue(issuer, wire, { config: { ...CO, MST: "0999888777" } }), noCo = issue(issuer, wire);
  await pickFile(h.page, otherCo.file); await fill(h.page, otherCo.response, "admin", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /Mã số thuế trong giấy phép \(0999888777\) khác/);
  await pickFile(h.page, noCo.file); await fill(h.page, noCo.response, "admin", NEWPW); await submit(h.page);
  assert.match(await warn(h.page), /thông tin công ty kèm mã số thuế/);
  assert.match(fs.readFileSync(path.join(DATA, "data.json"), "utf8"), /"khoa":true/, "chưa đổi gì trên đĩa");
  ok("Đối chiếu mã số thuế khi phục hồi: file công ty khác hoặc thiếu MST bị từ chối, dữ liệu không đổi");

  // Thành công: nhập đúng → đặt mật khẩu mới, đăng nhập được, tài khoản mở khóa, dữ liệu và tài khoản khác giữ nguyên, nhật ký AUTH_RESET_BY_LICENSE
  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", NEWPW); await submit(h.page);
  await h.page.waitForSelector('#main [data-f="u"]', { timeout: 20000 });
  await sleep(500);
  assert.ok(h.dialogs.some((d) => /Đã đặt lại mật khẩu quản trị admin/.test(d)));
  await login(h.page, "admin", OLD);
  assert.match(await warn(h.page), /Sai tên đăng nhập hoặc mật khẩu/);
  await login(h.page, "admin", NEWPW);
  await h.page.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  const data = await h.page.evaluate(() => JSON.parse(window.hakStore.load().text));
  assert.equal(data.nhanvien[0]["Mã NV"], "RESET-FIXTURE");
  const admin = data.nguoidung.find((u) => u.tenDangNhap === "admin");
  assert.equal(admin.khoa, false);
  assert.equal(data.nguoidung.length, 2);
  assert.equal(admin.phaiDoiMK, false);
  assert.notEqual(admin.hash, seeded[0].hash);
  assert.deepEqual(data.nguoidung.find((u) => u.tenDangNhap === "ketoan"), seeded[1], "tài khoản khác giữ nguyên từng trường");
  const entries = data.auditlog.filter((a) => a.thaoTac === "AUTH_RESET_BY_LICENSE");
  assert.equal(entries.length, 1);
  assert.ok(!JSON.stringify(data.auditlog).includes(NEWPW));
  ok("Đặt lại thành công: đăng nhập bằng mật khẩu mới, mật khẩu cũ bị từ chối, tài khoản được mở khóa, dữ liệu giữ nguyên, nhật ký AUTH_RESET_BY_LICENSE");
  await Promise.race([h.app.close(), sleep(15000)]).catch(() => {});

  // Tài khoản khác đăng nhập bằng mật khẩu cũ của nó (không bị đụng tới) và quyền đặt lại chỉ dùng một lần
  h = await launch();
  await login(h.page, "ketoan", OTHERPW);
  await h.page.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  await h.page.evaluate(() => window.hakStore.logout()); await h.page.reload(); await h.page.waitForSelector('#main [data-f="u"]');
  await openReset(h.page);
  await pickFile(h.page, good.file); await fill(h.page, good.response, "admin", "LanBaMoi2026"); await submit(h.page);
  assert.match(await warn(h.page), /chữ ký|yêu cầu khác/);
  ok("Phản hồi đã dùng không dùng lại được; tài khoản khác không bị đổi");
  await Promise.race([h.app.close(), sleep(15000)]).catch(() => {});
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
