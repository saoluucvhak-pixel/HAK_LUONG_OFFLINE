"use strict";
// Chuẩn bị giấy phép THỬ cho các bộ E2E chạy từ mã nguồn (app chưa đóng gói): tạo khóa người cấp thử, cấp phép cho CHÍNH máy này, lưu bằng bộ bảo vệ "plain".
// Các biến môi trường in ra (hoặc ghi vào $GITHUB_ENV với --github-env) làm app chấp nhận khóa thử và đọc giấy phép đó. Bản đóng gói bỏ qua các biến này.
//   node scripts/license-test-provision.cjs [--dir <thư mục>] [--github-env] [--days N]
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const M = require("../main/license/machine"), S = require("../main/license/store"), { createService } = require("../main/license/service");
const { newIssuer, issue } = require("../tests/helpers/license-issuer");
const args = process.argv.slice(2), val = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : "");
const dir = path.resolve(val("--dir") || fs.mkdtempSync(path.join(os.tmpdir(), "hak-test-license-")));
const days = Number(val("--days")) || 2, issuer = newIssuer();
// Mã máy đọc ĐÚNG MỘT LẦN: trên Windows, fingerprint() chạy PowerShell/CIM và có thể trả khác nhau giữa các lần gọi khi runner bận
// (lỗi CI 04/12/2026: yêu cầu và kích hoạt ra hai mã máy → "Giấy phép thuộc ứng dụng hoặc thiết bị khác"). Giấy phép thử gắn với đúng mã đã đọc.
const machineId = M.fingerprint();
const store = S.createStore(dir, S.plainProtector), svc = createService({ publicKey: issuer.x, store, machine: () => machineId });
const out = issue(issuer, svc.request({ fresh: true }).wire, { expiresAt: Math.floor(Date.now() / 1000) + days * 86400 });
svc.activate(out.response, Buffer.from(out.file));
if (!svc.status().ok) throw new Error("Giấy phép thử không hợp lệ sau khi cấp");
const env = { HAK_LICENSE_DIR: dir, HAK_LICENSE_TEST_PUBKEY: issuer.x, HAK_LICENSE_PROTECTOR: "plain" };
if (args.includes("--github-env")) fs.appendFileSync(process.env.GITHUB_ENV, Object.entries(env).map(([k, v]) => k + "=" + v + "\n").join(""));
else for (const [k, v] of Object.entries(env)) console.log("export " + k + "=" + JSON.stringify(v));
