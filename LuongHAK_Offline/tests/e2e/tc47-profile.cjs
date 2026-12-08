"use strict";
/* global window */
// TC-47 / LU-D07 trên EXE đóng gói với HỒ SƠ ĐÃ KÍCH HOẠT (giấy phép sống ngắn do chủ sở hữu cấp cho công ty thử, hoặc khóa QA khi chạy thử CI).
// Không tự cấp phép. Không in mã/giấy phép. Ghi kết quả đã lọc. Dữ liệu giả lập của công ty thử.
//   HAK_PACKAGED_EXE, HAK_PROFILE_DATA, HAK_PROFILE_LIC, TC47_USER, TC47_PASS           (bắt buộc)
//   HAK_QA_ISSUER_PEM            : CHỈ khi chạy thử CI với EXE QA — tự trả lời yêu cầu đặt lại mật khẩu
//   HAK_RESET_RESPONSE_FILE      : JSON {"response":"HAKA4...","file":"<nội dung .haksetup>"} do chủ sở hữu cấp trong chat; thiếu → bước đặt lại ghi NOT_RUN
//   TC47_MAX_WAIT_MIN (mặc định 180): không chờ quá số phút này cho tới lúc hết hạn
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const EXE = process.env.HAK_PACKAGED_EXE; for (const k of ["HAK_PACKAGED_EXE", "HAK_PROFILE_DATA", "HAK_PROFILE_LIC", "TC47_USER", "TC47_PASS"]) if (!process.env[k]) { console.error("Thiếu " + k); process.exit(2); }
const MARK = "TC47-MARK", wait = (ms) => new Promise((r) => setTimeout(r, ms));
const base = fs.mkdtempSync(path.join(os.tmpdir(), "tc47p-")), data = path.join(base, "data"), lic = path.join(base, "lic"), out = path.join(base, "out");
fs.cpSync(process.env.HAK_PROFILE_DATA, data, { recursive: true }); fs.cpSync(process.env.HAK_PROFILE_LIC, lic, { recursive: true }); fs.mkdirSync(out);
const results = []; const rec = (id, status, d) => { results.push({ id, status }); console.log(status + " " + id + (d ? " — " + String(d).slice(0, 300) : "")); };
const must = (id, fn) => Promise.resolve().then(fn).then(() => rec(id, "PASS")).catch((e) => rec(id, "FAIL", e.message));
const watchdog = setTimeout(() => { console.error("Timed out TC-47 profile"); process.exit(1); }, (Number(process.env.TC47_MAX_WAIT_MIN || 180) + 20) * 60000); watchdog.unref();
const launch = () => _electron.launch({ executablePath: EXE, args: ["--no-sandbox"], env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1", HAK_DOWNLOAD_DIR: out, HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_SCHEDULE_TICK_MS: "300000" } });
(async () => {
  const app = await launch(), page = await app.firstWindow();
  await page.waitForSelector("#main input[data-f=u]", { timeout: 40000 });
  await page.fill("#main input[data-f=u]", process.env.TC47_USER); await page.fill("#main input[data-f=p]", process.env.TC47_PASS); await page.click("#main button.big");
  await page.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  const li = await page.evaluate(() => window.hakLicenseInfo.get());
  assert.ok(li && li.ok && li.expiresAt, "giấy phép của hồ sơ phải còn hạn lúc bắt đầu");
  const leftMs = li.expiresAt * 1000 - Date.now(), maxMs = Number(process.env.TC47_MAX_WAIT_MIN || 180) * 60000;
  console.log("Còn " + Math.round(leftMs / 1000) + " giây tới hạn (không in thông tin giấy phép khác)");
  assert.ok(leftMs > 0 && leftMs <= maxMs, "hạn giấy phép phải trong " + maxMs / 60000 + " phút để chờ được (hạn thực: " + Math.round(leftMs / 60000) + " phút)");
  const added = await page.evaluate((m) => { const r = window.hakStore.load(); const d = JSON.parse(r.text); d.nhanvien = (d.nhanvien || []).concat([{ "Mã NV": m, "Họ và tên": "Nhân viên kiểm hết hạn" }]); return window.hakStore.save(JSON.stringify(d)); }, MARK);
  assert.equal(added, true, "đang hoạt động: ghi được dữ liệu thử");
  await must("TC-47-active-read", async () => assert.ok(JSON.parse((await page.evaluate(() => window.hakStore.load())).text).nhanvien.some((x) => x["Mã NV"] === MARK)));
  await wait(Math.max(0, leftMs) + 8000);
  await must("TC-47-expiry-recovery-screen", async () => { await page.waitForSelector("#main [data-expired-recovery]", { timeout: 30000 }); });
  await must("TC-47-session-revoked", async () => assert.equal((await page.evaluate(() => window.hakStore.authState())).ok, false));
  await must("TC-47-no-business-data-in-DOM", async () => assert.ok(!(await page.evaluate(() => document.body.innerText + JSON.stringify(Object.keys(window.__hakData || {})))).includes(MARK)));
  const sweep = await page.evaluate(async () => {
    const o = {}; for (const n of Object.keys(window).filter((k) => /^hak[A-Z]/.test(k))) { const m = window[n]; if (!m || typeof m !== "object") continue;
      for (const f of Object.keys(m)) { if (typeof m[f] !== "function" || /^on[A-Z]/.test(f) || n + "." + f === "hakCompany.quitApp") continue;
        let r; try { r = m[f]({}, "x", "x"); if (r && typeof r.then === "function") r = await Promise.race([r, new Promise((res) => setTimeout(() => res("<timeout>"), 4000))]); } catch (e) { r = "<throw>"; }
        try { o[n + "." + f] = String(JSON.stringify(r === undefined ? null : r)); } catch (e) { o[n + "." + f] = "<unserializable>"; } } }
    return o; });
  await must("TC-47-ipc-sweep-no-leak (" + Object.keys(sweep).length + " hàm)", async () => assert.deepEqual(Object.entries(sweep).filter(([, v]) => v.includes(MARK) || v.includes(data)).map((x) => x[0]), []));
  const after = await page.evaluate(async () => { const s = window.hakStore.saveDelta({ table: "nhanvien", action: "upsert", rows: [{ "Mã NV": "TC47-BLOCKED", "Họ và tên": "x" }] }); const l = window.hakStore.load(); let d = null; try { d = await window.hakDocs.list({}); } catch (e) { d = { ok: false }; } let y = null; try { y = await window.hakYears.list(); } catch (e) { y = { ok: false }; }
    return { save: !!(s && s.licenseBlocked), staff: !!(l && l.text && l.text.includes("TC47-MARK")), doc: !!(d && d.ok), yr: !!(y && y.ok) }; });
  await must("TC-47-write-blocked", async () => assert.equal(after.save, true));
  await must("TC-47-read-store-blocked", async () => assert.equal(after.staff, false));
  await must("TC-47-read-docs-years-blocked", async () => assert.deepEqual([after.doc, after.yr], [false, false]));
  await must("TC-47-no-export-file", async () => { await page.evaluate(() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["x"])); a.download = "x.txt"; document.body.appendChild(a); a.click(); }); await wait(1500); assert.equal(fs.readdirSync(out).length, 0); });
  // LU-D07: đặt lại mật khẩu quản trị khi hết hạn — nghiệp vụ vẫn khóa
  await page.getByRole("button", { name: /Quên mật khẩu quản trị \(HAK phục hồi\)/ }).click().catch(() => {});
  let wire = ""; try { await page.waitForSelector("[data-hak-request]", { timeout: 15000 }); wire = await page.locator("[data-hak-request]").inputValue(); } catch (e) { /* không có nút trên màn này */ }
  rec("LU-D07-request-code-shown", wire.startsWith("HAK4.") ? "PASS" : "FAIL", wire ? "mã yêu cầu dạng HAK4 (không in)" : "không thấy mã yêu cầu");
  let resp = null;
  if (process.env.HAK_QA_ISSUER_PEM && wire) { const { fromPem, issue } = require("../helpers/license-issuer"); const a = issue(fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8")), wire, { config: JSON.parse(process.env.TC47_QA_CO) }); resp = { response: a.response, file: a.file }; }
  else if (process.env.HAK_RESET_RESPONSE_FILE && fs.existsSync(process.env.HAK_RESET_RESPONSE_FILE)) resp = JSON.parse(fs.readFileSync(process.env.HAK_RESET_RESPONSE_FILE, "utf8"));
  if (wire && process.env.HAK_RESET_REQUEST_OUT) fs.writeFileSync(process.env.HAK_RESET_REQUEST_OUT, wire); // chỉ cục bộ trên VM, không đưa lên GitHub
  if (!resp) rec("LU-D07-reset-keeps-business-locked", "NOT_RUN", "chưa có phản hồi đặt lại do chủ sở hữu cấp (kênh chat, không GitHub)");
  else await must("LU-D07-reset-keeps-business-locked", async () => {
    await page.setInputFiles("[data-hak-file]", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(resp.file) });
    const f = (k) => page.locator('#main [data-f="' + k + '"]'); const NEWPW = "TC47-MatKhauMoi-2026";
    await f("r").fill(resp.response); await f("u").fill(process.env.TC47_USER); await f("p").fill(NEWPW); await f("p2").fill(NEWPW); await page.locator("#main button.big").click(); await wait(2500);
    assert.equal((await page.evaluate(([u, p]) => window.hakStore.login(u, p), [process.env.TC47_USER, NEWPW])).ok, false, "đặt lại xong vẫn không đăng nhập được khi hết hạn");
    assert.equal((await page.evaluate(() => window.hakStore.authState())).ok, false);
    assert.equal(await page.evaluate(() => window.hakExpiredRecovery.active()), true, "vẫn ở chế độ hết hạn");
  });
  await Promise.race([app.close().catch(() => {}), wait(8000)]);
  clearTimeout(watchdog);
  const fail = results.filter((r) => r.status === "FAIL").length;
  fs.writeFileSync(process.env.TC47_RESULTS || path.join(process.cwd(), "tc47-profile-results.json"), JSON.stringify(results, null, 1));
  console.log("TC47-PROFILE " + (fail ? "FAIL " + fail : "PASS") + " / " + results.length + " mục (NOT_RUN: " + results.filter((r) => r.status === "NOT_RUN").length + ")");
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error(e.stack || e.message); process.exitCode = 1; }).finally(() => { try { fs.rmSync(base, { recursive: true, force: true }); } catch (e) { /* EBUSY */ } process.exit(process.exitCode || 0); });
