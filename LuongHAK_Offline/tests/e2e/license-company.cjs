"use strict";
// Thông tin công ty lấy từ giấy phép HAK trên Electron THẬT: thiết lập ban đầu, đồng bộ mỗi lần mở, khóa sửa trong app, cập nhật giấy phép khi HAK đổi, giấy phép cũ {} vẫn dùng được.
// Khóa người cấp THỬ tạo mới mỗi lần chạy. Chạy: xvfb-run -a node tests/e2e/license-company.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { newIssuer, issue } = require("../helpers/license-issuer");
const M = require("../../main/license/machine"), S = require("../../main/license/store"), { createService } = require("../../main/license/service");
const Co = require("../../main/license/company");

const appPath = path.resolve(__dirname, "../..");
const issuer = newIssuer(), stranger = newIssuer();
const tmp = (n) => fs.mkdtempSync(path.join(os.tmpdir(), "hak-co-" + n + "-"));
const ok = (n) => console.log("PASS " + n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CO1 = { TenCty: "Công ty TNHH HAK Quảng Nam", MaCty: "HAKQN", DiaChi: "1 Đường A, Quảng Nam", MST: "4000123456", SDT: "0235 123 456", NguoiDaiDien: "Nguyễn Văn A" };
const CO2 = { ...CO1, TenCty: "Công ty CP HAK Quảng Nam", DiaChi: "99 Đường B, Đà Nẵng", NguoiDaiDien: "Trần Thị B" };

function provision(dir, config) { // cấp giấy phép thử trực tiếp (đã qua cùng bộ kiểm tra của app)
  const store = S.createStore(dir, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => M.fingerprint(), validateConfig: Co.validate });
  const out = issue(issuer, svc.request({ fresh: true }).wire, { config, expiresAt: Math.floor(Date.now() / 1000) + 20 * 86400 });
  svc.activate(out.response, Buffer.from(out.file));
}
async function launch(LIC, DATA) {
  const app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
    env: { ...process.env, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1" } });
  const page = await app.firstWindow(), dialogs = [];
  page.on("dialog", (d) => { dialogs.push(d.message()); d.accept(); });
  await page.waitForSelector("#main > *");
  return { app, page, dialogs };
}
const close = (h) => Promise.race([h.app.close(), sleep(15000)]).catch(() => {});
const load = (page) => page.evaluate(() => JSON.parse(window.hakStore.load().text));
const openCompanyTab = async (page, sub) => { await page.locator("#nav button[data-k=backup]").click(); await page.locator('[data-sl-tab="' + sub + '"]').click(); };

(async () => {
  // 1. Thiết lập ban đầu (chưa có hồ sơ công ty): tên/mã lấy từ giấy phép, không có ô nhập tay; bỏ qua → dùng một người
  let LIC = tmp("lic"), DATA = tmp("data"); provision(LIC, CO1);
  let h = await launch(LIC, DATA);
  assert.equal(await h.page.locator('#main [data-f="cty"]').count(), 0, "không còn ô nhập tên công ty khi giấy phép đã có");
  assert.match(await h.page.locator("#main").innerText(), /Công ty TNHH HAK Quảng Nam \(HAKQN\)/);
  await h.page.locator("[data-access-skip]").click();
  await h.page.waitForSelector("#nav button[data-k=home]");
  let data = await load(h.page);
  assert.equal(data.congty[0]["Tên công ty"], CO1.TenCty); assert.equal(data.congty[0]["Mã công ty"], "HAKQN");
  assert.equal(data.congty[0]["Địa chỉ"], CO1.DiaChi); assert.equal(data.congty[0]["Mã số thuế"], CO1.MST);
  assert.equal(data.congty[0]["Người đại diện pháp luật"], CO1.NguoiDaiDien);
  ok("Thiết lập ban đầu: hồ sơ công ty tạo từ giấy phép (tên, mã, địa chỉ, MST, SĐT, người đại diện), không cho nhập tay");

  // 2. Màn Hồ sơ công ty chỉ xem + thẻ Giấy phép
  await openCompanyTab(h.page, "ct");
  assert.equal(await h.page.getByRole("button", { name: /Lưu hồ sơ công ty/ }).count(), 0, "giấy phép có đủ 5 trường → không còn trường nào sửa tay → không có nút Lưu");
  assert.equal(await h.page.locator("[data-company-card] h4").allInnerTexts().then((a) => a.join("|")), "Sửa thông tin pháp lý", "chỉ có mục pháp lý khi không còn trường sửa tay");
  assert.match(await h.page.locator('[data-company-card] [data-k="Tên công ty"] label').innerText(), /\(\*\)/, "trường trùng giấy phép đánh dấu (*)");
  assert.equal(await h.page.locator('[data-license-value="Tên công ty"]').innerText(), CO1.TenCty);
  assert.match(await h.page.locator("[data-company-card]").innerText(), /trùng với giấy phép HAK/);
  await h.page.locator('[data-sl-tab="gp"]').click();
  const card = await h.page.locator("[data-license-card]").innerText();
  assert.match(card, /com\.hakgroup\.luongoffline/); assert.match(card, /còn 20 ngày|còn 19 ngày/); assert.match(card, /HAKQN/);
  assert.equal(await h.page.locator("[data-license-warn]").count(), 1, "còn ≤ 30 ngày → cảnh báo sắp hết hạn");
  ok("Hồ sơ công ty chỉ xem, ghi rõ do HAK cấp; thẻ Giấy phép hiện mã máy, hạn dùng, cảnh báo sắp hết hạn");

  // 3. Cập nhật giấy phép trong app: từ chối sai, giữ bản cũ; đúng thì đồng bộ công ty mới + nhật ký
  await h.page.getByRole("button", { name: "Cập nhật giấy phép…" }).click();
  await h.page.waitForSelector("[data-license-request]");
  const wire = await h.page.locator("[data-license-request]").inputValue();
  assert.ok(wire.startsWith("HAK4."));
  const pickFile = (text) => h.page.setInputFiles("[data-license-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(text) });
  const submit = () => h.page.locator("#modal footer button.pri").click();
  const modalWarn = async () => { await h.page.waitForFunction(() => [...document.querySelectorAll("#modal .warn")].some((e) => e.style.display !== "none" && e.textContent.trim())); return h.page.locator("#modal .warn:visible").first().innerText(); };
  const forged = issue(stranger, wire, { config: CO2 });
  await h.page.fill("[data-license-response]", forged.response); await pickFile(forged.file); await submit();
  assert.match(await modalWarn(), /chữ ký/);
  const badCo = issue(issuer, wire, { config: { ...CO2, MaCty: "!!" } });
  await h.page.fill("[data-license-response]", badCo.response); await pickFile(badCo.file); await submit();
  assert.match(await modalWarn(), /Mã công ty 2–20/);
  const otherMst = issue(issuer, wire, { config: { ...CO2, MST: "0999888777" } });
  await h.page.fill("[data-license-response]", otherMst.response); await pickFile(otherMst.file); await submit();
  assert.match(await modalWarn(), /Mã số thuế trong giấy phép \(0999888777\) khác mã số thuế của dữ liệu hiện có \(4000123456\)/);
  assert.equal((await load(h.page)).congty[0]["Tên công ty"], CO1.TenCty, "giấy phép sai không đổi gì");
  const good = issue(issuer, wire, { config: CO2, expiresAt: Math.floor(Date.now() / 1000) + 90 * 86400 });
  await h.page.fill("[data-license-response]", good.response); await pickFile(good.file); await submit();
  await h.page.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  await sleep(500);
  assert.ok(h.dialogs.some((d) => /Đã cập nhật giấy phép/.test(d) && /Tên công ty/.test(d)));
  data = await load(h.page);
  assert.equal(data.congty[0]["Tên công ty"], CO2.TenCty); assert.equal(data.congty[0]["Địa chỉ"], CO2.DiaChi);
  assert.equal(data.congty[0]["Người đại diện pháp luật"], CO2.NguoiDaiDien);
  assert.equal(data.congty[0]["Mã công ty"], "HAKQN");
  const syncs = data.auditlog.filter((a) => a.thaoTac === "COMPANY_SYNC_BY_LICENSE");
  assert.equal(syncs.length, 2, "một lần lúc thiết lập, một lần lúc cập nhật giấy phép");
  assert.match(syncs[1].chiTiet, /Tên công ty/);
  await openCompanyTab(h.page, "gp");
  assert.match(await h.page.locator("[data-license-card]").innerText(), /còn (89|90) ngày/);
  assert.equal(await h.page.locator("[data-license-warn]").count(), 0);
  ok("Cập nhật giấy phép trong app: từ chối chữ ký lạ và công ty sai định dạng, giữ bản cũ; hợp lệ thì đồng bộ công ty mới, gia hạn, ghi nhật ký");
  await close(h);

  // 4. Mỗi lần mở app đồng bộ lại: sửa tay file dữ liệu bị giấy phép đè về đúng; Quy chế và mã công ty cũ được giữ
  LIC = tmp("lic2"); DATA = tmp("data2"); provision(LIC, { ...CO1, MaCty: "MOI" });
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": "CO-FIXTURE" }], auditlog: [],
    congty: [{ "Mã công ty": "HAKQN", "Tên công ty": "Tên gõ tay", "Địa chỉ": "Sai", "Quy chế tính lương": "1.7" }] }));
  h = await launch(LIC, DATA);
  await h.page.locator("[data-access-skip]").click();
  await h.page.waitForSelector("#nav button[data-k=home]");
  data = await load(h.page);
  assert.equal(data.congty[0]["Tên công ty"], CO1.TenCty); assert.equal(data.congty[0]["Địa chỉ"], CO1.DiaChi);
  assert.equal(data.congty[0]["Quy chế tính lương"], "1.7", "trường ngoài giấy phép được giữ");
  assert.equal(data.congty[0]["Mã công ty"], "HAKQN", "mã công ty đang gắn vào dữ liệu không bị đè");
  assert.equal(data.nhanvien[0]["Mã NV"], "CO-FIXTURE");
  await openCompanyTab(h.page, "ct");
  assert.match(await h.page.locator("[data-company-card] .warn").innerText(), /MOI.*HAKQN/s);
  ok("Mở app đồng bộ công ty từ giấy phép (đè dữ liệu gõ tay), giữ Quy chế và mã công ty đang dùng, cảnh báo lệch mã");
  await close(h);

  // 5. Giấy phép cũ cấp với {} (chưa có công ty): app vẫn mở, công ty còn sửa tay, thẻ Giấy phép nhắc xin cấp lại
  LIC = tmp("lic3"); DATA = tmp("data3"); provision(LIC, {});
  h = await launch(LIC, DATA);
  assert.equal(await h.page.locator('#main [data-f="cty"]').count(), 1, "chưa có công ty trong giấy phép → vẫn nhập tay ở thiết lập");
  await h.page.locator("[data-access-skip]").click();
  await h.page.waitForSelector("#nav button[data-k=home]");
  await openCompanyTab(h.page, "ct");
  assert.ok(await h.page.getByRole("button", { name: /Lưu hồ sơ công ty/ }).count() >= 1, "vẫn có nút Lưu");
  assert.equal(await h.page.locator("[data-company-card] [data-locked]").count(), 0, "giấy phép {} → không có trường nào bị khóa");
  assert.match(await h.page.locator("[data-company-card]").innerText(), /chưa có thông tin công ty/);
  await h.page.locator('[data-sl-tab="gp"]').click();
  assert.match(await h.page.locator("[data-license-card]").innerText(), /chưa có thông tin công ty/);
  await h.page.locator('[data-sl-tab="ct"]').click();
  await h.page.locator('[data-company-card] [data-k="Tên công ty"] input').fill("Công ty gõ tay");
  await h.page.getByRole("button", { name: /Lưu hồ sơ công ty/ }).click();
  await sleep(700);
  assert.equal((await load(h.page)).congty[0]["Tên công ty"], "Công ty gõ tay");
  ok("Giấy phép cũ ({} không có công ty) vẫn dùng được: nhập tay như trước, thẻ Giấy phép nhắc xin HAK cấp lại");
  await close(h);

  // 6. Setup: lựa chọn "Cập nhật" đối chiếu mã số thuế với dữ liệu hiện có; "Cài mới" thì thông tin công ty theo giấy phép
  const launchGate = async (lic, data) => {
    const app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require("electron"), args: ["--no-sandbox", appPath],
      env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain", HAK_NO_SHELL: "1" } });
    const page = await app.firstWindow(); await page.waitForSelector("#wire");
    return { app, page };
  };
  const submitLicense = async (page, config) => {
    const out = issue(issuer, await page.locator("#wire").inputValue(), { config });
    await page.fill("#response", out.response);
    await page.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(out.file) });
    await page.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
    await page.click("#activate");
  };
  const existing = (mst) => ({ schemaVersion: 2, nhanvien: [{ "Mã NV": "SETUP-FIXTURE" }], auditlog: [], congty: [{ "Mã công ty": "HAKQN", "Tên công ty": "Công ty cũ", "Mã số thuế": mst, "Quy chế tính lương": "1.7" }] });
  const CO_B = { TenCty: "Công ty CP Khác", MaCty: "KHAC1", DiaChi: "5 Đường C", MST: "0999888777", SDT: "0900", NguoiDaiDien: "Lê C" };
  const workWindow = async (app) => { const t = Date.now(); for (;;) { const w = app.windows().find((x) => /index\.html$/.test(x.url())); if (w) return w; if (Date.now() - t > 40000) throw new Error("app không mở"); await sleep(300); } };

  // 6a. Cập nhật + MST khác dữ liệu → từ chối, không lưu giấy phép; MST khớp → nhận
  LIC = tmp("lic4"); DATA = tmp("data4");
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify(existing("4000123456")));
  fs.writeFileSync(path.join(LIC, "install-pending"), "update");
  let g = await launchGate(LIC, DATA);
  await submitLicense(g.page, CO_B);
  await g.page.waitForSelector("#error:not([hidden])");
  assert.match(await g.page.locator("#error").innerText(), /Mã số thuế trong giấy phép \(0999888777\) khác mã số thuế của dữ liệu hiện có \(4000123456\)/);
  assert.equal(await g.page.locator("#confirm-box").isVisible(), false, "Cập nhật: không hiện ô xác nhận đổi công ty");
  assert.match(await g.page.locator("#error").innerText(), /chọn "Cài mới"/, "gợi ý chạy lại Setup và chọn Cài mới");
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), false, "giấy phép của công ty khác không được lưu");
  assert.equal(g.app.windows().filter((x) => /index\.html$/.test(x.url())).length, 0);
  await submitLicense(g.page, { ...CO1, MST: "4000 123 456" });
  const w6 = await workWindow(g.app); await w6.waitForSelector("#main > *");
  assert.equal(fs.existsSync(path.join(LIC, "install-pending")), false, "dấu Setup được xóa sau khi duyệt");
  await close(g);
  ok("Setup chọn Cập nhật: giấy phép khác mã số thuế với dữ liệu bị từ chối (không lưu); đúng MST (khác định dạng) thì nhận");

  // 6b. Cài mới + dữ liệu cũ khác công ty: nhận giấy phép, thông tin công ty trong app = đúng giấy phép, nhật ký ghi MST cũ → mới
  LIC = tmp("lic5"); DATA = tmp("data5");
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify(existing("4000123456")));
  fs.writeFileSync(path.join(LIC, "install-pending"), "new");
  g = await launchGate(LIC, DATA);
  assert.equal(await g.page.locator("#confirm-box").isVisible(), false, "ô xác nhận ẩn cho tới khi có cảnh báo MST");
  await submitLicense(g.page, CO_B);
  // Cảnh báo (không từ chối): MST giấy phép khác dữ liệu cũ → hiện cảnh báo + ô xác nhận, chưa lưu giấy phép
  await g.page.waitForSelector("#error:not([hidden])");
  assert.match(await g.page.locator("#error").innerText(), /CẢNH BÁO: Mã số thuế trong giấy phép \(0999888777\) khác mã số thuế của dữ liệu hiện có \(4000123456\)/);
  assert.equal(await g.page.locator("#confirm-box").isVisible(), true, "hiện ô xác nhận");
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), false, "chưa xác nhận thì chưa lưu giấy phép");
  assert.equal(g.app.windows().filter((x) => /index\.html$/.test(x.url())).length, 0);
  await g.page.click("#activate"); // bấm lại KHÔNG xác nhận → vẫn cảnh báo, vẫn chưa lưu
  await g.page.waitForSelector("#error:not([hidden])");
  assert.equal(fs.existsSync(path.join(LIC, "license.haklic")), false);
  await g.page.check("#confirm"); await g.page.click("#activate");
  const w7 = await workWindow(g.app); await w7.waitForSelector("#main > *");
  await w7.locator("[data-access-skip]").click();
  await w7.waitForSelector("#nav button[data-k=home]");
  data = await load(w7);
  assert.deepEqual(["Tên công ty", "Mã số thuế", "Địa chỉ", "Người đại diện pháp luật"].map((k) => data.congty[0][k]), [CO_B.TenCty, CO_B.MST, CO_B.DiaChi, CO_B.NguoiDaiDien]);
  assert.equal(data.congty[0]["Quy chế tính lương"], "1.7"); assert.equal(data.nhanvien[0]["Mã NV"], "SETUP-FIXTURE");
  assert.match(data.auditlog.find((a) => a.thaoTac === "COMPANY_SYNC_BY_LICENSE").chiTiet, /MST 4000123456 → 0999888777/);
  await openCompanyTab(w7, "ct");
  const warnText = await w7.locator("[data-mst-warning]").innerText();
  assert.match(warnText, /đã đổi từ 4000123456 sang 0999888777 theo giấy phép HAK/, "cảnh báo MST đổi hiện ở Hồ sơ công ty");
  ok("Setup chọn Cài mới: MST khác dữ liệu cũ → cảnh báo + xác nhận; xác nhận rồi thì thông tin công ty theo giấy phép, nhật ký ghi MST cũ → mới, Hồ sơ công ty hiện cảnh báo");
  await close(g);

  // 6c. Không có dấu Setup (mở thẳng app/cài im lặng): coi như cập nhật, vẫn đối chiếu MST; chưa có dữ liệu thì nhận
  LIC = tmp("lic6"); DATA = tmp("data6");
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify(existing("4000123456")));
  g = await launchGate(LIC, DATA);
  await submitLicense(g.page, CO_B);
  await g.page.waitForSelector("#error:not([hidden])");
  assert.match(await g.page.locator("#error").innerText(), /Mã số thuế trong giấy phép/);
  await close(g);
  LIC = tmp("lic7"); DATA = tmp("data7");
  g = await launchGate(LIC, DATA);
  await submitLicense(g.page, CO_B);
  await (await workWindow(g.app)).waitForSelector("#main > *");
  await close(g);
  ok("Mở thẳng app khi chưa có dấu Setup: đối chiếu MST như cập nhật; máy chưa có dữ liệu thì nhận");

  // 7. Trường trùng với giấy phép thì lấy theo giấy phép và khóa; trường còn lại sửa tay, lưu tay (và giữ qua các lần mở app)
  LIC = tmp("lic8"); DATA = tmp("data8");
  provision(LIC, { TenCty: "Công ty TNHH HAK Quảng Nam", DiaChi: "1 Đường A, Quảng Nam", MST: "4000123456", SDT: "0235 123 456" }); // như HTML cấp phép: không có người đại diện
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 2, nhanvien: [{ "Mã NV": "PART-FIXTURE" }], auditlog: [],
    congty: [{ "Mã công ty": "C4000123456", "Tên công ty": "Tên gõ tay", "Địa chỉ": "Sai", "Số điện thoại": "0900 tay", "Người đại diện pháp luật": "Gõ tay cũ" }] }));
  h = await launch(LIC, DATA);
  await h.page.locator("[data-access-skip]").click();
  await h.page.waitForSelector("#nav button[data-k=home]");
  await openCompanyTab(h.page, "ct");
  for (const k of ["Tên công ty", "Địa chỉ", "Mã số thuế", "Số điện thoại"]) {
    assert.equal(await h.page.locator('[data-company-card] [data-locked="1"][data-k="' + k + '"]').count(), 1, k + " bị khóa");
    assert.equal(await h.page.locator('[data-company-card] [data-editable] [data-k="' + k + '"]').count(), 0, k + " không có ô nhập");
  }
  assert.equal(await h.page.locator('[data-company-card] [data-license-value="Địa chỉ"]').innerText(), "1 Đường A, Quảng Nam");
  assert.equal(await h.page.locator('[data-company-card] [data-license-value="Số điện thoại"]').innerText(), "0235 123 456", "SĐT theo giấy phép, đè SĐT gõ tay");
  const rep = h.page.locator('[data-company-card] [data-editable] [data-k="Người đại diện pháp luật"] input');
  assert.equal(await rep.count(), 1, "người đại diện không thuộc giấy phép → sửa tay");
  assert.deepEqual(await h.page.locator("[data-company-card] h4").allInnerTexts(), ["Sửa thông tin pháp lý", "Sửa thông tin khác"]);
  assert.match(await h.page.locator('[data-company-card] [data-locked="1"][data-k="Mã số thuế"] label').innerText(), /Mã số thuế \(\*\)/);
  assert.equal(await h.page.locator('[data-company-card] [data-editable] label', { hasText: "(*)" }).count(), 0, "ô sửa tay không chứa trường đánh dấu (*)");
  await h.page.getByRole("button", { name: "Đề nghị cập nhật từ giấy phép…" }).click();
  await h.page.waitForSelector("[data-license-request]");
  assert.ok((await h.page.locator("[data-license-request]").inputValue()).startsWith("HAK4."), "nút Đề nghị cập nhật từ giấy phép mở hộp tạo mã yêu cầu HAK4");
  await h.page.locator("#modal footer button", { hasText: "Hủy" }).click();
  assert.equal(await rep.inputValue(), "Gõ tay cũ");
  await rep.fill("Nguyễn Văn Tay");
  await h.page.getByRole("button", { name: /Lưu hồ sơ công ty/ }).click();
  await sleep(700);
  data = await load(h.page);
  assert.equal(data.congty[0]["Người đại diện pháp luật"], "Nguyễn Văn Tay");
  assert.equal(data.congty[0]["Địa chỉ"], "1 Đường A, Quảng Nam"); assert.equal(data.congty[0]["Số điện thoại"], "0235 123 456");
  await close(h);
  h = await launch(LIC, DATA);
  data = await load(h.page);
  assert.equal(data.congty[0]["Người đại diện pháp luật"], "Nguyễn Văn Tay", "mở lại app: trường sửa tay được giữ, không bị giấy phép đè");
  assert.equal(data.congty[0]["Tên công ty"], "Công ty TNHH HAK Quảng Nam");
  ok("Trường trùng giấy phép (tên, địa chỉ, MST, SĐT) lấy theo giấy phép và khóa; trường còn lại (người đại diện) sửa tay, lưu tay, giữ qua lần mở app");
  await close(h);

  // 8. Giấy phép đã cài, dữ liệu thuộc MST khác (ví dụ vừa khôi phục bản sao của công ty khác): KHÔNG tự đè thông tin công ty, chỉ cảnh báo
  LIC = tmp("lic9"); DATA = tmp("data9");
  provision(LIC, CO_B); // MST 0999888777
  fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify(existing("4000123456")));
  h = await launch(LIC, DATA);
  await h.page.locator("[data-access-skip]").click();
  await h.page.waitForSelector("#nav button[data-k=home]");
  data = await load(h.page);
  assert.equal(data.congty[0]["Tên công ty"], "Công ty cũ", "không đè tên công ty của dữ liệu khác MST");
  assert.equal(data.congty[0]["Mã số thuế"], "4000123456");
  assert.equal(data.auditlog.filter((a) => a.thaoTac === "COMPANY_SYNC_BY_LICENSE").length, 0, "không đồng bộ");
  await openCompanyTab(h.page, "ct");
  const mm = await h.page.locator("[data-mst-mismatch]").innerText();
  assert.match(mm, /mã số thuế trong giấy phép \(0999888777\) khác mã số thuế của dữ liệu hiện có \(4000123456\)/);
  assert.match(mm, /KHÔNG tự đổi/);
  ok("Giấy phép khác MST dữ liệu khi mở app: không tự đè thông tin công ty, Hồ sơ công ty hiện cảnh báo lệch MST");
  await close(h);
  process.exit(0);
})().catch((e) => { console.error("FAIL", e && e.stack || e); process.exit(1); });
