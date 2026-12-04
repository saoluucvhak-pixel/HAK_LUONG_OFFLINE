'use strict';
// Kiểm thử mục tiêu cho lỗi chập chờn "không thấy Trang chủ sau thiết lập Admin đầu tiên" (CI 04/12/2026: run 47352448839 job 145108974671, run 47352366357 job 145108715540).
// Ứng dụng chỉ cho MỘT phiên Electron mỗi lần (single-instance), nên chạy TUẦN TỰ legacy-upgrade.cjs (mỗi vòng một hồ sơ riêng) dưới TẢI CPU + ĐĨA nền
// để mô phỏng runner bận. In mọi dòng CHẨN ĐOÁN; thoát 1 nếu có vòng hỏng. Không chỉnh timeout, không bỏ assertion.
const cp = require('node:child_process'), path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const R = Math.max(1, +process.env.HAK_STRESS_ROUNDS || 30), LOAD = process.env.HAK_STRESS_LOAD === undefined ? os.cpus().length : +process.env.HAK_STRESS_LOAD;
const burners = [];
for (let i = 0; i < LOAD; i++) burners.push(cp.spawn(process.execPath, ['-e', "const fs=require('fs'),os=require('os'),p=require('path').join(os.tmpdir(),'hak-burn-'+process.pid);const b=Buffer.alloc(1<<20,7);for(;;){for(let i=0;i<2e6;i++)Math.sqrt(i);try{fs.writeFileSync(p,b);fs.unlinkSync(p)}catch(e){}}"], { stdio: 'ignore' }));
const c = cp.spawn(process.execPath, [path.join(__dirname, 'legacy-upgrade.cjs')], { env: { ...process.env, HAK_LEGACY_REPEAT: String(R) }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
c.on('exit', (code) => {
  burners.forEach((b) => { try { b.kill('SIGKILL'); } catch (e) { /* đã thoát */ } });
  const lines = out.split('\n'), ok = lines.filter((l) => /^\[vòng /.test(l) && !/Trang chủ sau -1 ms/.test(l)).length;
  console.log('tải nền: ' + LOAD + ' tiến trình; exit ' + code + '; vòng đạt ' + ok + '/' + R);
  if (code !== 0) console.log(lines.filter((l) => /CHẨN ĐOÁN|AssertionError|-1 ms|TimeoutError|Error:/.test(l)).slice(0, 8).join('\n').slice(0, 4000));
  console.log(code ? 'STRESS FAIL' : 'STRESS PASS ' + R + ' vòng');
  process.exitCode = code ? 1 : 0;
});
