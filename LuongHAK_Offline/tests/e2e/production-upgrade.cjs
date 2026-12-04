"use strict";
// TC-56 / TC-66 / LU-24 / RC-59: kích hoạt bằng phản hồi HAK PRODUCTION thật trên máy Windows cô lập rồi nâng cấp stable -> candidate.
// Phản hồi HAKA4 + .haksetup đến dưới dạng bản mã RSA-OAEP/AES-GCM do chủ sở hữu niêm phong (docs/tools/seal-response.html), đăng thành bình luận Issue.
// Runner giữ khóa riêng trong bộ nhớ. Không ghi phản hồi ra log/artifact. Không dùng khóa riêng hay vault production.
// Chạy: node tests/e2e/production-upgrade.cjs --stable <Setup-stable.exe> --candidate <Setup-candidate.exe> --out <dir>
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto"), cp = require("node:child_process");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { fixture } = require("../fixtures/production-carry");
const { createStorage } = require("../../main/storage.js");
const { DatabaseSync } = require("node:sqlite");

const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ""; };
const STABLE = path.resolve(arg("--stable")), CAND = path.resolve(arg("--candidate")), OUT = path.resolve(arg("--out") || "production-upgrade-out");
const WAIT_MIN = Number(process.env.HAK_WAIT_MINUTES || 150), ISSUE = process.env.HAK_RESPONSE_ISSUE || "234", REPO = process.env.GITHUB_REPOSITORY;
const PASS = "ProdUpgrade2026ok", INSTALL = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "hak-prod", "Tinh Luong HAK");
const results = []; fs.mkdirSync(OUT, { recursive: true });
const ok = (n, cond, extra) => { results.push({ name: n, pass: !!cond, extra: cond ? "" : String(extra || "") }); console.log((cond ? "PASS " : "FAIL ") + n + (!cond && extra ? " — " + String(extra).slice(0, 300) : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gh = (args, input) => cp.spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 20e6 });
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const killAll = () => { try { cp.execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ } };
const install = (setup) => cp.spawnSync(setup, ["/S", "/D=" + INSTALL], { windowsHide: true, timeout: 300000 });
const exe = () => path.join(INSTALL, fs.readdirSync(INSTALL).find((n) => /\.exe$/i.test(n) && !/^uninstall/i.test(n)));
const account = (user, role) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return { id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(PASS, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }; };

async function launch() { const app = await _electron.launch({ executablePath: exe(), args: [], env: { ...process.env, HAK_NO_SHELL: "1" } }); return { app, w: await app.firstWindow() }; }
const dataDir = (app) => app.evaluate(({ app: a }) => a.getPath("userData"));
function digest(dir) {
  const db = new DatabaseSync(path.join(dir, "data.sqlite"), { readOnly: true }), out = {};
  try { for (const t of db.prepare("SELECT DISTINCT tbl FROM records ORDER BY tbl").all().map((r) => r.tbl)) { const rows = db.prepare("SELECT json FROM records WHERE tbl = ? ORDER BY json").all(t); out[t] = { n: rows.length, h: crypto.createHash("sha256").update(rows.map((r) => r.json).join("\n")).digest("hex") }; } } finally { db.close(); }
  return out;
}
function licenseFiles(dir) { // mọi tệp giấy phép/đồng hồ/mã cài đặt trong thư mục dữ liệu và %LOCALAPPDATA%\HAK
  const roots = [path.join(process.env.LOCALAPPDATA || "", "HAK"), dir], found = {};
  const walk = (d, depth) => { if (depth > 5 || !fs.existsSync(d)) return; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/^(Cache|Code Cache|GPUCache|Local Storage|Session Storage|blob_storage|Crashpad|DIPS|backups|downloads)/.test(e.name)) walk(p, depth + 1); } else if (/\.(haklic|hakclk|hakreq|hak)$|license|lastseen|install-id|installation|installid/i.test(e.name) && !/pending|\.tmp$/i.test(e.name)) found[p] = sha(p); } };
  roots.forEach((r) => walk(r, 0)); return found;
}
async function pollSealed(session, privateKey) {
  const deadline = Date.now() + WAIT_MIN * 60000;
  while (Date.now() < deadline) {
    const r = gh(["api", `repos/${REPO}/issues/${ISSUE}/comments?per_page=100&sort=created&direction=desc`, "--jq", ".[]|[.id,.body]|@json"]);
    for (const line of (r.stdout || "").split("\n").filter(Boolean)) {
      const [id, body] = JSON.parse(line), m = /^\s*HAKSEAL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\s*$/.exec(body || "");
      if (!m || m[1] !== session) continue;
      try {
        const env = JSON.parse(Buffer.from(m[2], "base64url").toString("utf8"));
        const key = crypto.privateDecrypt({ key: privateKey, oaepHash: "sha256" }, Buffer.from(env.k, "base64url"));
        const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(env.iv, "base64url")); const ct = Buffer.from(env.c, "base64url");
        d.setAuthTag(ct.subarray(ct.length - 16)); const plain = JSON.parse(Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]).toString("utf8"));
        gh(["api", "-X", "DELETE", `repos/${REPO}/issues/comments/${id}`]);
        return plain;
      } catch (e) { console.log("Bình luận niêm phong không giải mã được cho phiên này: " + e.message.slice(0, 80)); }
    }
    await sleep(30000);
  }
  return null;
}

(async () => {
  killAll(); ok("Bộ cài stable và candidate đúng SHA-256 được truyền vào", fs.existsSync(STABLE) && fs.existsSync(CAND), "thiếu tệp");
  console.log("STABLE_SHA256=" + sha(STABLE) + " CANDIDATE_SHA256=" + sha(CAND));
  let r = install(STABLE); ok("Cài bản production nguồn (stable) im lặng", r.status === 0, "exit " + r.status);
  let h = await launch();
  const dir = await dataDir(h.app);
  ok("Bản stable đòi kích hoạt và hiện mã HAK4 trên chính máy thử", /license\.html$/.test(h.w.url()), h.w.url());
  await h.w.waitForSelector("#wire");
  const wire = await h.w.locator("#wire").inputValue();
  ok("Mã yêu cầu có dạng HAK4.", /^HAK4\./.test(wire), wire.slice(0, 12));
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 }), session = crypto.randomBytes(9).toString("base64url");
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64url");
  const note = ["## Yêu cầu cấp phản hồi HAK PRODUCTION (TC-56)", "", "Mã yêu cầu HAK4 (công khai, dùng một lần, chỉ đúng máy thử này):", "", "```", wire, "```", "",
    `Phiên: \`${session}\` — máy thử giữ phiên tối đa ${WAIT_MIN} phút.`, "",
    "Cấp HAKA4 + file .haksetup từ License Center production. Niêm phong bằng `docs/tools/seal-response.html`, rồi đăng **đúng một bình luận** vào Issue này.", "", "Khóa niêm phong công khai:", "```", pub, "```"].join("\n");
  fs.writeFileSync(path.join(OUT, "request.md"), note);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, note + "\n");
  const posted = gh(["api", "-X", "POST", `repos/${REPO}/issues/${ISSUE}/comments`, "--input", "-"], JSON.stringify({ body: note }));
  console.log("Đã đăng yêu cầu lên Issue #" + ISSUE + " (exit " + posted.status + "). Chờ phản hồi niêm phong tối đa " + WAIT_MIN + " phút.");
  const sealed = await pollSealed(session, privateKey);
  if (!sealed) { ok("Nhận được phản hồi niêm phong trong thời hạn", false, "hết " + WAIT_MIN + " phút"); return finish(); }
  console.log("::add-mask::" + sealed.response); ok("Phản hồi niêm phong giải mã được bằng khóa riêng của phiên", typeof sealed.response === "string" && typeof sealed.file === "string");
  await h.w.fill("#response", String(sealed.response).replace(/\s+/g, ""));
  await h.w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(sealed.file, "base64") });
  await h.w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await h.w.click("#activate");
  let main = null; for (const t0 = Date.now(); Date.now() - t0 < 90000 && !main;) { main = h.app.windows().find((x) => /index\.html$/.test(x.url())); if (!main) { const e = await h.w.locator("#error").innerText().catch(() => ""); if (e) { ok("Kích hoạt bằng phản hồi production", false, e); return finish(h); } await sleep(500); } }
  ok("Kích hoạt bằng phản hồi production hợp lệ trên chính máy đã tạo yêu cầu", !!main);
  if (!main) return finish(h);
  await main.waitForSelector("#main > *"); await h.app.close().catch(() => {}); killAll(); await sleep(2000);

  // Dữ liệu thử nghiệm giả lập + tài khoản (ghi bằng thư viện lưu trữ của app), rồi mở lại bằng chính bản stable
  const d = fixture(); d.auditlog = []; d.baomat = []; d.schemaVersion = 2; d.sanluong = []; d.chamcong = []; d.nguoidung = [account("admin", "admin"), account("ketoan", "ketoanluong")];
  const lic0 = licenseFiles(dir); ok("Giấy phép production được lưu trên máy (có tệp giấy phép)", Object.keys(lic0).length > 0, JSON.stringify(Object.keys(lic0)));
  createStorage(dir).save(JSON.stringify(d));
  h = await launch(); ok("Mở lại stable sau kích hoạt: vào thẳng ứng dụng, không đòi kích hoạt", !/license\.html$/.test(h.w.url()), h.w.url());
  await h.w.waitForSelector('#main input[data-f=u]'); await h.w.fill('#main input[data-f=u]', "admin"); await h.w.fill('#main input[data-f=p]', PASS); await h.w.click("#main button.big");
  await h.w.waitForSelector("#nav button[data-k=home]", { timeout: 60000 }); ok("Đăng nhập bằng tài khoản đã thiết lập trên bản stable", true);
  const info0 = await h.w.evaluate(() => window.hakLicenseInfo && window.hakLicenseInfo.get());
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const base = digest(dir), licBase = licenseFiles(dir);
  fs.mkdirSync(path.join(OUT, "backup"), { recursive: true }); fs.copyFileSync(path.join(dir, "data.sqlite"), path.join(OUT, "backup", "baseline.sqlite"));
  ok("Baseline trước nâng cấp: bảng dữ liệu, giấy phép, bản sao lưu", Object.keys(base).length > 3 && Object.keys(licBase).length > 0, JSON.stringify(Object.keys(base)));
  fs.writeFileSync(path.join(OUT, "baseline.json"), JSON.stringify({ tables: base, licenseHashes: Object.fromEntries(Object.entries(licBase).map(([k, v]) => [path.basename(k), v])), info: info0 && { ok: info0.ok, expiresAt: info0.expiresAt, daysLeft: info0.daysLeft } }, null, 2));

  r = install(CAND); ok("Nâng cấp đè bằng EXE candidate (im lặng)", r.status === 0, "exit " + r.status);
  h = await launch(); await sleep(1500);
  ok("Sau nâng cấp mở ứng dụng: không phải kích hoạt lại (giấy phép production giữ nguyên)", !/license\.html$/.test(h.w.url()), h.w.url());
  await h.w.waitForSelector('#main input[data-f=u]'); await h.w.fill('#main input[data-f=u]', "admin"); await h.w.fill('#main input[data-f=p]', PASS); await h.w.click("#main button.big");
  await h.w.waitForSelector("#nav button[data-k=home]", { timeout: 60000 }); ok("Đăng nhập lại bằng tài khoản cũ sau nâng cấp", true);
  const info1 = await h.w.evaluate(() => window.hakLicenseInfo && window.hakLicenseInfo.get());
  ok("Thẻ giấy phép còn hiệu lực, cùng hạn dùng", !!(info1 && info0 && info1.ok && info1.expiresAt === info0.expiresAt), JSON.stringify(info1 && { ok: info1.ok, e: info1.expiresAt }));
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const after = digest(dir), licAfter = licenseFiles(dir);
  const diffTables = Object.keys({ ...base, ...after }).filter((t) => !base[t] || !after[t] || base[t].n !== after[t].n || base[t].h !== after[t].h);
  ok("Đối chiếu từng bảng dữ liệu trước/sau nâng cấp (số dòng và băm)", diffTables.length === 0, "khác: " + diffTables.join(","));
  const licDiff = Object.keys({ ...licBase, ...licAfter }).filter((k) => licBase[k] !== licAfter[k]);
  ok("Tệp giấy phép, đồng hồ và mã cài đặt giữ nguyên byte", licDiff.length === 0, licDiff.map((k) => path.basename(k)).join(","));
  finish();
})().catch((e) => { ok("Chạy nâng cấp production không lỗi", false, e && e.stack || e); finish(); });
function finish() { killAll(); fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2)); const bad = results.filter((x) => !x.pass).length; console.log(bad ? "FAILED " + bad : "ALL PASS"); process.exit(bad ? 1 : 0); }
