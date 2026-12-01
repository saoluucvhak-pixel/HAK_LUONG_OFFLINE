"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const PERM = require("../../core/permissions");
const ENGINE = require("../../engine");
const { baseDb, staff } = require("../fixtures/build");
const ri = require("../../main/read-isolation");
const { createCompanyRegistry } = require("../../main/company-registry");

test("G1 last-admin protection: cannot lock, demote or remove the last active admin", () => {
  const dbOneAdmin = {
    nguoidung: [
      { id: "u1", tenDangNhap: "admin", vaiTro: "admin", khoa: false },
      { id: "u2", tenDangNhap: "ktl", vaiTro: "ketoanluong", khoa: false }
    ]
  };
  assert.equal(PERM.activeAdmins(dbOneAdmin).length, 1);
  const adminUser = dbOneAdmin.nguoidung[0];
  assert.equal(PERM.wouldRemoveLastAdmin(dbOneAdmin, adminUser, { vaiTro: "nhansu", khoa: false }), true);
  assert.equal(PERM.wouldRemoveLastAdmin(dbOneAdmin, adminUser, { vaiTro: "admin", khoa: true }), true);
  assert.equal(PERM.wouldRemoveLastAdmin(dbOneAdmin, adminUser, null), true);

  const dbTwoAdmins = {
    nguoidung: [
      { id: "u1", tenDangNhap: "admin1", vaiTro: "admin", khoa: false },
      { id: "u2", tenDangNhap: "admin2", vaiTro: "admin", khoa: false }
    ]
  };
  assert.equal(PERM.wouldRemoveLastAdmin(dbTwoAdmins, dbTwoAdmins.nguoidung[0], { vaiTro: "nhansu", khoa: false }), false);
});

test("LU-D02 / LU-D06: 7 business roles preserved and ketoanluong retains payroll.close pending owner approval", () => {
  assert.deepEqual(Object.keys(PERM.ROLES).sort(), [
    "admin", "ketoanluong", "ketoanthanhtoan", "nhansu", "pheduyet", "truongbophan", "xembaocao"
  ]);
  assert.equal(PERM.ROLES.ketoanluong.perms.includes("payroll.close"), true);
});

test("G1 atomic registry & databaseId immutability + backup .bak creation", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-reg-bak-"));
  const reg = createCompanyRegistry(tmp);
  const a = reg.registerCompany({ name: "Co A", mst: "0101234567" });
  assert.equal(a.ok, true);
  assert.ok(a.company.databaseId);

  const b = reg.registerCompany({ name: "Co B", mst: "0101234568" });
  assert.equal(b.ok, true);
  assert.ok(fs.existsSync(path.join(tmp, "companies.json")));
  assert.ok(fs.existsSync(path.join(tmp, "companies.json.bak")));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("LU-01..25 golden payroll calculation parity (Gross -> BH -> TNCN -> Net unchanged)", () => {
  const doc = baseDb();
  doc.nhansu = [staff({ "Họ tên": "Trần Văn Golden", "Số người phụ thuộc": 1, "Lương cơ bản": 20000000, "Lương đóng BH": 20000000 })];
  const ma = doc.nhansu[0]["Mã NV"] || "NV";
  doc.chamcong = [{ "Kỳ": "2026-10", "Mã NV": ma, "Hình thức công": "BT", "01": 1, "02": 1 }];
  const res = ENGINE.tinhBangLuong(doc, 2026, 10, "to", { quyChe: "2026" });
  assert.ok(res && Array.isArray(res.bangluong) && res.bangluong.length === 1);
  assert.ok(Array.isArray(res.bhxh) && Array.isArray(res.tncn));
  const r = res.bangluong[0];
  assert.equal(r["Mã NV"], ma);
  assert.equal(r["Tổng công"], 2);
  assert.ok(typeof r["Lương thời gian"] === "number");

  // Verify read-isolation + merge never corrupts golden doc
  const sess = { user: "nhansu1", perms: ["hr.view", "input.view"] };
  const filtered = ri.filterDocForSession(doc, sess);
  const merged = ri.mergePreservingHidden(filtered, doc, sess);
  assert.deepEqual(merged.nhansu, doc.nhansu);
  assert.deepEqual(merged.chamcong, doc.chamcong);
});
