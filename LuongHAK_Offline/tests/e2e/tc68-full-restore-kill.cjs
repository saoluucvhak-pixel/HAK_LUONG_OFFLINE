'use strict';
// TC-68 — Full Restore đầu-cuối có KILL THẬT (dữ liệu giả, tiến trình thật, không mô phỏng).
// Với mỗi điểm dừng: tiến trình con chạy main/restore.js rồi bị SIGKILL; tiến trình cha MỞ LẠI kho, gọi recover(), rồi kiểm:
//  • không có nửa-tài-sản (chứng từ / mẫu OCR đúng 0 hoặc đúng gói), không trùng; nhật ký ở trạng thái cuối hợp lệ;
//  • dữ liệu sống: hoàn tác → như trước khôi phục; roll-forward → đúng dữ liệu của gói; không có dữ liệu lai;
//  • thư mục tạm không còn phiên dở; chạy lại khôi phục cùng gói cho đúng số lượng (không nhân đôi).
// Ca sai công ty (MST gói ≠ công ty đang mở) bị chặn ở lớp kiểm gói TRƯỚC mọi ghi.
// Chạy: node tests/e2e/tc68-full-restore-kill.cjs   (Linux và Windows; thoát 1 nếu có ca FAIL)
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
const ROOT = path.resolve(__dirname, "../..");
// HAK_APP_ROOT: mã ứng dụng cần kiểm (EXE đóng gói: <cài đặt>/resources/app.asar). HAK_NODE_EXE: chạy tiến trình con bằng chính EXE đó (ELECTRON_RUN_AS_NODE).
const APP = process.env.HAK_APP_ROOT || ROOT, NODE_EXE = process.env.HAK_NODE_EXE || process.execPath;
const { createSqliteStorage } = require(path.join(APP, "main/sqlite-storage.js"));
const { createVault } = require(path.join(APP, "main/documents"));
const { createStore } = require(path.join(APP, "main/ocr-library.js"));
const FB = require(path.join(APP, "main/fullbackup")), { createRestorer } = require(path.join(APP, "main/restore"));
const S = require(path.join(ROOT, "tests/fixtures/synth-digits.js"));
const CHILD = path.join(ROOT, "tests/fixtures/tc68-restore-child.cjs");
const results = []; const ok = (n, c, x) => { results.push(!!c); console.log((c ? "PASS " : "FAIL ") + n + (!c && x ? " — " + String(x).slice(0, 400) : "")); };
const bb = (a, b, c, d) => ({ x0: a, y0: b, x1: c, y1: d });
const base = fs.mkdtempSync(path.join(os.tmpdir(), "tc68-"));
const dirs = (root) => ({ ud: path.join(root, "ud"), docs: path.join(root, "documents"), lib: path.join(root, "lib"), live: path.join(root, "ud", "data.sqlite") });

function buildPackage() {
  const root = path.join(base, "source"); let n = 0;
  const v = createVault(path.join(root, "documents"), { now: () => new Date(2026, 9, 13, 9, 0, 0), rand: () => "R" + String(++n).padStart(5, "0") });
  const a = v.add(Buffer.from("anh bang cong".repeat(500)), { name: "bang-cong.png" }), b = v.add(Buffer.from("%PDF phieu luong"), { name: "phieu.pdf" });
  const lib = createStore(path.join(root, "lib"), { spoolDir: path.join(root, "spool") });
  ["1", "7", "3"].forEach((l, i) => { const im = S.render(l, S.prng(i + 1)); lib.record({ raw: im.g, clean: im.g, w: im.w, h: im.h, cellType: "digit", docId: a.id, page: 1, bbox: bb(i * 50, 0, i * 50 + 40, 60), before: "", after: l, employeeId: "NV00" + (i + 1), period: "2026-10", source: "tc68" }); });
  const data = { schemaVersion: 2, congty: [{ "Tên công ty": "Công ty TC68", "Mã số thuế": "0100000001" }], nhanvien: [{ "Mã NV": "NV001", "Họ và tên": "Nguyễn Văn Á" }, { "Mã NV": "NV002" }], chamcong: [{ "Kỳ": "2026-09", "Mã NV": "NV001", "01": "1" }], kyluong: [{ "Kỳ": "2026-08", chot: true }], chungtu: [{ id: a.id, ten: "bang-cong.png" }] };
  const dataText = JSON.stringify(data);
  const pkg = FB.create({ dataText, vault: v, ocrLib: lib, destDir: path.join(root, "out"), mst: "0100000001" });
  if (pkg.status !== "SUCCESS") throw new Error("không tạo được gói nguồn: " + JSON.stringify(pkg).slice(0, 300));
  return { file: pkg.file, dataText, docCount: 2, sampleCount: 3, mst: "0100000001" };
}
const PRE_LIVE = JSON.stringify({ schemaVersion: 2, congty: [{ "Tên công ty": "Công ty TC68", "Mã số thuế": "0100000001" }], nhanvien: [{ "Mã NV": "NV999", "Họ và tên": "Dữ liệu trước khôi phục" }] });
const snapAssets = (d) => ({ docs: createVault(d.docs, {}).list().map((x) => x.id).sort(), samples: createStore(d.lib, { spoolDir: path.join(path.dirname(d.docs), "spool") }).verify().samples });
const withLive = (d, fn) => { const st = createSqliteStorage(d.ud, { exportDelayMs: 600000 }); try { return fn(st); } finally { try { st.close(); } catch (e) { /* đã đóng */ } } };
const liveRead = (d) => withLive(d, (st) => { const r = st.load(); return r.ok === false ? "<LOAD_FAIL " + r.error + ">" : JSON.stringify(JSON.parse(r.text)); });
const canon = (text) => JSON.stringify(JSON.parse(text));
function fresh(root) { const d = dirs(root); fs.mkdirSync(d.ud, { recursive: true }); fs.mkdirSync(d.docs, { recursive: true }); fs.mkdirSync(d.lib, { recursive: true }); withLive(d, (st) => { if (st.save(PRE_LIVE) !== true) throw new Error("không ghi được dữ liệu sống vào SQLite"); }); return d; }
function child(d, pkg, killAt) {
  const r = cp.spawnSync(NODE_EXE, ["--no-warnings", CHILD, d.ud, pkg.file, killAt, d.docs, d.lib, d.live], { encoding: "utf8", timeout: 120000, env: Object.assign({}, process.env, { HAK_APP_ROOT: APP }, NODE_EXE !== process.execPath ? { ELECTRON_RUN_AS_NODE: "1" } : {}) });
  return r;
}
const killed = (r) => (process.platform === "win32" ? r.status !== 0 && r.status !== null : r.signal === "SIGKILL");
function reopen(d) {
  const v = createVault(d.docs, { now: () => new Date(2026, 9, 13, 9, 0, 0) }), lib = createStore(d.lib, { spoolDir: path.join(path.dirname(d.docs), "spool") });
  return createRestorer({ userData: d.ud, getVault: () => v, getOcrLib: () => lib, readData: () => { const r = withLive(d, (st) => st.load()); return { ok: r.ok !== false, text: r.text }; }, maxSchema: 5 });
}
const journalState = (d) => { const f = path.join(d.ud, "restore-journal.json"); if (!fs.existsSync(f)) return null; try { return JSON.parse(fs.readFileSync(f, "utf8")).state; } catch (e) { return "UNREADABLE"; } };
const stagingLeft = (d) => { const s = path.join(d.ud, "restore-staging"); try { return fs.readdirSync(s).filter((x) => /^RS-/.test(x)).length; } catch (e) { return 0; } };

const pkg = buildPackage();
ok("Nguồn: gói sao lưu giả lập tạo thành công (2 chứng từ, 3 mẫu OCR, MST " + pkg.mst + ")", fs.existsSync(pkg.file));

// Ma trận điểm kill. "rollback" = chưa thay dữ liệu sống; "forward" = đã thay dữ liệu sống theo gói.
const cases = [
  ["journal:1", "rollback", "sau ghi nhật ký STAGED đầu tiên, chưa commit tài sản nào"],
  ["asset:1", "rollback", "giữa ghi tài sản: tệp chứng từ đầu tiên đã tạo rỗng"],
  ["asset:3", "rollback", "giữa ghi tài sản: đã ghi một phần mẫu OCR"],
  ["journal:2", "rollback", "sau nhật ký ASSETS_DONE, dữ liệu sống CHƯA thay"],
  ["swap", "forward", "sau ASSETS_DONE và sau khi dữ liệu sống đã thay"],
  ["postcheck", "forward", "sau postcheck, trước finish"]
];
for (const [killAt, expect, label] of cases) {
  const d = fresh(path.join(base, "run-" + killAt.replace(":", "-")));
  const r = child(d, pkg, killAt);
  ok("[" + killAt + "] tiến trình con bị SIGKILL đúng lúc (" + label + ")", killed(r), "exit=" + r.status + " signal=" + r.signal + " out=" + (r.stdout || "").slice(0, 200) + " err=" + (r.stderr || "").slice(0, 200));
  const rs = reopen(d); const rec = rs.recover();
  ok("[" + killAt + "] mở lại kho: recover() không báo nhật ký bị chặn", !!rec && rec.ok !== false, JSON.stringify(rec).slice(0, 300));
  const a = snapAssets(d), live = liveRead(d);
  const st = journalState(d);
  if (expect === "rollback") {
    ok("[" + killAt + "] hoàn tác: không còn chứng từ/mẫu OCR nào (không nửa tài sản)", a.docs.length === 0 && a.samples === 0, JSON.stringify(a));
    ok("[" + killAt + "] hoàn tác: dữ liệu sống giữ nguyên như trước khôi phục", live === canon(PRE_LIVE), live.slice(0, 120));
    ok("[" + killAt + "] nhật ký ở trạng thái kết thúc hợp lệ (đã hoàn tác, chưa commit, hoặc đã xóa)", st === null || st === "ROLLED_BACK" || st === "STAGED", "state=" + st);
  } else {
    ok("[" + killAt + "] roll-forward: đủ đúng " + pkg.docCount + " chứng từ và " + pkg.sampleCount + " mẫu OCR, không trùng", a.docs.length === pkg.docCount && a.samples === pkg.sampleCount, JSON.stringify(a));
    ok("[" + killAt + "] roll-forward: dữ liệu sống bằng đúng dữ liệu của gói", live === canon(pkg.dataText), live.slice(0, 120));
    ok("[" + killAt + "] nhật ký ở trạng thái DONE", st === "DONE", "state=" + st);
  }
  ok("[" + killAt + "] không còn phiên dở trong thư mục tạm", stagingLeft(d) === 0, "còn " + stagingLeft(d));
  // Chạy lại khôi phục cùng gói sau sự cố: không được nhân đôi (đối chiếu số lượng đúng)
  const r2 = rs.stage(pkg.file);
  if (r2.ok) { const c2 = rs.commitAssets(r2.rid); if (c2.ok) { withLive(d, (st) => st.save(r2.text)); rs.postcheck(r2.rid); rs.finish(r2.rid); } }
  const a2 = snapAssets(d);
  ok("[" + killAt + "] khôi phục lại sau sự cố: đúng số lượng, không nhân đôi", a2.docs.length === pkg.docCount && a2.samples === pkg.sampleCount, JSON.stringify(a2) + " stage=" + (r2.ok ? "ok" : r2.error));
}

// Đối chứng: không kill thì khôi phục đầy đủ (đảm bảo ca kill không tự làm hỏng luồng)
{ const d = fresh(path.join(base, "run-none")); const r = child(d, pkg, "none"); ok("[none] đối chứng: chạy hết không kill thành công", r.status === 0 && /DONE/.test(r.stdout || ""), (r.stdout || "") + (r.stderr || "").slice(0, 200));
  const a = snapAssets(d); ok("[none] đối chứng: đủ 2 chứng từ và 3 mẫu OCR", a.docs.length === 2 && a.samples === 3, JSON.stringify(a)); }

// Ca sai công ty: gói của MST khác công ty đang mở → bị chặn ở lớp kiểm gói, không có ghi nào.
{ const d = fresh(path.join(base, "run-wrongco")); const before = JSON.stringify(snapAssets(d));
  const v = FB.inspect(pkg.file, createVault(d.docs, {}), { expectedMst: "0999999999" });
  const blocked = v && v.problems && v.problems.some((p) => /khác công ty|chặn khôi phục chéo/.test(p));
  ok("[wrongco] gói MST 0100000001 khi công ty đang mở MST 0999999999 → bị chặn trước khi ghi", !!blocked, JSON.stringify(v && v.problems));
  ok("[wrongco] không có ghi nào vào kho chứng từ / OCR", JSON.stringify(snapAssets(d)) === before); }

const failed = results.filter((x) => !x).length;
console.log(failed ? "TC68 FAIL " + failed + "/" + results.length : "TC68 PASS " + results.length + " kiểm tra");
process.exitCode = failed ? 1 : 0;
