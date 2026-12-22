"use strict";
// Ngày "hôm nay" theo giờ Việt Nam (Asia/Ho_Chi_Minh), kể cả khi máy đặt múi giờ UTC.
// Lỗi cũ: lấy ngày bằng new Date().toISOString().slice(0, 10) = ngày UTC → từ 0h đến 7h sáng giờ Việt Nam bị lùi về hôm trước
// (mốc "Hợp đồng sắp hết hạn" ở hồ sơ nhân viên, khóa bộ đệm màn hình báo cáo đổi ngày lúc 7h sáng thay vì 0h).
// Dữ liệu giả. Hàm lấy nguyên văn từ app.js đã dựng (cặp mốc DATE-VN-BEGIN/END ở app-src/03).
process.env.TZ = "UTC";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "../..");
const APP = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const block = () => {
  const i = APP.indexOf("// DATE-VN-BEGIN"), j = APP.indexOf("// DATE-VN-END");
  assert.ok(i >= 0 && j > i, "thiếu DATE-VN-BEGIN/END trong app.js — chạy npm run build:app");
  return APP.slice(i, j);
};
/** Đồng hồ giả: new Date() / Date.now() trả thời điểm cố định. */
const fakeDate = (ms) => class extends Date {
  constructor(...a) { if (a.length) super(...a); else super(ms); }
  static now() { return ms; }
};
/** Nạp vnToday/addDaysYmd từ app.js với đồng hồ giả. */
const load = (ms) => {
  const c = { FakeDate: fakeDate(ms) }; vm.createContext(c);
  vm.runInContext("(function (Date) {\n" + block() + "\nthis.vnToday = vnToday; this.addDaysYmd = addDaysYmd; }).call(this, FakeDate);", c);
  return c;
};
// 00:30 sáng 15/12/2026 giờ Việt Nam = 17:30 ngày 14/12/2026 UTC
const T0030 = Date.UTC(2026, 11, 14, 17, 30);

test("NGAY-VN0 môi trường test chạy với TZ=UTC", () => {
  assert.equal(new Date(T0030).getTimezoneOffset(), 0);
  assert.equal(new Date(T0030).getDate(), 14, "giờ máy (UTC) đang là ngày 14");
});

test("NGAY-VN1 00:30 giờ Việt Nam, máy đặt UTC: hôm nay là 15/12 (cách cũ ra 14/12)", () => {
  const F = load(T0030);
  assert.equal(F.vnToday(), "2026-12-15");
  assert.equal(F.vnToday(T0030), "2026-12-15");
  assert.equal(F.vnToday(new Date(T0030)), "2026-12-15");
  assert.equal(new Date(T0030).toISOString().slice(0, 10), "2026-12-14", "cách cũ (ngày UTC) lùi về hôm trước");
});

test("NGAY-VN2 ranh giới ngày theo giờ Việt Nam: đổi đúng lúc 0h, không phải 7h; qua năm mới", () => {
  const F = load(T0030);
  assert.equal(F.vnToday(Date.UTC(2026, 11, 14, 16, 59, 59)), "2026-12-14"); // 23:59:59 ngày 14
  assert.equal(F.vnToday(Date.UTC(2026, 11, 14, 17, 0, 0)), "2026-12-15");   // 00:00 ngày 15
  assert.equal(F.vnToday(Date.UTC(2026, 11, 14, 23, 59)), "2026-12-15");     // 06:59 ngày 15
  assert.equal(F.vnToday(Date.UTC(2026, 11, 15, 0, 1)), "2026-12-15");       // 07:01 ngày 15
  assert.equal(F.vnToday(Date.UTC(2026, 11, 31, 17, 0)), "2027-01-01");
  assert.equal(F.addDaysYmd("2026-12-15", 30), "2027-01-14");
  assert.equal(F.addDaysYmd("2028-02-28", 1), "2028-02-29");
});

test("NGAY-VN3 hồ sơ nhân viên: mốc 'Hợp đồng sắp hết hạn' = hôm nay giờ Việt Nam + 30 ngày", () => {
  const F = load(T0030), today = F.vnToday(), horizon = F.addDaysYmd(today, 30);
  assert.equal(horizon, "2027-01-14");
  const expiry = "2027-01-14"; // HĐ hết hạn đúng 30 ngày sau hôm nay (giờ Việt Nam)
  assert.ok(expiry >= today && expiry <= horizon, "phải báo sắp hết hạn");
  const oldToday = new Date(T0030).toISOString().slice(0, 10), oldH = new Date(oldToday + "T00:00:00Z"); oldH.setUTCDate(oldH.getUTCDate() + 30);
  assert.equal(oldH.toISOString().slice(0, 10), "2027-01-13", "cách cũ lệch một ngày");
  // Mã thật của màn hình hồ sơ nhân viên dùng đúng hai hàm này
  const i = APP.indexOf("function tabNhanVien()"), body = APP.slice(i, APP.indexOf("\n  function ", i + 10));
  assert.ok(i >= 0, "thiếu tabNhanVien trong app.js");
  assert.match(body, /today = vnToday\(\)/);
  assert.match(body, /var horizon = addDaysYmd\(today, 30\)/);
  assert.match(body, /expiry <= horizon \?/);
  assert.doesNotMatch(body, /toISOString\(\)\.slice\(0, 10\)/);
});

test("NGAY-VN4 khóa bộ đệm màn hình báo cáo: ngày trong khóa là ngày Việt Nam, đổi lúc 0h", () => {
  const m = APP.match(/var fpOf = function \(\) \{ return (\[[^\n]*?\])\.join\("\|"\); \};/);
  assert.ok(m, "thiếu fpOf trong app.js");
  assert.match(m[1], /vnToday\(\)/);
  assert.doesNotMatch(m[1], /toISOString/);
  const fpAt = (ms) => {
    const c = { FakeDate: fakeDate(ms) }; vm.createContext(c);
    vm.runInContext("(function (Date) {\n" + block() + "\nvar st = { tab: 'rp_tonghop' }, session = { tenDangNhap: 'admin', vaiTro: 'admin' }, readOnly = false, SNAP_SKIP = {}, SC = { fingerprint: function () { return 'fp' } };\n" +
      "this.fp = " + m[1] + ".join('|'); }).call(this, FakeDate);", c);
    return c.fp;
  };
  assert.equal(fpAt(T0030), "rp_tonghop|admin|admin|0|2026-12-15|fp");
  assert.equal(fpAt(Date.UTC(2026, 11, 14, 23, 59)), fpAt(Date.UTC(2026, 11, 15, 0, 1)), "06:59 và 07:01 cùng một ngày → cùng khóa");
  assert.notEqual(fpAt(Date.UTC(2026, 11, 14, 16, 59)), fpAt(Date.UTC(2026, 11, 14, 17, 1)), "qua 0h giờ Việt Nam → khóa đổi");
});

test("NGAY-VN5 app-src không còn lấy ngày hôm nay theo giờ UTC", () => {
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.js$/.test(e.name)) files.push(p); });
  walk(path.join(ROOT, "app-src"));
  const bad = [];
  files.forEach((f) => {
    let inHelper = false; // bỏ qua chính tiện ích (cộng ngày theo lịch dùng getUTCDate có chủ đích)
    fs.readFileSync(f, "utf8").split(/\r?\n/).forEach((line, n) => {
      if (/DATE-VN-BEGIN/.test(line)) inHelper = true;
      if (/DATE-VN-END/.test(line)) inHelper = false;
      if (!inHelper && /new Date\(\)\.toISOString\(\)\.(slice|substr|substring)\(0, ?10\)|\.getUTC(FullYear|Month|Date|Day)\(/.test(line)) bad.push(path.relative(ROOT, f) + ":" + (n + 1));
    });
  });
  assert.deepEqual(bad, []);
});

test("NGAY-VN6 HRM dùng ngày Việt Nam cho dữ liệu hiện hành và báo cáo hết hạn hợp đồng", ({ mock }) => {
  const HRM = require("../../hr.js");
  mock.timers.enable({ apis: ["Date"], now: T0030 });
  const db = {
    nhanvien: [{ "Mã NV": "NV01", "Họ và tên": "Nhân viên thử nghiệm" }],
    canhan: [
      { "Mã NV": "NV01", "Hiệu lực từ": "2026-12-14", "Địa chỉ": "Địa chỉ cũ" },
      { "Mã NV": "NV01", "Hiệu lực từ": "2026-12-15", "Địa chỉ": "Địa chỉ mới" }
    ],
    hopdong: [{ "Mã NV": "NV01", "Số HĐLĐ": "HD01", "Ngày vào làm": "2026-12-01", "Ngày hết hạn": "2027-01-14" }]
  };
  assert.equal(HRM.today(), "2026-12-15");
  assert.equal(HRM.hienHanh(db, "NV01").cn["Địa chỉ"], "Địa chỉ mới");
  assert.equal(HRM.hienHanh(db, "NV01", "2026-12-14").cn["Địa chỉ"], "Địa chỉ cũ");
  assert.equal(HRM.reports(db).hethan(30)[0]["Còn (ngày)"], 30);
});

test("NGAY-VN7 ngày lập, nội dung và hậu tố tên file báo cáo nhân sự đổi cùng lúc qua 0h Việt Nam", () => {
  const OPS = require("../../core/reporting/ops-reports.js");
  const RH = require("../../core/reporting/report-html.js");
  const RX = require("../../ui/report-xlsx.js");
  const ExcelJS = require("../../exceljs.min.js");
  const appFunction = (name) => {
    const start = APP.indexOf("  function " + name + "(");
    const end = APP.indexOf("\n  }", start);
    assert.ok(start >= 0 && end > start, "thiếu " + name);
    return APP.slice(start, end + 4);
  };
  for (const [time, iso, label] of [
    [Date.UTC(2026, 11, 14, 16, 59, 59), "2026-12-14", "14/12/2026"],
    [Date.UTC(2026, 11, 14, 17, 0), "2026-12-15", "15/12/2026"],
  ]) {
    const c = { Date: fakeDate(time), OPS, congTy: () => ({}), session: null };
    const report = vm.runInNewContext(
      [block(), appFunction("dispVal"), 'function fmtDate(v) { return dispVal({ t: "date" }, v); }', appFunction("opsRowsVm"),
        'opsRowsVm("Báo cáo nhân sự", [{ "Mã NV": "NV01" }], "NhanSu")'].join("\n"),
      c
    );
    assert.equal(report.file + "_" + report.kyKey, "NhanSu_" + iso);
    const book = RX.build(ExcelJS, report);
    const headings = [];
    book.worksheets[0].eachRow((row) => row.eachCell((cell) => headings.push(cell.text)));
    assert.ok(headings.some((line) => line.includes("Tính đến ngày " + label)));
    assert.ok(headings.some((line) => line.includes("Ngày lập: " + label)));
    const html = RH.sheets({ title: report.title, ky: report.kyText, ngayLap: report.ngayLap, sheets: OPS.toSheets(report) });
    assert.ok(html.includes("Tính đến ngày " + label));
    assert.ok(html.includes("Ngày lập " + label));
  }
});
