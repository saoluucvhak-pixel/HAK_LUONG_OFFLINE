// Fixture nâng cấp production (A03/A04): mọi bảng áp dụng có nội dung thật; kỳ chốt đến từ luồng nghiệp vụ; lưu/đọc qua kho SQLite giữ nguyên từng bản ghi.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { baseline } = require("../fixtures/production-baseline.js");
const CLS = require("../../core/payroll-close.js"), SCHEMA = require("../../core/schema.js"), SAFE = require("../../core/input-safety.js");
const { createStorage } = require("../../main/storage.js");

const NONEMPTY = ["nhanvien", "hopdong", "chitiethd", "canhan", "thanhtoan", "nhanthan", "chamcong", "sanluong", "bandam", "psluong", "ungluong", "tiencom", "kyluong", "kyluong_lichsu", "dm_hotro", "dm_baohiem", "dm_tncn", "dm_bacthue", "dm_giamtru", "dm_phongban", "dm_luong"];

test("PB-01 mọi bảng nghiệp vụ áp dụng đều có dữ liệu thật (không dùng bảng rỗng để chứng minh bảo toàn)", () => {
  const d = baseline();
  NONEMPTY.forEach((t) => assert.ok(Array.isArray(d[t]) && d[t].length > 0, "bảng rỗng: " + t));
});
test("PB-02 kỳ 08 và 09/2026 được chốt bằng luồng chốt kỳ: checksum hợp lệ, 08 có lịch sử mở chốt, không có kỳ 10 (kỳ mở)", () => {
  const d = baseline();
  assert.deepEqual(d.kyluong.map((k) => k.ky).sort(), ["2026-08", "2026-09"]);
  d.kyluong.forEach((k) => assert.equal(CLS.verify(k), "ok"));
  const k08 = d.kyluong.find((k) => k.ky === "2026-08");
  assert.equal(k08.version, 2); assert.equal(d.kyluong_lichsu.length, 1); assert.match(d.kyluong_lichsu[0].moChot.lyDo, /Điều chỉnh/);
});
test("PB-03 tiền cơm kỳ chốt 09/2026: công CC, suất riêng, suất bổ sung là ba nguồn tách biệt và cộng đúng", () => {
  const k = baseline().kyluong.find((x) => x.ky === "2026-09"), by = (ma) => k.kq.bangluong.find((r) => r["Mã NV"] === ma);
  assert.equal(by("A")["Ngày cơm"], 3 + 2 + 1); assert.equal(by("A")["Tiền cơm"], 120000);
  assert.equal(by("B")["Ngày cơm"], 1); assert.equal(by("B")["Tiền cơm"], 20000);
  assert.equal(by("A")["Thưởng"], 100000); assert.equal(by("A")["Tạm ứng"], 200000);
});
test("PB-04 dữ liệu qua schema và kiểm an toàn đầu vào mà không bị chặn; kho SQLite lưu/đọc giữ nguyên từng bản ghi", () => {
  const d = baseline();
  const sc = SCHEMA.validate(d); assert.deepEqual(sc.fatal || [], [], JSON.stringify(sc.fatal));
  assert.deepEqual(SAFE.problems(d, "2026-09"), []); assert.deepEqual(SAFE.problems(d, "2026-10"), []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hak-pb-")), st = createStorage(dir);
  try {
    assert.equal(st.save(JSON.stringify(d)), true);
    const back = JSON.parse(createStorage(dir).load().text);
    NONEMPTY.concat(["kyluong_lichsu"]).forEach((t) => assert.deepEqual(back[t], d[t], "đổi sau lưu/đọc: " + t));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
