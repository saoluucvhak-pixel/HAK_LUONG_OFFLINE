'use strict';
// Kiểm thử mục tiêu cho lỗi chập chờn "không thấy Trang chủ sau thiết lập Admin đầu tiên" (CI 04/12/2026: run 47352448839 job 145108974671, run 47352366357 job 145108715540).
// Chạy K tiến trình legacy-upgrade.cjs SONG SONG (tạo tải CPU/đĩa như runner bận), mỗi tiến trình lặp R vòng, mỗi vòng một hồ sơ riêng.
// In mọi dòng CHẨN ĐOÁN; thoát 1 nếu có vòng hỏng. Không chỉnh timeout, không bỏ assertion.
const cp = require('node:child_process'), path = require('node:path');
const K = Math.max(1, +process.env.HAK_STRESS_PARALLEL || 3), R = Math.max(1, +process.env.HAK_STRESS_ROUNDS || 15);
const one = (i) => new Promise((resolve) => {
  const c = cp.spawn(process.execPath, [path.join(__dirname, 'legacy-upgrade.cjs')], { env: { ...process.env, HAK_LEGACY_REPEAT: String(R) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
  c.on('exit', (code) => resolve({ i, code, out }));
});
(async () => {
  const res = await Promise.all(Array.from({ length: K }, (_, i) => one(i + 1)));
  let bad = 0;
  for (const r of res) {
    const lines = r.out.split('\n'), pass = lines.filter((l) => /^\[vòng /.test(l) && !/Trang chủ sau -1 ms/.test(l)).length;
    console.log('== tiến trình ' + r.i + ': exit ' + r.code + ', vòng đạt ' + pass + '/' + R);
    if (r.code !== 0) { bad++; console.log(lines.filter((l) => /CHẨN ĐOÁN|AssertionError|vòng \d+\/\d+\] .*-1 ms|TimeoutError|Error:/.test(l)).slice(0, 8).join('\n').slice(0, 3500)); }
  }
  console.log(bad ? 'STRESS FAIL ' + bad + '/' + K : 'STRESS PASS ' + K + 'x' + R + ' vòng');
  process.exitCode = bad ? 1 : 0;
})();
