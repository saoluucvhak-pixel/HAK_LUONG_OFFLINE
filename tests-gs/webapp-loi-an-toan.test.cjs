// Kiểm tra web app Apps Script cũ ở gốc repo không gửi stack trace về trình duyệt.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const nguon = fs.readFileSync(path.join(__dirname, '..', 'legacy', 'apps-script-web-cu', 'Webapp.gs'), 'utf8');

test('Webapp.gs không còn trả e.stack trong phản hồi', () => {
  assert.ok(!/loi:\s*[^\n]*e\.stack/.test(nguon), 'còn chỗ trả e.stack về trình duyệt');
});

test('lỗi khi gọi hàm gui* chỉ trả thông báo ngắn, stack ghi vào console.error', () => {
  const daGhi = [];
  const ctx = {
    console: { error: (x) => daGhi.push(String(x)) },
    HtmlService: {},
    PropertiesService: {},
    tinhBangLuong: () => { throw new Error('Thiếu dữ liệu tháng'); },
  };
  vm.createContext(ctx);
  vm.runInContext(nguon, ctx);
  const kq = ctx.guiTinhBangLuong(2026, 11, 'x');
  assert.strictEqual(kq.ok, false);
  assert.strictEqual(kq.loi, 'Thiếu dữ liệu tháng');
  assert.ok(!kq.loi.includes('at '), 'phản hồi không được có stack trace');
  assert.ok(daGhi.some((d) => d.includes('Thiếu dữ liệu tháng')), 'stack phải được ghi vào nhật ký');
});

test('cấu hình web app cũ chỉ cho chủ sở hữu truy cập, không còn ẩn danh', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'legacy', 'apps-script-web-cu', 'appsscript.json'), 'utf8'));
  assert.strictEqual(cfg.webapp.access, 'MYSELF');
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'appsscript.json')), 'gốc repo không còn cấu hình Apps Script');
});
