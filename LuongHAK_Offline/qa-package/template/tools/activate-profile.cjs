// Kich hoat ho so cong ty thu cho EXE CONG KHAI 2.1.44: hien ma yeu cau (ghi ra tep cuc bo, KHONG in), cho phan hoi do chu so huu cap qua chat, tu nhap.
// Du lieu cong ty la GIA LAP. Khong ghi len GitHub.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const E = process.env, DATA = E.HAK_PROFILE_DATA, LIC = E.HAK_PROFILE_LIC, RESP = E.HAK_LOCAL_RESPONSE_FILE, REQ = E.HAK_REQUEST_OUT, WAIT = Number(E.HAK_WAIT_MINUTES || 90);
const CO = { TenCty: "Cong ty thu HAK", MaCty: "HAKQN", MST: "4000123456" };
const pw = (p) => { const salt = crypto.randomBytes(16).toString("hex"); return { salt, iter: 210000, hash: crypto.pbkdf2Sync(p, Buffer.from(salt, "hex"), 210000, 32, "sha256").toString("hex") }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  if (!fs.existsSync(path.join(DATA, "data.json")) && !fs.existsSync(path.join(DATA, "data.sqlite")))
    fs.writeFileSync(path.join(DATA, "data.json"), JSON.stringify({ schemaVersion: 5, _inputReviews: [], nhanvien: [{ "Mã NV": "QA-001", "Họ và tên": "Nhân viên giả lập 001" }], congty: [{ "Tên công ty": CO.TenCty, "Mã công ty": CO.MaCty, "Mã số thuế": CO.MST }],
      nguoidung: [Object.assign({ id: "ADMIN", tenDangNhap: E.TC_USER || "admin", hoTen: "Quản trị thử", vaiTro: "admin", khoa: false }, pw(E.TC_PASS))], auditlog: [], baomat: [] }));
  const app = await _electron.launch({ executablePath: E.QA_EXE, args: [], env: { ...E, HAK_USER_DATA: DATA, HAK_LICENSE_DIR: LIC, HAK_NO_SHELL: "1" } });
  const w = await app.firstWindow(); await w.waitForSelector("#wire", { timeout: 120000 });
  if (await w.locator("#response").count() === 0) throw new Error("Khong thay o phan hoi");
  fs.writeFileSync(REQ, (await w.locator("#wire").inputValue()) + "\n"); console.log("Ma yeu cau da ghi ra tep cuc bo (khong in). Cho phan hoi toi da " + WAIT + " phut.");
  const until = Date.now() + WAIT * 60000; let j = null;
  while (Date.now() < until && !j) { if (fs.existsSync(RESP)) { j = JSON.parse(fs.readFileSync(RESP, "utf8")); fs.rmSync(RESP, { force: true }); } else await sleep(4000); }
  if (!j) { console.log("FAIL activate-timeout"); await app.close().catch(() => {}); process.exit(1); }
  console.log("::add-mask::" + j.response);
  await w.fill("#response", j.response); await w.setInputFiles("#file", { name: "HAK-CaiDat.haksetup", mimeType: "application/json", buffer: Buffer.from(j.file) });
  await w.waitForFunction(() => document.getElementById("file-name").textContent !== "Chưa chọn file."); await w.click("#activate");
  let okIdx = false; for (const t0 = Date.now(); Date.now() - t0 < 90000; await sleep(500)) if (app.windows().some((x) => /index\.html$/.test(x.url()))) { okIdx = true; break; }
  console.log((okIdx ? "PASS" : "FAIL") + " activate-official-profile");
  await sleep(3000); await Promise.race([app.close().catch(() => {}), sleep(8000)]);
  process.exit(okIdx ? 0 : 1);
})().catch((e) => { console.error("FAIL activate-exception " + (e.message || e)); process.exit(1); });
