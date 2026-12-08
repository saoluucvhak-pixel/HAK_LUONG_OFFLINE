// Cai dat -> khoi dong -> go cai dat bang EXE CONG KHAI 2.1.44 tren du lieu gia lap, cach ly. Khong can giay phep.
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const [setup, out] = process.argv.slice(2); const res = [];
const ok = (n, c, d) => { res.push({ id: n, result: c ? "PASS" : "FAIL", detail: c ? "" : String(d || "") }); console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : " - " + d)); };
(async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "hakqa-smoke-")), inst = path.join(base, "app"), data = path.join(base, "data"), lic = path.join(base, "lic");
  [data, lic].forEach((d) => fs.mkdirSync(d, { recursive: true }));
  const r = cp.spawnSync(setup, ["/S", "/D=" + inst], { windowsHide: true, timeout: 300000 });
  ok("smoke-install-exit", r.status === 0, "exit=" + r.status);
  const exe = fs.existsSync(inst) && fs.readdirSync(inst).find((n) => /\.exe$/i.test(n) && !/^uninstall/i.test(n));
  ok("smoke-exe-present", !!exe, "khong thay exe");
  if (exe) {
    const app = await _electron.launch({ executablePath: path.join(inst, exe), args: [], env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1" } });
    const w = await app.firstWindow(); await w.waitForLoadState("domcontentloaded");
    const body = await w.evaluate(() => document.body.innerText);
    ok("smoke-first-run-shows-activation", /Kích hoạt|HAK4|mã yêu cầu/i.test(body), body.slice(0, 120));
    ok("smoke-no-business-data-before-license", !(await w.evaluate(() => !!document.querySelector("#main input[data-f=u]"))), "man hinh dang nhap xuat hien khi chua kich hoat");
    await Promise.race([app.close().catch(() => {}), new Promise((s) => setTimeout(s, 8000))]);
    try { cp.execSync('taskkill /FI "IMAGENAME eq Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ }
  }
  const un = fs.existsSync(inst) && fs.readdirSync(inst).find((n) => /^uninstall/i.test(n));
  ok("smoke-uninstaller-present", !!un, "khong thay uninstaller");
  if (un) { const u = cp.spawnSync(path.join(inst, un), ["/S", "_?=" + inst], { windowsHide: true, timeout: 300000 }); ok("smoke-uninstall-exit", u.status === 0, "exit=" + u.status); try { fs.rmSync(inst, { recursive: true, force: true }); } catch (e) { /* khoa */ } }
  ok("smoke-data-dir-untouched-by-uninstall", fs.existsSync(data), "thu muc du lieu bi xoa");
  fs.rmSync(base, { recursive: true, force: true });
  fs.writeFileSync(path.join(out, "smoke-results.json"), JSON.stringify(res, null, 1));
  const fail = res.filter((x) => x.result === "FAIL").length; console.log("SMOKE " + (fail ? "FAIL " + fail : "PASS") + " / " + res.length); process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.error("FAIL smoke-exception " + (e.message || e)); process.exitCode = 1; }).finally(() => process.exit(process.exitCode || 0));
