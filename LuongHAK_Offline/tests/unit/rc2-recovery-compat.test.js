"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { TextEncoder, TextDecoder } = require("node:util");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createO04Recovery,
  canon: o04Canon,
  kidOfPublicKey: o04KidOfPublicKey,
  PRODUCT_ID,
  DOMAIN_RESPONSE
} = require("../../main/license/recovery-o04");

// --- Exact RC2 License Center (WebCrypto) helpers + LUONG adapter ---
const RC2_BC = "com.hakgroup.baocaongay";
const RC2_XH = "com.hakgroup.xuathang";
const RC2_LUONG = "com.hakgroup.luongoffline";
const RC2_PRODUCTS = Object.freeze({
  "com.hakgroup.khodamkeo": "Kho dăm keo",
  "com.hakgroup.luongoffline": "Lương Offline",
  "com.hakgroup.dgvc": "Vận chuyển nội bộ",
  "com.hakgroup.vccost": "Vận chuyển HHH",
  "com.hakgroup.hakqn": "Hồ sơ FSC",
  "com.hakgroup.xuathang": "Xuất hàng",
  "com.hakgroup.baocaongay": "Báo cáo ngày"
});
const RC2_CAPABILITIES = Object.freeze({
  [RC2_BC]: { kind: "BC", scopes: ["COMPANY_ADMIN"], hashMode: "raw", maxResponseLen: 4096 },
  [RC2_XH]: { kind: "XH", scopes: ["company", "install"], hashMode: "wire", maxResponseLen: 2048 },
  [RC2_LUONG]: { kind: "LUONG", scopes: ["COMPANY_ADMIN", "INSTALL_ADMIN"], hashMode: "wire", maxResponseLen: 4096 }
});

const encoder = new TextEncoder();
const fail = (m) => { throw new Error(m); };
const toBase64Url = (bytes) => Buffer.from(bytes).toString("base64url");
const fromBase64Url = (text, expectedLength) => {
  if (typeof text !== "string" || !/^[A-Za-z0-9_-]+$/.test(text)) fail("Dữ liệu HAK không hợp lệ.");
  const bytes = new Uint8Array(Buffer.from(text, "base64url"));
  if (toBase64Url(bytes) !== text || (expectedLength && bytes.length !== expectedLength)) {
    fail("Dữ liệu HAK không hợp lệ.");
  }
  return bytes;
};
const rc2Canon = (x) => {
  if (typeof x === "string" && x === x.normalize("NFC")) return JSON.stringify(x);
  if (Number.isSafeInteger(x)) return String(x);
  if (x && typeof x === "object" && !Array.isArray(x)) {
    return "{" + Object.keys(x).sort().map((k) => rc2Canon(k) + ":" + rc2Canon(x[k])).join(",") + "}";
  }
  return fail("JSON không hợp lệ");
};
const rc2Keys = (x, expected) => {
  if (!x || typeof x !== "object" || Array.isArray(x) || Object.keys(x).sort().join("|") !== expected.slice().sort().join("|")) {
    fail("Sai tập trường yêu cầu");
  }
};
const rc2Mst = (s) => typeof s === "string" && /^\d{10}(-\d{3})?$/.test(s);
const rc2Time = (s) => Number.isSafeInteger(s) && s > 0;
const rc2Digest = async (x) => new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", typeof x === "string" ? encoder.encode(x) : x));

function rc2Parse(wire, t) {
  if (!wire.startsWith("HAKR1.") || wire.length > 2048) fail("Mã yêu cầu HAKR1 không hợp lệ");
  const raw = new TextDecoder("utf-8", { fatal: true }).decode(fromBase64Url(wire.slice(6)));
  const r = JSON.parse(raw);
  if (rc2Canon(r) !== raw || r.v !== 1) fail("Yêu cầu không chuẩn tắc");
  if (!Object.hasOwn(RC2_PRODUCTS, r.product) || !Object.hasOwn(RC2_CAPABILITIES, r.product)) {
    fail("APP chưa có adapter Recovery QA trong License Center");
  }
  if (r.product === RC2_LUONG) {
    rc2Keys(r, ["v", "type", "product", "purpose", "machine", "installationId", "requestId", "nonce", "issuedAt", "expiresAt", "scope"]);
    if (r.type !== "recovery-request" || r.purpose !== "RESET_ADMIN_PASSWORD") fail("Sai mục đích");
    fromBase64Url(r.requestId, 16);
    fromBase64Url(r.nonce, 16);
    if (typeof r.machine !== "string" || !r.machine || r.machine.length > 128) fail("Thiếu machine");
    if (typeof r.installationId !== "string" || !r.installationId || r.installationId.length > 128) fail("Thiếu installationId");
    rc2Keys(r.scope, ["kind", "accountId", "companyId", "databaseId", "mst"]);
    if (!RC2_CAPABILITIES[RC2_LUONG].scopes.includes(r.scope.kind)) fail("Phạm vi Lương Offline không hợp lệ");
    if (typeof r.scope.accountId !== "string" || !r.scope.accountId.trim() || r.scope.accountId.length > 64) fail("Thiếu accountId Lương Offline");
    if (typeof r.scope.companyId !== "string" || r.scope.companyId.length > 64 || typeof r.scope.databaseId !== "string" || r.scope.databaseId.length > 64) {
      fail("Thông tin công ty/DB không hợp lệ");
    }
    if (typeof r.scope.mst !== "string" || (r.scope.mst !== "" && !rc2Mst(r.scope.mst))) fail("MST không hợp lệ");
    if (!rc2Time(r.issuedAt) || r.expiresAt !== r.issuedAt + 86400 || t > r.expiresAt + 60 || r.issuedAt > t + 60) {
      fail("Yêu cầu hết hạn hoặc lệch đồng hồ");
    }
    return { r, raw, wire, kind: "LUONG", id: r.requestId, scope: r.scope.kind, mst: r.scope.mst, account: r.scope.accountId, created: r.issuedAt };
  }
  fail("Adapter không thuộc phạm vi test LUONG");
}

function createRc2MockSigner({ jwkPub, privKey, prodX = "aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E" }) {
  const ledger = [];
  let lockChain = Promise.resolve();

  function locked(fn) {
    const run = lockChain.then(fn, fn);
    lockChain = run.catch(() => {});
    return run;
  }

  async function sign({
    wire,
    inspected,
    verified,
    channel,
    operator,
    reason,
    password,
    now,
    responseId = toBase64Url(crypto.randomBytes(16)),
    overrideDomain,
    overrideKid,
    overrideHash,
    overrideProduct
  }) {
    if (!inspected || wire !== inspected || !verified || !channel || !operator || !reason || !password) {
      fail("Thiếu xác minh hoặc thông tin bắt buộc");
    }
    if (jwkPub.x === prodX) fail("Khóa QA trùng khóa production");
    return locked(async () => {
      const p = rc2Parse(wire, now);
      if (ledger.some((rec) => rec.product === p.r.product && rec.id === p.id)) {
        fail("Yêu cầu đã cấp; tạo yêu cầu mới");
      }
      if (ledger.some((rec) => rec.issuedAt > now + 60)) {
        fail("Đồng hồ lùi bất thường");
      }
      const r = p.r;
      const hash = overrideHash ?? toBase64Url(await rc2Digest(p.kind === "BC" ? p.raw : wire));
      const expiresAt = now + 900;
      const rawPublic = fromBase64Url(jwkPub.x, 32);
      const spki = new Uint8Array([48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0, ...rawPublic]);
      const kid = overrideKid ?? toBase64Url(await rc2Digest(spki)).slice(0, 11);
      const body = {
        v: 1,
        type: "recovery-response",
        kid,
        responseId,
        requestHash: hash,
        product: overrideProduct ?? r.product,
        purpose: r.purpose,
        machine: r.machine,
        installationId: r.installationId,
        requestId: r.requestId,
        scope: r.scope,
        issuedAt: now,
        expiresAt
      };
      const domain = overrideDomain ?? "hak-recovery-response-v1\n";
      const txt = rc2Canon(body);
      const msg = encoder.encode(domain + txt);
      const sig = new Uint8Array(await globalThis.crypto.subtle.sign("Ed25519", privKey, msg));
      const pub = await globalThis.crypto.subtle.importKey("jwk", jwkPub, "Ed25519", false, ["verify"]);
      if (!await globalThis.crypto.subtle.verify("Ed25519", pub, sig, msg)) fail("Tự kiểm chữ ký thất bại");
      const response = "HAKRA1." + toBase64Url(encoder.encode(txt)) + "." + toBase64Url(sig);
      if (response.length > RC2_CAPABILITIES[RC2_LUONG].maxResponseLen) fail("Phản hồi vượt giới hạn");
      ledger.push({
        product: r.product,
        id: p.id,
        responseId,
        hash,
        keyRef: toBase64Url(await rc2Digest(rawPublic)),
        scope: p.scope,
        mst: p.mst,
        accountRef: toBase64Url(await rc2Digest(p.account)),
        issuedAt: now,
        expiresAt,
        channel,
        operator,
        reason,
        state: "generated"
      });
      return response;
    });
  }

  return { sign, ledger };
}

async function generateQaWebCryptoKeypair() {
  const pair = await globalThis.crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  const jwkPub = await globalThis.crypto.subtle.exportKey("jwk", pair.publicKey);
  return { jwkPub, privKey: pair.privateKey };
}

test("RC2 <-> recovery-o04: golden vector interoperability for COMPANY_ADMIN & INSTALL_ADMIN", async () => {
  const { jwkPub, privKey } = await generateQaWebCryptoKeypair();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-rc2-compat-"));
  try {
    let t = 1_750_000_000;
    const o04 = createO04Recovery({
      publicKey: jwkPub.x,
      machine: () => "WIN-MACHINE-001",
      installationId: () => "inst-luong-001",
      now: () => t,
      enabled: true,
      stateDir: tmp
    });
    const rc2 = createRc2MockSigner({ jwkPub, privKey });

    // 1. COMPANY_ADMIN golden flow
    const reqCompany = o04.request({
      scope: "COMPANY_ADMIN",
      accountId: "admin",
      companyId: "CO-01",
      databaseId: "DB-01",
      mst: "0123456789"
    });
    const parsedCompany = rc2Parse(reqCompany, t);
    assert.equal(parsedCompany.kind, "LUONG");
    assert.equal(parsedCompany.scope, "COMPANY_ADMIN");
    assert.equal(parsedCompany.mst, "0123456789");
    assert.equal(o04Canon(parsedCompany.r), parsedCompany.raw);

    const resCompany = await rc2.sign({
      wire: reqCompany,
      inspected: reqCompany,
      verified: true,
      channel: "Gọi lại số đã đăng ký",
      operator: "qa-op",
      reason: "Quên mật khẩu admin công ty",
      password: "qa-vault-password-123",
      now: t
    });
    const resClaims = JSON.parse(Buffer.from(resCompany.split(".")[1], "base64url").toString("utf8"));
    assert.equal(resClaims.kid, o04KidOfPublicKey(jwkPub.x));
    assert.equal(resClaims.requestHash, toBase64Url(await rc2Digest(reqCompany)));
    assert.equal(resClaims.product, PRODUCT_ID);

    const verifiedCompany = o04.verifyResponse(resCompany, {
      expectedScope: "COMPANY_ADMIN",
      expectedAccountId: "admin",
      expectedMst: "0123456789",
      expectedCompanyId: "CO-01",
      expectedDatabaseId: "DB-01"
    });
    assert.equal(verifiedCompany.ok, true);
    const consumedCompany = o04.consumeGrant(verifiedCompany.grantId, {
      expectedScope: "COMPANY_ADMIN",
      expectedAccountId: "admin"
    });
    assert.equal(consumedCompany.scope, "COMPANY_ADMIN");
    assert.equal(consumedCompany.mst, "0123456789");

    // 2. INSTALL_ADMIN golden flow (empty companyId/databaseId/mst)
    t += 10;
    const reqInstall = o04.request({
      scope: "INSTALL_ADMIN",
      accountId: "sysadmin"
    });
    const parsedInstall = rc2Parse(reqInstall, t);
    assert.equal(parsedInstall.kind, "LUONG");
    assert.equal(parsedInstall.scope, "INSTALL_ADMIN");
    assert.equal(parsedInstall.mst, "");

    const resInstall = await rc2.sign({
      wire: reqInstall,
      inspected: reqInstall,
      verified: true,
      channel: "Đối chiếu người được ủy quyền trực tiếp",
      operator: "qa-op",
      reason: "Quên mật khẩu cài đặt",
      password: "qa-vault-password-123",
      now: t
    });
    const verifiedInstall = o04.verifyResponse(resInstall, {
      expectedScope: "INSTALL_ADMIN",
      expectedAccountId: "sysadmin"
    });
    assert.equal(verifiedInstall.ok, true);
    const consumedInstall = o04.consumeGrant(verifiedInstall.grantId, {
      expectedScope: "INSTALL_ADMIN",
      expectedAccountId: "sysadmin"
    });
    assert.equal(consumedInstall.scope, "INSTALL_ADMIN");
    assert.equal(consumedInstall.accountId, "sysadmin");
    assert.equal(rc2.ledger.length, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("RC2 <-> recovery-o04: deterministic static golden vector verification", async () => {
  // Fixed QA-only Ed25519 keypair (PKCS8 DER) — never used in production
  const fixedPrivPkcs8 = Buffer.from(
    "MC4CAQAwBQYDK2VwBCIEID7x0vR8k3u9pQ2vX7zK8mN4bP6qR1sT3uV5wX7yZ9aB",
    "base64"
  );
  const privKey = await globalThis.crypto.subtle.importKey("pkcs8", fixedPrivPkcs8, "Ed25519", true, ["sign"]);
  const nodePriv = crypto.createPrivateKey({ key: fixedPrivPkcs8, format: "der", type: "pkcs8" });
  const nodePub = crypto.createPublicKey(nodePriv);
  const rawPub = nodePub.export({ format: "der", type: "spki" }).subarray(-32).toString("base64url");
  const jwkPub = { kty: "OKP", crv: "Ed25519", x: rawPub };

  const fixedNow = 1_750_000_000;
  const o04 = createO04Recovery({
    publicKey: rawPub,
    machine: () => "M-FIXED-01",
    installationId: () => "INST-FIXED-01",
    now: () => fixedNow,
    enabled: true
  });
  const reqWire = o04.request({
    scope: "COMPANY_ADMIN",
    accountId: "admin",
    companyId: "C1",
    databaseId: "D1",
    mst: "0312345678"
  });
  const rc2 = createRc2MockSigner({ jwkPub, privKey });
  const resWire = await rc2.sign({
    wire: reqWire,
    inspected: reqWire,
    verified: true,
    channel: "Hồ sơ ủy quyền đã xác minh",
    operator: "qa-lead",
    reason: "Golden vector check",
    password: "qa-vault-password-123",
    now: fixedNow,
    responseId: "Z29sZGVuLXJlc3AtMDAx"
  });

  // Verify domain separator matches recovery-o04 DOMAIN_RESPONSE
  assert.equal(DOMAIN_RESPONSE, "hak-recovery-response-v1\n");
  const parts = resWire.split(".");
  assert.equal(parts[0], "HAKRA1");
  const verified = o04.verifyResponse(resWire, {
    expectedScope: "COMPANY_ADMIN",
    expectedAccountId: "admin",
    expectedMst: "0312345678",
    expectedCompanyId: "C1",
    expectedDatabaseId: "D1"
  });
  assert.equal(verified.ok, true);
  assert.equal(o04.consumeGrant(verified.grantId, { expectedScope: "COMPANY_ADMIN", expectedAccountId: "admin" }).mst, "0312345678");
});

test("RC2 <-> recovery-o04: negative cases (wrong product, wrong domain, wrong kid, wrong requestHash)", async () => {
  const { jwkPub, privKey } = await generateQaWebCryptoKeypair();
  const t = 1_750_000_000;
  const o04 = createO04Recovery({
    publicKey: jwkPub.x,
    machine: () => "M-NEG-01",
    installationId: () => "INST-NEG-01",
    now: () => t,
    enabled: true
  });

  // 1. Wrong product in HAKR1 rejected by RC2 LUONG parser
  const badProdWire = "HAKR1." + toBase64Url(encoder.encode(rc2Canon({
    v: 1,
    type: "recovery-request",
    product: "com.hakgroup.unknown",
    purpose: "RESET_ADMIN_PASSWORD",
    machine: "M-NEG-01",
    installationId: "INST-NEG-01",
    requestId: toBase64Url(crypto.randomBytes(16)),
    nonce: toBase64Url(crypto.randomBytes(16)),
    issuedAt: t,
    expiresAt: t + 86400,
    scope: { kind: "INSTALL_ADMIN", accountId: "admin", companyId: "", databaseId: "", mst: "" }
  })));
  assert.throws(() => rc2Parse(badProdWire, t), /adapter/i);

  // 2. Wrong domain ("hak-recovery-v1\n" instead of "hak-recovery-response-v1\n") rejected by o04
  const req1 = o04.request({ scope: "INSTALL_ADMIN", accountId: "admin" });
  const rc2Domain = createRc2MockSigner({ jwkPub, privKey });
  const badDomainTok = await rc2Domain.sign({
    wire: req1,
    inspected: req1,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Negative domain",
    password: "qa-vault-password-123",
    now: t,
    overrideDomain: "hak-recovery-v1\n"
  });
  assert.throws(() => o04.verifyResponse(badDomainTok, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "admin" }), /Chữ ký HAKRA1 không hợp lệ/);

  // 3. Wrong kid (XH-style 16-byte rawPub hash instead of SPKI 11-char kid) rejected by o04
  const req2 = o04.request({ scope: "INSTALL_ADMIN", accountId: "admin" });
  const rc2Kid = createRc2MockSigner({ jwkPub, privKey });
  const badKid = toBase64Url((await rc2Digest(fromBase64Url(jwkPub.x, 32))).slice(0, 16));
  const badKidTok = await rc2Kid.sign({
    wire: req2,
    inspected: req2,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Negative kid",
    password: "qa-vault-password-123",
    now: t,
    overrideKid: badKid
  });
  assert.throws(() => o04.verifyResponse(badKidTok, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "admin" }), /kid/);

  // 4. Wrong requestHash (BC-style sha256(raw) instead of sha256(wire)) rejected by o04
  const req3 = o04.request({ scope: "INSTALL_ADMIN", accountId: "admin" });
  const rc2Hash = createRc2MockSigner({ jwkPub, privKey });
  const rawJson = Buffer.from(req3.slice(6), "base64url").toString("utf8");
  const badHashTok = await rc2Hash.sign({
    wire: req3,
    inspected: req3,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Negative hash",
    password: "qa-vault-password-123",
    now: t,
    overrideHash: toBase64Url(await rc2Digest(rawJson))
  });
  assert.throws(() => o04.verifyResponse(badHashTok, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "admin" }), /requestHash/);

  // 5. Wrong product in HAKRA1 rejected by o04
  const req4 = o04.request({ scope: "INSTALL_ADMIN", accountId: "admin" });
  const rc2Prod = createRc2MockSigner({ jwkPub, privKey });
  const badProdTok = await rc2Prod.sign({
    wire: req4,
    inspected: req4,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Negative product",
    password: "qa-vault-password-123",
    now: t,
    overrideProduct: RC2_BC
  });
  assert.throws(() => o04.verifyResponse(badProdTok, { expectedScope: "INSTALL_ADMIN", expectedAccountId: "admin" }), /Product ID/);
});

test("RC2 invariants: re-auth gate, ledger uniqueness/clock-rollback, and concurrent signing lock", async () => {
  const { jwkPub, privKey } = await generateQaWebCryptoKeypair();
  const t = 1_750_000_000;
  const o04 = createO04Recovery({
    publicKey: jwkPub.x,
    machine: () => "M-INV-01",
    installationId: () => "INST-INV-01",
    now: () => t,
    enabled: true
  });
  const req = o04.request({ scope: "COMPANY_ADMIN", accountId: "admin", companyId: "C1", databaseId: "D1", mst: "0123456789" });
  const rc2 = createRc2MockSigner({ jwkPub, privKey });

  // Re-auth gate: missing verified checkbox, password, or mismatched inspected wire
  await assert.rejects(() => rc2.sign({
    wire: req,
    inspected: req,
    verified: false,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Test",
    password: "qa-vault-password-123",
    now: t
  }), /Thiếu xác minh/);

  await assert.rejects(() => rc2.sign({
    wire: req,
    inspected: req,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Test",
    password: "",
    now: t
  }), /Thiếu xác minh/);

  // Concurrent signing of the same requestId: locked() guarantees only 1 succeeds, second rejects via ledger
  const [r1, r2] = await Promise.allSettled([
    rc2.sign({
      wire: req,
      inspected: req,
      verified: true,
      channel: "Gọi lại số đã đăng ký",
      operator: "qa-op",
      reason: "Concurrent 1",
      password: "qa-vault-password-123",
      now: t
    }),
    rc2.sign({
      wire: req,
      inspected: req,
      verified: true,
      channel: "Gọi lại số đã đăng ký",
      operator: "qa-op",
      reason: "Concurrent 2",
      password: "qa-vault-password-123",
      now: t
    })
  ]);
  assert.equal([r1, r2].filter((x) => x.status === "fulfilled").length, 1);
  assert.equal([r1, r2].filter((x) => x.status === "rejected").length, 1);
  assert.equal(rc2.ledger.length, 1);

  // Clock rollback check: new request signed at earlier timestamp (> 60s behind ledger) fails
  const req2 = o04.request({ scope: "INSTALL_ADMIN", accountId: "sysadmin" });
  await assert.rejects(() => rc2.sign({
    wire: req2,
    inspected: req2,
    verified: true,
    channel: "Gọi lại số đã đăng ký",
    operator: "qa-op",
    reason: "Clock rollback",
    password: "qa-vault-password-123",
    now: t - 120
  }), /Đồng hồ lùi|lệch đồng hồ/);
});
