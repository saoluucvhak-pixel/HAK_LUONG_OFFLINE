// Bằng chứng bổ sung cho ba tiêu chí KCS chỉ ghi tên mã nguồn: RC-14 (sai Company ID), RC-29 (hủy recovery không tiêu hao pending/grant),
// LC-41 (xác minh offline thuần, không thu hồi từ xa). Dữ liệu giả lập.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createO04Recovery, canon, kidOfPublicKey, PURPOSE, DOMAIN_RESPONSE } = require("../../main/license/recovery-o04");
const protocol = require("../../main/license/protocol");
const vm = require("node:vm");
const { TextEncoder, TextDecoder } = require("node:util");

function keypair() { const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519"); return { rawPub: publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("base64url"), privateKey }; }
function sign(privateKey, rawPub, wire, now) {
  const r = JSON.parse(Buffer.from(wire.slice(6), "base64url").toString("utf8"));
  const body = { v: 1, type: "recovery-response", kid: kidOfPublicKey(rawPub), responseId: "resp-" + crypto.randomBytes(6).toString("hex"), requestHash: crypto.createHash("sha256").update(wire, "utf8").digest().toString("base64url"),
    product: r.product, purpose: PURPOSE, machine: r.machine, installationId: r.installationId, requestId: r.requestId, scope: r.scope, issuedAt: now, expiresAt: now + 600 };
  const txt = canon(body);
  return "HAKRA1." + Buffer.from(txt, "utf8").toString("base64url") + "." + crypto.sign(null, Buffer.from(DOMAIN_RESPONSE + txt, "utf8"), privateKey).toString("base64url");
}
const setup = () => { const k = keypair(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-kcs-")); let t = 1_700_000_000; return { ...k, dir, now: () => t, adv: (s) => { t += s; }, o04: createO04Recovery({ publicKey: k.rawPub, machine: () => "m1", now: () => t, enabled: true, stateDir: dir }) }; };
const ctx = { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin", expectedCompanyId: "co-A", expectedDatabaseId: "db-A", expectedMst: "0100000001" };
const req = (o04) => o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "co-A", databaseId: "db-A", mst: "0100000001" });

test("RC-14 sai Company ID: phản hồi hợp lệ cho co-A bị từ chối khi main kỳ vọng co-B; yêu cầu chờ không bị tiêu hao và phản hồi đúng vẫn xác minh được", () => {
  const s = setup(), wire = req(s.o04), tok = sign(s.privateKey, s.rawPub, wire, s.now());
  const pendingFile = path.join(s.dir, "o04-pending.json"), before = fs.readFileSync(pendingFile, "utf8");
  assert.throws(() => s.o04.verifyResponse(tok, { ...ctx, expectedCompanyId: "co-B" }));
  assert.equal(fs.readFileSync(pendingFile, "utf8"), before, "từ chối do sai Company ID không được đổi pending");
  assert.equal(s.o04.verifyResponse(tok, ctx).ok, true);
});

test("RC-29 hủy recovery: tạo yêu cầu rồi đóng modal (không gọi verify/consume) không tiêu hao pending hay cấp grant; xác minh sau đó vẫn thành công trong hạn", () => {
  const s = setup(), wire = req(s.o04), pendingFile = path.join(s.dir, "o04-pending.json"), before = fs.readFileSync(pendingFile, "utf8");
  assert.equal(fs.existsSync(path.join(s.dir, "o04-consumed.json")), false, "chưa có bản ghi tiêu thụ");
  s.o04.limits(); s.adv(120);                                    // người dùng đóng modal, thời gian trôi nhưng chưa quá hạn yêu cầu
  assert.equal(fs.readFileSync(pendingFile, "utf8"), before);
  assert.equal(fs.existsSync(path.join(s.dir, "o04-consumed.json")), false);
  const v = s.o04.verifyResponse(sign(s.privateKey, s.rawPub, wire, s.now()), ctx);
  assert.equal(v.ok, true);
  assert.equal(s.o04.consumeGrant(v.grantId, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" }).ok !== false, true);
});

test("LC-41 xác minh offline thuần: mô-đun cấp phép không có đường mạng; giấy phép máy A vẫn mở được sau khi máy B kích hoạt cùng sản phẩm (không có thu hồi tức thì)", () => {
  const dir = path.resolve(__dirname, "../../main/license"), net = /require\(["'](?:node:)?(?:https?|net|dns|tls|dgram|http2)["']\)|\bfetch\(|XMLHttpRequest|WebSocket|net\.connect|\.request\(\s*["']https?:/;
  const hits = fs.readdirSync(dir).filter((f) => f.endsWith(".js")).filter((f) => net.test(fs.readFileSync(path.join(dir, f), "utf8").replace(/\/\/.*$/gm, "")));
  assert.deepEqual(hits, [], "tệp cấp phép có đường mạng: " + hits.join(","));
  const issuer = crypto.generateKeyPairSync("ed25519"), issuerX = issuer.publicKey.export({ format: "jwk" }).x;
  const issue = (machine) => {
    const session = protocol.newSession(machine, "com.hakgroup.luongoffline"), rq = protocol.readRequest(session.wire), now = Math.floor(Date.now() / 1000);
    const eph = crypto.generateKeyPairSync("x25519"), shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: rq.key }, format: "jwk" }) });
    const ctxb = Buffer.from(session.wire, "utf8"), aes = Buffer.from(crypto.hkdfSync("sha256", shared, ctxb, Buffer.from(protocol.HKDF_INFO, "utf8"), 32)), iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", aes, iv, { authTagLength: 16 });
    c.setAAD(ctxb); const sealed = Buffer.concat([c.update(Buffer.from(JSON.stringify({ company: { ten: "Cty", mst: "0100000001", normalizedMst: "0100000001" } }), "utf8")), c.final(), c.getAuthTag()]);
    const bodyB64 = protocol.encode(Buffer.from(JSON.stringify({ request: session.wire, issuedAt: now - 60, expiresAt: now + 86400, ephemeral: eph.publicKey.export({ format: "jwk" }).x, iv: protocol.encode(iv), ciphertext: protocol.encode(sealed) }), "utf8"));
    const file = Buffer.from(JSON.stringify({ format: protocol.FILE_FORMAT, body: bodyB64, signature: protocol.encode(crypto.sign(null, Buffer.from(protocol.SETUP_DOMAIN + bodyB64, "utf8"), issuer.privateKey)) }), "utf8");
    const resp = protocol.RESPONSE_PREFIX + protocol.encode(crypto.sign(null, Buffer.from(protocol.UNLOCK_DOMAIN + session.wire, "utf8"), issuer.privateKey));
    return { session, file, resp };
  };
  const mA = protocol.encode(crypto.randomBytes(16)), mB = protocol.encode(crypto.randomBytes(16)), a = issue(mA), b = issue(mB);
  protocol.verifyResponse(a.resp, issuerX, a.session); assert.ok(protocol.openSetup(a.file, issuerX, a.session, mA, { product: "com.hakgroup.luongoffline" }));
  protocol.verifyResponse(b.resp, issuerX, b.session); assert.ok(protocol.openSetup(b.file, issuerX, b.session, mB, { product: "com.hakgroup.luongoffline" }));
  // máy A không biết gì về máy B: vẫn mở/xác minh được, không có thu hồi từ xa
  assert.ok(protocol.openSetup(a.file, issuerX, a.session, mA, { product: "com.hakgroup.luongoffline" }));
});

function loadRc1() {
  const html = fs.readFileSync(path.resolve(__dirname, "../fixtures/hak-capphep/HAK_LICENSE_CENTER_V2.0_RC1.html"), "utf8"), m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, "RC1 HTML phải có <script>");
  const els = new Map(), el = (id) => ({ id, value: "", textContent: "", hidden: false, disabled: false, open: false, innerHTML: "", classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, removeEventListener() {}, appendChild() {}, replaceChildren() {}, querySelector() { return null; }, querySelectorAll() { return []; }, reset() {}, click() {}, focus() {}, setAttribute() {} });
  const mem = new Map(), sb = { console, Math, Date, JSON, Object, Array, String, Number, Boolean, Error, Uint8Array, TextEncoder, TextDecoder, Promise, Set, Map, atob: globalThis.atob, btoa: globalThis.btoa, crypto: globalThis.crypto,
    Option: class { constructor(t, v) { this.text = t; this.value = v; } }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} }, Blob: class { constructor(p) { this.parts = p; } },
    navigator: { locks: { request: async (_n, fn) => fn() }, clipboard: { writeText: async () => {} } }, localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
    document: { getElementById: (id) => { if (!els.has(id)) els.set(id, el(id)); return els.get(id); }, createElement: () => el("dyn"), querySelector: () => null, querySelectorAll: () => [] } };
  sb.window = sb; sb.self = sb; const ctx = vm.createContext(sb); vm.runInContext(m[1], ctx, { filename: "RC1.html" }); return ctx;
}
test("LC-04 sản phẩm ngoài danh mục: License Center RC1 thật từ chối yêu cầu HAK4 của Product ID lạ (không lập được phản hồi), vẫn nhận Product ID của Lương", () => {
  const rc1 = loadRc1(), wire = (product) => "HAK4." + Buffer.from(JSON.stringify({ product, machine: protocol.encode(crypto.randomBytes(16)), nonce: protocol.encode(crypto.randomBytes(16)), key: protocol.encode(crypto.randomBytes(32)) }), "utf8").toString("base64url");
  assert.throws(() => rc1.parseRequest(wire("com.other.app")), /không nằm trong danh mục/);
  assert.equal(rc1.parseRequest(wire("com.hakgroup.luongoffline")).product, "com.hakgroup.luongoffline");
});
