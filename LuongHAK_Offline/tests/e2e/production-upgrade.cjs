"use strict";
// TC-56 / TC-66 / LU-24 / RC-59: kích hoạt bằng phản hồi HAK PRODUCTION thật trên máy Windows cô lập rồi nâng cấp stable -> candidate.
// Phản hồi HAKA4 + .haksetup đến dưới dạng bản mã RSA-OAEP/AES-GCM do chủ sở hữu niêm phong (docs/tools/seal-response.html), đăng thành bình luận Issue.
// Runner giữ khóa riêng trong bộ nhớ. Không ghi phản hồi ra log/artifact. Không dùng khóa riêng hay vault production.
// Chạy: node tests/e2e/production-upgrade.cjs --stable <Setup-stable.exe> --candidate <Setup-candidate.exe> --out <dir>
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto"), cp = require("node:child_process");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { baseline } = require("../fixtures/production-baseline");
const CLS = require("../../core/payroll-close.js");
const { createStorage } = require("../../main/storage.js");
const { makeCredential } = require("../../main/license/reset.js");
const { DatabaseSync } = require("node:sqlite");
const { encryptChannel } = require("./hak-channel.cjs");

const argv = process.argv.slice(2), arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ""; };
const STABLE = path.resolve(arg("--stable")), PREV41 = path.resolve(arg("--prev41")), CAND = path.resolve(arg("--candidate")), OUT = path.resolve(arg("--out") || "production-upgrade-out");
const WAIT_MIN = Number(process.env.HAK_WAIT_MINUTES || 150), ISSUE = process.env.HAK_RESPONSE_ISSUE || "234", REPO = process.env.GITHUB_REPOSITORY;
const PASS = "ProdUpgrade2026ok", RECOVERED = ["ProdRecover2026a", "ProdRecover2026b"]; let ADMIN = PASS; // ADMIN = mật khẩu hiện hành của tài khoản admin (đổi sau mỗi lần Recovery hợp lệ)
const INSTALL = path.join(process.env.RUNNER_TEMP || os.tmpdir(), "hak-prod", "Tinh Luong HAK");
const ALLOWED_AUTHORS = (process.env.HAK_SEAL_AUTHORS || process.env.GITHUB_REPOSITORY_OWNER || "").split(",").map((x) => x.trim()).filter(Boolean); // chỉ nhận bản mã do chủ sở hữu đăng
if (!ALLOWED_AUTHORS.length) { console.error("Thiếu danh sách tác giả được phép (HAK_SEAL_AUTHORS)"); process.exit(2); }
const results = []; fs.mkdirSync(OUT, { recursive: true });
const ok = (n, cond, extra) => { results.push({ name: n, pass: !!cond, extra: cond ? "" : String(extra || "") }); console.log((cond ? "PASS " : "FAIL ") + n + (!cond && extra ? " — " + String(extra).slice(0, 300) : "")); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gh = (args, input) => cp.spawnSync("gh", args, { encoding: "utf8", input, maxBuffer: 20e6 });
const sha = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const killAll = () => { try { cp.execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ } };
// WATCHDOG (TC-56 hạ tầng): mọi thao tác không có thời hạn đều có chốt; nhịp tim ghi tiến trình; chẩn đoán trước khi thoát.
const T0 = Date.now(); let STAGE = "khởi động";
const stamp = () => ((Date.now() - T0) / 1000).toFixed(0) + "s";
const stage = (name) => { STAGE = name; console.log("STAGE " + stamp() + " " + name); };
setInterval(() => console.log("HEARTBEAT " + stamp() + " giai đoạn=" + STAGE), 30000).unref();
const diagnose = (label) => {
  const out = { label, stage: STAGE, elapsed: stamp(), tasks: "", installedVersion: "" };
  try { out.tasks = cp.execSync('tasklist /FO CSV /NH', { encoding: "utf8", timeout: 20000 }).split("\n").filter((l) => /hak|luong|tinh|setup|nsis|electron/i.test(l)).join("\n"); } catch (e) { out.tasks = "tasklist lỗi: " + e.message; }
  try { out.installedVersion = cp.execSync('reg query "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall" /s /f "HAK" /d', { encoding: "utf8", timeout: 20000 }).split("\n").filter((l) => /DisplayVersion|DisplayName|InstallLocation/.test(l)).join("\n"); } catch (e) { out.installedVersion = "registry lỗi"; }
  const dir = path.join(OUT, "diag"); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "diag-" + label.replace(/[^a-z0-9]+/gi, "-") + ".json"), JSON.stringify(out, null, 1));
  console.log("DIAG " + label + " " + stamp() + " tasks=" + out.tasks.split("\n").length);
  return out;
};
// chốt thời gian: lỗi rõ ràng thay vì treo vô hạn
const guard = (promise, ms, label) => {
  let t; const timeout = new Promise((_, rej) => { t = setTimeout(() => { diagnose(label); rej(new Error("WATCHDOG " + label + " vượt " + ms / 1000 + "s")); }, ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(t));
};
const closeApp = async (app, label) => { try { await guard(app.close(), 60000, "close-" + label); } catch (e) { console.log("CLOSE_TIMEOUT " + label + " " + e.message.slice(0, 120)); killAll(); } };
const install = (setup) => cp.spawnSync(setup, ["/S", "/D=" + INSTALL], { windowsHide: true, timeout: 300000 });
const exe = () => path.join(INSTALL, fs.readdirSync(INSTALL).find((n) => /\.exe$/i.test(n) && !/^uninstall/i.test(n)));
const account = (user, role) => { const salt = crypto.randomBytes(16).toString("hex"), iter = 210000; return { id: user.toUpperCase(), tenDangNhap: user, hoTen: user, vaiTro: role, khoa: false, salt, iter, hash: crypto.pbkdf2Sync(PASS, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex") }; };

async function launch() { const app = await guard(_electron.launch({ executablePath: exe(), args: [], env: { ...process.env, HAK_NO_SHELL: "1" } }), 120000, "launch"); return { app, w: await guard(app.firstWindow(), 120000, "firstWindow") }; }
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
// Gói niêm phong là cả bình luận; chỉ chấp nhận thêm đúng chân trang chữ ký mà công cụ đăng bình luận tự gắn (không có nội dung khác).
const SEAL_RE = /^\s*HAKSEAL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\s*(?:\n+---\n_Generated by \[Claude Code\]\(https:\/\/claude\.ai\/code\)_\s*)?$/;
async function pollSealed(session, privateKey) {
  const deadline = Date.now() + WAIT_MIN * 60000;
  while (Date.now() < deadline) {
    const r = gh(["api", "--paginate", `repos/${REPO}/issues/${ISSUE}/comments?per_page=100`, "--jq", `.[]|select(.user.login as $u|${JSON.stringify(ALLOWED_AUTHORS)}|index($u))|[.id,.body]|@json`]);
    for (const line of (r.stdout || "").split("\n").filter(Boolean)) {
      const [id, body] = JSON.parse(line), m = SEAL_RE.exec(body || "");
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

/** Đăng yêu cầu lên Issue và chờ chủ sở hữu trả gói HAKSEAL1 đúng phiên. Mỗi lần dùng một khóa RSA + một mã phiên mới; phản hồi chỉ giữ trong bộ nhớ. */
async function askOwner(title, wire, lines) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 }), session = crypto.randomBytes(9).toString("base64url");
  const pub = publicKey.export({ type: "spki", format: "der" }).toString("base64url");
  const note = [title, "", "Mã yêu cầu HAK4 (công khai, dùng một lần, chỉ đúng máy thử này). Yêu cầu này THAY THẾ mọi yêu cầu trước.", ...lines, "", "```", wire, "```", "",
    `Phiên: \`${session}\` — máy thử giữ phiên tối đa ${WAIT_MIN} phút (workflow: ${process.env.GITHUB_SERVER_URL}/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}). Dữ liệu thử là giả lập.`, "",
    "Cấp HAKA4 + file .haksetup từ License Center production. Niêm phong bằng `docs/tools/seal-response.html`, rồi đăng **đúng một bình luận** vào Issue này.", "", "Khóa niêm phong công khai:", "```", pub, "```"].join("\n");
  if (process.env.HAK_REQUEST_CHANNEL === "chat") {
    // Kênh riêng (LU-D09): KHÔNG in mã, KHÔNG đăng GitHub. Yêu cầu được mã hóa lai cho khóa công khai kiểm thử (HAK_CHANNEL_PUB)
    // và ghi ra file; chỉ chủ kênh giữ khóa riêng mới mở được. Log chỉ ghi trạng thái.
    if (!process.env.HAK_CHANNEL_PUB) throw new Error("Thiếu khóa công khai kênh riêng (HAK_CHANNEL_PUB)");
    const env = encryptChannel({ title, wire, session, pub, waitMin: WAIT_MIN, run: process.env.GITHUB_RUN_ID || "", sha: process.env.GITHUB_SHA || "" }, process.env.HAK_CHANNEL_PUB);
    fs.writeFileSync(path.join(OUT, "channel-request.json"), JSON.stringify(env));
    // Artifact chỉ có sau khi job kết thúc, nên bản mã được đăng NGAY lên Issue (tiền tố HAKCHAN1, đã mã hóa, không đọc được nếu thiếu khóa riêng).
    const cb = "HAKCHAN1." + Buffer.from(JSON.stringify(env), "utf8").toString("base64url");
    const cp2 = gh(["api", "-X", "POST", `repos/${REPO}/issues/${ISSUE}/comments`, "--input", "-"], JSON.stringify({ body: cb }));
    console.log("Yêu cầu HAK4 đã mã hóa cho kênh riêng (fp " + env.fp + ", đăng bản mã exit " + cp2.status + "), nội dung không hiển thị trong log. Chờ phản hồi niêm phong tối đa " + WAIT_MIN + " phút.");
  } else {
    fs.appendFileSync(path.join(OUT, "request.md"), note + "\n\n---\n\n");
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, note + "\n");
    const posted = gh(["api", "-X", "POST", `repos/${REPO}/issues/${ISSUE}/comments`, "--input", "-"], JSON.stringify({ body: note }));
    console.log("Đã đăng yêu cầu lên Issue #" + ISSUE + " (exit " + posted.status + "): " + title.slice(0, 80) + ". Chờ phản hồi niêm phong tối đa " + WAIT_MIN + " phút.");
  }
  const sealed = await pollSealed(session, privateKey);
  if (sealed) console.log("::add-mask::" + sealed.response);
  return sealed;
}
const login = async (w, pass, user) => { await w.waitForSelector("#main input[data-f=u]", { timeout: 60000 }); await w.fill("#main input[data-f=u]", user || "admin"); await w.fill("#main input[data-f=p]", pass || ADMIN); await w.click("#main button.big"); await w.waitForSelector("#nav button[data-k=home]", { timeout: 60000 }); };
const snapshot = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }), out = {}; try { for (const t of db.prepare("SELECT DISTINCT tbl FROM records").all().map((r) => r.tbl)) out[t] = db.prepare("SELECT json FROM records WHERE tbl = ?").all(t).map((r) => r.json).sort(); } finally { db.close(); } return out; };
const integrity = (d) => { const db = new DatabaseSync(path.join(d, "data.sqlite"), { readOnly: true }); try { return db.prepare("PRAGMA integrity_check").get().integrity_check; } finally { db.close(); } };
const LOGIN_FIELDS = new Set(["dangNhapLuc"]);           // trường tài khoản được phép đổi khi đăng nhập
const RESET_FIELDS = new Set(["salt", "iter", "hash", "khoa", "phaiDoiMK", "doiMKLuc"]); // trường xác thực CHỈ đổi ở tài khoản vừa được Recovery
const AUDIT_OK = new Set(["Đăng nhập", "Đăng xuất", "COMPANY_SYNC_BY_LICENSE"]); // thao tác nhật ký mới hợp lệ
/** So hai ảnh chụp dữ liệu. Không bỏ cả bảng: nhật ký chỉ được thêm mục hợp lệ; tài khoản chỉ đổi trường đăng nhập; congty chỉ đổi khi cho phép đồng bộ giấy phép. */
function compare(a, b, o) {
  const bad = [], keys = new Set([...Object.keys(a), ...Object.keys(b)]), extra = (o && o.addedNhanvien) || 0;
  for (const t of keys) {
    const x = a[t] || [], y = b[t] || [];
    if (t === "auditlog") {
      const miss = x.filter((r) => !y.includes(r)); if (miss.length) bad.push("auditlog: mất " + miss.length + " mục cũ");
      const added = y.filter((r) => !x.includes(r)).map((r) => { try { const j = JSON.parse(r); return j.thaoTac === "AUTH_RESET_BY_LICENSE" ? (j.nguoi === "#license" && o && o.recovered && new RegExp(" " + o.recovered.user + "\\b").test(j.chiTiet || "") ? "RESET_OK" : "RESET_SAI") : j.thaoTac; } catch (e) { return "?"; } }), notOk = added.filter((n) => n !== "RESET_OK" && !AUDIT_OK.has(n)); if (notOk.length) bad.push("auditlog: mục mới không hợp lệ " + [...new Set(notOk)].join("|"));
      const nReset = added.filter((n) => n === "RESET_OK").length, wantReset = (o && o.recovered && o.recovered.times) || 0; if (nReset !== wantReset) bad.push("auditlog: nhật ký AUTH_RESET_BY_LICENSE " + nReset + " (kỳ vọng " + wantReset + ")");
    } else if (t === "nguoidung") {
      const key = (r) => JSON.parse(r).tenDangNhap, mx = new Map(x.map((r) => [key(r), JSON.parse(r)])), my = new Map(y.map((r) => [key(r), JSON.parse(r)]));
      if (mx.size !== my.size) bad.push("nguoidung: số tài khoản " + mx.size + "→" + my.size);
      for (const [k, u] of mx) { const v = my.get(k); if (!v) { bad.push("nguoidung: mất " + k); continue; } const rec = !!(o && o.recovered && o.recovered.user === k); for (const f of new Set([...Object.keys(u), ...Object.keys(v)])) if (!LOGIN_FIELDS.has(f) && !(rec && RESET_FIELDS.has(f)) && JSON.stringify(u[f]) !== JSON.stringify(v[f])) bad.push("nguoidung[" + k + "]." + f + " đổi"); if (rec && u.hash === v.hash) bad.push("nguoidung[" + k + "]: mật khẩu không đổi sau Recovery"); }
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
/** Nhắm đúng lần đăng nhập sai: mật khẩu cũ phải bị từ chối, không vào được màn hình chính. */
async function loginRejected(w, user, pass) {
  await w.waitForSelector("#main input[data-f=u]", { timeout: 60000 }); await w.fill("#main input[data-f=u]", user); await w.fill("#main input[data-f=p]", pass); await w.click("#main button.big");
  try { await w.waitForSelector("#nav button[data-k=home]", { timeout: 6000 }); return false; } catch (e) { return true; }
}
/**
 * B02/B03 — Recovery HỢP LỆ bằng phản hồi HAK production do chủ sở hữu cấp riêng cho từng yêu cầu (bước step/3).
 * Trước khi dùng phản hồi hợp lệ, chạy các ca âm tính với CHÍNH phản hồi đó: mọi ca bị từ chối phải để nguyên tài khoản, hash, vai trò, khóa.
 * Sau khi dùng: phát lại bị từ chối. Việc so sánh toàn bộ dữ liệu (chỉ admin đổi trường xác thực + đúng 1 nhật ký AUTH_RESET_BY_LICENSE) làm ở bên gọi bằng snapshot đĩa.
 */
async function recoveryValid(w, label, step, newPass) {
  const users = async () => JSON.stringify(((JSON.parse((await w.evaluate(() => window.hakStore.load())).text).nguoidung) || []).map((u) => [u.id, u.tenDangNhap, u.vaiTro, u.khoa, u.salt, u.iter, u.hash]));
  const u0 = await users(), rq = await w.evaluate(() => window.hakReset.request());
  ok("Recovery " + label + ": tạo yêu cầu HAK4 mới cho phản hồi hợp lệ", !!(rq && rq.ok && /^HAK4\./.test(rq.wire || "")), JSON.stringify(rq && { ok: rq.ok, e: rq.error }));
  if (!(rq && rq.ok)) return false;
  const sealed = await askOwner("## Yêu cầu cấp phản hồi HAK PRODUCTION — bước " + step + "/3: RECOVERY " + label + " (TC-56, RC-59)", rq.wire,
    ["Đây là mã từ màn hình «Quên mật khẩu quản trị» (đặt lại mật khẩu tài khoản admin), KHÔNG phải mã kích hoạt. Cấp HAKA4 + `.haksetup` cho đúng mã này, **cùng công ty (cùng MST)** đã dùng ở bước 1."]);
  if (!sealed) { ok("Recovery " + label + ": nhận được phản hồi niêm phong trong thời hạn", false, "hết " + WAIT_MIN + " phút"); return false; }
  const resp = String(sealed.response).replace(/\s+/g, ""), file = String(sealed.file);
  const apply = (o) => w.evaluate((x) => window.hakReset.apply(x), Object.assign({ response: resp, file, username: "admin", password: newPass, confirmPassword: newPass }, o || {}));
  const flip = (t) => t.slice(0, -2) + (t.slice(-2) === "AA" ? "BB" : "AA"), fb = Buffer.from(file, "base64"); fb[Math.min(40, fb.length - 1)] ^= 1;
  for (const [n, o] of [["phản hồi sai chữ ký", { response: flip(resp) }], ["file .haksetup hỏng", { file: fb.toString("base64") }], ["tài khoản không phải admin (ketoan)", { username: "ketoan" }], ["tài khoản không tồn tại", { username: "khong-co-tk" }], ["mật khẩu xác nhận lệch", { confirmPassword: newPass + "x" }], ["mật khẩu yếu", { password: "123", confirmPassword: "123" }]]) {
    const r = await apply(o); ok("Recovery " + label + ": " + n + " bị từ chối", !!r && r.ok === false, JSON.stringify(r && r.error));
    ok("Recovery " + label + ": sau '" + n + "' tài khoản, vai trò, khóa, hash giữ nguyên", (await users()) === u0);
  }
  const good = await apply();
  ok("Recovery " + label + ": phản hồi production hợp lệ đặt lại mật khẩu admin", !!good && good.ok === true && good.user === "admin", JSON.stringify(good && { ok: good.ok, e: good.error }));
  if (!(good && good.ok)) return false;
  const replay = await apply({ password: newPass + "r", confirmPassword: newPass + "r" });
  ok("Recovery " + label + ": phát lại phản hồi đã dùng bị từ chối", !!replay && replay.ok === false, JSON.stringify(replay && replay.error));
  return true;
}
/** Sau Recovery: mật khẩu cũ không còn đăng nhập được, mật khẩu mới đăng nhập được, tài khoản khác vẫn dùng mật khẩu riêng của nó. */
async function passwordsAfterRecovery(label, oldPass, newPass) {
  let h = await launch(); ok("Recovery " + label + ": mật khẩu admin CŨ không còn đăng nhập được", await loginRejected(h.w, "admin", oldPass));
  await closeApp(h.app, "step"); killAll(); await sleep(2000);
  h = await launch(); await login(h.w, newPass, "admin"); ok("Recovery " + label + ": mật khẩu admin MỚI đăng nhập được", true);
  await closeApp(h.app, "step"); killAll(); await sleep(2000);
  h = await launch(); await login(h.w, PASS, "ketoan"); ok("Recovery " + label + ": tài khoản khác (ketoan) vẫn đăng nhập bằng mật khẩu riêng, vai trò không đổi", true);
  await closeApp(h.app, "step"); killAll(); await sleep(2000);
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
  stage("1-cai-stable-2.1.38");
  // 1. Production nguồn stable 2.1.38 (chưa có cổng HAK4) + dữ liệu giả lập và tài khoản
  let r = install(STABLE); ok("Cài bản production liền trước (stable 2.1.38) im lặng", r.status === 0, "exit " + r.status);
  let h = await launch(); const dir = await dataDir(h.app);
  await h.w.waitForSelector("#main > *", { timeout: 60000 }); await closeApp(h.app, "step"); killAll(); await sleep(2000);
  const d = baseline(); d.nguoidung = [account("admin", "admin"), account("ketoan", "ketoanluong")];
  d.auditlog = [{ luc: "2026-09-02T01:00:00.000Z", nguoi: "ketoan", thaoTac: "Chốt kỳ lương", chiTiet: "Chốt kỳ 2026-08 (phiên bản 2)" }, { luc: "2026-10-02T01:00:00.000Z", nguoi: "ketoan", thaoTac: "Chốt kỳ lương", chiTiet: "Chốt kỳ 2026-09" }, { luc: "2026-10-03T01:00:00.000Z", nguoi: "admin", thaoTac: "Sửa phân quyền", chiTiet: "Giả lập nhật ký bảo mật" }];
  d.baomat = [{ khoiPhuc: makeCredential("MA-KHOI-PHUC-GIA-LAP-0001"), taoLuc: "2026-09-01T00:00:00.000Z" }]; // bản ghi bảo mật thật sự có nội dung (mã khôi phục giả lập)
  createStorage(dir).save(JSON.stringify(d));
  h = await launch(); await login(h.w); await closeApp(h.app, "step"); killAll(); await sleep(2500);
  const S0 = snapshot(dir);
  // Dữ liệu thật sự có nội dung ở MỌI bảng áp dụng (không dùng bảng rỗng để chứng minh bảo toàn)
  for (const t of ["nhanvien", "hopdong", "chitiethd", "canhan", "thanhtoan", "nhanthan", "chamcong", "sanluong", "bandam", "psluong", "ungluong", "tiencom", "kyluong", "kyluong_lichsu", "dm_hotro", "dm_baohiem", "dm_tncn", "dm_bacthue", "dm_giamtru", "dm_phongban", "nguoidung", "auditlog", "baomat"]) { if (!(S0[t] || []).length) throw new Error("Missing nonempty production baseline: " + t); ok("Baseline nghiệp vụ có dữ liệu: " + t, true); }
  const kyRows = S0.kyluong.map((r) => JSON.parse(r)), k09 = kyRows.find((k) => k.ky === "2026-09"), k08 = kyRows.find((k) => k.ky === "2026-08");
  if (!k09 || !k08) throw new Error("Closed payroll baseline missing");
  ok("Baseline kỳ lương đã chốt 08 và 09/2026 (tạo bằng luồng chốt kỳ nghiệp vụ) có bảng lương và checksum đúng", [k08, k09].every((k) => CLS.verify(k) === "ok" && k.kq.bangluong.length >= 2), kyRows.map((k) => k.ky + ":" + CLS.verify(k)).join(","));
  ok("Baseline lịch sử kỳ lương: kỳ 08/2026 đã mở chốt có lý do rồi chốt lại (phiên bản 2)", k08.version === 2 && S0.kyluong_lichsu.map((r) => JSON.parse(r)).some((k) => k.ky === "2026-08" && k.moChot && k.moChot.lyDo));
  const rowA = k09.kq.bangluong.find((r) => r["Mã NV"] === "A"), rowB = k09.kq.bangluong.find((r) => r["Mã NV"] === "B");
  ok("Baseline tiền cơm kỳ chốt 09/2026: công CC (3) + suất riêng (2) + suất bổ sung (1) = 6 ngày × 20.000; NV chỉ có công CC = 1 ngày", !!rowA && !!rowB && rowA["Ngày cơm"] === 6 && rowA["Tiền cơm"] === 120000 && rowB["Ngày cơm"] === 1 && rowB["Tiền cơm"] === 20000, JSON.stringify(rowA && [rowA["Ngày cơm"], rowA["Tiền cơm"]]));
  ok("Baseline công CC và chứng từ Suất cơm là hai nguồn riêng, đều có dữ liệu", S0.chamcong.some((row) => { const k = JSON.parse(row); return k["Hình thức công"] === "CC" && k["Mã NV"] === "A"; }) && S0.tiencom.length === 4);
  ok("Stable: dữ liệu giả lập, đăng nhập được, baseline lập xong", Object.keys(S0).length > 3 && integrity(dir) === "ok", Object.keys(S0).join(","));
  fs.mkdirSync(path.join(OUT, "backup"), { recursive: true }); fs.copyFileSync(path.join(dir, "data.sqlite"), path.join(OUT, "backup", "baseline.sqlite"));

  // ROUTE direct (không cần chủ sở hữu): nâng cấp THẲNG stable 2.1.38 -> EXE candidate/main, không qua 2.1.41; dữ liệu phải nguyên vẹn
  if (arg("--route") === "direct") {
    r = install(CAND); ok("Direct: nâng cấp đè stable 2.1.38 → EXE (im lặng)", r.status === 0, "exit " + r.status);
    h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 });
    ok("Direct: EXE chưa kích hoạt đòi kích hoạt HAK4, không mở dữ liệu nghiệp vụ", /license\.html$/.test(h.w.url()), h.w.url());
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
    const cd = compare(S0, snapshot(dir)); ok("Direct: dữ liệu 2.1.38 giữ nguyên qua nâng cấp thẳng (mọi bảng có nội dung, kỳ chốt nguyên byte)", cd.length === 0 && integrity(dir) === "ok", cd.join("; "));
    const kd = snapshot(dir).kyluong.map((x) => JSON.parse(x)); ok("Direct: kỳ lương đã chốt 08 và 09/2026 còn checksum hợp lệ", kd.length === 2 && kd.every((k) => CLS.verify(k) === "ok"));
    return finish();
  }

  stage("2-nang-2.1.41");
  // 2. Nâng cấp cơ học 2.1.38 -> 2.1.41 (bản có HAK4, chưa kích hoạt): dữ liệu giữ nguyên; app hiện mã HAK4 trên chính máy này
  r = install(PREV41); ok("Nâng cấp đè stable → 2.1.41 (bản có cổng HAK4) im lặng", r.status === 0, "exit " + r.status);
  h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 });
  ok("2.1.41 đòi kích hoạt HAK4 và hiện mã yêu cầu trên chính máy thử", /license\.html$/.test(h.w.url()), h.w.url());
  const wire = await h.w.locator("#wire").inputValue(); ok("Mã yêu cầu có dạng HAK4.", /^HAK4\./.test(wire), wire.slice(0, 12));
  const c0 = compare(S0, snapshot(dir)); ok("Nâng cấp cơ học 2.1.38→2.1.41, trước kích hoạt: dữ liệu giữ nguyên", c0.length === 0, c0.join("; "));

  // PREFLIGHT (mặc định, không cần chủ sở hữu): chứng minh dữ liệu nguyên vẹn qua 2.1.38 → 2.1.41 → candidate CHƯA kích hoạt; chỉ hỏi chủ sở hữu khi .github/qa/production-upgrade.json đặt ownerGate=true
  if (process.env.HAK_OWNER_GATE !== "1") {
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
    r = install(CAND); ok("Preflight: nâng cấp đè 2.1.41 chưa kích hoạt → EXE candidate (im lặng)", r.status === 0, "exit " + r.status);
    h = await launch(); await h.w.waitForSelector("#wire", { timeout: 60000 }); ok("Preflight: candidate chưa kích hoạt đòi kích hoạt HAK4, không mở dữ liệu nghiệp vụ", /license\.html$/.test(h.w.url()), h.w.url());
    await closeApp(h.app, "step"); killAll(); await sleep(2500);
    const cp0 = compare(S0, snapshot(dir)); ok("Preflight: dữ liệu giữ nguyên qua 2.1.38 → 2.1.41 → candidate (chưa kích hoạt), mọi bảng có nội dung", cp0.length === 0 && integrity(dir) === "ok", cp0.join("; "));
    fs.writeFileSync(path.join(OUT, "preflight.txt"), "PREFLIGHT ONLY — không có phản hồi production, KHÔNG phải bằng chứng TC-56/RC-59. Đặt ownerGate=true trong .github/qa/production-upgrade.json để chạy đầy đủ.\n");
    return finish();
  }

  stage("3-yeu-cau-hak4");
  // 3. Mã yêu cầu cho chủ sở hữu, nhận phản hồi niêm phong (bước 1/3 của phiên: kích hoạt; bước 2/3 và 3/3 là Recovery trước/sau nâng cấp)
  const sealed = await askOwner("## Yêu cầu cấp phản hồi HAK PRODUCTION — bước 1/3: KÍCH HOẠT (TC-56, TC-66)", wire,
    ["Phiên thử gồm 3 yêu cầu liên tiếp: (1) kích hoạt, (2) Recovery đặt lại mật khẩu TRƯỚC nâng cấp, (3) Recovery SAU nâng cấp lên candidate. Mỗi bước dùng một mã và một phản hồi riêng, dùng một lần.",
      "Bản đang chờ kích hoạt: `2.1.41` (prerelease production), SHA-256 `" + sha(PREV41) + "`. Sau kích hoạt sẽ nâng cấp lên candidate `" + path.basename(CAND) + "`, SHA-256 `" + sha(CAND) + "`.",
      "Hãy cấp giấy phép kèm thông tin công ty (có Mã số thuế) và GHI NHỚ công ty đã dùng: hai bước Recovery phải dùng đúng công ty này (ứng dụng đối chiếu MST)."]);
  if (!sealed) { ok("Nhận được phản hồi niêm phong trong thời hạn", false, "hết " + WAIT_MIN + " phút"); return finish(); }
  ok("Phản hồi niêm phong giải mã được bằng khóa riêng của phiên", typeof sealed.response === "string" && typeof sealed.file === "string");

  stage("4-kich-hoat");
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
  const Lpre = licenseFiles(dir), rec1 = await recoveryValid(main, "TRƯỚC nâng cấp (2.1.41 đã kích hoạt)", 2, RECOVERED[0]);
  await closeApp(h.app, "step"); killAll(); await sleep(2500);
  if (rec1) { await passwordsAfterRecovery("TRƯỚC nâng cấp", ADMIN, RECOVERED[0]); ADMIN = RECOVERED[0]; }
  const S1 = snapshot(dir), L1 = licenseFiles(dir);
  ok("Recovery TRƯỚC nâng cấp: tệp giấy phép/đồng hồ giữ nguyên byte", Object.keys({ ...Lpre, ...L1 }).every((k) => Lpre[k] === L1[k]));
  const c1 = compare(S0, S1, { allowCompany: true, addedNhanvien: 1, recovered: rec1 ? { user: "admin", times: 1 } : null }); ok("2.1.41 đã kích hoạt: dữ liệu khớp baseline (chỉ nhật ký đăng nhập/đồng bộ công ty, trường đăng nhập, 1 nhân sự mới)", c1.length === 0, c1.join("; "));
  ok("Giấy phép/đồng hồ/mã cài đặt đã được lưu", Object.keys(L1).length > 0, "không thấy tệp");

  stage("5-nang-cap-EXE");
  // 5. NÂNG CẤP TỪ BẢN PRODUCTION ĐÃ KÍCH HOẠT sang EXE candidate
  r = install(CAND); ok("Nâng cấp đè 2.1.41 đã kích hoạt → EXE candidate (im lặng)", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Candidate: không đòi kích hoạt lại (giấy phép production giữ nguyên)", !/license\.html$/.test(h.w.url()), h.w.url());
  await login(h.w); const info2 = await h.w.evaluate(() => window.hakLicenseInfo && window.hakLicenseInfo.get());
  ok("Candidate: giấy phép còn hiệu lực, cùng hạn dùng", !!(info && info2 && info2.ok && info2.expiresAt === info.expiresAt));
  await recoveryProbe(h.w, "SAU nâng cấp (candidate)");
  ok("Candidate: nghiệp vụ lưu được dữ liệu (nhân sự mới thứ hai)", (await addEmployee(h.w, "SAU-NANG-CAP")) === true);
  const rec2 = await recoveryValid(h.w, "SAU nâng cấp (candidate)", 3, RECOVERED[1]);
  await closeApp(h.app, "step"); killAll(); await sleep(2500);
  if (rec2) { await passwordsAfterRecovery("SAU nâng cấp", ADMIN, RECOVERED[1]); ADMIN = RECOVERED[1]; }
  const S2 = snapshot(dir), L2 = licenseFiles(dir);
  const ld = Object.keys({ ...L1, ...L2 }).filter((k) => L1[k] !== L2[k]); ok("Tệp giấy phép, đồng hồ và mã cài đặt giữ nguyên byte qua nâng cấp và sử dụng", ld.length === 0, ld.map((k) => path.basename(k)).join(","));
  const c2 = compare(S1, S2, { addedNhanvien: 1, recovered: rec2 ? { user: "admin", times: 1 } : null }); ok("Nâng cấp từ production đã kích hoạt: nhân sự, hợp đồng, chấm công, lương, thuế, BHXH, chứng từ, kỳ chốt, công thức, phân quyền, cấu hình, công ty, tài khoản (cả hash), nhật ký cũ đều giữ nguyên", c2.length === 0, c2.join("; "));
  ok("SQLite: PRAGMA integrity_check = ok", integrity(dir) === "ok", integrity(dir));
  const bks = fs.existsSync(path.join(dir, "backups")) ? fs.readdirSync(path.join(dir, "backups")).filter((f) => /thu-sau-kich-hoat/.test(f) && !/\.sha256$/.test(f)) : [];
  let bkOk = false, bkInfo = bks.join(",");
  for (const f of bks) { const full = path.join(dir, "backups", f); try { if (/\.json$/i.test(f) && fs.readFileSync(full, "utf8").trim().startsWith("{")) bkOk = JSON.parse(fs.readFileSync(full, "utf8")).nhanvien.some((x) => x["Mã NV"] === "SAU-KICH-HOAT"); else { const bdb = new DatabaseSync(full, { readOnly: true }); try { bkOk = bdb.prepare("SELECT json FROM records WHERE tbl='nhanvien'").all().some((x) => x.json.includes("SAU-KICH-HOAT")); } finally { bdb.close(); } } } catch (e) { bkInfo += " | " + e.message.slice(0, 80); } if (bkOk) break; }
  ok("Bản sao lưu do ứng dụng tạo còn đọc được (JSON hoặc SQLite) và chứa dữ liệu đã lưu", bkOk, bkInfo);

  stage("6-repair-rollback");
  // 6. Repair và Rollback khi đã kích hoạt production
  r = install(CAND); ok("Repair: cài đè cùng bản candidate", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Sau Repair: không đòi kích hoạt lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await closeApp(h.app, "step"); killAll(); await sleep(2500);
  const c3 = compare(S2, snapshot(dir)); ok("Sau Repair: dữ liệu giữ nguyên", c3.length === 0, c3.join("; "));
  const L3 = licenseFiles(dir); ok("Sau Repair: giấy phép/đồng hồ giữ nguyên byte", Object.keys({ ...L1, ...L3 }).every((k) => L1[k] === L3[k]));
  const S3 = snapshot(dir);
  r = install(PREV41); ok("Rollback: cài lại 2.1.41 đè lên candidate", r.status === 0, "exit " + r.status);
  const c4 = compare(S3, snapshot(dir)); ok("Sau rollback (chưa mở app): dữ liệu và SQLite nguyên vẹn", c4.length === 0 && integrity(dir) === "ok", c4.join("; "));
  h = await launch(); ok("2.1.41 sau rollback: vẫn được kích hoạt, không đòi lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await closeApp(h.app, "step"); killAll(); await sleep(2500);
  const L4 = licenseFiles(dir); ok("Sau rollback: giấy phép/đồng hồ giữ nguyên byte", Object.keys({ ...L1, ...L4 }).every((k) => L1[k] === L4[k]));
  r = install(CAND); ok("Cài lại candidate sau rollback", r.status === 0, "exit " + r.status);
  h = await launch(); ok("Candidate sau rollback: không đòi kích hoạt lại", !/license\.html$/.test(h.w.url()), h.w.url()); await login(h.w);
  await closeApp(h.app, "step"); killAll(); await sleep(2000);
  const c5 = compare(S3, snapshot(dir)); ok("Cuối chuỗi: dữ liệu nghiệp vụ khớp trước rollback", c5.length === 0 && integrity(dir) === "ok", c5.join("; "));
  const SF = snapshot(dir), kyF = SF.kyluong.map((r) => JSON.parse(r));
  ok("Cuối chuỗi: kỳ lương đã chốt 08 và 09/2026 còn nguyên (checksum hợp lệ, không bị tính lại), cùng bản ghi với baseline", kyF.length === 2 && kyF.every((k) => CLS.verify(k) === "ok") && JSON.stringify(SF.kyluong) === JSON.stringify(S0.kyluong) && JSON.stringify(SF.kyluong_lichsu) === JSON.stringify(S0.kyluong_lichsu));
  ok("Cuối chuỗi: chứng từ Suất cơm, công CC, thưởng, tạm ứng, hồ sơ nhân sự giữ nguyên byte so với baseline", ["tiencom", "chamcong", "psluong", "ungluong", "nhanthan", "canhan", "thanhtoan", "bandam", "sanluong"].every((t) => JSON.stringify(SF[t]) === JSON.stringify(S0[t])), "bảng khác baseline");
  finish();
})().catch((e) => { ok("Chạy kiểm thử production không lỗi", false, e && e.stack || e); finish(); });
function finish() { killAll(); fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2)); const bad = results.filter((x) => !x.pass).length; console.log(bad ? "FAILED " + bad : "ALL PASS"); process.exit(bad ? 1 : 0); }
