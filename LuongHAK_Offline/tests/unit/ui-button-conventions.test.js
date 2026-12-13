// Quy ước nút dùng chung (design-system/README.md → Button conventions): cùng thao tác thì cùng nhãn, cùng kiểu trên mọi màn.
// "Hủy" màu đỏ ở một dòng (hủy chứng từ) là thao tác xóa, không phải nút đóng hộp thoại, nên được phép.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path");

const srcDir = path.join(__dirname, "../../app-src");
const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".js")).map((f) => path.join(srcDir, f))
  .concat(fs.readdirSync(path.join(srcDir, "screens")).filter((f) => f.endsWith(".js")).map((f) => path.join(srcDir, "screens", f)));
const calls = files.flatMap((file) => {
  const text = fs.readFileSync(file, "utf8"), out = [], re = /btn\("([^"]*)", "([a-z ]*)"/g;
  let m; while ((m = re.exec(text))) out.push({ file: path.relative(srcDir, file).split(path.sep).join("/"), label: m[1], cls: m[2].trim() });
  return out;
});
const where = (list) => list.map((c) => c.file + ": " + c.label + " [" + c.cls + "]").join("\n");

test("U-UI-BTN-01 nút Hủy / Đóng của hộp thoại dùng kiểu mặc định", () => {
  const bad = calls.filter((c) => (c.label === "Hủy" || c.label === "Đóng") && (c.cls === "pri" || c.cls === "ghost"));
  assert.deepStrictEqual(bad, [], where(bad));
});

// Ngoại lệ: nút thao tác NGAY TRONG DÒNG của bảng Kỳ lương đã chốt giữ nhãn ngắn "⬇ Excel" / "⬇ PDF"
// để dòng không quá rộng (E2E bấm nút này theo nhãn ngắn).
const ROW_ACTIONS = new Set(["screens/tabKyLuong.js: ⬇ Excel", "screens/tabKyLuong.js: ⬇ PDF"]);
test("U-UI-BTN-02 nút xuất trên thanh công cụ ghi rõ 'Xuất Excel' / 'Xuất PDF'", () => {
  const bad = calls.filter((c) => /^⬇ (Excel|PDF)$/.test(c.label) && !ROW_ACTIONS.has(c.file + ": " + c.label));
  assert.deepStrictEqual(bad, [], where(bad));
});

test("U-UI-BTN-03 nút xóa dòng / hủy phiếu nháp có màu cảnh báo", () => {
  const bad = calls.filter((c) => /^(Xóa|Xóa dòng|Hủy phiếu nháp)$/.test(c.label) && !c.cls.split(" ").includes("red"));
  assert.deepStrictEqual(bad, [], where(bad));
});

test("U-UI-BTN-04 nút thêm có dấu ＋ ở đầu để hiện icon", () => {
  const bad = calls.filter((c) => /^Thêm (dòng|vật tư|phiên bản|định mức)/.test(c.label));
  assert.deepStrictEqual(bad, [], where(bad));
  // Danh mục bảo hộ lao động: nút thêm định mức theo chức vụ giữ nhãn có ＋.
  assert.ok(calls.some((c) => c.file === "28-cap-phat.js" && c.label === "＋ Thêm định mức"), "thiếu nút ＋ Thêm định mức ở 28-cap-phat.js");
});

// alert() của Electron trên Windows có thể làm kẹt focus bàn phím sau khi đóng: màn Cấp phát & Phúc lợi dùng hộp thoại của app (cpNotice/modal/toast).
test("U-UI-BTN-05 màn Cấp phát & Phúc lợi không gọi alert()", () => {
  const bad = ["28-cap-phat.js", "29-cap-phat-bao-cao.js", "30-phuc-loi.js"].flatMap((name) => {
    const lines = fs.readFileSync(path.join(srcDir, name), "utf8").split("\n");
    return lines.map((line, i) => (/(^|[^\w.$])alert\s*\(/.test(line) ? name + ":" + (i + 1) : null)).filter(Boolean);
  });
  assert.deepStrictEqual(bad, [], bad.join("\n"));
});

test("U-UI-BTN-06 màn Công thức tiền lương không gọi alert()/confirm() — dùng uiNotice/uiConfirm trong app (v2.1.54)", () => {
  const lines = fs.readFileSync(path.join(srcDir, "15-cong-thuc-luong.js"), "utf8").split("\n");
  const bad = lines.map((line, i) => (/(^|[^\w.$])(alert|confirm)\s*\(/.test(line) ? "15-cong-thuc-luong.js:" + (i + 1) : null)).filter(Boolean);
  assert.deepStrictEqual(bad, [], bad.join("\n"));
  const helpers = fs.readFileSync(path.join(srcDir, "04-excel-nhap-lieu.js"), "utf8");
  assert.match(helpers, /function uiNotice\(message, title\)/);
  assert.match(helpers, /function uiConfirm\(message, onYes, opts\)/);
});
