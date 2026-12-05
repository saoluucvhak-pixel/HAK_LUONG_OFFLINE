"use strict";
// Kiểm thử kênh riêng bằng dữ liệu GIẢ: round-trip, sai khóa, sửa bản mã, nội dung không lộ dạng thô.
const assert = require("node:assert/strict"), crypto = require("node:crypto"), { encryptChannel, decryptChannel } = require("./hak-channel.cjs");
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const pubB64 = publicKey.export({ type: "spki", format: "der" }).toString("base64");
const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
const fake = { title: "DỮ LIỆU GIẢ", wire: "HAK4.FAKE-TEST-0000", session: "fakesess123", pub: "fakepub" };
const env = encryptChannel(fake, pubB64);
const text = JSON.stringify(env);
assert.ok(!text.includes("FAKE-TEST-0000") && !text.includes("fakesess123"), "bản mã lộ nội dung thô");
assert.deepEqual(decryptChannel(env, privPem), fake, "giải mã sai");
const other = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 }).privateKey.export({ type: "pkcs8", format: "pem" });
assert.throws(() => decryptChannel(env, other), "khóa sai vẫn giải mã");
const tampered = { ...env, c: Buffer.from(env.c, "base64url").map((b, i, a) => (i === a.length - 20 ? b ^ 1 : b)).toString("base64url") };
assert.throws(() => decryptChannel(tampered, privPem), "bản mã bị sửa vẫn qua");
console.log("PASS hak-channel: round-trip, sai khóa, sửa bản mã, không lộ dạng thô");
