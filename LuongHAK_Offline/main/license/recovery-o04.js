"use strict";
// O04 Recovery Protocol V1.0 (dev/QA only unless explicitly authorized via policy.json):
// - Wire: HAKR1.<b64u(canon(req))> / HAKRA1.<b64u(canon(res))>.<b64u(sig)>
// - Signature domain: "hak-recovery-response-v1\n" + canonical JSON
// - TTLs: Pending 24h, Response 15m, Grant max 5m (no skew extension), Clock skew 60s
// - Independent installationId, company-scoped pending key, monotonic clock, stale lock recovery,
//   full journal (PREPARED->VERIFIED->STAGED->COMMITTING->COMMITTED->CLEANED), fail-closed audit.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { TextDecoder } = require("node:util");

const PRODUCT_ID = "com.hakgroup.luongoffline";
const PURPOSE = "RESET_ADMIN_PASSWORD";
const DOMAIN_RESPONSE = "hak-recovery-response-v1\n";
const SCOPES = new Set(["COMPANY_ADMIN", "INSTALL_ADMIN"]);
const REQUEST_TTL_S = 24 * 3600;
const RESPONSE_MAX_AGE_S = 15 * 60;
const GRANT_TTL_S = 5 * 60;
const CLOCK_SKEW_S = 60;
const MAX_WIRE_LEN = 4096;
const LOCK_STALE_MS = 30000;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

function b64uEnc(buf) {
  return Buffer.from(buf).toString("base64url");
}
function b64uDec(str) {
  const s = String(str || "");
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw new Error("Base64url không hợp lệ.");
  const b = Buffer.from(s, "base64url");
  if (b.toString("base64url") !== s) throw new Error("Base64url không chuẩn tắc.");
  return b;
}

function canon(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canon).join(",") + "]";
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";
}

function spkiFromRawX(rawX) {
  return Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), b64uDec(rawX)]);
}

function kidOfPublicKey(rawX) {
  const spki = spkiFromRawX(rawX);
  return b64uEnc(crypto.createHash("sha256").update(spki).digest()).slice(0, 11);
}

function atomicWriteJson(filePath, data, beforeCommit) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", flush: true });
    if (beforeCommit) beforeCommit();
    fs.renameSync(tmp, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch (cleanupError) { /* giữ lỗi ghi ban đầu */ }
    throw err;
  }
}

function readJsonStrict(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
}

function assertExactKeys(obj, allowed, label) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error(`${label} không phải đối tượng hợp lệ.`);
  }
  const actual = Object.keys(obj);
  for (const k of actual) {
    if (!allowed.includes(k)) throw new Error(`${label} chứa trường lạ: ${k}`);
  }
  for (const k of allowed) {
    if (!(k in obj)) throw new Error(`${label} thiếu trường bắt buộc: ${k}`);
  }
}

function createO04Recovery({ publicKey, machine, installationId, now, enabled = false, product = PRODUCT_ID, stateDir = "", auditDir = "" } = {}) {
  const clock = now || (() => Math.floor(Date.now() / 1000));
  const dataRoot = stateDir || auditDir;
  const pendingFile = dataRoot ? path.join(dataRoot, "o04-pending.json") : "";
  const grantsFile = dataRoot ? path.join(dataRoot, "o04-grants.json") : "";
  const consumedFile = dataRoot ? path.join(dataRoot, "o04-consumed.json") : "";
  const journalFile = dataRoot ? path.join(dataRoot, "o04-journal.jsonl") : "";
  const auditFile = dataRoot ? path.join(dataRoot, "o04-recovery-audit.jsonl") : "";
  const clockFile = dataRoot ? path.join(dataRoot, "o04-clock.json") : "";
  const instIdFile = dataRoot ? path.join(dataRoot, "installation-id") : "";
  const lockFile = dataRoot ? path.join(dataRoot, "o04.lock") : "";

  let memPending = {};
  let memGrants = {};
  let memConsumed = {};
  let memClock = 0;
  let memClockSeen = false;
  let memInstId = "";

  function isPidAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (e) {
      return e && e.code === "EPERM";
    }
  }

  function getInstallationId() {
    if (typeof installationId === "function") return String(installationId());
    if (installationId) return String(installationId);
    if (!instIdFile) {
      if (!memInstId) memInstId = b64uEnc(crypto.randomBytes(16));
      return memInstId;
    }
    if (fs.existsSync(instIdFile)) {
      const v = fs.readFileSync(instIdFile, "utf8").trim();
      if (!v || !/^[A-Za-z0-9_-]{16,64}$/.test(v)) {
        throw new Error("Tệp installation-id bị hỏng (fail-closed).");
      }
      return v;
    }
    fs.mkdirSync(path.dirname(instIdFile), { recursive: true });
    const fresh = b64uEnc(crypto.randomBytes(16));
    try {
      const fd = fs.openSync(instIdFile, "wx");
      try { fs.writeSync(fd, fresh + "\n", null, "utf8"); }
      finally { fs.closeSync(fd); }
      return fresh;
    } catch (e) {
      if (e.code === "EEXIST") {
        const v = fs.readFileSync(instIdFile, "utf8").trim();
        if (!v || !/^[A-Za-z0-9_-]{16,64}$/.test(v)) {
          throw new Error("Tệp installation-id bị hỏng (fail-closed).");
        }
        return v;
      }
      throw e;
    }
  }

  function withLock(fn) {
    if (!lockFile) return fn();
    fs.mkdirSync(path.dirname(lockFile), { recursive: true });
    let fd;
    const deadline = Date.now() + 2000;
    while (true) {
      try {
        fd = fs.openSync(lockFile, "wx");
        fs.writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
        break;
      } catch (e) {
        if (e.code !== "EEXIST") {
          if (fd !== undefined) {
            try { fs.closeSync(fd); } finally { fs.unlinkSync(lockFile); }
          }
          throw new Error("Không khóa được trạng thái khôi phục O04.");
        }
        let canBreak = false;
        try {
          const rawLock = fs.readFileSync(lockFile, "utf8");
          const info = JSON.parse(rawLock);
          const ownerPid = info && info.pid;
          if (ownerPid && isPidAlive(ownerPid)) {
            canBreak = false; // Never steal lock from a live process regardless of elapsed time
          } else if (ownerPid && !isPidAlive(ownerPid)) {
            canBreak = true;
          } else {
            const st = fs.statSync(lockFile);
            canBreak = Date.now() - st.mtimeMs > LOCK_STALE_MS;
          }
        } catch (ex) {
          try {
            const st = fs.statSync(lockFile);
            canBreak = Date.now() - st.mtimeMs > LOCK_STALE_MS;
          } catch (ex2) { canBreak = false; }
        }
        if (canBreak) {
          try { fs.unlinkSync(lockFile); } catch (ex3) { /* ignore race */ }
          continue;
        }
        if (Date.now() > deadline) throw new Error("Khóa trạng thái O04 đang bị tiến trình khác giữ.");
      }
    }
    try { return fn(); }
    finally {
      try { fs.closeSync(fd); } catch (e) { /* ignore */ }
      try { fs.unlinkSync(lockFile); } catch (e) { /* ignore */ }
    }
  }

  function checkAndAdvanceClock(t) {
    if (!clockFile) {
      if (memClockSeen && t + CLOCK_SKEW_S < memClock) throw new Error("Đồng hồ O04 lùi quá 60 giây.");
      if (t > memClock) memClock = t;
      memClockSeen = true;
      return;
    }
    if (fs.existsSync(clockFile)) {
      const c = readJsonStrict(clockFile, null);
      if (!c || !Number.isFinite(c.lastSeen)) throw new Error("Tệp đồng hồ O04 bị hỏng.");
      if (t + CLOCK_SKEW_S < c.lastSeen) throw new Error("Đồng hồ hệ thống đang lùi so với mốc O04.");
      if (t > c.lastSeen) atomicWriteJson(clockFile, { v: 1, lastSeen: t });
      return;
    }
    if ((pendingFile && fs.existsSync(pendingFile)) || (grantsFile && fs.existsSync(grantsFile)) || (consumedFile && fs.existsSync(consumedFile))) {
      throw new Error("Thiếu tệp đồng hồ O04 (fail-closed).");
    }
    atomicWriteJson(clockFile, { v: 1, lastSeen: t });
  }

  function loadMap(file, mem) {
    if (!file) return mem;
    const data = readJsonStrict(file, {});
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(`Tệp trạng thái O04 bị hỏng: ${path.basename(file)}`);
    return data;
  }

  function saveMap(file, data, memSetter) {
    if (!file) { memSetter(data); return; }
    atomicWriteJson(file, data);
  }

  function appendJournal(state, detail) {
    if (!journalFile) return;
    fs.mkdirSync(path.dirname(journalFile), { recursive: true });
    fs.appendFileSync(journalFile, JSON.stringify({ at: new Date(clock() * 1000).toISOString(), state, detail: detail || {} }) + "\n", { encoding: "utf8", flush: true });
  }

  function readCredentialCommit(responseId, scopeKey) {
    if (!journalFile || !fs.existsSync(journalFile)) return null;
    const stat = fs.statSync(journalFile);
    if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw new Error("Không đọc được nhật ký khôi phục O04.");
    const raw = fs.readFileSync(journalFile, "utf8");
    if (raw && !raw.endsWith("\n")) throw new Error("Nhật ký khôi phục bị cắt dở.");
    let found = null;
    for (const line of raw.split("\n").slice(0, -1)) {
      const entry = JSON.parse(line);
      if (!entry || typeof entry.state !== "string" || !entry.detail || typeof entry.detail !== "object") {
        throw new Error("Nhật ký khôi phục bị hỏng.");
      }
      const detail = entry.detail;
      if (detail.scopeKey !== scopeKey || detail.responseId !== responseId) continue;
      if (entry.state === "COMMITTING") {
        if (!/^[a-f0-9]{64}$/.test(detail.before) || !/^[a-f0-9]{64}$/.test(detail.after)) {
          throw new Error("Dấu giao dịch khôi phục bị hỏng.");
        }
        found = { ...detail, committed: false };
      } else if (entry.state === "COMMITTED" && found?.grantId === detail.grantId) {
        found.committed = true;
      }
    }
    return found;
  }

  function appendAudit(action, detail) {
    if (!auditFile) return;
    fs.mkdirSync(path.dirname(auditFile), { recursive: true });
    fs.appendFileSync(auditFile, JSON.stringify({ at: new Date(clock() * 1000).toISOString(), action, detail: detail || {} }) + "\n", { encoding: "utf8", flush: true });
  }

  function ensureEnabled() {
    if (!enabled) {
      const err = new Error("O04 HAKR1/HAKRA1 chưa bật trên bản phát hành này.");
      err.code = "O04_DISABLED";
      throw err;
    }
  }

  function scopeKeyOf(kind, companyId, mst, accountId) {
    const tenant = kind === "INSTALL_ADMIN" ? "install" : (String(companyId || mst || "").trim() || "default");
    return `${kind}:${tenant}:${String(accountId || "").trim().toLowerCase()}`;
  }

  function verifiedClaims(token, { expectedScope, expectedAccountId = "", expectedMst = "", expectedCompanyId = "", expectedDatabaseId = "" } = {}) {
    ensureEnabled();
    const rawTok = String(token || "").trim();
    if (!rawTok || rawTok.length > MAX_WIRE_LEN) throw new Error("Phản hồi HAKRA1 vượt giới hạn kích thước.");
    const parts = rawTok.split(".");
    if (parts.length !== 3 || parts[0] !== "HAKRA1") throw new Error("Định dạng HAKRA1 không hợp lệ.");

    const bodyBuf = b64uDec(parts[1]);
    const sigBuf = b64uDec(parts[2]);
    const txt = utf8Decoder.decode(bodyBuf);
    const claims = JSON.parse(txt);
    if (canon(claims) !== txt) throw new Error("Phản hồi HAKRA1 không đúng JSON chuẩn tắc (canonical).");

    assertExactKeys(
      claims,
      ["v", "type", "kid", "responseId", "requestHash", "product", "purpose", "machine", "installationId", "requestId", "scope", "issuedAt", "expiresAt"],
      "Phản hồi HAKRA1"
    );
    assertExactKeys(claims.scope, ["kind", "accountId", "companyId", "databaseId", "mst"], "scope HAKRA1");

    if (claims.v !== 1 || claims.type !== "recovery-response" || claims.purpose !== PURPOSE) {
      throw new Error("Sai phiên bản hoặc mục đích phản hồi HAKRA1.");
    }
    if (claims.kid !== kidOfPublicKey(publicKey)) throw new Error("Sai khóa ký (kid) HAKRA1.");

    const pub = crypto.createPublicKey({ key: spkiFromRawX(publicKey), format: "der", type: "spki" });
    const signedMsg = Buffer.from(DOMAIN_RESPONSE + txt, "utf8");
    if (!crypto.verify(null, signedMsg, pub, sigBuf)) throw new Error("Chữ ký HAKRA1 không hợp lệ.");

    const t = clock();
    if (claims.product !== product) throw new Error("Sai Product ID.");
    if (claims.machine !== String(machine())) throw new Error("Sai máy.");
    if (expectedScope && claims.scope.kind !== expectedScope) throw new Error("Sai phạm vi khôi phục (scope).");
    if (expectedAccountId && claims.scope.accountId !== expectedAccountId) throw new Error("Sai accountId.");
    if (claims.scope.kind === "COMPANY_ADMIN") {
      if (expectedMst && claims.scope.mst !== expectedMst) throw new Error("MST không khớp công ty.");
      if (expectedCompanyId && claims.scope.companyId !== expectedCompanyId) throw new Error("Sai companyId.");
      if (expectedDatabaseId && claims.scope.databaseId !== expectedDatabaseId) throw new Error("Sai databaseId.");
    }
    if (!Number.isFinite(claims.issuedAt) || claims.issuedAt > t + CLOCK_SKEW_S) throw new Error("Thời điểm cấp HAKRA1 không hợp lệ.");
    if (!Number.isFinite(claims.expiresAt) || claims.expiresAt + CLOCK_SKEW_S < t) throw new Error("Phản hồi HAKRA1 đã hết hạn.");
    if (t - claims.issuedAt > RESPONSE_MAX_AGE_S + CLOCK_SKEW_S) throw new Error("Phản hồi HAKRA1 quá hạn 15 phút.");
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(claims.responseId)) throw new Error("responseId không hợp lệ.");
    return { claims, t };
  }

  function checkPending(claims, pending, t) {
    if (!pending || !pending.payload) throw new Error("Chưa có yêu cầu HAKR1 đang chờ cho tài khoản này.");
    if (t > pending.payload.expiresAt + CLOCK_SKEW_S) throw new Error("Yêu cầu HAKR1 đã quá hạn 24 giờ.");
    if (claims.requestId !== pending.payload.requestId) throw new Error("Sai requestId.");
    if (claims.installationId !== pending.payload.installationId) throw new Error("Sai installationId.");
    if (claims.requestHash !== pending.requestHash) throw new Error("Sai requestHash.");
  }

  return {
    isEnabled: () => !!enabled,
    limits: () => ({ requestTtlS: REQUEST_TTL_S, responseMaxAgeS: RESPONSE_MAX_AGE_S, grantTtlS: GRANT_TTL_S, clockSkewS: CLOCK_SKEW_S }),
    request({ scope, accountId = "admin", companyId = "", databaseId = "", mst = "" } = {}) {
      ensureEnabled();
      if (!SCOPES.has(scope)) throw new Error("Scope khôi phục không hợp lệ.");
      const cleanAcc = String(accountId || "").trim();
      if (!cleanAcc) throw new Error("Thiếu accountId cho yêu cầu khôi phục.");
      const t = clock();
      const instId = getInstallationId();
      const payload = {
        v: 1,
        type: "recovery-request",
        purpose: PURPOSE,
        product,
        machine: String(machine()),
        installationId: instId,
        requestId: b64uEnc(crypto.randomBytes(16)),
        nonce: b64uEnc(crypto.randomBytes(16)),
        scope: {
          kind: scope,
          accountId: cleanAcc,
          companyId: String(companyId || ""),
          databaseId: String(databaseId || ""),
          mst: String(mst || "").trim()
        },
        issuedAt: t,
        expiresAt: t + REQUEST_TTL_S
      };
      const wire = "HAKR1." + b64uEnc(Buffer.from(canon(payload), "utf8"));
      if (wire.length > 2048) throw new Error("Yêu cầu HAKR1 vượt giới hạn kích thước.");
      const requestHash = b64uEnc(crypto.createHash("sha256").update(wire, "utf8").digest());
      const sk = scopeKeyOf(scope, companyId, mst, cleanAcc);

      withLock(() => {
        checkAndAdvanceClock(t);
        const pendingMap = loadMap(pendingFile, memPending);
        pendingMap[sk] = { wire, requestHash, payload };
        if (!pendingFile) { memPending = pendingMap; return; }
        // Chỉ thay yêu cầu đang chờ sau khi ghi được cả journal và audit.
        // Nếu rename lỗi, bản PREPARED có thể còn nhưng yêu cầu cũ vẫn có hiệu lực.
        atomicWriteJson(pendingFile, pendingMap, () => {
          appendJournal("PREPARED", { scopeKey: sk, requestId: payload.requestId, requestHash });
          appendAudit("O04_REQUEST", { scope, accountId: cleanAcc, companyId: payload.scope.companyId, mst: payload.scope.mst, requestId: payload.requestId });
        });
      });

      return wire;
    },
    verifyResponse(token, expected) {
      const { claims, t } = verifiedClaims(token, expected);
      const sk = scopeKeyOf(claims.scope.kind, claims.scope.companyId, claims.scope.mst, claims.scope.accountId);
      return withLock(() => {
        checkAndAdvanceClock(t);
        const consumedMap = loadMap(consumedFile, memConsumed);
        if (consumedMap[claims.responseId]) throw new Error("Phản hồi HAKRA1 đã được sử dụng (chống phát lại).");

        const pendingMap = loadMap(pendingFile, memPending);
        const entry = pendingMap[sk];
        if (!entry || !entry.payload) throw new Error("Chưa có yêu cầu HAKR1 đang chờ cho tài khoản này.");
        if (t > entry.payload.expiresAt + CLOCK_SKEW_S) {
          delete pendingMap[sk];
          saveMap(pendingFile, pendingMap, (d) => { memPending = d; });
          throw new Error("Yêu cầu HAKR1 đã quá hạn 24 giờ.");
        }
        if (claims.requestId !== entry.payload.requestId) throw new Error("Sai requestId.");
        if (claims.installationId !== entry.payload.installationId) throw new Error("Sai installationId.");
        if (claims.requestHash !== entry.requestHash) throw new Error("Sai requestHash.");

        const grantId = b64uEnc(crypto.randomBytes(16));
        const grantExp = Math.min(claims.expiresAt, t + GRANT_TTL_S);
        const grantsMap = loadMap(grantsFile, memGrants);
        grantsMap[grantId] = {
          grantId,
          responseId: claims.responseId,
          scope: claims.scope.kind,
          accountId: claims.scope.accountId,
          companyId: claims.scope.companyId,
          databaseId: claims.scope.databaseId,
          mst: claims.scope.mst,
          exp: grantExp,
          state: "VERIFIED"
        };
        // Kiểm chữ ký đã hoàn tất. Ghi nhật ký trước khi thay đổi quyền hoặc xóa yêu cầu đang chờ.
        appendJournal("VERIFIED", { grantId, responseId: claims.responseId, scopeKey: sk });
        appendAudit("O04_VERIFIED", { scope: claims.scope.kind, accountId: claims.scope.accountId, mst: claims.scope.mst, grantId });
        delete pendingMap[sk];
        saveMap(grantsFile, grantsMap, (d) => { memGrants = d; });
        saveMap(pendingFile, pendingMap, (d) => { memPending = d; });
        return { ok: true, scope: claims.scope.kind, accountId: claims.scope.accountId, mst: claims.scope.mst, grantId, grantTtlS: GRANT_TTL_S };
      });
    },
    commitPasswordReset(token, expected, { currentFingerprint, stageCredential }) {
      if (!expected || !SCOPES.has(expected.expectedScope) || !expected.expectedAccountId ||
          (expected.expectedScope === "COMPANY_ADMIN" &&
           (!expected.expectedCompanyId || !expected.expectedDatabaseId || !expected.expectedMst))) {
        throw new Error("Không xác định đầy đủ phạm vi khôi phục.");
      }
      const { claims, t } = verifiedClaims(token, expected);
      const scope = claims.scope;
      const sk = scopeKeyOf(scope.kind, scope.companyId, scope.mst, scope.accountId);
      return withLock(() => {
        checkAndAdvanceClock(t);
        const responseId = claims.responseId;
        const consumedMap = loadMap(consumedFile, memConsumed);
        const markConsumed = () => {
          const consumed = { ...consumedMap, [responseId]: t };
          saveMap(consumedFile, consumed, (d) => { memConsumed = d; });
        };
        if (Object.hasOwn(consumedMap, responseId)) throw new Error("Phản hồi HAKRA1 đã được sử dụng (chống phát lại).");

        const previous = readCredentialCommit(responseId, sk);
        if (previous && previous.after === currentFingerprint) {
          // Credential đã được lưu. Dùng journal để hoàn tất consume, không lưu trong bản sao lưu nghiệp vụ.
          markConsumed();
          throw new Error("Phản hồi HAKRA1 đã được sử dụng (chống phát lại).");
        }
        if (previous && (previous.before !== currentFingerprint || previous.committed)) {
          throw new Error("Hồ sơ đã thay đổi kể từ lần khôi phục trước. Tạo yêu cầu mới.");
        }
        const pendingMap = loadMap(pendingFile, memPending);
        checkPending(claims, pendingMap[sk], t);

        const grantId = b64uEnc(crypto.randomBytes(16));
        const detail = { grantId, responseId, scopeKey: sk, scope: scope.kind, accountId: scope.accountId };
        const staged = stageCredential(t);
        appendJournal("VERIFIED", detail);
        appendAudit("O04_VERIFIED", detail);
        appendJournal("STAGED", detail);
        appendJournal("COMMITTING", { ...detail, before: currentFingerprint, after: staged.fingerprint });
        if (clock() > Math.min(claims.expiresAt, t + GRANT_TTL_S)) throw new Error("Grant khôi phục đã hết hạn.");

        // Lưu credential và audit theo cơ chế của kho đích.
        staged.save();
        try {
          appendJournal("COMMITTED", detail);
          markConsumed();
          appendAudit("O04_GRANT_CONSUMED", detail);
          delete pendingMap[sk];
          saveMap(pendingFile, pendingMap, (d) => { memPending = d; });
          appendJournal("CLEANED", detail);
          return { cleanupPending: false };
        } catch (err) {
          // Không hoàn tác riêng một nửa khi credential đã commit. Journal hỗ trợ retry consume.
          return { cleanupPending: true };
        }
      });
    },
    consumeGrant(grantId, { expectedScope, expectedAccountId = "" } = {}) {
      ensureEnabled();
      const t = clock();
      return withLock(() => {
        checkAndAdvanceClock(t);
        const grantsMap = loadMap(grantsFile, memGrants);
        const g = grantsMap[grantId];
        if (!g) throw new Error("Grant khôi phục không tồn tại hoặc đã sử dụng.");
        // Strict 5m grant expiry: DO NOT add CLOCK_SKEW_S
        if (t > g.exp) {
          delete grantsMap[grantId];
          saveMap(grantsFile, grantsMap, (d) => { memGrants = d; });
          appendJournal("EXPIRED_GRANT", { grantId });
          throw new Error("Grant khôi phục đã quá hạn 5 phút.");
        }
        if (expectedScope && g.scope !== expectedScope) throw new Error("Grant không đúng phạm vi.");
        if (expectedAccountId && g.accountId !== expectedAccountId) throw new Error("Grant không đúng accountId.");

        appendJournal("STAGED", { grantId, responseId: g.responseId });
        appendJournal("COMMITTING", { grantId, responseId: g.responseId });
        delete grantsMap[grantId];
        saveMap(grantsFile, grantsMap, (d) => { memGrants = d; });
        const consumedMap = loadMap(consumedFile, memConsumed);
        consumedMap[g.responseId] = t;
        saveMap(consumedFile, consumedMap, (d) => { memConsumed = d; });
        appendJournal("COMMITTED", { grantId, responseId: g.responseId, scope: g.scope, accountId: g.accountId });
        appendAudit("O04_GRANT_CONSUMED", { scope: g.scope, accountId: g.accountId, mst: g.mst, grantId });
        appendJournal("CLEANED", { grantId, responseId: g.responseId });
        return g;
      });
    }
  };
}

module.exports = {
  createO04Recovery,
  canon,
  kidOfPublicKey,
  SCOPES,
  PRODUCT_ID,
  PURPOSE,
  DOMAIN_RESPONSE,
  REQUEST_TTL_S,
  RESPONSE_MAX_AGE_S,
  GRANT_TTL_S,
  CLOCK_SKEW_S
};
