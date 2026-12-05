// Băm & xác minh mật khẩu tại tiến trình chính (V3.3 §08 / LU-D04):
// - Mật khẩu mới dùng scrypt (N=16384, r=8, p=1, dkLen=32) với tiền tố "scrypt$16384$8$1$<hex>".
// - Giữ tương thích ngược đầy đủ với bản băm PBKDF2-SHA256 (hex 64 ký tự) của các phiên bản trước.
"use strict";
const crypto = require("crypto");

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

function isLegacyHash(hash) {
  return typeof hash === "string" && hash.length > 0 && !hash.startsWith("scrypt$");
}

function hashScrypt(pw, saltHex, N = SCRYPT_N, r = SCRYPT_R, p = SCRYPT_P) {
  const saltBuf = Buffer.from(String(saltHex || ""), "hex");
  if (!saltBuf.length) throw new Error("Salt không hợp lệ");
  const dk = crypto.scryptSync(String(pw), saltBuf, KEY_LEN, { N, r, p });
  return `scrypt$${N}$${r}$${p}$${dk.toString("hex")}`;
}

function hashPbkdf2(pw, saltHex, iter) {
  const saltBuf = Buffer.from(String(saltHex || ""), "hex");
  const rounds = Math.min(Math.max(+iter || 210000, 100000), 2000000);
  return crypto.pbkdf2Sync(String(pw), saltBuf, rounds, KEY_LEN, "sha256").toString("hex");
}

function hashPassword(pw, saltHex, opts) {
  if (opts && opts.algo === "pbkdf2") return hashPbkdf2(pw, saltHex, opts.iter);
  return hashScrypt(pw, saltHex);
}

function verifyPassword(pw, userOrHash, saltHex, iter) {
  try {
    const hash = typeof userOrHash === "string" ? userOrHash : (userOrHash && userOrHash.hash);
    const salt = typeof userOrHash === "string" ? saltHex : (userOrHash && userOrHash.salt);
    const rounds = typeof userOrHash === "string" ? iter : (userOrHash && userOrHash.iter);
    if (!hash || !salt) return false;
    if (String(hash).startsWith("scrypt$")) {
      const parts = String(hash).split("$");
      if (parts.length !== 5) return false;
      const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]), hex = parts[4];
      if (!N || !r || !p || !hex) return false;
      const expected = Buffer.from(hex, "hex");
      const actual = crypto.scryptSync(String(pw), Buffer.from(String(salt), "hex"), expected.length, { N, r, p });
      return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
    }
    const actualHex = hashPbkdf2(pw, salt, rounds);
    const actual = Buffer.from(actualHex, "hex");
    const expected = Buffer.from(String(hash), "hex");
    return expected.length === actual.length && crypto.timingSafeEqual(actual, expected);
  } catch (e) {
    return false;
  }
}

/** So trạng thái đã commit khi mở lại journal QA; không chứa mật khẩu hoặc salt/hash gốc. */
function credentialFingerprint({ salt, hash, iter }) {
  return crypto.createHash("sha256").update(JSON.stringify([salt, hash, iter])).digest("hex");
}

module.exports = { isLegacyHash, hashScrypt, hashPbkdf2, hashPassword, verifyPassword, credentialFingerprint };
