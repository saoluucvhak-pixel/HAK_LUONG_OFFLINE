"use strict";
// CHỈ cho chạy thử CI với EXE QA (khóa thử): tạo hồ sơ đã kích hoạt (dữ liệu giả lập + giấy phép sống ngắn) để chạy thử tc47-profile.cjs.
// Dùng:  node make-qa-profile.cjs <exe QA> <khóa người cấp thử .pem> <giây hiệu lực> <thư mục ra>   → in "DATA=... LIC=..."
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { fromPem, issue } = require("../../helpers/license-issuer");
const [exe, pem, secs, outDir] = process.argv.slice(2);
const CO = JSON.parse(process.env.TC47_QA_CO), PASS = process.env.TC47_PASS, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const data = path.join(outDir, "data"), lic = path.join(outDir, "lic"); for (const d of [data, lic]) fs.mkdirSync(d, { recursive: true });
const salt = crypto.randomBytes(16).toString("hex");
fs.writeFileSync(path.join(data, "data.json"), JSON.stringify({ schemaVersion: 5, _inputReviews: [], nhanvien: [{ "Mã NV": "SEED-1", "Họ và tên": "Nhân viên thử" }],
  congty: [{ "Tên công ty": CO.TenCty, "Mã công ty": CO.MaCty, "Mã số thuế": CO.MST }],
  nguoidung: [{ id: "ADMIN", tenDangNhap: process.env.TC47_USER, hoTen: "Quản trị thử", vaiTro: "admin", khoa: false, salt, iter: 210000, hash: crypto.pbkdf2Sync(PASS, Buffer.from(salt, "hex"), 210000, 32, "sha256").toString("hex") }], auditlog: [], baomat: [] }));
(async () => {
  const app = await _electron.launch({ executablePath: exe, args: ["--no-sandbox"], env: { ...process.env, HAK_USER_DATA: data, HAK_LICENSE_DIR: lic, HAK_NO_SHELL: "1" } });
  const w = await app.firstWindow(); await w.waitForSelector("#wire");
  const act = issue(fromPem(fs.readFileSync(pem, "utf8")), await w.locator("#wire").inputValue(), { config: CO, expiresAt: Math.floor(Date.now() / 1000) + Number(secs) });
  await w.fill("#response", act.response); await w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(act.file) });
  await w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file."); await w.click("#activate");
  for (const t0 = Date.now(); !app.windows().some((x) => /index\.html$/.test(x.url())); await wait(400)) if (Date.now() - t0 > 60000) throw new Error("không vào được app sau kích hoạt");
  await Promise.race([app.close().catch(() => {}), wait(15000)]);
  try { require("node:child_process").execSync('taskkill /IM "Tinh Luong HAK.exe" /T /F', { stdio: "ignore" }); } catch (e) { /* none */ }
  await wait(3000);
  console.log("DATA=" + data + "\nLIC=" + lic);
})().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
