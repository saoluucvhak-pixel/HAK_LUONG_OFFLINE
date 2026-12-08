// Dựng HAK_LUONG_WINDOWS_QA.zip (không chứa khóa/mã/giấy phép/dữ liệu thật). Chạy trong repo đã fetch commit harness.
// node qa-package/build.cjs <outDir>
const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process"), crypto = require("node:crypto");
const out = path.resolve(process.argv[2] || "dist-qa-package"), repo = path.resolve(__dirname, "..", ".."), HARNESS = "302d78cf00a5351262e8f7b4ec18bbc8b510435b";
const sh = (cmd, o = {}) => cp.execSync(cmd, { stdio: "pipe", maxBuffer: 1 << 28, ...o });
fs.rmSync(out, { recursive: true, force: true }); const pkg = path.join(out, "HAK_LUONG_WINDOWS_QA"); fs.mkdirSync(pkg, { recursive: true });
fs.cpSync(path.join(__dirname, "template"), pkg, { recursive: true });
fs.mkdirSync(path.join(pkg, "tests")); for (const f of ["tc68-ui.cjs", "tc47-profile.cjs"]) fs.copyFileSync(path.join(repo, "LuongHAK_Offline/tests/e2e", f), path.join(pkg, "tests", f));
fs.mkdirSync(path.join(pkg, "installers"), { recursive: true }); fs.writeFileSync(path.join(pkg, "installers", "README.txt"), "VERIFY_INSTALLER.ps1 tai bo cai chinh thuc tu GitHub Release va kiem SHA-256.\n");
// harness production-upgrade @302d78cf + kênh cục bộ (không GitHub)
const hz = path.join(out, "harness.tar"); sh(`git -C "${repo}" archive --format=tar -o "${hz}" ${HARNESS} LuongHAK_Offline/core LuongHAK_Offline/main LuongHAK_Offline/tests/e2e LuongHAK_Offline/tests/fixtures LuongHAK_Offline/package.json LuongHAK_Offline/engine.js LuongHAK_Offline/hr.js`);
const hd = path.join(pkg, "harness"); fs.mkdirSync(hd); sh(`tar -xf "${hz}" -C "${hd}"`); fs.rmSync(hz);
const patch = path.join(repo, "LuongHAK_Offline/tests/e2e/qa-vm/production-upgrade-local-channel.patch");
sh(`git apply --directory=harness "${patch}"`, { cwd: pkg });
// Playwright đóng gói sẵn (chạy bằng Node của chính EXE công khai)
const tmp = fs.mkdtempSync(path.join(out, "pw-")); sh("npm pack playwright-core@1.64.1 --silent", { cwd: tmp }); const tgz = fs.readdirSync(tmp).find((f) => f.endsWith(".tgz"));
sh(`tar -xzf "${tgz}"`, { cwd: tmp }); fs.mkdirSync(path.join(pkg, "vendor")); fs.cpSync(path.join(tmp, "package"), path.join(pkg, "vendor", "playwright-core"), { recursive: true }); fs.rmSync(tmp, { recursive: true });
// quét bí mật trước khi niêm phong
const bad = [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, /HAKA4\.[A-Za-z0-9_\-\.=]{40,}/, /HAKSEAL1:[A-Za-z0-9+\/=]{40,}/, /ghp_[A-Za-z0-9]{30,}/, /github_pat_[A-Za-z0-9_]{30,}/];
const files = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : files.push(p); } })(pkg);
for (const f of files) { if (/\.(png|jpg|ico|woff2?|ttf|node|exe|dll|zip|gz)$/i.test(f)) continue; const t = fs.readFileSync(f, "latin1"); for (const r of bad) if (r.test(t)) throw new Error("Phát hiện chuỗi nhạy cảm trong " + path.relative(pkg, f)); }
const lines = files.filter((f) => !f.endsWith("MANIFEST.sha256.txt")).sort().map((f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex") + "  " + path.relative(pkg, f).split(path.sep).join("/"));
fs.writeFileSync(path.join(pkg, "MANIFEST.sha256.txt"), lines.join("\n") + "\n");
const zip = path.join(out, "HAK_LUONG_WINDOWS_QA.zip"); sh(`zip -qr "${zip}" HAK_LUONG_WINDOWS_QA`, { cwd: out });
const zsha = crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex"); fs.writeFileSync(path.join(out, "HAK_LUONG_WINDOWS_QA.zip.sha256"), zsha + "  HAK_LUONG_WINDOWS_QA.zip\n");
console.log("QA package " + zip + " sha256=" + zsha + " files=" + lines.length);
