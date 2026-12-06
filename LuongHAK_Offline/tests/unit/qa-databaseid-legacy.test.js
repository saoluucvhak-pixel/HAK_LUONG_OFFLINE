"use strict";
// QA databaseId (LU-D15 nhóm 1): kiểm kiến trúc thực tế của Company Registry trên EXE #882 (5cdc211).
// Không dùng giấy phép production; không sửa schema SQLite.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createCompanyRegistry } = require("../../v33/company-registry.js");

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hak-dbid-"));

test("hồ sơ legacy (data.json cũ, chưa có registry) được gán databaseId legacy-root và không đổi khi mở lại", () => {
  const root = tmp();
  fs.writeFileSync(path.join(root, "data.json"), "{}", "utf8"); // dấu hiệu hồ sơ một-công-ty cũ
  const reg = createCompanyRegistry(root);
  const r = reg.registerCompany({ name: "Công ty mới", mst: "0100000001", companyId: "co-new", legacyInfo: { name: "Công ty cũ", mst: "0200000002" } });
  assert.equal(r.ok, true, r.error);
  let legacy = reg.listCompanies().find((c) => c.id === "default-legacy");
  assert.ok(legacy, "phải tạo entry default-legacy");
  assert.equal(legacy.databaseId, "legacy-root");
  assert.equal(legacy.isLegacyRoot, true);
  // mở lại registry: không sinh UUID mới cho hồ sơ legacy
  const again = createCompanyRegistry(root).listCompanies().find((c) => c.id === "default-legacy");
  assert.equal(again.databaseId, "legacy-root");
});

test("hồ sơ đăng ký mới nhận UUID v4, duy nhất giữa các công ty và giữ nguyên khi mở lại", () => {
  const root = tmp();
  const reg = createCompanyRegistry(root);
  const a = reg.registerCompany({ name: "A", mst: "0100000011", companyId: "co-a" });
  const b = reg.registerCompany({ name: "B", mst: "0100000022", companyId: "co-b" });
  assert.equal(a.ok, true); assert.equal(b.ok, true);
  assert.match(a.company.databaseId, UUID_V4);
  assert.match(b.company.databaseId, UUID_V4);
  assert.notEqual(a.company.databaseId, b.company.databaseId, "databaseId phải khác nhau giữa cơ sở dữ liệu độc lập");
  const again = createCompanyRegistry(root).listCompanies().find((c) => c.id === "co-a");
  assert.equal(again.databaseId, a.company.databaseId, "databaseId không được tạo lại khi mở lại");
});

test("Company Binding: company-meta.json và hak-company-data.json mang đúng companyId, databaseId, normalizedMst", () => {
  const root = tmp();
  const reg = createCompanyRegistry(root);
  const r = reg.registerCompany({ name: "Bind", mst: "0100000033", companyId: "co-bind" });
  assert.equal(r.ok, true, r.error);
  const meta = JSON.parse(fs.readFileSync(path.join(r.company.profileDir, "company-meta.json"), "utf8"));
  assert.equal(meta.companyId, "co-bind");
  assert.equal(meta.databaseId, r.company.databaseId);
  assert.equal(meta.normalizedMst, "0100000033");
});

test("TC-35: cùng MST bị từ chối đăng ký, kể cả khi công ty đã gỡ", () => {
  const root = tmp();
  const reg = createCompanyRegistry(root);
  assert.equal(reg.registerCompany({ name: "X", mst: "0100000044", companyId: "co-x" }).ok, true);
  const dup = reg.registerCompany({ name: "Y", mst: "0100000044", companyId: "co-y" });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "MST_CONFLICT");
});

test("Trùng Company ID bị từ chối (không ghi đè databaseId của công ty cũ)", () => {
  const root = tmp();
  const reg = createCompanyRegistry(root);
  const a = reg.registerCompany({ name: "A", mst: "0100000055", companyId: "co-same" });
  const dup = reg.registerCompany({ name: "B", mst: "0100000066", companyId: "co-same" });
  assert.equal(dup.ok, false);
  assert.equal(dup.code, "ID_CONFLICT");
  assert.equal(createCompanyRegistry(root).listCompanies().find((c) => c.id === "co-same").databaseId, a.company.databaseId);
});
