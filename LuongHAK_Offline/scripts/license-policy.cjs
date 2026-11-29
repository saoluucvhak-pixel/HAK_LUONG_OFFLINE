"use strict";
// Chính sách khóa cấp phép của bản dựng (main/license/policy.json).
//   node scripts/license-policy.cjs --check                 → thất bại nếu policy.json KHÔNG phải bản phát hành (khóa HAK + qa=false)
//   node scripts/license-policy.cjs --qa --key-out <file>   → CHỈ CI: tạo khóa người cấp THỬ mới, ghi khóa công khai vào policy.json (qa=true), khóa riêng ra <file>
//   node scripts/license-policy.cjs --release               → đưa policy.json về bản phát hành rồi tự kiểm
// Bản dựng QA phục vụ kiểm thử cài đặt tự động và KHÔNG BAO GIỜ được tải lên hay phát hành.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const FILE = path.resolve(__dirname, "../main/license/policy.json");
const OFFICIAL_X = "aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E", OFFICIAL_SHA256 = "d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a";
const write = (policy) => fs.writeFileSync(FILE, JSON.stringify(policy, null, 2) + "\n");
const isRelease = () => { const p = JSON.parse(fs.readFileSync(FILE, "utf8")); return p.qa === false && p.publicKey === OFFICIAL_X && crypto.createHash("sha256").update(Buffer.from(p.publicKey, "base64url")).digest("hex") === OFFICIAL_SHA256; };
const args = process.argv.slice(2), has = (k) => args.includes(k), val = (k) => args[args.indexOf(k) + 1];
if (has("--qa")) {
  const out = val("--key-out");
  if (!out || out.startsWith("--")) { console.error("Thiếu --key-out <file>"); process.exit(2); }
  const pair = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(out, pair.privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600 });
  write({ publicKey: pair.publicKey.export({ format: "jwk" }).x, qa: true });
  console.log("Đã ghi chính sách QA (khóa thử). KHÔNG phát hành bản dựng này.");
} else if (has("--release")) {
  write({ publicKey: OFFICIAL_X, qa: false });
  if (!isRelease()) { console.error("Chính sách phát hành không hợp lệ"); process.exit(1); }
  console.log("Chính sách phát hành: khóa công khai HAK, qa=false.");
} else if (has("--check")) {
  if (!isRelease()) { console.error("main/license/policy.json KHÔNG phải bản phát hành (khóa lạ hoặc qa=true)."); process.exit(1); }
  console.log("OK: policy.json là bản phát hành (khóa công khai HAK, qa=false).");
} else { console.error("Dùng: --check | --qa --key-out <file> | --release"); process.exit(2); }
