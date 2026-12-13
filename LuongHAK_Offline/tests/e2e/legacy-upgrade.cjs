'use strict';
require("./ui-dialogs.cjs"); // hộp Thông báo/Xác nhận trong app (#uiask) phát lại thành sự kiện "dialog" — v2.1.55
// Nâng cấp từ dữ liệu cũ (không schemaVersion, tiền dạng "500.000", kỳ chốt kiểu cũ) → thiết lập quản trị viên lần đầu → Trang chủ.
// Lặp HAK_LEGACY_REPEAT lần (mặc định 10), mỗi lần một hồ sơ MỚI, để bắt lỗi chập chờn (từng thấy 1 lần hỏng trên runner Windows ở PR #83: không thấy nút Trang chủ).
// Mỗi vòng ghi nhật ký chẩn đoán của tiến trình chính (HAK_DEBUG_SAVE): với mỗi lần lưu, bản nền giao diện gửi (base), phiên bản kho lúc đó (now) và có bị từ chối không (stale).
// Điều kiện đạt của mỗi vòng: KHÔNG có STALE_BASE giả ở lần chạy đầu; Trang chủ hiện ra (chờ theo TRẠNG THÁI, không chờ cố định); dữ liệu cũ nguyên vẹn.
require('./harness-env.cjs');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict');
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const REPEAT = Math.max(1, +process.env.HAK_LEGACY_REPEAT || 10);
const legacy = { nhanvien: [{ 'Mã NV': 'NV001', 'Họ và tên': 'Cũ', 'Trạng thái': 'Đang làm việc', 'Số CCCD': '49090001234' }], psluong: [{ 'Ngày hạch toán': '28/09/2026', 'Mã NV': 'NV001', 'Thưởng': '500.000' }], kyluong: [{ ky: '2026-08', ngayChot: '2026-09-01T00:00:00.000Z', ghiChu: '', kq: { bangluong: [{ 'Mã NV': 'NV001', 'Họ và tên': 'Cũ', 'Thực lĩnh': 1000000, 'Tổng thu nhập': 1000000 }], bhxh: [], tncn: [], canhbao: [] } }] };

async function once(k) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hak-legacy-upgrade-')), dbg = path.join(dir, 'save-debug.jsonl');
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(legacy));
  let app;
  try {
    app = await _electron.launch({ executablePath: process.env.ELECTRON_PATH || require('electron'), args: ['--no-sandbox', path.resolve(__dirname, '../..')], env: { ...process.env, HAK_USER_DATA: dir, HAK_NO_SHELL: '1', HAK_DEBUG_SAVE: dbg } });
    const w = await app.firstWindow(), errors = [], dialogs = [];
    w.on('dialog', (d) => { dialogs.push(d.type() + ': ' + d.message().slice(0, 160)); d.accept(); });
    w.on('pageerror', (e) => errors.push(e.message));
    await w.waitForSelector('#main > *');
    const sig0 = await w.evaluate(() => window.hakStore.sig());
    for (const [f, v] of [['cty', 'Test'], ['ma', 'TEST'], ['u', 'admin'], ['n', 'Admin'], ['p', 'Admin2026test'], ['p2', 'Admin2026test']]) await w.fill('#main input[data-f=' + f + ']', v);
    await w.click('#main button.big');
    try { await w.waitForSelector('[data-recovery]', { timeout: 30000 }); }
    catch (e) { // lỗi kiểm thử hay lỗi ứng dụng? ghi chẩn đoán TRƯỚC khi đóng app (ảnh đã che dữ liệu, trạng thái, log)
      const st = await w.evaluate(() => { const o = {}; try { const l = window.hakStore.load(); o.loadOk = !!(l && l.ok); o.sig = window.hakStore.sig(); const d = l && l.text ? JSON.parse(l.text) : {}; o.accounts = (d.nguoidung || []).length; o.mode = d.accessSettings ? d.accessSettings.mode : null; } catch (x) { o.err = String(x.message).slice(0, 160); } o.h2 = (document.querySelector('#top h2') || {}).innerText || ''; o.text = (document.querySelector('#main') || document.body).innerText.slice(0, 600); return o; }).catch((x) => ({ evalError: String(x.message).slice(0, 160) }));
      await w.evaluate(() => { document.querySelectorAll('input').forEach((i) => { i.value = '••••'; }); document.querySelectorAll('#main, #top, #nav').forEach((x) => { x.style.filter = 'blur(8px)'; }); }).catch(() => {});
      const shots = process.env.HAK_E2E_SHOTS || os.tmpdir();
      await w.screenshot({ path: path.join(shots, 'legacy-upgrade-FAIL-round-' + Date.now() + '.png') }).catch(() => {});
      const logFile = path.join(shots, 'legacy-upgrade-FAIL-' + Date.now() + '.json');
      fs.writeFileSync(logFile, JSON.stringify({ state: st.text ? { ...st, text: st.text.replace(/\d{6,}/g, '######') } : st, dialogs: dialogs.map((x) => x.replace(/\d{6,}/g, '######')), errors, saves: fs.existsSync(dbg) ? fs.readFileSync(dbg, 'utf8').slice(-4000) : '' }, null, 1));
      console.log('[CHẨN ĐOÁN] ' + logFile + ' ' + JSON.stringify(st).replace(/\d{6,}/g, '######').slice(0, 700));
      throw e;
    }
    await w.click('.dlg footer button.pri');
    const t0 = Date.now();
    let homeMs = -1;
    try { await w.waitForSelector('#nav button[data-k=home]', { timeout: 20000 }); homeMs = Date.now() - t0; } catch (e) { /* ghi nhận bên dưới */ }
    const saves = fs.existsSync(dbg) ? fs.readFileSync(dbg, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
    const sigEnd = await w.evaluate(() => window.hakStore.sig()).catch(() => '?');
    console.log('[vòng ' + k + '/' + REPEAT + '] sig đầu=' + sig0 + ' sig cuối=' + sigEnd + ' Trang chủ sau ' + homeMs + ' ms; lưu: ' + saves.map((s) => s.base + '→' + s.now + (s.stale ? ' STALE' : '')).join(' | ') + '; hộp thoại: ' + JSON.stringify(dialogs));
    assert.equal(saves.filter((s) => s.stale).length, 0, 'STALE_BASE giả ở lần chạy đầu: ' + JSON.stringify(saves));
    assert.deepEqual(errors, [], 'No renderer errors after setup');
    let diag = '';
    if (homeMs < 0) { // chẩn đoán nguyên nhân gốc của lỗi chập chờn: trạng thái auth, số tài khoản trong kho theo main, tiêu đề màn hình, ảnh chụp
      diag = await w.evaluate(async () => { const o = {}; try { o.auth = window.hakStore.authState(); } catch (e) { o.auth = 'ERR ' + e.message; } try { const l = window.hakStore.load(); o.loadOk = !!(l && l.ok); const d = l && l.text ? JSON.parse(l.text) : {}; o.accounts = (d.nguoidung || []).length; o.keys = Object.keys(d).length; o.sig = window.hakStore.sig(); } catch (e) { o.load = 'ERR ' + e.message; } o.h2 = (document.querySelector('#top h2') || {}).innerText; o.nav = !!document.querySelector('#nav'); o.dlg = document.querySelectorAll('.dlg').length; o.uiask = document.querySelectorAll('#uiask .uiask-item').length; return JSON.stringify(o); }).catch((e) => 'diag lỗi ' + e.message);
      await w.screenshot({ path: path.join(process.env.HAK_E2E_SHOTS || os.tmpdir(), 'legacy-upgrade-fail-' + k + '.png') }).catch(() => {});
      diag = ' | CHẨN ĐOÁN: ' + diag + ' | saves=' + JSON.stringify(saves) + ' | errors=' + JSON.stringify(errors);
    }
    assert.ok(homeMs >= 0, 'Trang chủ không hiện sau 20 s' + diag + '; hộp thoại: ' + JSON.stringify(dialogs) + ' | màn hình: ' + (await w.locator('#main').innerText().catch(() => '?')).slice(0, 200));
    assert.equal(await w.locator('#nav button[data-k=home]').count(), 1);
    const disk = JSON.parse(fs.readFileSync(path.join(dir, 'data.json'), 'utf8'));
    assert.equal(disk.psluong[0]['Thưởng'], '500000');
    assert.equal(disk.nhanvien[0]['Số CCCD'], '049090001234');
    assert.equal(disk.psluong[0]['Ngày hạch toán'], '2026-09-28');
    assert.deepEqual(disk.kyluong, legacy.kyluong);
    return homeMs;
  } finally { if (app) await app.close().catch(() => {}); }
}

(async () => {
  const ms = [];
  for (let k = 1; k <= REPEAT; k++) ms.push(await once(k));
  console.log('PASS exact legacy fixture: migration, old closed payroll, setup and Dashboard (' + REPEAT + '/' + REPEAT + ' vòng; Trang chủ sau ' + Math.min(...ms) + '–' + Math.max(...ms) + ' ms)');
})().catch((e) => { console.error(e); process.exitCode = 1; });
