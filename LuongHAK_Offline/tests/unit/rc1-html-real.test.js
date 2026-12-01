"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("vm");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { TextEncoder, TextDecoder } = require("util");
const protocol = require("../../main/license/protocol");
const { createService } = require("../../main/license/service");

function loadRc1HtmlRuntime() {
  const htmlPath = path.resolve(__dirname, "../fixtures/hak-capphep/HAK_LICENSE_CENTER_V2.0_RC1.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, "RC1 HTML must contain <script>");

  const elements = new Map();
  const makeEl = (id) => ({
    id, value: "", textContent: "", hidden: false, disabled: false, open: false, innerHTML: "",
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {}, removeEventListener() {}, appendChild() {}, replaceChildren() {}, querySelector() { return null; }, querySelectorAll() { return []; },
    reset() {}, click() {}, focus() {}, setAttribute() {}
  });
  const storageMap = new Map();
  const sandbox = {
    console, Math, Date, JSON, Object, Array, String, Number, Boolean, Error, Uint8Array, TextEncoder, TextDecoder, Promise, Set, Map,
    atob: globalThis.atob, btoa: globalThis.btoa,
    crypto: globalThis.crypto,
    Option: class MockOption { constructor(text, value) { this.text = text; this.value = value; } },
    URL: { createObjectURL: () => "blob:mock", revokeObjectURL() {} },
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    navigator: { locks: { request: async (_n, fn) => fn() }, clipboard: { writeText: async () => {} } },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    },
    document: {
      getElementById: (id) => { if (!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); },
      createElement: () => makeEl("dyn"),
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(m[1], ctx, { filename: "HAK_LICENSE_CENTER_V2.0_RC1.html" });
  return ctx;
}

test("RC1 HTML real script: activation, renewal, MST normalization & negative rejection against Luong service/protocol", async () => {
  const rc1 = loadRc1HtmlRuntime();

  // Ephemeral mock Ed25519 issuer keypair via WebCrypto (NO production private key)
  const kp = await globalThis.crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  const pubJwk = await globalThis.crypto.subtle.exportKey("jwk", kp.publicKey);
  const issuerX = pubJwk.x;

  let machineId = protocol.encode(crypto.randomBytes(16));
  let nowSec = Math.floor(Date.now() / 1000);
  let pending = null;
  let license = null;
  let lastSeen = 0;

  const memStore = {
    readPending: () => pending,
    savePending: (session, createdAt) => { pending = { session, createdAt }; },
    clearPending: () => { pending = null; },
    readLicense: () => license,
    saveLicense: (session, fileBuf) => { license = { session, authorization: Buffer.from(fileBuf).toString("base64") }; },
    installMarkerTime: () => 0,
    clearInstallMarker: () => {},
    readLastSeen: () => lastSeen,
    writeLastSeen: (t) => { lastSeen = t; }
  };

  const svc = createService({
    publicKey: issuerX,
    store: memStore,
    machine: () => machineId,
    now: () => nowSec
  });

  // 1. Activation: Luong generates HAK4 -> RC1 parses & issues HAKA4 + .haksetup -> Luong activates
  const req1 = svc.request({ fresh: true });
  const parsedReq1 = rc1.parseRequest(req1.wire);
  assert.equal(parsedReq1.product, "com.hakgroup.luongoffline");
  assert.equal(rc1.normalizeMst(" 0312.345.678 "), "0312345678");
  assert.equal(rc1.normalizeMst("0401447476001"), "0401447476-001");

  const companyPayload = { ten: "Công ty RC1 Real", mst: "0312-345.678", diaChi: "123 Lê Lợi" };
  const setupObj1 = await rc1.createSetup(req1.wire, parsedReq1, companyPayload, nowSec - 60, nowSec + 86400 * 30, kp.privateKey);
  const unlockSig1 = await globalThis.crypto.subtle.sign("Ed25519", kp.privateKey, new TextEncoder().encode("hak-unlock-v4\n" + req1.wire));
  const resp1 = "HAKA4." + rc1.toBase64Url(new Uint8Array(unlockSig1));

  const act1 = svc.activate(resp1, Buffer.from(JSON.stringify(setupObj1), "utf8"));
  assert.equal(act1.ok, true);
  assert.equal(svc.status().ok, true);
  assert.equal(svc.status().config.mst, "0312-345.678");

  // 2. Renewal: new HAK4 session, extended expiresAt
  const req2 = svc.request({ fresh: true });
  const parsedReq2 = rc1.parseRequest(req2.wire);
  const setupObj2 = await rc1.createSetup(req2.wire, parsedReq2, companyPayload, nowSec - 200000, nowSec + 86400 * 365, kp.privateKey);
  const unlockSig2 = await globalThis.crypto.subtle.sign("Ed25519", kp.privateKey, new TextEncoder().encode("hak-unlock-v4\n" + req2.wire));
  const resp2 = "HAKA4." + rc1.toBase64Url(new Uint8Array(unlockSig2));
  assert.equal(svc.activate(resp2, Buffer.from(JSON.stringify(setupObj2), "utf8")).ok, true);
  assert.equal(svc.status().ok, true);

  // 3. Negative checks: wrong machine, tampered signature, expired, clock rollback
  const savedMachine = machineId;
  machineId = protocol.encode(crypto.randomBytes(16));
  assert.equal(svc.status().reason, "device");
  machineId = savedMachine;
  assert.equal(svc.status().ok, true);

  // Clock rollback > 24h
  nowSec -= 90000;
  assert.equal(svc.status().reason, "clock");
  nowSec += 90000;

  // Expired
  const req3 = svc.request({ fresh: true });
  const parsedReq3 = rc1.parseRequest(req3.wire);
  const expiredSetup = await rc1.createSetup(req3.wire, parsedReq3, companyPayload, nowSec - 7200, nowSec - 60, kp.privateKey);
  const unlockSig3 = await globalThis.crypto.subtle.sign("Ed25519", kp.privateKey, new TextEncoder().encode("hak-unlock-v4\n" + req3.wire));
  const resp3 = "HAKA4." + rc1.toBase64Url(new Uint8Array(unlockSig3));
  assert.throws(() => svc.activate(resp3, Buffer.from(JSON.stringify(expiredSetup), "utf8")), { code: "expired" });
  const sigPart = resp3.slice("HAKA4.".length);
  const badResp = "HAKA4." + (sigPart[0] === "A" ? "B" : "A") + sigPart.slice(1);
  assert.throws(() => protocol.verifyResponse(badResp, issuerX, pending.session), { code: "signature" });
});
