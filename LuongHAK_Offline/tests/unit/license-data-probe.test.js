"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { readCompany } = require("../../main/license/data-probe");
const { createStore, plainProtector } = require("../../main/license/store");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hak-probe-"));

test("data-probe: chưa có dữ liệu → found=false, không tạo file nào", () => {
  const d = tmp();
  assert.deepEqual(readCompany(d), { found: false, company: null });
  assert.deepEqual(readCompany(path.join(d, "khong-ton-tai")), { found: false, company: null });
  assert.deepEqual(fs.readdirSync(d), []);
});
test("data-probe: đọc hồ sơ công ty từ data.json; JSON hỏng hoặc chưa có công ty → found=false", () => {
  const d = tmp();
  fs.writeFileSync(path.join(d, "data.json"), JSON.stringify({ congty: [{ "Mã số thuế": "4000123456", "Tên công ty": "A" }, { "Mã số thuế": "2" }] }));
  assert.deepEqual(readCompany(d), { found: true, company: { "Mã số thuế": "4000123456", "Tên công ty": "A" } });
  fs.writeFileSync(path.join(d, "data.json"), JSON.stringify({ congty: [] })); assert.equal(readCompany(d).found, false);
  fs.writeFileSync(path.join(d, "data.json"), "{hỏng"); assert.equal(readCompany(d).found, false);
});
test("data-probe: đọc từ data.sqlite (chỉ đọc, ưu tiên hơn data.json) và không sửa file", () => {
  const { DatabaseSync } = require("node:sqlite");
  const d = tmp(), f = path.join(d, "data.sqlite"), db = new DatabaseSync(f);
  db.exec("CREATE TABLE records (tbl TEXT, json TEXT)");
  db.prepare("INSERT INTO records (tbl, json) VALUES (?, ?)").run("congty", JSON.stringify({ "Mã số thuế": "SQL123", "Tên công ty": "Từ SQLite" }));
  db.prepare("INSERT INTO records (tbl, json) VALUES (?, ?)").run("nhanvien", JSON.stringify({ "Mã NV": "A" }));
  db.close();
  fs.writeFileSync(path.join(d, "data.json"), JSON.stringify({ congty: [{ "Mã số thuế": "JSON999" }] }));
  const before = fs.readFileSync(f);
  assert.equal(readCompany(d).company["Mã số thuế"], "SQL123");
  assert.ok(fs.readFileSync(f).equals(before));
});
test("dấu Setup: installMarkerMode đọc lựa chọn Cài mới / Cập nhật; dấu rỗng hoặc cũ = update; không có dấu = rỗng", () => {
  const d = tmp(), store = createStore(d, plainProtector);
  assert.equal(store.installMarkerMode(), ""); assert.equal(store.installMarkerTime(), 0);
  fs.writeFileSync(path.join(d, "install-pending"), "new"); assert.equal(store.installMarkerMode(), "new");
  fs.writeFileSync(path.join(d, "install-pending"), "update"); assert.equal(store.installMarkerMode(), "update");
  fs.writeFileSync(path.join(d, "install-pending"), ""); assert.equal(store.installMarkerMode(), "update");
  fs.writeFileSync(path.join(d, "install-pending"), "new\r\n"); assert.equal(store.installMarkerMode(), "new");
  assert.ok(store.installMarkerTime() > 0);
});
test("dấu xác nhận đổi MST: ghi một lần, đọc một lần rồi xóa", () => {
  const d = tmp(), store = createStore(d, plainProtector);
  assert.equal(store.takeMstConfirmed(), "");
  store.setMstConfirmed("4000123456"); assert.equal(store.takeMstConfirmed(), "4000123456"); assert.equal(store.takeMstConfirmed(), "");
});
