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
const STABLE = path.resolve(arg("--stable")), PREV41 = path.resolve(arg("--prev41")), CAND = path.resolve(arg("--candidate")), OUT = path.resolve(arg("--out") || "production-upgrade-out");
const WAIT_MIN = Number(process.env.HAK_WAIT_MINUTES || 150), ISSUE = process.env.HAK_RESPONSE_ISSUE || "234", REPO = process.env.GITHUB_REPOSITORY;
const PASS = "ProdUpgrade2026ok", INSTALL = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "hak-prod", "Tinh Luong HAK");
const ALLOWED_AUTHORS = (process.env.HAK_SEAL_AUTHORS || process.env.GITHUB_REPOSITORY_OWNER || "").split(",").map((x) => x.trim()).filter(Boolean); // chỉ nhận bản mã do chủ sở hữu đăng
if (!ALLOWED_AUTHORS.length) { console.error("Thiếu danh sách tác giả được phép (HAK_SEAL_AUTHORS)"); process.exit(2); }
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
    const r = gh(["api", "--paginate", `repos/${REPO}/issues/${ISSUE}/comments?per_page=100`, "--jq", `.[]|select(.user.login as $u|${JSON.stringify(ALLOWED_AUTHORS)}|index($u))|[.id,.body]|@json`]);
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

const login = async (w) => { await w.waitForSelector("#main input[data-f=u]", { timeout: 60000 }); await w.fill("#main input[data-f=u]", "admin"); await w.fill("#main input[data-f=p]", PASS); await w.click("#main button.big"); await w.waitForSelector("#nav button[data-k=home]", { timeout: 60000 }); };
const snapshot = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }), out = {}; try { for (const t of db.prepare("SELECT DISTINCT tbl FROM records").all().map((r) => r.tbl)) out[t] = db.prepare("SELECT json FROM records WHERE tbl = ?").all(t).map((r) => r.json).sort(); } finally { db.close(); } return out; };
const integrity = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }); try { return db.prepare("PRAGMA integrity_check").get().integrity_check; } finally { db.close(); } };
const LOGIN_FIELDS = new Set(["dangNhapLuc"]);           // trường tài khoản được phép đổi khi đăng nhập
const AUDIT_OK = new Set(["Đăng nhập", "Đăng xuất", "COMPANY_SYNC_BY_LICENSE"]); // thao tác nhật ký mới hợp lệ
/** So hai ảnh chụp dữ liệu. Không bỏ cả bảng: nhật ký chỉ được thêm mục hợp lệ; tài khoản chỉ đổi trường đăng nhập; congty chỉ đổi khi cho phép đồng bộ giấy phép. */
function compare(a, b, o) {
  const bad = [], keys = new Set([...Object.keys(a), ...Object.keys(b)]), extra = (o && o.addedNhanvien) || 0;
  for (const t of keys) {
    const x = a[t] || [], y = b[t] || [];
    if (t === "auditlog") {
      const miss = x.filter((r) => !y.includes(r)); if (miss.length) bad.push("auditlog: mất " + miss.length + " mục cũ");
      const added = y.filter((r) => !x.includes(r)).map((r) => { try { return JSON.parse(r).thaoTac; } catch (e) { return "?"; } }), notOk = added.filter((n) => !AUDIT_OK.has(n)); if (notOk.length) bad.push("auditlog: mục mới không hợp lệ " + [...new Set(notOk)].join("|"));
    } else if (t === "nguoidung") {
      const key = (r) => JSON.parse(r).tenDangNhap, mx = new Map(x.map((r) => [key(r), JSON.parse(r)])), my = new Map(y.map((r) => [key(r), JSON.parse(r)]));
      if (mx.size !== my.size) bad.push("nguoidung: số tài khoản " + mx.size + "→" + my.size);
      for (const [k, u] of mx) { const v = my.get(k); if (!v) { bad.push("nguoidung: mất " + k); continue; } for (const f of new Set([...Object.keys(u), ...Object.keys(v)])) if (!LOGIN_FIELDS.has(f) && JSON.stringify(u[f]) !== JSON.stringify(v[f])) bad.push("nguoidung[" + k + "]." + f + " đổi"); }
    } else if (t === "congty") {
      if (!(o && o.allowCompany) && JSON.stringify(x) !== JSON.stringify(y)) bad.push("congty đổi ngoài đồng bộ giấy phép");
    } else if (t === "nhanvien") {
      const miss = x.filter((r) => !y.includes(r)); if (miss.length) bad.push("nhanvien: mất " + miss.length + " dòng"); if (y.length !== x.length + extra) bad.push("nhanvien: " + x.length + "→" + y.length + " (kỳ vọng +" + extra + ")");
    } else if (JSON.stringify(x) !== JSON.stringify(y)) bad.push(t + " đổi (" + x.length + "→" + y.length + ")");
  }
  return bad;
}
/** Luồng đặt lại mật khẩu bằng giấy phép HAK (production) còn sống: tạo được yêu cầu HAK4 mới; phản hồi giả bị từ chối và KHÔNG đổi tài khoản nào. */
async function recoveryProbe(w, label) {
  const ld0 = await w.evaluate(() => window.hakStore.load()), users0 = JSON.stringify((JSON.parse(ld0.text).nguoidung || []).map((u) => [u.tenDangNhap, u.hash, u.salt, u.khoa]).sort());
  const rq = await w.evaluate(() => window.hakReset.request());
  ok("Recovery " + label + ": tạo được yêu cầu HAK4 đặt lại mật khẩu", !!(rq && rq.ok && /^HAK4\./.test(rq.wire || "")), JSON.stringify(rq && { ok: rq.ok, e: rq.error }));
  const bad = await w.evaluate(() => window.hakReset.apply({ response: "HAKA4.khong-hop-le", file: "", username: "admin", password: "MatKhauMoi2026x", confirmPassword: "MatKhauMoi2026x" }));
  ok("Recovery " + label + ": phản hồi giả bị từ chối", !!bad && bad.ok === false, JSON.stringify(bad && { ok: bad.ok }));
  const ld1 = await w.evaluate(() => window.hakStore.load());
  ok("Recovery " + label + ": tài khoản, hash và khóa giữ nguyên sau yêu cầu và từ chối", users0 === JSON.stringify((JSON.parse(ld1.text).nguoidung || []).map((u) => [u.tenDangNhap, u.hash, u.salt, u.khoa]).sort()));
}
async function addEmployee(w, id) {
  const ld = await w.evaluate(() => window.hakStore.load()), doc = JSON.parse(ld.text);
  doc.nhanvien.push({ "Mã NV": id, "Họ và tên": "Nhân viên " + id });
  return w.evaluate(([t, sig]) => window.hakStore.save(t, sig), [JSON.stringify(doc), ld.baseSig]);
}
(async () => {
  killAll();
  ok("Bộ cài stable, 2.1.41 và candidate được truyền vào", fs.existsSync(STABLE) && fs.existsSync(PREV41) && fs.existsSync(CAND), "thiếu tệp");
  console.log("STABLE_SHA256=" + sha(STABLE) + " PREV41_SHA256=" + sha(PREV41) + " CANDIDATE_SHA256=" + sha(CAND));
  // 1. Production nguồn stable 2.1.38 (chưa có cổng HAK4) + dữ liệu giả lập và tài khoản
  let r = install(STABLE); ok("Cài bản production liền trước (stable 2.1.38) im lặng", r.status === 0, "exit " + r.status);
  let h = await launch(); const dir = await dataDir(h.app);
  await h.w.waitForSelector("#main > *", { timeout: 60000 }); await h.app.close().catch(() => {}); killAll(); await sleep(2000);
  const d = fixture(); d.auditlog = []; d.baomat = []; d.schemaVersion = 2; d.psluong = [{"Ngày hạch toán":"2026-09-28","Mã NV":"A","Thưởng":"100000","Thu nhập khác":"0","Trừ khác":"0"}]; d.ungluong = [{"Ngày hạch toán":"2026-09-15","Mã NV":"A","Tạm ứng":"200000"}]; d.chamcong.push({"Kỳ":"2026-09","Mã NV":"A","Hình thức công":"CC","01":1}); d.kyluong = [{ky:"2026-09",trangThai:"closed",kq:{bangluong:[{"Mã NV":"A","Thực lĩnh":1000000},{"Mã NV":"B","Thực lĩnh":1100000}]}}]; d.nguoidung = [account("admin", "admin"), account("ketoan", "ketoanluong")];
  createStorage(dir).save(JSON.stringify(d));
  h = await launch(); await login(h.w); await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const S0 = snapshot(dir);
  for (const t of ["sanluong", "chamcong", "psluong", "ungluong", "kyluong"]) { if (!(S0[t] || []).length) throw new Error("Missing nonempty production baseline: " + t); ok("Baseline nghiệp vụ có dữ liệu: " + t, true); }
  if (!S0.kyluong.some(row => { const k = JSON.parse(row); return k.ky === "2026-09" && k.trangThai === "closed" && k.kq?.bangluong?.length === 2; })) throw new Error("Closed payroll baseline missing or altered");
  ok("Baseline kỳ lương đã chốt có bảng lương", true);
  if (!S0.chamcong.some(row => { const k = JSON.parse(row); return k["Kỳ"] === "2026-09" && k["Mã NV"] === "A" && k["Hình thức công"] === "CC" && Number(k["01"]) === 1; })) throw new Error("Meal attendance baseline missing");
  ok("Baseline công tính tiền cơm CC", true);
  ok("Stable: dữ liệu giả lập, đăng nhập được, baseline lập xong", Object.keys(S0).length > 3 && integrity(dir) === "ok", Object.keys(S0).join(","));
  fs.mkdirSync(path.join(OUT, "backup"), { recursive: true }); fs.copyFileSync(path.join(dir, "data.sqlite"), path.join(OUT, "backup", "baseline.sqlite"));

  // 2. Nâng cấp cơ học 2.1.38 -> 2.1.41 (bản có HAK4, chưa kích hoạt): dữ liệu giữ nguyên; app hiện mã HAK4 trên chính máy này
  r = install(PREV41); ok("Nâng cấp đè stable → 2.1.41 (bản có cổng HAK4) im lặng", r.status === 0, "exit " + r.status);
  h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 });
  ok("2.1.41 đòi kích hoạt HAK4 và hiện mã yêu cầu trên chính máy thử", /license\.html$/.test(h.w.url()), h.w.url());
  const wire = await h.w.locator("#wire").inputValue(); ok("Mã yêu cầu có dạng HAK4.", /^HAK4\./.test(wire), wire.slice(0, 12));
  const c0 = compare(S0, snapshot(dir)); ok("Nâng cấp cơ học 2.1.38→2.1.41, trước kích hoạt: dữ liệu giữ nguyên", c0.length === 0, c0.join("; "));

  // 3. Mã yêu cầu cho chủ sở hữu, nhận phản hồi niêm phong
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 }), session = crypto.randomBytes(9).toString("base64url");
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64url");
  const note = ["## Yêu cầu cấp phản hồi HAK PRODUCTION (TC-56, TC-66)", "", "Mã yêu cầu HAK4 (công khai, dùng một lần, chỉ đúng máy thử này). Yêu cầu này THAY THẾ mọi yêu cầu trước.",
    "Bản đang chờ kích hoạt: `2.1.41` (prerelease production), SHA-256 `" + sha(PREV41) + "`. Sau kích hoạt sẽ nâng cấp lên candidate `" + path.basename(CAND) + "`, SHA-256 `" + sha(CAND) + "`.", "", "```", wire, "```", "",
    `Phiên: \`${session}\` — máy thử giữ phiên tối đa ${WAIT_MIN} phút (workflow: ${process.env.GITHUB_SERVER_URL}/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}). Dữ liệu thử là giả lập, chưa có thông tin công ty; giấy phép của công ty nào cũng dùng được.`, "",
    "Cấp HAKA4 + file .haksetup từ License Center production. Niêm phong bằng `docs/tools/seal-response.html`, rồi đăng **đúng một bình luận** vào Issue này.", "", "Khóa niêm phong công khai:", "```", pub, "```"].join("\n");
  fs.writeFileSync(path.join(OUT, "request.md"), note);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, note + "\n");
  const posted = gh(["api", "-X", "POST", `repos/${REPO}/issues/${ISSUE}/comments`, "--input", "-"], JSON.stringify({ body: note }));
  console.log("Đã đăng yêu cầu lên Issue #" + ISSUE + " (exit " + posted.status + "). Chờ phản hồi niêm phong tối đa " + WAIT_MIN + " phút.");
  const sealed = await pollSealed(session, privateKey);
  if (!sealed) { ok("Nhận được phản hồi niêm phong trong thời hạn", false, "hết " + WAIT_MIN + " phút"); return finish(); }
  console.log("::add-mask::" + sealed.response); ok("Phản hồi niêm phong giải mã được bằng khóa riêng của phiên", typeof sealed.response === "string" && typeof sealed.file === "string");

  // 4. Kích hoạt bằng phản hồi production trên chính phiên đã tạo yêu cầu (bản 2.1.41), dùng nghiệp vụ, sao lưu
  await h.w.fill("#response", String(sealed.response).replace(/\s+/g, ""));
  await h.w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(sealed.file, "base64") });
  await h.w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file.");
  await h.w.click("#activate");
  let main = null; for (const t0 = Date.now(); Date.now() - t0 < 90000 && !main;) { main = h.app.windows().find((x) => /index\.html$/.test(x.url())); if (!main) { const e = await h.w.locator("#error").innerText().catch(() => ""); if (e) { ok("Kích hoạt bằng phản hồi production", false, e); return finish(); } await sleep(500); } }
  ok("Kích hoạt bằng phản hồi production trên 2.1.41, đúng máy đã tạo yêu cầu", !!main);
  if (!main) return finish();
  await login(main); ok("Sau kích hoạt: đăng nhập bằng tài khoản cũ", true);
  const info = await main.evaluate(() => window.hakLicenseInfo && window.hakLicenseInfo.get()); ok("Thẻ giấy phép production còn hiệu lực", !!(info && info.ok));
  await recoveryProbe(main, "TRƯỚC nâng cấp (2.1.41 đã kích hoạt)");
  ok("Nghiệp vụ sau kích hoạt: lưu được dữ liệu (nhân sự mới)", (await addEmployee(main, "SAU-KICH-HOAT")) === true);
  const bk = await main.evaluate(() => window.hakStore.backup("thu-sau-kich-hoat")); ok("Sao lưu bằng ứng dụng sau kích hoạt", !!bk, JSON.stringify(bk));
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const S1 = snapshot(dir), L1 = licenseFiles(dir);
  const c1 = compare(S0, S1, { allowCompany: true, addedNhanvien: 1 }); ok("2.1.41 đã kích hoạt: dữ liệu khớp baseline (chỉ nhật ký đăng nhập/đồng bộ công ty, trường đăng nhập, 1 nhân sự mới)", c1.length === 0, c1.join("; "));
  ok("Giấy phép/đồng hồ/mã cài đặt đã được lưu", Object.keys(L1).length > 0, "không thấy tệp");

  // 5. NÂNG CẤP TỪ BẢN PRODUCTION ĐÃ KÍCH HOẠT sang EXE candidate
  r = install(CAND); ok("Nâng cấp đè 2.1.41 đã kích hoạt → EXE candidate (im lặng)", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Candidate: không đòi kích hoạt lại (giấy phép production giữ nguyên)", !/license\.html$/.test(h.w.url()), h.w.url());
  await login(h.w); const info2 = await h.w.evaluate(() => window.hakLicenseInfo && window.hakLicenseInfo.get());
  ok("Candidate: giấy phép còn hiệu lực, cùng hạn dùng", !!(info && info2 && info2.ok && info2.expiresAt === info.expiresAt));
  await recoveryProbe(h.w, "SAU nâng cấp (candidate)");
  ok("Candidate: nghiệp vụ lưu được dữ liệu (nhân sự mới thứ hai)", (await addEmployee(h.w, "SAU-NANG-CAP")) === true);
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const S2 = snapshot(dir), L2 = licenseFiles(dir);
  const ld = Object.keys({ ...L1, ...L2 }).filter((k) => L1[k] !== L2[k]); ok("Tệp giấy phép, đồng hồ và mã cài đặt giữ nguyên byte qua nâng cấp và sử dụng", ld.length === 0, ld.map((k) => path.basename(k)).join(","));
  const c2 = compare(S1, S2, { addedNhanvien: 1 }); ok("Nâng cấp từ production đã kích hoạt: nhân sự, hợp đồng, chấm công, lương, thuế, BHXH, chứng từ, kỳ chốt, công thức, phân quyền, cấu hình, công ty, tài khoản (cả hash), nhật ký cũ đều giữ nguyên", c2.length === 0, c2.join("; "));
  ok("SQLite: PRAGMA integrity_check = ok", integrity(dir) === "ok", integrity(dir));
  const bks = fs.existsSync(path.join(dir, "backups")) ? fs.readdirSync(path.join(dir, "backups")).filter((f) => /thu-sau-kich-hoat/.test(f) && !/\.sha256$/.test(f)) : [];
  let bkOk = false, bkInfo = bks.join(",");
  for (const f of bks) { const full = path.join(dir, "backups", f); try { if (/\.json$/i.test(f) && fs.readFileSync(full, "utf8").trim().startsWith("{")) bkOk = JSON.parse(fs.readFileSync(full, "utf8")).nhanvien.some((x) => x["Mã NV"] === "SAU-KICH-HOAT"); else { const bdb = new DatabaseSync(full, { readOnly: true }); try { bkOk = bdb.prepare("SELECT json FROM records WHERE tbl='nhanvien'").all().some((x) => x.json.includes("SAU-KICH-HOAT")); } finally { bdb.close(); } } } catch (e) { bkInfo += " | " + e.message.slice(0, 80); } if (bkOk) break; }
  ok("Bản sao lưu do ứng dụng tạo còn đọc được (JSON hoặc SQLite) và chứa dữ liệu đã lưu", bkOk, bkInfo);

  // 6. Repair và Rollback khi đã kích hoạt production
  r = install(CAND); ok("Repair: cài đè cùng bản candidate", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Sau Repair: không đòi kích hoạt lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const c3 = compare(S2, snapshot(dir)); ok("Sau Repair: dữ liệu giữ nguyên", c3.length === 0, c3.join("; "));
  const L3 = licenseFiles(dir); ok("Sau Repair: giấy phép/đồng hồ giữ nguyên byte", Object.keys({ ...L1, ...L3 }).every((k) => L1[k] === L3[k]));
  const S3 = snapshot(dir);
  r = install(PREV41); ok("Rollback: cài lại 2.1.41 đè lên candidate", r.status === 0, "exit " + r.status);
  const c4 = compare(S3, snapshot(dir)); ok("Sau rollback (chưa mở app): dữ liệu và SQLite nguyên vẹn", c4.length === 0 && integrity(dir) === "ok", c4.join("; "));
  h = await launch(); ok("2.1.41 sau rollback: vẫn được kích hoạt, không đòi lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await h.app.close().catch(() => {}); killAll(); await sleep(2500);
  const L4 = licenseFiles(dir); ok("Sau rollback: giấy phép/đồng hồ giữ nguyên byte", Object.keys({ ...L1, ...L4 }).every((k) => L1[k] === L4[k]));
  r = install(CAND); ok("Cài lại candidate sau rollback", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Candidate sau rollback: không đòi kích hoạt lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await h.app.close().catch(() => {}); killAll(); await sleep(2000);
  const c5 = compare(S3, snapshot(dir)); ok("Cuối chuỗi: dữ liệu nghiệp vụ khớp trước rollback", c5.length === 0 && integrity(dir) === "ok", c5.join("; "));
  finish();
})().catch((e) => { ok("Chạy kiểm thử production không lỗi", false, e && e.stack || e); finish(); });
function finish() { killAll(); fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2)); const bad = results.filter((x) => !x.pass).length; console.log(bad ? "FAILED " + bad : "ALL PASS"); process.exit(bad ? 1 : 0); }
