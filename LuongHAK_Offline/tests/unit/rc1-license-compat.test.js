"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const protocol = require("../../main/license/protocol");
const { normalizeMst } = require("../../main/company-registry");

function mockRc1Issue(issuerPair, requestWire, payloadObj, opts = {}) {
  const req = protocol.readRequest(requestWire);
  const now = opts.now || Math.floor(Date.now() / 1000);
  const issuedAt = opts.issuedAt ?? now - 60;
  const expiresAt = opts.expiresAt ?? now + 3600 * 24 * 365;

  // 1. HAKA4 unlock response
  const unlockSig = crypto.sign(null, Buffer.from(protocol.UNLOCK_DOMAIN + requestWire, "utf8"), issuerPair.privateKey);
  const responseCode = protocol.RESPONSE_PREFIX + protocol.encode(unlockSig);

  // 2. .haksetup encrypted envelope (X25519 + HKDF-SHA256 + AES-256-GCM + Ed25519)
  const eph = crypto.generateKeyPairSync("x25519");
  const ephPubX = eph.publicKey.export({ format: "jwk" }).x;
  const reqPub = crypto.createPublicKey({ key: { kty: "OKP", crv: "X25519", x: req.key }, format: "jwk" });
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: reqPub });
  const context = Buffer.from(requestWire, "utf8");
  const aesKey = Buffer.from(crypto.hkdfSync("sha256", shared, context, Buffer.from(protocol.HKDF_INFO, "utf8"), 32));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey, iv, { authTagLength: 16 });
  cipher.setAAD(context);
  const plain = Buffer.from(JSON.stringify(payloadObj), "utf8");
  const sealed = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);

  const setupBodyObj = {
    request: requestWire,
    issuedAt,
    expiresAt,
    ephemeral: ephPubX,
    iv: protocol.encode(iv),
    ciphertext: protocol.encode(sealed)
  };
  const bodyB64 = protocol.encode(Buffer.from(JSON.stringify(setupBodyObj), "utf8"));
  const setupSig = crypto.sign(null, Buffer.from(protocol.SETUP_DOMAIN + bodyB64, "utf8"), issuerPair.privateKey);
  const setupFile = Buffer.from(JSON.stringify({
    format: protocol.FILE_FORMAT,
    body: bodyB64,
    signature: protocol.encode(setupSig)
  }), "utf8");

  return { responseCode, setupFile };
}

test("RC1 compatibility: mock License Center V2.0 RC1 HAK4/HAKA4/.haksetup roundtrip verifies in Luong protocol.js", () => {
  const issuer = crypto.generateKeyPairSync("ed25519");
  const issuerX = issuer.publicKey.export({ format: "jwk" }).x;
  const machine = protocol.encode(crypto.randomBytes(16));
  const session = protocol.newSession(machine, "com.hakgroup.luongoffline");

  const config = {
    company: { ten: "Công ty Mẫu RC1", mst: "0312-345.678", normalizedMst: normalizeMst("0312-345.678") },
    license: { plan: "enterprise", maxSeats: 5 }
  };
  const { responseCode, setupFile } = mockRc1Issue(issuer, session.wire, config);

  protocol.verifyResponse(responseCode, issuerX, session);
  const opened = protocol.openSetup(setupFile, issuerX, session, machine, { product: "com.hakgroup.luongoffline" });
  assert.equal(opened.config.company.normalizedMst, "0312345678");
  assert.equal(opened.config.license.plan, "enterprise");
});

test("RC1 compatibility: rejects tampered signature, wrong machine/product, and expired license", () => {
  const issuer = crypto.generateKeyPairSync("ed25519");
  const issuerX = issuer.publicKey.export({ format: "jwk" }).x;
  const machine = protocol.encode(crypto.randomBytes(16));
  const otherMachine = protocol.encode(crypto.randomBytes(16));
  const session = protocol.newSession(machine, "com.hakgroup.luongoffline");

  const { responseCode, setupFile } = mockRc1Issue(issuer, session.wire, { company: { mst: "0100000001" } });

  // Tamper HAKA4 (flip first char of canonical base64url signature)
  const sigPart = responseCode.slice("HAKA4.".length);
  const badResp = "HAKA4." + (sigPart[0] === "A" ? "B" : "A") + sigPart.slice(1);
  assert.throws(() => protocol.verifyResponse(badResp, issuerX, session), { code: "signature" });

  // Wrong machine
  assert.throws(() => protocol.openSetup(setupFile, issuerX, session, otherMachine), { code: "device" });

  // Wrong product
  assert.throws(() => protocol.openSetup(setupFile, issuerX, session, machine, { product: "com.other.app" }), { code: "device" });

  // Expired
  const now = Math.floor(Date.now() / 1000);
  const expiredPkg = mockRc1Issue(issuer, session.wire, { ok: true }, { issuedAt: now - 7200, expiresAt: now - 60, now });
  assert.throws(() => protocol.openSetup(expiredPkg.setupFile, issuerX, session, machine, { now }), { code: "expired" });
});
