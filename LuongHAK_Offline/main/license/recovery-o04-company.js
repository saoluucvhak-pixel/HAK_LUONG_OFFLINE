"use strict";

const crypto = require("node:crypto");
const ACCESS = require("../../core/access-mode");
const PERM = require("../../core/permissions");
const KDF = require("../../v33/password-kdf");
const { normalizeMst } = require("../../v33/company-registry");
const { createO04Recovery } = require("./recovery-o04");
const policy = require("./policy.json");

const credentialFingerprint = ({ salt, hash, iter }) =>
  crypto.createHash("sha256").update(JSON.stringify([salt, hash, iter])).digest("hex");
const isQaKey = (key) => typeof key === "string" && /^[A-Za-z0-9_-]{43}$/.test(key) && (policy.qa === true || key !== policy.publicKey);

function createForApp({ app, machine, env = process.env }) {
  const publicKey = env.HAK_O04_QA_PUBLIC_KEY || env.HAK_LICENSE_TEST_PUBKEY || (policy.qa === true ? policy.publicKey : "");
  const enabled = !app.isPackaged && (policy.qa === true || env.HAK_O04_QA === "1") && isQaKey(publicKey);
  return createO04Recovery({ enabled, publicKey, machine, stateDir: app.getPath("userData") });
}

function register({ ipcMain, guard, recovery, context, store, busy, invalidateUsers }) {
  const hasContext = !!(context && !context.isLegacySingleCompany &&
    context.companyId && context.databaseId && normalizeMst(context.normalizedMst));

  function handler(fn) {
    return (e, ...args) => {
      if (!guard.trusted(e)) return { ok: false, error: "Nguồn lệnh không hợp lệ" };
      if (!recovery.isEnabled() || !hasContext) {
        return { ok: false, code: "O04_DISABLED", error: "Khôi phục O04 chỉ dùng với hồ sơ công ty đã đăng ký trong môi trường QA." };
      }
      try { return { ok: true, ...fn(...args) }; }
      catch (err) { return { ok: false, code: err.code || "O04_ERR", error: String(err.message || err) }; }
    };
  }

  function locateAccount(username) {
    const blocked = busy();
    if (blocked) throw new Error(blocked);
    const loaded = store.load();
    if (!loaded?.ok || !loaded.text) throw new Error("Không đọc được dữ liệu công ty hiện tại.");
    const db = JSON.parse(loaded.text);
    const mst = normalizeMst(db.congty?.[0]?.["Mã số thuế"]);
    if (!mst || mst !== context.normalizedMst) throw new Error("MST của hồ sơ không khớp công ty hiện tại.");
    const name = typeof username === "string" && username.length <= 64 ? username.trim().toLowerCase() : "";
    const accounts = ACCESS.accounts(db).filter((u) => name && String(u.tenDangNhap).trim().toLowerCase() === name && u.vaiTro === "admin");
    if (accounts.length !== 1) throw new Error("Không xác định được tài khoản quản trị trong công ty hiện tại.");
    if (accounts[0].khoa) throw new Error("Tài khoản quản trị đã bị vô hiệu hóa.");
    return { db, user: accounts[0], sig: loaded.baseSig };
  }

  ipcMain.handle("o04-company:status", handler(() => ({ enabled: true })));
  ipcMain.handle("o04-company:request", handler((username) => {
    const { user } = locateAccount(username);
    return { request: recovery.request({
      scope: "COMPANY_ADMIN", accountId: user.tenDangNhap,
      companyId: context.companyId, databaseId: context.databaseId, mst: context.normalizedMst
    }) };
  }));
  ipcMain.handle("o04-company:apply", handler((input) => {
    const { response, username, password, confirmPassword } = input || {};
    if (typeof password !== "string" || password.length > 256) throw new Error("Mật khẩu không hợp lệ.");
    const passwordError = PERM.validatePassword(password);
    if (passwordError) throw new Error(passwordError);
    if (password !== confirmPassword) throw new Error("Hai lần nhập mật khẩu không khớp.");
    const { db, user, sig } = locateAccount(username);
    const result = recovery.commitCompanyReset(response, {
      expectedScope: "COMPANY_ADMIN", expectedAccountId: user.tenDangNhap,
      expectedCompanyId: context.companyId, expectedDatabaseId: context.databaseId, expectedMst: context.normalizedMst
    }, {
      currentFingerprint: credentialFingerprint(user),
      stageCredential(now) {
        const salt = crypto.randomBytes(16).toString("hex");
        const stamp = new Date(now * 1000).toISOString();
        const nextUser = { ...user, salt, iter: PERM.ITER, hash: KDF.hashPassword(password, salt), phaiDoiMK: false, doiMKLuc: stamp };
        const next = {
          ...db,
          nguoidung: db.nguoidung.map((u) => u === user ? nextUser : u),
          auditlog: (db.auditlog || []).concat({ luc: stamp, nguoi: "#o04-qa", thaoTac: "AUTH_RESET_BY_O04", chiTiet: user.tenDangNhap })
        };
        return {
          fingerprint: credentialFingerprint(nextUser),
          save() {
            const done = store.save(JSON.stringify(next), next, null, sig);
            if (done !== true) throw new Error("Không lưu được mật khẩu mới: " + String(done || "lỗi ghi"));
          }
        };
      }
    });
    invalidateUsers();
    guard.revokeUser(user.tenDangNhap);
    return { user: user.tenDangNhap, ...result };
  }));
}

module.exports = { createForApp, register };
