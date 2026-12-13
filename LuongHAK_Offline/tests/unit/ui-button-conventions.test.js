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
  assert.match(helpers, /function uiNotice\(message, title(, opts)?\)/);
  assert.match(helpers, /function uiConfirm\(message, onYes, opts\)/);
});

// v2.1.55: chuyển alert()/confirm()/prompt() sang hộp thoại trong app (uiNotice/uiConfirm, lớp #uiask) theo từng cụm màn hình.
const NATIVE = /(^|[^\w.$])(alert|confirm|prompt)\s*\(/;
function nativeCalls(file) {
  return fs.readFileSync(file, "utf8").split("\n").map((line, i) => (!/^\s*\/\//.test(line) && NATIVE.test(line) ? path.basename(file) + ":" + (i + 1) : null)).filter(Boolean);
}
test("U-UI-BTN-07 Đợt 1 — nhập liệu, chứng từ, danh mục và màn công thức bổ trợ không gọi alert()/confirm()/prompt()", () => {
  const bad = ["04-excel-nhap-lieu.js", "07-bang-nhap-lieu.js", "06-danh-muc-sua.js"].map((n) => path.join(srcDir, n))
    .concat([path.join(__dirname, "../../ui/formula-master.js")]).flatMap(nativeCalls);
  assert.deepStrictEqual(bad, [], bad.join("\n"));
  // màn công thức bổ trợ nhận hộp thoại của app qua đối tượng phụ thuộc (không gọi thẳng hộp của trình duyệt)
  const deps = fs.readFileSync(path.join(srcDir, "11-cong-ty-huong-dan-danh-muc.js"), "utf8");
  assert.match(deps, /alert: function \(m\) \{ uiNotice\(m\); \}, ask: uiConfirm/);
});
test("U-UI-BTN-08 Đợt 2 — chốt kỳ, khôi phục & kiểm tra, đăng nhập & tài khoản không gọi alert()/confirm()/prompt()", () => {
  const bad = ["17-chot-ky.js", "25-khoi-phuc-kiem-tra.js", "26-dang-nhap-nguoi-dung.js"].map((n) => path.join(srcDir, n)).flatMap(nativeCalls);
  assert.deepStrictEqual(bad, [], bad.join("\n"));
});
test("U-UI-BTN-09 hộp hỏi trong app chồng lên hộp đang mở (không thay form đang nhập), Esc = Hủy, có dấu cho kiểm thử", () => {
  const helpers = fs.readFileSync(path.join(srcDir, "04-excel-nhap-lieu.js"), "utf8");
  const layer = helpers.slice(helpers.indexOf("function uiAskLayer("), helpers.indexOf("function uiNotice("));
  assert.ok(layer.length > 0, "phải có uiAskLayer");
  assert.doesNotMatch(layer, /\bmodal\(/, "hộp hỏi không được mở bằng modal() (sẽ xóa form đang mở)");
  assert.match(layer, /getElementById\("uiask"\)/);
  assert.match(layer, /e\.key === "Escape"/);
  assert.match(helpers, /data-ui-ask-ok/); assert.match(helpers, /data-ui-ask-cancel/);
  const css = fs.readFileSync(path.join(__dirname, "../../style.css"), "utf8");
  assert.match(css, /#uiask\{[^}]*z-index:1300/);
  assert.match(css, /#uiask\.hide\{display:none\}/);
});
test("U-UI-BTN-10 mọi kịch bản E2E nghe hộp thoại đều nạp cầu nối hộp hỏi trong app (tests/e2e/ui-dialogs.cjs)", () => {
  const dir = path.join(__dirname, "../e2e");
  const bad = fs.readdirSync(dir).filter((f) => /\.(c?js)$/.test(f) && f !== "ui-dialogs.cjs")
    .filter((f) => { const t = fs.readFileSync(path.join(dir, f), "utf8"); return /on\(\s*["']dialog["']/.test(t) && !/require\("\.\/ui-dialogs\.cjs"\)/.test(t); });
  assert.deepStrictEqual(bad, [], bad.join("\n"));
});
