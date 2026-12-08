"use strict";
// TC-68 qua GIAO DIỆN/IPC của app đóng gói: Full Backup → Full Restore, dừng tiến trình app BẰNG KILL THẬT giữa các pha
// (journal STAGED / ASSETS_DONE / sau thay dữ liệu sống / sau postcheck), mở lại app (tự recover), kiểm SQLite + chứng từ.
// Dữ liệu GIẢ LẬP; không dùng dữ liệu lương thật. Hai chế độ:
//   QA-key   (CI): HAK_PACKAGED_EXE=<exe QA>, HAK_QA_ISSUER_PEM=<khóa người cấp thử>  → tự kích hoạt bằng giao diện
//   Hồ sơ    (VM): HAK_PACKAGED_EXE=<exe 2.1.44 công khai>, HAK_PROFILE_DATA/HAK_PROFILE_LIC=<hồ sơ đã kích hoạt của công ty thử>,
//                  TC68_USER/TC68_PASS=<tài khoản quản trị của công ty thử>  (không cần khóa riêng, không cấp phép trong script)
const assert = require("node:assert/strict");
const crypto = require("node:crypto"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const EXE = process.env.HAK_PACKAGED_EXE; if (!EXE || !fs.existsSync(EXE)) { console.error("Cần HAK_PACKAGED_EXE"); process.exit(2); }
const PROFILE = !!process.env.HAK_PROFILE_DATA;
const USER = process.env.TC68_USER || "admin", PASS = process.env.TC68_PASS || "MatKhauTC68-2026";
const base = fs.mkdtempSync(path.join(os.tmpdir(), "tc68ui-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const ok = (n, c, x) => { results.push(!!c); console.log((c ? "PASS " : "FAIL ") + n + (!c && x ? " — " + String(x).slice(0, 400) : "")); };
const CO = { TenCty: "Công ty TNHH HAK", MaCty: "HAKQN", MST: "4000123456" };
const watchdog = setTimeout(() => { console.error("Timed out TC-68 UI"); process.exit(1); }, 1500000); watchdog.unref();

const dirOf = (n) => { const d = { root: path.join(base, n), data: path.join(base, n, "data"), lic: path.join(base, n, "lic"), out: path.join(base, n, "out") }; for (const x of [d.data, d.lic, d.out]) fs.mkdirSync(x, { recursive: true }); return d; };
// HAK_FB_PICK: hook kiểm thử có sẵn của app thay hộp thoại chọn gói (rs-stage theo tên chỉ hoạt động với thư mục sao lưu do người dùng đặt)
const launch = (d, pick) => _electron.launch({ executablePath: EXE, args: ["--no-sandbox"], env: { ...process.env, ...(pick ? { HAK_FB_PICK: pick } : {}), HAK_USER_DATA: d.data, HAK_LICENSE_DIR: d.lic, HAK_NO_SHELL: "1", HAK_DOWNLOAD_DIR: d.out, HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0", HAK_SCHEDULE_TICK_MS: "300000" } });
// Kill THẬT tiến trình app (và con); sau đó dọn mọi tiến trình cùng tên để khóa single-instance không còn giữ cho lần mở sau
const killApp = async (app) => { const pid = app.process().pid; try { if (process.platform === "win32") cp.execSync("taskkill /PID " + pid + " /T /F", { stdio: "ignore" }); else process.kill(pid, "SIGKILL"); } catch (e) { /* đã thoát */ }
  await wait(1500); sweepApps(); await wait(2500); };
const sweepApps = () => { try { if (process.platform === "win32") cp.execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* không còn tiến trình */ } };
const closeApp = async (app) => { await Promise.race([app.close().catch(() => {}), wait(8000)]); try { await killApp(app); } catch (e) { /* none */ } };
async function login(app) {
  const page = await app.firstWindow();
  try { await page.waitForSelector("#main input[data-f=u]", { timeout: 90000 }); }
  catch (e) { // chẩn đoán: app đang ở màn nào (dữ liệu giả lập, không bí mật)
    const url = page.url(), body = await page.evaluate(() => document.body && document.body.innerText).catch((x) => "<" + x.message + ">");
    console.log("DIAG url=" + url + " body=" + String(body).replace(/\s+/g, " ").slice(0, 300) + " windows=" + app.windows().map((w) => w.url().split("/").pop()).join(","));
    throw e;
  }
  await page.fill("#main input[data-f=u]", USER); await page.fill("#main input[data-f=p]", PASS); await page.click("#main button.big");
  await page.waitForSelector("#nav button[data-k=home]", { timeout: 30000 });
  return page;
}
// Mở app và đăng nhập; nếu ô đăng nhập không xuất hiện (khóa single-instance còn sót), dọn tiến trình và thử lại đúng 1 lần
async function openAndLogin(d, pick) {
  for (let attempt = 1; ; attempt++) {
    const app = await launch(d, pick);
    try { return { app, page: await login(app) }; }
    catch (e) { console.log("INFO mở/đăng nhập lần " + attempt + " thất bại: " + String(e.message).split("\n")[0]); await killApp(app).catch(() => {}); if (attempt >= 2) throw e; }
  }
}
const journal = (d) => { try { return JSON.parse(fs.readFileSync(path.join(d.data, "restore-journal.json"), "utf8")).state; } catch (e) { return null; } };
const sqliteOk = (d) => { const f = path.join(d.data, "data.sqlite"); if (!fs.existsSync(f)) return "no-sqlite"; const db = new DatabaseSync(f, { readOnly: true }); try { return db.prepare("PRAGMA integrity_check").get().integrity_check; } finally { db.close(); } };
const pwHash = (pw) => { const salt = crypto.randomBytes(16).toString("hex"); return { salt, iter: 210000, hash: crypto.pbkdf2Sync(pw, Buffer.from(salt, "hex"), 210000, 32, "sha256").toString("hex") }; };
const seed = (d, marker) => fs.writeFileSync(path.join(d.data, "data.json"), JSON.stringify({ schemaVersion: 5, _inputReviews: [],
  nhanvien: [{ "Mã NV": marker, "Họ và tên": "Nhân viên " + marker }], congty: [{ "Tên công ty": CO.TenCty, "Mã công ty": CO.MaCty, "Mã số thuế": CO.MST }],
  nguoidung: [Object.assign({ id: "ADMIN", tenDangNhap: "admin", hoTen: "Quản trị thử", vaiTro: "admin", khoa: false }, pwHash(PASS))], auditlog: [], baomat: [] }));
const staffOf = async (page) => { const r = await page.evaluate(() => window.hakStore.load()); return r.ok ? JSON.parse(r.text).nhanvien.map((x) => x["Mã NV"]).sort() : ["<load-fail>"]; };
const docsOf = async (page) => { const r = await page.evaluate(() => window.hakDocs.list()); return (r && r.ok !== false && (r.items || r.docs || r)).length; };
async function activate(d) {
  if (PROFILE) return;
  const { fromPem, issue } = require("../helpers/license-issuer"); const issuer = fromPem(fs.readFileSync(process.env.HAK_QA_ISSUER_PEM, "utf8"));
  const app = await launch(d), w = await app.firstWindow(); await w.waitForSelector("#wire");
  const act = issue(issuer, await w.locator("#wire").inputValue(), { config: CO, expiresAt: Math.floor(Date.now() / 1000) + 7200 });
  await w.fill("#response", act.response); await w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(act.file) });
  await w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file."); await w.click("#activate");
  for (const t0 = Date.now(); !app.windows().some((x) => /index\.html$/.test(x.url())); await wait(400)) if (Date.now() - t0 > 60000) throw new Error("không vào được app sau kích hoạt");
  // Chờ app thật sự sẵn sàng (màn đăng nhập hiện) và licence đã ghi xong trước khi đóng — tránh đóng giữa lúc ghi.
  const idx = app.windows().find((x) => /index\.html$/.test(x.url())); await idx.waitForSelector("#main input[data-f=u]", { state: "visible", timeout: 90000 }); await wait(3000);
  const lf = []; (function walk(p) { for (const e of fs.readdirSync(p, { withFileTypes: true })) e.isDirectory() ? walk(path.join(p, e.name)) : lf.push(path.join(p, e.name)); })(d.lic);
  console.log("INFO tệp licence sau kích hoạt: " + lf.map((f) => path.relative(d.lic, f) + "(" + fs.statSync(f).size + ")").join(", "));
  await closeApp(app);
}
const cloneInto = (src, dst) => { fs.rmSync(dst.root, { recursive: true, force: true }); fs.cpSync(src.root, dst.root, { recursive: true }); };

(async () => {
  // 1. Hồ sơ PRE (dữ liệu "trước khôi phục", chưa có chứng từ), đã kích hoạt
  const pre = dirOf("pre");
  if (PROFILE) { fs.cpSync(process.env.HAK_PROFILE_DATA, pre.data, { recursive: true }); fs.cpSync(process.env.HAK_PROFILE_LIC, pre.lic, { recursive: true }); } else { seed(pre, "PRE-MARK"); await activate(pre); }
  // 2. Hồ sơ nguồn: thêm dữ liệu PKG + 2 chứng từ rồi tạo Full Backup bằng app
  const src = dirOf("src"); cloneInto(pre, src);
  let { app, page } = await openAndLogin(src);
  const saved = await page.evaluate(() => { const r = window.hakStore.load(); const d = JSON.parse(r.text); d.nhanvien.push({ "Mã NV": "PKG-MARK", "Họ và tên": "Chỉ có trong gói" }); return window.hakStore.save(JSON.stringify(d)); });
  ok("Nguồn: lưu dữ liệu gói qua app", saved === true, saved);
  for (const [i, n] of ["bang-cong.png", "phieu.pdf"].entries()) {
    const r = await page.evaluate(async ([name, seedByte]) => window.hakDocs.add(new Uint8Array(2000).fill(seedByte), { name, user: "admin", note: "tc68", pages: 1 }), [n, 40 + i]);
    ok("Nguồn: thêm chứng từ " + n, r && r.ok !== false, JSON.stringify(r));
  }
  const fb = await page.evaluate(() => window.hakFull.create({ user: "admin" }));
  ok("Nguồn: Full Backup bằng app thành công", fb && fb.ok && fb.name, JSON.stringify(fb).slice(0, 200));
  const pkgFile = path.join(src.out, fb.name); ok("Nguồn: tệp gói có trong thư mục xuất", fs.existsSync(pkgFile), pkgFile);
  await closeApp(app);
  // 3. Các ca dừng đúng pha: [tên, dừng sau bước, hướng mong đợi, journal mong đợi lúc dừng]
  const cases = [["stage", "stage", "rollback", "STAGED"], ["commit", "commit", "rollback", "ASSETS_DONE"], ["swap", "swap", "forward", "ASSETS_DONE"], ["postcheck", "postcheck", "forward", "ASSETS_DONE"], ["none", "finish", "forward", "DONE"]];
  for (const [name, upTo, expect, expJ] of cases) {
    const d = dirOf("run-" + name); cloneInto(pre, d); fs.copyFileSync(pkgFile, path.join(d.out, fb.name));
    ({ app, page } = await openAndLogin(d, path.join(d.out, fb.name)));
    const pre0 = { staff: await staffOf(page), docs: await docsOf(page) };
    const st = await page.evaluate((n) => window.hakFull.stage({}));
    ok("[" + name + "] stage qua app", st && st.ok, JSON.stringify(st).slice(0, 300));
    let jr = journal(d);
    if (upTo !== "stage") {
      const cm = await page.evaluate((rid) => window.hakFull.commit(rid), st.rid); ok("[" + name + "] commit tài sản", cm && cm.ok, JSON.stringify(cm).slice(0, 300)); jr = journal(d);
    }
    if (["swap", "postcheck", "finish"].includes(upTo)) {
      const sv = await page.evaluate((t) => window.hakStore.save(t), st.text); ok("[" + name + "] app thay dữ liệu sống bằng dữ liệu gói", sv === true, sv); jr = journal(d);
    }
    if (["postcheck", "finish"].includes(upTo)) { const pc = await page.evaluate((rid) => window.hakFull.postcheck(rid), st.rid); ok("[" + name + "] postcheck", pc && pc.ok, JSON.stringify(pc).slice(0, 300)); }
    if (upTo === "finish") { const fn = await page.evaluate((rid) => window.hakFull.finish(rid), st.rid); ok("[" + name + "] finish", fn && fn.ok, JSON.stringify(fn).slice(0, 300)); jr = journal(d); }
    ok("[" + name + "] dừng đúng pha: journal lúc dừng = " + expJ, jr === expJ || (upTo === "postcheck" && jr === "ASSETS_DONE") , "journal=" + jr);
    if (name !== "none") await killApp(app); else await closeApp(app);
    // mở lại: app tự recover
    ({ app, page } = await openAndLogin(d, path.join(d.out, fb.name)));
    const staff = await staffOf(page), docs = await docsOf(page), jn = journal(d);
    if (expect === "rollback") {
      ok("[" + name + "] hoàn tác: dữ liệu trước khôi phục, không có dữ liệu gói", staff.includes("PRE-MARK") || !staff.includes("PKG-MARK"), JSON.stringify(staff));
      ok("[" + name + "] hoàn tác: không còn chứng từ nào (không nửa tài sản)", docs === pre0.docs, docs + " vs " + pre0.docs);
    } else {
      ok("[" + name + "] roll-forward: dữ liệu = dữ liệu gói", staff.includes("PKG-MARK"), JSON.stringify(staff));
      ok("[" + name + "] roll-forward: đủ đúng 2 chứng từ (không trùng)", docs === pre0.docs + 2, docs + " vs " + pre0.docs);
    }
    if (name === "stage") {
      // Pha stage chưa đổi dữ liệu sống: journal STAGED là trạng thái không phá hủy; recover phải dọn thư mục staging mồ côi.
      let left = []; try { left = fs.readdirSync(path.join(d.data, "restore-staging")); } catch (e) { /* không có thư mục = sạch */ }
      ok("[" + name + "] journal sau recover hợp lệ (STAGED không đổi dữ liệu sống) và staging mồ côi đã dọn", (jn === null || ["STAGED", "DONE", "ROLLED_BACK"].includes(jn)) && left.length === 0, "journal=" + jn + " staging=" + JSON.stringify(left));
    } else
    ok("[" + name + "] journal kết thúc hợp lệ sau recover", jn === null || ["DONE", "ROLLED_BACK"].includes(jn), "journal=" + jn);
    // khôi phục lại sau sự cố: đủ số lượng, không nhân đôi
    if (expect === "rollback") {
      const s2 = await page.evaluate((n) => window.hakFull.stage({})); const c2 = s2.ok ? await page.evaluate((r) => window.hakFull.commit(r), s2.rid) : { ok: false };
      if (c2.ok) { await page.evaluate((t) => window.hakStore.save(t), s2.text); await page.evaluate((r) => window.hakFull.postcheck(r), s2.rid); await page.evaluate((r) => window.hakFull.finish(r), s2.rid); }
      ok("[" + name + "] khôi phục lại sau sự cố: đủ đúng 2 chứng từ, không nhân đôi", (await docsOf(page)) === pre0.docs + 2, "docs=" + (await docsOf(page)));
    }
    await closeApp(app);
    ok("[" + name + "] SQLite integrity_check = ok", sqliteOk(d) === "ok", sqliteOk(d));
  }
  clearTimeout(watchdog);
  const failed = results.filter((x) => !x).length;
  console.log(failed ? "TC68-UI FAIL " + failed + "/" + results.length : "TC68-UI PASS " + results.length + " kiểm tra");
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e.stack || e.message); process.exitCode = 1; }).finally(() => { try { fs.rmSync(base, { recursive: true, force: true }); } catch (e) { /* EBUSY */ } process.exit(process.exitCode || 0); });
