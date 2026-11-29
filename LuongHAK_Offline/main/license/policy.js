"use strict";
// Chính sách xác minh: khóa công khai Ed25519 của HAK (HAK_AI_AGENT_CONTROL_CENTER/config/licensing/HAK-PublicKey.jwk, trường x).
// Bản phát hành (qa=false) CHỈ chấp nhận đúng khóa chính thức: SHA-256 của 32 byte giải mã phải bằng OFFICIAL_SHA256 (đối chiếu với tài liệu HAK).
// Khóa thử chỉ vào được qua (a) bản dựng QA do scripts/license-policy.cjs tạo trong CI (không bao giờ phát hành), hoặc (b) biến môi trường khi chạy từ mã nguồn (app chưa đóng gói).
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const OFFICIAL_X = "aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E";
const OFFICIAL_SHA256 = "d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a";
const sha = (x) => crypto.createHash("sha256").update(Buffer.from(x, "base64url")).digest("hex");

function load(opts) {
  const o = opts || {}, env = o.env || process.env, packaged = !!o.packaged;
  const file = o.file || path.join(__dirname, "policy.json");
  const policy = JSON.parse(fs.readFileSync(file, "utf8"));
  if (typeof policy.publicKey !== "string" || Buffer.from(policy.publicKey, "base64url").length !== 32) throw new Error("Chính sách cấp phép HAK không hợp lệ.");
  const out = { publicKey: policy.publicKey, qa: policy.qa === true, packaged, source: "policy" };
  if (!packaged && env.HAK_LICENSE_TEST_PUBKEY) {
    if (Buffer.from(env.HAK_LICENSE_TEST_PUBKEY, "base64url").length !== 32) throw new Error("HAK_LICENSE_TEST_PUBKEY không hợp lệ.");
    return Object.assign(out, { publicKey: env.HAK_LICENSE_TEST_PUBKEY, qa: true, source: "env-test-key" });
  }
  if (!out.qa && (policy.publicKey !== OFFICIAL_X || sha(policy.publicKey) !== OFFICIAL_SHA256)) throw new Error("Khóa công khai cấp phép không phải khóa chính thức của HAK.");
  return out;
}

module.exports = { OFFICIAL_X, OFFICIAL_SHA256, load };
