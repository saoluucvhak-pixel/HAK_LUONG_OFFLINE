'use strict';
require("./ui-dialogs.cjs"); // hộp Thông báo/Xác nhận trong app (#uiask) phát lại thành sự kiện "dialog" — v2.1.55
// Ca riêng cho lỗi "không hiện mã khôi phục sau khi tạo Admin đầu tiên" (legacy-upgrade.cjs, vòng 5 trên Windows).
// Mỗi vòng: hồ sơ dữ liệu SẠCH và thư mục giấy phép thử SẠCH riêng (không dùng chung trạng thái giữa các vòng).
// Nếu vòng hỏng: TRƯỚC KHI đóng app, lưu ảnh đã che dữ liệu, trạng thái renderer/kho (chỉ số lượng, không nội dung), log tiến trình chính và sự kiện console/dialog.
// Thoát 1 nếu có vòng hỏng. Không tăng timeout, không bỏ kiểm tra.
require('./harness-env.cjs');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process'), assert = require('node:assert/strict');
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const ROOT = path.resolve(__dirname, '../..');
const ROUNDS = Math.max(1, +process.env.HAK_PROBE_ROUNDS || 10);
const OUT = process.env.HAK_PROBE_OUT || path.join(os.tmpdir(), 'hak-probe-out');
fs.mkdirSync(OUT, { recursive: true });
const legacy = { nhanvien: [{ 'Mã NV': 'NV001', 'Họ và tên': 'Cũ', 'Trạng thái': 'Đang làm việc', 'Số CCCD': '49090001234' }], psluong: [{ 'Ngày hạch toán': '28/09/2026', 'Mã NV': 'NV001', 'Thưởng': '500.000' }], kyluong: [{ ky: '2026-08', ngayChot: '2026-09-01T00:00:00.000Z', ghiChu: '', kq: { bangluong: [{ 'Mã NV': 'NV001', 'Họ và tên': 'Cũ', 'Thực lĩnh': 1000000, 'Tổng thu nhập': 1000000 }], bhxh: [], tncn: [], canhbao: [] } }] };
// Giấy phép thử riêng cho từng vòng: sinh bằng đúng script provisioning của CI
function provisionLicense(dir) {
  const out = cp.execFileSync(process.execPath, [path.join(ROOT, 'scripts/license-test-provision.cjs'), '--dir', dir], { cwd: ROOT, encoding: 'utf8' });
  const env = {};
  for (const line of out.split('\n')) { const m = /^export (\w+)=(.*)$/.exec(line); if (m) env[m[1]] = JSON.parse(m[2]); }
  if (!env.HAK_LICENSE_DIR || !env.HAK_LICENSE_TEST_PUBKEY) throw new Error('provisioning không trả đủ biến môi trường');
  return env;
}
const sharedLic = {};
const mask = (s) => String(s || '').replace(/\d{6,}/g, '######');
async function round(k) {
  const tag = 'round-' + k, dir = path.join(OUT, tag), dbg = path.join(dir, 'save-debug.jsonl');
  fs.mkdirSync(dir, { recursive: true });
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-data-')), lic = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-lic-'));
  fs.writeFileSync(path.join(data, 'data.json'), JSON.stringify(legacy));
  // HAK_PROBE_SHARED_LICENSE=1: như legacy-upgrade.cjs (một thư mục giấy phép dùng chung cho mọi vòng, đặt một lần từ CI)
  const licEnv = process.env.HAK_PROBE_SHARED_LICENSE === '1' ? (sharedLic.env || (sharedLic.env = provisionLicense(fs.mkdtempSync(path.join(os.tmpdir(), 'probe-shared-lic-'))))) : provisionLicense(lic);
  const events = [], procOut = [];
  let app;
  try {
    app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require('electron'), args: ['--no-sandbox', ROOT],
      env: { ...process.env, ...licEnv, HAK_USER_DATA: data, HAK_NO_SHELL: '1', HAK_DEBUG_SAVE: dbg } });
    const pr = app.process(); if (pr && pr.stdout) pr.stdout.on('data', (d) => procOut.push('[main-out] ' + d)); if (pr && pr.stderr) pr.stderr.on('data', (d) => procOut.push('[main-err] ' + d));
    const w = await app.firstWindow();
    w.on('dialog', (d) => { events.push('dialog ' + d.type() + ': ' + mask(d.message()).slice(0, 300)); d.accept(); });
    w.on('pageerror', (e) => events.push('pageerror: ' + mask(e.message).slice(0, 400)));
    w.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') events.push('console.' + m.type() + ': ' + mask(m.text()).slice(0, 300)); });
    await w.waitForSelector('#main > *');
    // v2.1.53: thông báo "Đã nâng cấp dữ liệu" là hộp của app (không còn alert()); ghi lại rồi đóng như hộp alert trước đây.
    if (await w.waitForSelector('#modal [data-cp-notice]', { timeout: 1500 }).then(() => true, () => false)) {
      events.push('notice: ' + mask(await w.locator('#modal [data-cp-notice]').innerText()).slice(0, 300));
      await w.click('#modal .dlg button:has-text("Đóng")');
    }
    const sig0 = await w.evaluate(() => window.hakStore.sig());
    for (const [f, v] of [['cty', 'Test'], ['ma', 'TEST'], ['u', 'admin'], ['n', 'Admin'], ['p', 'Admin2026test'], ['p2', 'Admin2026test']]) await w.fill('#main input[data-f=' + f + ']', v);
    await w.click('#main button.big');
    let shown = true;
    try { await w.waitForSelector('[data-recovery]', { timeout: 30000 }); }
    catch (e) {
      shown = false;
      // 1) chẩn đoán trạng thái TRƯỚC khi đóng app
      const state = await w.evaluate(async () => {
        const o = {};
        try { o.authState = window.hakStore.authState(); } catch (x) { o.authState = 'ERR ' + x.message; }
        try { o.sig = window.hakStore.sig(); } catch (x) { o.sig = 'ERR ' + x.message; }
        try { const l = window.hakStore.load(); o.loadOk = !!(l && l.ok); o.loadError = l && l.error ? String(l.error).slice(0, 200) : ''; const d = l && l.text ? JSON.parse(l.text) : {}; o.keys = Object.keys(d).length; o.accounts = (d.nguoidung || []).length; o.accessSettings = d.accessSettings ? d.accessSettings.mode : null; o.congty = (d.congty || []).length; } catch (x) { o.load = 'ERR ' + x.message; }
        o.h2 = (document.querySelector('#top h2') || {}).innerText || '';
        o.dialogs = document.querySelectorAll('.dlg').length; o.hasRecovery = !!document.querySelector('[data-recovery]');
        o.errorText = [...document.querySelectorAll('.err, .error, #error, .warn, .toast')].map((x) => x.innerText).join(' | ').slice(0, 400);
        return o;
      }).catch((x) => ({ evalError: String(x.message).slice(0, 200) }));
      const body = await w.evaluate(() => (document.querySelector('#main') || document.body).innerText.slice(0, 1200)).catch(() => '');
      // 2) ảnh đã che dữ liệu (ô nhập, văn bản) trước khi chụp
      await w.evaluate(() => { document.querySelectorAll('input').forEach((i) => { i.value = '••••'; }); document.querySelectorAll('#main, #top, #nav').forEach((e) => { e.style.filter = 'blur(8px)'; }); }).catch(() => {});
      await w.screenshot({ path: path.join(dir, 'FAIL-masked.png') }).catch(() => {});
      fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ round: k, sig0, state, bodyMasked: mask(body) }, null, 1));
      fs.writeFileSync(path.join(dir, 'events.log'), events.join('\n') + '\n');
      fs.writeFileSync(path.join(dir, 'main.log'), procOut.join('').slice(-20000));
      if (fs.existsSync(dbg)) fs.copyFileSync(dbg, path.join(dir, 'save-debug.jsonl'));
      console.log('[round ' + k + '] KHÔNG HIỆN MÃ KHÔI PHỤC. state=' + JSON.stringify(state).slice(0, 500));
    }
    if (shown) {
      const sig = await w.evaluate(() => window.hakStore.sig()).catch(() => '?');
      fs.writeFileSync(path.join(dir, 'events.log'), events.join('\n') + '\n');
      console.log('[round ' + k + '] PASS: mã khôi phục hiện; sig=' + sig);
    }
    return shown;
  } finally { if (app) await app.close().catch(() => {}); }
}
(async () => {
  const bad = [];
  for (let k = 1; k <= ROUNDS; k++) { const ok = await round(k); if (!ok) bad.push(k); }
  console.log(bad.length ? 'PROBE FAIL rounds: ' + bad.join(',') : 'PROBE PASS ' + ROUNDS + '/' + ROUNDS + ' vòng');
  process.exitCode = bad.length ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
