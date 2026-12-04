// Regression (CI 04/12/2026, run 47352448839 job 145108974354): cấp giấy phép thử không được phụ thuộc việc fingerprint() trả cùng giá trị ở nhiều lần gọi.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
const root = path.resolve(__dirname, "../..");
test("license-test-provision đọc mã máy một lần: vẫn cấp được giấy phép khi fingerprint() chập chờn giữa các lần gọi", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-prov-"));
  const r = cp.spawnSync(process.execPath, ["--require", path.join(root, "tests/helpers/flaky-fingerprint.cjs"), path.join(root, "scripts/license-test-provision.cjs"), "--dir", dir], { encoding: "utf8", timeout: 60000 });
  assert.equal(r.status, 0, r.stderr.slice(0, 400));
  assert.match(r.stdout, /HAK_LICENSE_DIR/);
  assert.ok(fs.readdirSync(dir).some((f) => /license/i.test(f)), "phải có tệp giấy phép trong " + dir);
});
test("đối chứng: nếu mã máy bị đọc lại giữa yêu cầu và kích hoạt thì cấp phép thử THẤT BẠI (đúng lỗi CI), nên test trên có giá trị", () => {
  const M = require("../../main/license/machine"), S = require("../../main/license/store"), { createService } = require("../../main/license/service"), { newIssuer, issue } = require("../helpers/license-issuer");
  const issuer = newIssuer(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-prov2-"));
  const svc = createService({ publicKey: issuer.x, store: S.createStore(dir, S.plainProtector), machine: () => require("node:crypto").randomBytes(16).toString("base64url") });
  const out = issue(issuer, svc.request({ fresh: true }).wire, { expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  assert.throws(() => svc.activate(out.response, Buffer.from(out.file)), { code: "device" });
  assert.equal(typeof M.fingerprint, "function");
});
