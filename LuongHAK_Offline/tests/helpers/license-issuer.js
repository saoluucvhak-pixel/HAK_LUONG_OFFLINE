"use strict";
// Bộ cấp phép THỬ cho kiểm thử tự động (mô phỏng HAK-CapPhep.html bằng crypto của Node). KHÔNG chứa và KHÔNG thay khóa chính thức của HAK.
const crypto = require("node:crypto");
const enc = (b) => Buffer.from(b).toString("base64url");

function newIssuer() {
  const pair = crypto.generateKeyPairSync("ed25519");
  return { privateKey: pair.privateKey, x: pair.publicKey.export({ format: "jwk" }).x, privatePem: pair.privateKey.export({ format: "pem", type: "pkcs8" }) };
}
const fromPem = (pem) => { const privateKey = crypto.createPrivateKey(pem); return { privateKey, x: crypto.createPublicKey(privateKey).export({ format: "jwk" }).x }; };

/** Cấp phép cho mã yêu cầu `wire`. Trả { response: "HAKA4.…", file: "<nội dung .haksetup>" }. Ghi đè được thời hạn / cấu hình / định dạng để thử các ca lỗi. */
function issue(issuer, wire, opts) {
  const o = opts || {}, now = Math.floor(Date.now() / 1000);
  const issuedAt = o.issuedAt === undefined ? now - 5 : o.issuedAt, expiresAt = o.expiresAt === undefined ? now + 86400 : o.expiresAt;
  const request = JSON.parse(Buffer.from(wire.slice(5), "base64url").toString("utf8"));
  const recipient = crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: request.key }, format: "jwk" });
  const ephemeral = crypto.generateKeyPairSync("x25519");
  const shared = crypto.diffieHellman({ privateKey: ephemeral.privateKey, publicKey: recipient });
  const context = Buffer.from(o.contextWire || wire, "utf8");
  const key = Buffer.from(crypto.hkdfSync("sha256", shared, context, Buffer.from("hak-company-v4"), 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(context);
  const sealed = Buffer.concat([cipher.update(JSON.stringify(o.config === undefined ? {} : o.config), "utf8"), cipher.final(), cipher.getAuthTag()]);
  const body = enc(Buffer.from(JSON.stringify({ request: o.setupRequest || wire, issuedAt, expiresAt, ephemeral: ephemeral.publicKey.export({ format: "jwk" }).x, iv: enc(iv), ciphertext: enc(sealed) }), "utf8"));
  const sign = (text) => enc(crypto.sign(null, Buffer.from(text, "utf8"), issuer.privateKey));
  return {
    response: "HAKA4." + sign("hak-unlock-v4\n" + (o.responseWire || wire)),
    file: JSON.stringify({ format: o.format || "haksetup-ed25519-v4", body, signature: sign("hak-setup-v4\n" + body) })
  };
}
module.exports = { newIssuer, fromPem, issue };
