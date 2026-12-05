"use strict";
// Kênh riêng HAK4 (LU-D09): yêu cầu kích hoạt được mã hóa lai (RSA-OAEP-SHA256 + AES-256-GCM) cho khóa công khai kiểm thử,
// ghi ra FILE trong thư mục đầu ra và KHÔNG in ra log. Chỉ chủ kênh giữ khóa riêng mới mở được. Không dùng khóa cấp phép HAK.
const crypto = require("node:crypto");

function encryptChannel(payloadObj, pubB64) {
  const pub = crypto.createPublicKey({ key: Buffer.from(pubB64, "base64"), format: "der", type: "spki" });
  const aes = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", aes, iv);
  const ct = Buffer.concat([c.update(Buffer.from(JSON.stringify(payloadObj), "utf8")), c.final(), c.getAuthTag()]);
  const k = crypto.publicEncrypt({ key: pub, oaepHash: "sha256" }, aes);
  return { v: 1, alg: "RSA-OAEP-256+A256GCM", fp: crypto.createHash("sha256").update(pub.export({ type: "spki", format: "der" })).digest("hex").slice(0, 16), k: k.toString("base64url"), iv: iv.toString("base64url"), c: ct.toString("base64url") };
}

function decryptChannel(envelope, privPem) {
  if (envelope.v !== 1) throw new Error("phiên bản kênh không hỗ trợ");
  const aes = crypto.privateDecrypt({ key: privPem, oaepHash: "sha256" }, Buffer.from(envelope.k, "base64url"));
  const ct = Buffer.from(envelope.c, "base64url");
  const d = crypto.createDecipheriv("aes-256-gcm", aes, Buffer.from(envelope.iv, "base64url"));
  d.setAuthTag(ct.subarray(ct.length - 16));
  return JSON.parse(Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]).toString("utf8"));
}

module.exports = { encryptChannel, decryptChannel };
