"use strict";
// Kiểm thử kênh riêng và chờ phản hồi bằng dữ liệu GIẢ (không mạng, không đồng hồ thật).
const assert = require("node:assert/strict"), crypto = require("node:crypto");
const { encryptChannel, decryptChannel, pollSealed } = require("./hak-channel.cjs");
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
const pubB64 = publicKey.export({ type: "spki", format: "der" }).toString("base64");
const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
const SESSION = "fakesess123", OWNER = "fake-owner";
const sealBody = (session, plain, pubPem = publicKey) => {
  const env = encryptChannel(plain, pubB64); // cùng cơ chế với runner: k/iv/c
  return "HAKSEAL1." + session + "." + Buffer.from(JSON.stringify({ k: env.k, iv: env.iv, c: env.c }), "utf8").toString("base64url");
};

// 1. Kênh gửi đi: round-trip, sai khóa, sửa bản mã, không lộ dạng thô
{
  const fake = { title: "DỮ LIỆU GIẢ", wire: "HAK4.FAKE-TEST-0000", session: SESSION, pub: "fakepub" };
  const env = encryptChannel(fake, pubB64), text = JSON.stringify(env);
  assert.ok(!text.includes("FAKE-TEST-0000") && !text.includes(SESSION), "bản mã lộ nội dung thô");
  assert.deepEqual(decryptChannel(env, privPem), fake);
  const other = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 }).privateKey.export({ type: "pkcs8", format: "pem" });
  assert.throws(() => decryptChannel(env, other));
  const tampered = { ...env, c: Buffer.from(env.c, "base64url").map((b, i, a) => (i === a.length - 20 ? b ^ 1 : b)).toString("base64url") };
  assert.throws(() => decryptChannel(tampered, privPem));
}

// 2. Chờ phản hồi: giả lập đồng hồ và danh sách bình luận
function harness(schedule) { // schedule: [{at, comments}] theo mốc ms
  let t = 0; const deleted = []; const logs = [];
  return {
    now: () => t, sleep: async (ms) => { t += ms; }, deleted, logs,
    listComments: () => { let cur = []; for (const s of schedule) if (t >= s.at) cur = s.comments; return cur; },
    deleteComment: (id) => deleted.push(id), log: (m) => logs.push(m),
  };
}
const base = (h, extra) => ({ session: SESSION, privPem, allowedAuthors: [OWNER], deadlineMs: 90 * 60000, intervalMs: 30000, ...h, ...extra });
const good = (id = 1, session = SESSION, user = OWNER, plain = { response: "HAKA4.X", file: "ZmlsZQ==" }) => ({ id, user, body: sealBody(session, plain) });

(async () => {
  // 2a. Đến đúng hạn: nhận được, xóa bình luận
  { const h = harness([{ at: 10 * 60000, comments: [good(7)] }]); const r = await pollSealed(base(h)); assert.deepEqual(r, { response: "HAKA4.X", file: "ZmlsZQ==" }); assert.deepEqual(h.deleted, [7]); }
  // 2b. Đến muộn nhưng trong hạn (đúng 89 phút): vẫn nhận
  { const h = harness([{ at: 89 * 60000, comments: [good(8)] }]); assert.ok(await pollSealed(base(h))); }
  // 2c. Không có phản hồi: trả null đúng khi hết hạn, không treo
  { const h = harness([]); const r = await pollSealed(base(h)); assert.equal(r, null); assert.ok(h.now() >= 90 * 60000, "thoát trước hạn"); }
  // 2d. Phản hồi sai phiên: bỏ qua, không nhận
  { const h = harness([{ at: 0, comments: [good(9, "othersess")] }]); assert.equal(await pollSealed(base(h, { deadlineMs: 60000 })), null); }
  // 2e. Sai tác giả: bỏ qua dù đúng phiên và giải mã được
  { const h = harness([{ at: 0, comments: [good(10, SESSION, "stranger")] }]); assert.equal(await pollSealed(base(h, { deadlineMs: 60000 })), null); }
  // 2f. Bản mã không hợp lệ / sai khóa: bỏ qua và ghi nhận, vẫn chờ hợp lệ sau đó
  { const bad = { id: 11, user: OWNER, body: "HAKSEAL1." + SESSION + ".bm9pZQ" };
    const h = harness([{ at: 0, comments: [bad] }, { at: 60000, comments: [good(12)] }]); const r = await pollSealed(base(h)); assert.ok(r); assert.ok(h.logs.length >= 1); assert.deepEqual(h.deleted, [12]); }
  // 2g. Bình luận không phải HAKSEAL1: bỏ qua
  { const h = harness([{ at: 0, comments: [{ id: 13, user: OWNER, body: "bình thường" }] }]); assert.equal(await pollSealed(base(h, { deadlineMs: 60000 })), null); }
  // 2h. Hạn chờ cấu hình riêng: 0 phút thì thoát ngay, không gọi listComments quá một lần
  { let calls = 0; const h = harness([]); const r = await pollSealed(base({ ...h, listComments: () => { calls++; return []; } }, { deadlineMs: 0 })); assert.equal(r, null); assert.equal(calls, 0); }
  console.log("PASS hak-channel: kênh gửi đi; chờ đúng hạn, muộn trong hạn, hết hạn, sai phiên, sai tác giả, bản mã hỏng, không phải HAKSEAL1, hạn 0");
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
