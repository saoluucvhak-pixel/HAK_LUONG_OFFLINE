"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const P = require("../../main/license/protocol");
const M = require("../../main/license/machine");
const policy = require("../../main/license/policy");
const { newIssuer, issue } = require("../helpers/license-issuer");

const MACHINE = M.fingerprint({ identity: { machine: "MACHINE-A", serial: "SERIAL-A" } });
const OTHER = M.fingerprint({ identity: { machine: "MACHINE-B", serial: "SERIAL-B" } });
const now = () => Math.floor(Date.now() / 1000);
const flip = (text) => text.slice(0, 20) + (text[20] === "A" ? "B" : "A") + text.slice(21); // đổi 1 ký tự ở giữa (không đụng bit thừa cuối chuỗi)
const tamperBody = (file) => { const e = JSON.parse(file); const b = JSON.parse(Buffer.from(e.body, "base64url")); b.expiresAt += 1e6; e.body = Buffer.from(JSON.stringify(b)).toString("base64url"); return JSON.stringify(e); };
const throwsCode = (fn, code) => assert.throws(fn, (e) => e instanceof P.LicenseError && (!code || e.code === code), "cần LicenseError " + (code || ""));

test("khóa công khai chính thức: SHA-256 của 32 byte x khớp tài liệu HAK", () => {
  assert.equal(crypto.createHash("sha256").update(Buffer.from(policy.OFFICIAL_X, "base64url")).digest("hex"), "d30874bfa60984599b21222284e9b1a14bcd41146f947771531b99b3cf07b34a");
  const committed = JSON.parse(fs.readFileSync(path.join(__dirname, "../../main/license/policy.json"), "utf8"));
  assert.deepEqual(committed, { publicKey: policy.OFFICIAL_X, qa: false }, "policy.json trong repo phải là bản phát hành (khóa HAK, qa=false)");
});

test("chính sách phát hành từ chối khóa lạ; khóa thử chỉ vào được khi chưa đóng gói", () => {
  const tmp = path.join(require("node:os").tmpdir(), "hak-policy-" + process.pid + ".json");
  const foreign = newIssuer().x;
  fs.writeFileSync(tmp, JSON.stringify({ publicKey: foreign, qa: false }));
  assert.throws(() => policy.load({ file: tmp, packaged: true, env: {} }), /không phải khóa chính thức/);
  assert.throws(() => policy.load({ file: tmp, packaged: false, env: {} }), /không phải khóa chính thức/);
  fs.writeFileSync(tmp, JSON.stringify({ publicKey: foreign, qa: true }));
  assert.equal(policy.load({ file: tmp, packaged: true, env: {} }).qa, true); // bản dựng QA của CI
  fs.unlinkSync(tmp);
  assert.equal(policy.load({ packaged: false, env: { HAK_LICENSE_TEST_PUBKEY: foreign } }).publicKey, foreign);
  const packaged = policy.load({ packaged: true, env: { HAK_LICENSE_TEST_PUBKEY: foreign } });
  assert.equal(packaged.publicKey, policy.OFFICIAL_X, "bản đóng gói bỏ qua biến môi trường khóa thử");
  assert.equal(packaged.qa, false);
});

test("mã yêu cầu HAK4: tiền tố, JSON đúng thứ tự trường, độ dài byte, mỗi phiên khác nhau", () => {
  const a = P.newSession(MACHINE), b = P.newSession(MACHINE);
  assert.ok(a.wire.startsWith("HAK4.") && a.wire.length <= 1024);
  assert.notEqual(a.wire, b.wire);
  const json = Buffer.from(a.wire.slice(5), "base64url").toString("utf8");
  assert.deepEqual(Object.keys(JSON.parse(json)), ["product", "machine", "nonce", "key"]);
  assert.ok(!/\s/.test(json) && !a.wire.includes("=") && !/[+/]/.test(a.wire));
  const r = P.readRequest(a.wire);
  assert.equal(r.product, "com.hakgroup.luongoffline");
  assert.equal(r.machine, MACHINE);
  assert.equal(Buffer.from(r.nonce, "base64url").length, 16);
  assert.equal(Buffer.from(r.key, "base64url").length, 32);
  assert.equal(Buffer.from(a.secret, "base64url").length, 32);
  assert.notEqual(r.nonce, P.readRequest(b.wire).nonce);
  assert.notEqual(r.key, P.readRequest(b.wire).key);
});

test("mã máy: cùng định danh → cùng mã; đổi máy hoặc seri → mã khác; 16 byte base64url", () => {
  assert.equal(M.fingerprint({ identity: { machine: "MACHINE-A", serial: "SERIAL-A" } }), MACHINE);
  assert.notEqual(M.fingerprint({ identity: { machine: "MACHINE-A", serial: "SERIAL-X" } }), MACHINE);
  assert.notEqual(OTHER, MACHINE);
  assert.equal(Buffer.from(MACHINE, "base64url").length, 16);
  assert.equal(M.normalize("To be filled by O.E.M."), null);
  assert.equal(M.normalize("00000000"), null);
  assert.equal(M.normalize(" abc-1 "), "ABC-1");
  assert.throws(() => M.fingerprint({ identity: { machine: null, serial: "" } }), /định danh/);
  // vector cố định: bản tham chiếu tính SHA-256("hak-device-v1\n"+machine+"\n"+serial) rồi lấy 16 byte đầu
  assert.equal(MACHINE, crypto.createHash("sha256").update("hak-device-v1\nMACHINE-A\nSERIAL-A").digest().subarray(0, 16).toString("base64url"));
});

test("đường thành công: phản hồi + file hợp lệ, cấu hình {} sau giải mã", () => {
  const issuer = newIssuer(), session = P.newSession(MACHINE), out = issue(issuer, session.wire);
  P.verifyResponse(out.response, issuer.x, session);
  P.verifyResponse(out.response.replace(/(.{20})/g, "$1\n "), issuer.x, session); // người dùng dán xuống dòng
  const opened = P.openSetup(out.file, issuer.x, session, MACHINE);
  assert.deepEqual(opened.config, {});
  assert.ok(opened.expiresAt > opened.issuedAt);
  // cấu hình riêng (trường tùy app) vẫn đi qua mã hóa nguyên vẹn
  const custom = issue(issuer, session.wire, { config: { ghiChu: "x" } });
  assert.deepEqual(P.openSetup(custom.file, issuer.x, session, MACHINE).config, { ghiChu: "x" });
});

test("từ chối: khóa người cấp khác / chữ ký sai / file hoặc phản hồi bị sửa", () => {
  const issuer = newIssuer(), session = P.newSession(MACHINE), out = issue(issuer, session.wire);
  const stranger = newIssuer();
  throwsCode(() => P.verifyResponse(out.response, stranger.x, session), "signature");
  throwsCode(() => P.verifyResponse(flip(out.response), issuer.x, session), "signature");
  assert.throws(() => P.verifyResponse("HAK4." + out.response.slice(6), issuer.x, session), /HAKA4/);
  throwsCode(() => P.openSetup(out.file, stranger.x, session, MACHINE), "signature");
  throwsCode(() => P.openSetup(tamperBody(out.file), issuer.x, session, MACHINE), "signature");
  const env = JSON.parse(out.file); env.signature = flip(env.signature);
  throwsCode(() => P.openSetup(JSON.stringify(env), issuer.x, session, MACHINE), "signature");
  assert.throws(() => P.openSetup(out.file.replace("haksetup-ed25519-v4", "haksetup-ed25519-v3"), issuer.x, session, MACHINE), /\.haksetup/);
  assert.throws(() => P.openSetup(Buffer.from("{}"), issuer.x, session, MACHINE), /\.haksetup/);
  assert.throws(() => P.openSetup(Buffer.alloc(40000, 65), issuer.x, session, MACHINE), /\.haksetup/);
  assert.throws(() => P.openSetup(Buffer.from([0xff, 0xfe, 0xfd]), issuer.x, session, MACHINE), LicenseErr);
});
function LicenseErr(e) { return e instanceof P.LicenseError; }

test("từ chối: yêu cầu cũ / máy khác / app khác", () => {
  const issuer = newIssuer(), old = P.newSession(MACHINE), now1 = P.newSession(MACHINE);
  const forOld = issue(issuer, old.wire);
  throwsCode(() => P.openSetup(forOld.file, issuer.x, now1, MACHINE), "request");
  throwsCode(() => P.verifyResponse(forOld.response, issuer.x, now1), "signature");
  // giấy phép cấp cho máy A bị mang sang máy B
  const a = P.newSession(MACHINE), fileA = issue(issuer, a.wire);
  throwsCode(() => P.openSetup(fileA.file, issuer.x, a, OTHER), "device");
  // mã yêu cầu sinh trên máy khác (dán nhầm mã máy khác cho HAK) không dùng được trên máy này
  const foreign = P.newSession(OTHER);
  throwsCode(() => P.openSetup(issue(issuer, foreign.wire).file, issuer.x, foreign, MACHINE), "device");
  // mã app khác
  const other = P.newSession(MACHINE, "com.hakgroup.baocaongay");
  throwsCode(() => P.openSetup(issue(issuer, other.wire).file, issuer.x, other, MACHINE), "device");
  assert.ok(P.openSetup(issue(issuer, other.wire).file, issuer.x, other, MACHINE, { product: "com.hakgroup.baocaongay" }));
});

test("từ chối: hết hạn, chưa hiệu lực, thời hạn đảo; kiểm tra lại theo đồng hồ mỗi lần mở", () => {
  const issuer = newIssuer(), s = P.newSession(MACHINE), t = now();
  throwsCode(() => P.openSetup(issue(issuer, s.wire, { issuedAt: t - 200, expiresAt: t - 100 }).file, issuer.x, s, MACHINE), "expired");
  throwsCode(() => P.openSetup(issue(issuer, s.wire, { issuedAt: t + 3600, expiresAt: t + 7200 }).file, issuer.x, s, MACHINE), "expired");
  throwsCode(() => P.openSetup(issue(issuer, s.wire, { issuedAt: t - 10, expiresAt: t - 20 }).file, issuer.x, s, MACHINE), "expired");
  const ok = issue(issuer, s.wire, { issuedAt: t - 10, expiresAt: t + 100 });
  assert.ok(P.openSetup(ok.file, issuer.x, s, MACHINE, { now: t }));
  throwsCode(() => P.openSetup(ok.file, issuer.x, s, MACHINE, { now: t + 101 }), "expired");
});

test("từ chối: khóa riêng X25519 không khớp, nội dung mã hóa bị sửa hoặc sai ngữ cảnh", () => {
  const issuer = newIssuer(), s = P.newSession(MACHINE), out = issue(issuer, s.wire);
  const wrongSecret = Object.assign({}, s, { secret: P.newSession(MACHINE).secret });
  assert.throws(() => P.openSetup(out.file, issuer.x, wrongSecret, MACHINE), LicenseErr);
  // ký lại đúng chữ ký người cấp nhưng ciphertext bị đổi → GCM phải từ chối
  const bad = issue(issuer, s.wire, { contextWire: s.wire + "x" });
  assert.throws(() => P.openSetup(bad.file, issuer.x, s, MACHINE), /giải mã/);
});
