"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const fullBackup = require("../../main/fullbackup");

test("Backup Manifest V2 includes productId/companyId/databaseId/mst and rejects cross-company/cross-product restore", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hak-fbv2-"));
  const dest = path.join(tmp, "backups");
  const dataText = JSON.stringify({ congty: [{ "Tên công ty": "Công ty A", "Mã số thuế": "0100000001" }], nhanvien: [] });
  const created = fullBackup.create({
    dataText,
    destDir: dest,
    appVersion: "2.1.41",
    user: "admin",
    productId: "com.hakgroup.luongoffline",
    companyId: "co-aaa",
    databaseId: "db-aaa",
    mst: "0100000001"
  });
  assert.equal(created.ok, true);

  const okSame = fullBackup.inspect(created.file, null, { expectedProductId: "com.hakgroup.luongoffline", expectedMst: "0100000001" });
  assert.equal(okSame.ok, true);
  assert.equal(okSame.manifest.backupFormat, "manifest-v2");
  assert.equal(okSame.manifest.productId, "com.hakgroup.luongoffline");
  assert.equal(okSame.manifest.companyId, "co-aaa");
  assert.equal(okSame.manifest.databaseId, "db-aaa");
  assert.equal(okSame.manifest.mst, "0100000001");

  const badCo = fullBackup.inspect(created.file, null, { expectedProductId: "com.hakgroup.luongoffline", expectedMst: "0200000002" });
  assert.equal(badCo.ok, false);
  assert.ok(badCo.problems.some((p) => /khéo công ty|chéo công ty/.test(p)));

  const badProd = fullBackup.inspect(created.file, null, { expectedProductId: "com.hakgroup.xuathang" });
  assert.equal(badProd.ok, false);
  assert.ok(badProd.problems.some((p) => /sản phẩm khác/.test(p)));

  fs.rmSync(tmp, { recursive: true, force: true });
});
