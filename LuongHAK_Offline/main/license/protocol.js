"use strict";
// Giao thức cấp phép offline HAK v4 (tham chiếu: HAK_BAOCAONGAY desktop-app/licensing/LicenseProtocol.cs, tag installer-v2.6.0-16.1).
// Chỉ dùng thư viện mật mã chuẩn của Node (crypto): Ed25519, X25519, HKDF-SHA256, AES-256-GCM. Không đọc đĩa, không gọi Electron → kiểm thử đơn vị được.
const crypto = require("node:crypto");
const { TextDecoder } = require("node:util");

const PRODUCT = "com.hakgroup.luongoffline";
const FILE_FORMAT = "haksetup-ed25519-v4";
const REQUEST_PREFIX = "HAK4.";
const RESPONSE_PREFIX = "HAKA4.";
const SETUP_DOMAIN = "hak-setup-v4\n";
const UNLOCK_DOMAIN = "hak-unlock-v4\n";
const HKDF_INFO = "hak-company-v4";
const MAX_WIRE = 1024;
const MAX_FILE_BYTES = 32768;

class LicenseError extends Error {
  constructor(message, code) { super(message); this.name = "LicenseError"; this.code = code || "invalid"; }
}
const fail = (message, code) => { throw new LicenseError(message, code); };

const encode = (bytes) => Buffer.from(bytes).toString("base64url");
// base64url nghiêm ngặt như bản tham chiếu: đúng bảng chữ, không đệm, đúng độ dài, và mã hóa lại phải ra đúng chuỗi gốc
function decode(text, length) {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]+$/.test(text)) fail("Dữ liệu cấp phép HAK không hợp lệ.");
  const bytes = Buffer.from(text, "base64url");
  if ((length && bytes.length !== length) || encode(bytes) !== text) fail("Dữ liệu cấp phép HAK không hợp lệ.");
  return bytes;
}
const utf8 = (bytes) => { try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { return fail("Dữ liệu cấp phép HAK không hợp lệ."); } };
const parseJson = (text) => { try { return JSON.parse(text); } catch (e) { return fail("Dữ liệu cấp phép HAK không hợp lệ."); } };
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const ed25519Public = (x) => crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: encode(decode(x, 32)) }, format: "jwk" });
// Dựng khóa riêng X25519 từ 32 byte bí mật bằng PKCS#8 (BoringSSL của Electron từ chối JWK có x không khớp d, nên không dùng JWK giả).
const X25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b656e04220420", "hex");
const x25519Private = (secret) => {
  const key = crypto.createPrivateKey({ key: Buffer.concat([X25519_PKCS8_PREFIX, decode(secret, 32)]), format: "der", type: "pkcs8" });
  return { key, publicKey: crypto.createPublicKey(key).export({ format: "jwk" }).x };
};

/** Phiên yêu cầu mới: nonce 16 byte + cặp X25519 mới, đều từ bộ sinh số ngẫu nhiên mật mã của hệ điều hành. */
function newSession(machine, product) {
  decode(machine, 16);
  const pair = crypto.generateKeyPairSync("x25519");
  const jwk = pair.privateKey.export({ format: "jwk" });
  const request = { product: product || PRODUCT, machine, nonce: encode(crypto.randomBytes(16)), key: jwk.x };
  return { wire: REQUEST_PREFIX + encode(Buffer.from(JSON.stringify(request), "utf8")), secret: jwk.d };
}

function readRequest(wire) {
  if (typeof wire !== "string" || wire.length > MAX_WIRE || !wire.startsWith(REQUEST_PREFIX)) fail("Mã yêu cầu HAK không hợp lệ.");
  const request = parseJson(utf8(decode(wire.slice(REQUEST_PREFIX.length))));
  if (!isObject(request)) fail("Mã yêu cầu HAK không hợp lệ.");
  decode(request.machine, 16); decode(request.nonce, 16); decode(request.key, 32);
  if (typeof request.product !== "string") fail("Mã yêu cầu HAK không hợp lệ.");
  return request;
}

function verifySignature(issuerX, message, signature) {
  let ok = false;
  try { ok = crypto.verify(null, Buffer.from(message, "utf8"), ed25519Public(issuerX), signature); } catch (e) { ok = false; }
  if (!ok) fail("Phản hồi thiếu chữ ký hợp lệ của HAK hoặc đã bị sửa.", "signature");
}

/** Mã phản hồi HAKA4.<chữ ký Ed25519 64 byte> trên "hak-unlock-v4\n" + mã yêu cầu HAK4. đầy đủ. */
function verifyResponse(response, issuerX, session) {
  const text = String(response || "").replace(/\s+/g, "");
  if (!text.startsWith(RESPONSE_PREFIX)) fail("Dán mã phản hồi HAKA4 do HAK cấp.");
  verifySignature(issuerX, UNLOCK_DOMAIN + session.wire, decode(text.slice(RESPONSE_PREFIX.length), 64));
}

/**
 * Xác minh + giải mã file .haksetup. Mọi kiểm tra đều chạy lại ở MỖI lần mở app (cùng hàm này), nên đổi máy / hết hạn / sửa file đều bị chặn.
 * opts: { product, now (giây Unix, mặc định giờ hệ thống) }. Trả { config, issuedAt, expiresAt, request }.
 */
function openSetup(file, issuerX, session, machine, opts) {
  const o = opts || {}, product = o.product || PRODUCT;
  const raw = Buffer.isBuffer(file) ? file : Buffer.from(file || "");
  if (!raw.length || raw.length > MAX_FILE_BYTES) fail("Chọn file .haksetup do HAK cấp cho bản này.");
  const envelope = parseJson(utf8(raw));
  if (!isObject(envelope) || envelope.format !== FILE_FORMAT || typeof envelope.body !== "string" || !envelope.body) fail("Chọn file .haksetup do HAK cấp cho bản này.");
  verifySignature(issuerX, SETUP_DOMAIN + envelope.body, decode(envelope.signature, 64));
  const setup = parseJson(utf8(decode(envelope.body)));
  if (!isObject(setup) || setup.request !== session.wire) fail("File phản hồi thuộc mã yêu cầu khác.", "request");
  const request = readRequest(session.wire);
  if (request.product !== product || request.machine !== machine) fail("Giấy phép thuộc ứng dụng hoặc thiết bị khác.", "device");
  const now = o.now === undefined ? Math.floor(Date.now() / 1000) : o.now;
  if (!Number.isSafeInteger(setup.issuedAt) || !Number.isSafeInteger(setup.expiresAt) || setup.issuedAt > now || setup.expiresAt <= now || setup.expiresAt <= setup.issuedAt) fail("Giấy phép đã hết hạn hoặc chưa có hiệu lực.", "expired");

  const own = x25519Private(session.secret);
  if (request.key !== own.publicKey) fail("Thông tin kích hoạt trên máy không hợp lệ.");
  const ephemeral = crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: encode(decode(setup.ephemeral, 32)) }, format: "jwk" });
  const shared = crypto.diffieHellman({ privateKey: own.key, publicKey: ephemeral });
  const context = Buffer.from(session.wire, "utf8");
  let key;
  try {
    key = Buffer.from(crypto.hkdfSync("sha256", shared, context, Buffer.from(HKDF_INFO, "utf8"), 32));
    const sealed = decode(setup.ciphertext);
    if (sealed.length < 16) fail("File phản hồi thiếu cấu hình mã hóa.");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, decode(setup.iv, 12), { authTagLength: 16 });
    decipher.setAAD(context);
    decipher.setAuthTag(sealed.subarray(sealed.length - 16));
    let plain;
    try { plain = Buffer.concat([decipher.update(sealed.subarray(0, sealed.length - 16)), decipher.final()]); }
    catch (e) { return fail("File phản hồi không giải mã được hoặc đã bị sửa."); }
    const config = parseJson(utf8(plain));
    if (!isObject(config)) fail("File phản hồi thiếu cấu hình mã hóa.");
    return { config, issuedAt: setup.issuedAt, expiresAt: setup.expiresAt, request };
  } finally { if (key) key.fill(0); shared.fill(0); }
}

module.exports = { PRODUCT, FILE_FORMAT, REQUEST_PREFIX, RESPONSE_PREFIX, SETUP_DOMAIN, UNLOCK_DOMAIN, HKDF_INFO, MAX_FILE_BYTES, LicenseError, encode, decode, newSession, readRequest, verifyResponse, openSetup };
