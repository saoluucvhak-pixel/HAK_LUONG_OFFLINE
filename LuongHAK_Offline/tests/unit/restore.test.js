"use strict";
// V8 P0-6: khôi phục theo giao dịch — PRECHECK → STAGING → VERIFY → COMMIT → POSTCHECK, hoàn tác, chống ZIP slip / bomb / gói bị sửa
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { createVault } = require("../../main/documents"), { createStore } = require("../../main/ocr-library.js");
const FB = require("../../main/fullbackup"), Z = require("../../main/zip"), { createRestorer } = require("../../main/restore");
const S = require("../fixtures/synth-digits.js");
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rs-"));
const bb = (a, b, c, d) => ({ x0: a, y0: b, x1: c, y1: d });

function source() {
  const root = tmp(); let n = 0;
  const v = createVault(path.join(root, "documents"), { now: () => new Date(2026, 9, 13, 9, 0, 0), rand: () => "R" + String(++n).padStart(5, "0") });
  const a = v.add(Buffer.from("anh bang cong".repeat(500)), { name: "bang-cong.png" }), b = v.add(Buffer.from("%PDF phieu"), { name: "phieu.pdf" });
  const lib = createStore(path.join(root, "lib"), { spoolDir: path.join(root, "spool") });
  ["1", "7", "3"].forEach((l, i) => { const im = S.render(l, S.prng(i + 1)); lib.record({ raw: im.g, clean: im.g, w: im.w, h: im.h, cellType: "digit", docId: a.id, page: 1, bbox: bb(i * 50, 0, i * 50 + 40, 60), before: "", after: l, employeeId: "NV00" + (i + 1) }); });
  const data = { schemaVersion: 2, nhanvien: [{ "Mã NV": "NV001", "Họ và tên": "Nguyễn Văn Á" }, { "Mã NV": "NV002" }], chamcong: [{ "Kỳ": "2026-09", "Mã NV": "NV001", "01": "1" }], kyluong: [{ "Kỳ": "2026-08", chot: true }], chungtu: [{ id: a.id }, { id: b.id }] };
  const dataText = JSON.stringify(data);
  const pkg = FB.create({ dataText, vault: v, ocrLib: lib, destDir: path.join(root, "out") });
  assert.equal(pkg.status, "SUCCESS");
  return { root, v, lib, a, b, data, dataText, pkg };
}
function target(over) {
  const root = tmp(), userData = path.join(root, "ud"); fs.mkdirSync(userData);
  const t = { root, userData, v: createVault(path.join(root, "documents")), lib: createStore(path.join(root, "lib"), { spoolDir: path.join(root, "spool") }), live: null };
  t.rs = createRestorer(Object.assign({ userData, getVault: () => t.v, getOcrLib: () => t.lib, readData: () => (t.live == null ? { ok: false } : { ok: true, text: t.live }), maxSchema: 5 }, over || {}));
  return t;
}
const snap = (t) => JSON.stringify({ docs: t.v.list().map((d) => d.id).sort(), lib: t.lib.lib.size(), log: fs.existsSync(path.join(t.lib.root, "library.jsonl")) ? fs.statSync(path.join(t.lib.root, "library.jsonl")).size : 0 });

test("U-RS-01 gói tốt: STAGING+VERIFY đạt, KHÔNG đổi gì ở kho chứng từ / thư viện OCR cho tới khi commit", () => {
  const s = source(), t = target(), before = snap(t);
  const r = t.rs.stage(s.pkg.file);
  assert.equal(r.ok, true, r.error); assert.deepEqual(r.phases.map((p) => p.name), ["PRECHECK", "STAGING", "VERIFY"]); assert.ok(r.phases.every((p) => p.ok));
  assert.equal(snap(t), before); assert.equal(r.text, s.dataText); assert.equal(r.ocr.samples, 3);
});

test("U-RS-02 commit + postcheck + finish: chứng từ & thư viện OCR về đủ, nhật ký DONE, thư mục tạm sạch, khóa ghi mở lại", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  const c = t.rs.commitAssets(r.rid); assert.equal(c.ok, true, c.error); assert.equal(c.docs.added, 2); assert.equal(c.ocr.addedSamples, 3);
  assert.equal(t.rs.busy(), true);
  assert.equal(t.rs.restoring(), true);
  assert.equal(t.rs.writeBlockReason(), "");
  t.live = s.dataText;
  const p = t.rs.postcheck(r.rid); assert.equal(p.ok, true, JSON.stringify(p.checks));
  t.rs.finish(r.rid); assert.equal(t.rs.busy(), false);
  assert.equal(JSON.parse(fs.readFileSync(t.rs.journalFile, "utf8")).state, "DONE");
  assert.equal(fs.readdirSync(path.join(t.userData, "restore-staging")).length, 0);
  assert.ok(t.v.verify().every((x) => x.status === "ok")); assert.equal(t.lib.verify().ok, true); assert.equal(t.lib.lib.edits().length, 3);
});

test("U-RS-03 gói bị sửa 1 byte (chứng từ / data / thư viện): PRECHECK từ chối, thư mục tạm không để lại, kho nguyên", () => {
  const s = source(), good = fs.readFileSync(s.pkg.file), z = Z.openZip(s.pkg.file);
  const targets = z.entries.filter((e) => /^documents\/.*\.png$/.test(e.name) || e.name === "data.json" || e.name === "ocr_library/library.jsonl"); z.close();
  targets.forEach((e, i) => {
    const bad = Buffer.from(good); bad[e.offset + 30 + Buffer.byteLength(e.name) + 3] ^= 0xFF; const f = path.join(s.root, "bad" + i + ".zip"); fs.writeFileSync(f, bad);
    const t = target(), before = snap(t), r = t.rs.stage(f); assert.equal(r.ok, false, e.name); assert.equal(r.phase, "PRECHECK"); assert.equal(snap(t), before);
    const sd = path.join(t.userData, "restore-staging"); assert.ok(!fs.existsSync(sd) || fs.readdirSync(sd).length === 0);
  });
});

test("U-RS-04 thiếu ảnh mẫu OCR / thiếu thư viện trong gói: từ chối", () => {
  const s = source(), z = Z.openZip(s.pkg.file), strip = (pred, name) => {
    const w = Z.createWriter(path.join(s.root, name)); z.entries.forEach((e) => { if (!pred(e.name)) w.addBuffer(e.name, z.readBuffer(e)); }); w.finish(); return path.join(s.root, name); };
  const noImg = strip((n) => /^ocr_library\/images\//.test(n) && n.endsWith("0.png") || /^ocr_library\/images\/[0-9a-f]{2}\/[0-9a-f]{63}[0-4]\.png$/.test(n), "noimg.zip");
  const noLib = strip((n) => n === "ocr_library/library.jsonl", "nolib.zip"); z.close();
  [noImg, noLib].forEach((f) => { const t = target(), r = t.rs.stage(f); assert.equal(r.ok, false); });
});

test("U-RS-05 ZIP slip: tên mục '../' bị từ chối ngay khi mở; bomb: tỉ lệ nén / tổng dung lượng vượt giới hạn bị từ chối", () => {
  const dir = tmp(), f = path.join(dir, "s.zip"), w = Z.createWriter(f); w.addBuffer("xx/evil.txt", Buffer.from("x")); w.finish();
  const b = fs.readFileSync(f); let s0 = b.toString("latin1"); s0 = s0.split("xx/evil.txt").join("../evil.txt"); fs.writeFileSync(f, Buffer.from(s0, "latin1"));
  assert.throws(() => Z.openZip(f), /không an toàn/);
  const g = path.join(dir, "bomb.zip"), w2 = Z.createWriter(g); w2.addBuffer("zeros.bin", Buffer.alloc(8 * 1048576)); w2.finish();
  assert.throws(() => Z.openZip(g, { maxRatio: 100 }), /ZIP bomb/); assert.throws(() => Z.openZip(g, { maxTotalBytes: 1048576 }), /ZIP bomb/);
  Z.openZip(g, { maxRatio: 100000 }).close(); // nới giới hạn thì mở được
});

test("U-RS-06 lỗi giữa chừng khi commit: tự hoàn tác — chứng từ vừa thêm biến mất, thư viện OCR về đúng kích thước cũ, chứng từ có sẵn không bị đụng", () => {
  const s = source(), t = target(); const keep = t.v.add(Buffer.from("co san"), { name: "cu.pdf" });
  const imx = S.render("5", S.prng(9)); t.lib.record({ raw: imx.g, clean: imx.g, w: imx.w, h: imx.h, cellType: "digit", docId: "OLD", page: 1, bbox: bb(0, 0, 9, 9), before: "", after: "5" });
  const before = snap(t), r = t.rs.stage(s.pkg.file); assert.equal(r.ok, true);
  const real = t.v.importDoc; let k = 0; t.v.importDoc = (m, b) => { if (++k === 2) throw new Error("đĩa đầy giả lập"); return real(m, b); };
  const c = t.rs.commitAssets(r.rid); assert.equal(c.ok, false); assert.equal(c.rolledBack, true);
  assert.equal(snap(t), before); assert.ok(t.v.find(keep.id)); assert.equal(t.rs.busy(), false);
  assert.equal(JSON.parse(fs.readFileSync(t.rs.journalFile, "utf8")).state, "ROLLED_BACK");
});

test("U-RS-07 postcheck hỏng (dữ liệu sau khi ghi thiếu dòng) → ok:false; rollback() đưa tài sản về như cũ", () => {
  const s = source(), t = target(), before = snap(t), r = t.rs.stage(s.pkg.file); t.rs.commitAssets(r.rid);
  t.live = JSON.stringify(Object.assign({}, s.data, { nhanvien: [] }));
  const p = t.rs.postcheck(r.rid); assert.equal(p.ok, false); assert.ok(p.checks.some((c) => !c.ok));
  assert.equal(t.rs.rollback(r.rid).ok, true); assert.equal(snap(t), before); assert.equal(t.rs.busy(), false);
});

test("U-RS-08 khởi động lại giữa chừng: COMMITTING → hoàn tác; ASSETS_DONE + dữ liệu đã thay → giữ nguyên (roll-forward)", () => {
  const s = source(), t = target(), before = snap(t), r = t.rs.stage(s.pkg.file); t.rs.commitAssets(r.rid);
  const t2 = target(); t2.v = t.v; t2.lib = t.lib; t2.userData = t.userData;
  const rs2 = createRestorer({ userData: t.userData, getVault: () => t.v, getOcrLib: () => t.lib, readData: () => ({ ok: true, text: "{}" }) });
  assert.match(rs2.recover().note, /hoàn tác/); assert.equal(snap(t), before);
  // roll-forward
  const rsA = createRestorer({ userData: t.userData, getVault: () => t.v, getOcrLib: () => t.lib, readData: () => ({ ok: false }) }); const r2 = rsA.stage(s.pkg.file); assert.equal(rsA.commitAssets(r2.rid).ok, true);
  const rs3 = createRestorer({ userData: t.userData, getVault: () => t.v, getOcrLib: () => t.lib, readData: () => ({ ok: true, text: s.dataText }) });
  assert.match(rs3.recover().note, /roll-forward/); assert.equal(t.v.list().length, 2);
});

test("TC-68 journal không hợp lệ khóa restore và giữ nguyên bằng chứng", (ctx) => {
  const validRecord = { rid: "RS-20261201123000-ABCDE", state: "COMMITTING", at: "2026-12-01T12:30:00.000Z", dataSha: "a".repeat(64), candidateDocIds: [], ocrPos: { log: 0, lay: 0 }, newImages: [] };
  const outsideVault = { ...validRecord, candidateDocIds: [path.join("outside", "marker")] };
  for (const input of ["{", JSON.stringify(outsideVault), JSON.stringify({ ...validRecord, ocrPos: { log: -1, lay: 0 } })]) {
    const dir = tmp(); ctx.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const stage = path.join(dir, "restore-staging", validRecord.rid);
    fs.mkdirSync(stage, { recursive: true });
    const evidence = path.join(stage, "fixture"); fs.writeFileSync(evidence, "staging evidence");
    const untouched = () => assert.fail("Không được mở tài sản hoặc dữ liệu khi nhật ký hỏng");
    const rs = createRestorer({ userData: dir, getVault: untouched, getOcrLib: untouched, readData: untouched });
    fs.writeFileSync(rs.journalFile, input);
    assert.equal(rs.recover().ok, false);
    assert.equal(rs.busy(), true);
    assert.equal(rs.restoring(), false);
    assert.match(rs.writeBlockReason(), /Nhật ký khôi phục không hợp lệ/);
    for (const result of [rs.stage("fixture"), rs.commitAssets(validRecord.rid), rs.rollback(validRecord.rid), rs.postcheck(validRecord.rid), rs.finish(validRecord.rid), rs.discard(validRecord.rid)]) assert.equal(result.ok, false);
    assert.equal(fs.readFileSync(rs.journalFile, "utf8"), input);
    assert.equal(fs.readFileSync(evidence, "utf8"), "staging evidence");
  }
});

test("TC-68 journal quá giới hạn hoặc qua liên kết bị từ chối trước khi đọc tài sản", (ctx) => {
  const dir = tmp(); ctx.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const untouched = () => assert.fail("Không được mở tài sản của nhật ký ngoài allowlist");
  const create = () => createRestorer({ userData: dir, getVault: untouched, getOcrLib: untouched, readData: untouched });
  const rs = create(), excess = 16 * 1048576 + 1;
  fs.writeFileSync(rs.journalFile, "evidence"); fs.truncateSync(rs.journalFile, excess);
  assert.equal(rs.recover().ok, false);
  assert.equal(fs.statSync(rs.journalFile).size, excess);
  fs.unlinkSync(rs.journalFile);
  const outside = path.join(dir, "fixture-outside-journal.json"); fs.writeFileSync(outside, "linked evidence");
  try { fs.symlinkSync(outside, rs.journalFile, "file"); }
  catch (err) { if (process.platform !== "win32" || !["EPERM", "EACCES"].includes(err.code)) throw err; return; }
  assert.equal(create().recover().ok, false);
  assert.equal(fs.lstatSync(rs.journalFile).isSymbolicLink(), true);
  assert.equal(fs.readFileSync(outside, "utf8"), "linked evidence");
});

test("U-RS-09 dữ liệu đã có: chứng từ trùng → same; khác nội dung cùng mã → giữ bản cũ; mẫu OCR đã có không nhân đôi; chạy lại 2 lần không trùng", () => {
  const s = source(), t = target();
  let r = t.rs.stage(s.pkg.file); t.rs.commitAssets(r.rid); t.live = s.dataText; assert.equal(t.rs.finish(r.rid).ok, true);
  r = t.rs.stage(s.pkg.file); const c = t.rs.commitAssets(r.rid); assert.equal(c.docs.added, 0); assert.equal(c.docs.same, 2); assert.equal(c.ocr.addedSamples, 0); assert.equal(t.rs.finish(r.rid).ok, true);
  assert.equal(t.lib.lib.size(), 3); assert.equal(t.lib.lib.edits().length, 3);
  const m = t.v.find(s.b.id); fs.writeFileSync(t.v.pathOf(s.b.id), "KHAC"); m.sha256 = "0".repeat(64);
  r = t.rs.stage(s.pkg.file); assert.deepEqual(r.conflicts, [s.b.id]); const c2 = t.rs.commitAssets(r.rid); assert.deepEqual(c2.docs.conflict, [s.b.id]); assert.equal(t.rs.finish(r.rid).ok, true);
  assert.equal(fs.readFileSync(t.v.pathOf(s.b.id), "utf8"), "KHAC");
});

test("U-RS-10 schema mới hơn app → từ chối; gói MỘT PHẦN cần xác nhận riêng; thiếu dung lượng → từ chối", () => {
  const s = source(); const t = target({ maxSchema: 1 }); const r = t.rs.stage(s.pkg.file); assert.equal(r.ok, false); assert.match(r.error, /schema/);
  const t2 = target({ statfs: () => ({ bavail: 1, bsize: 512 }) }); const r2 = t2.rs.stage(s.pkg.file); assert.equal(r2.ok, false); assert.match(r2.error, /dung lượng/);
  fs.unlinkSync(s.v.pathOf(s.b.id)); const part = FB.create({ dataText: s.dataText, vault: s.v, ocrLib: s.lib, destDir: path.join(s.root, "p"), allowPartial: true }); assert.equal(part.status, "PARTIAL");
  const t3 = target(), r3 = t3.rs.stage(part.file); assert.equal(r3.ok, false); assert.equal(r3.needsPartialAck, true);
  const r4 = t3.rs.stage(part.file, { acceptPartial: true }); assert.equal(r4.ok, true); assert.equal(r4.partial, true);
});

test("U-RS-11 khôi phục sang thư mục/ổ khác (kho chứng từ & thư viện OCR ở đường dẫn tùy chọn): đủ và nguyên vẹn", () => {
  const s = source(), alt = tmp(), t = target(); t.v = createVault(path.join(alt, "D", "KhoChungTu")); t.lib = createStore(path.join(alt, "D", "ThuVienOCR"), { spoolDir: path.join(t.root, "sp") });
  const r = t.rs.stage(s.pkg.file); assert.equal(r.ok, true, r.error); assert.equal(t.rs.commitAssets(r.rid).ok, true); t.live = s.dataText; assert.equal(t.rs.finish(r.rid).ok, true);
  assert.equal(t.v.list().length, 2); assert.ok(t.v.verify().every((x) => x.status === "ok")); assert.equal(t.lib.verify().ok, true);
});

test("U-RS-12 (V9) POSTCHECK so NỘI DUNG: sửa 1 ô công / đổi tổng thực lĩnh snapshot kỳ chốt dù số dòng giữ nguyên → không đạt", () => {
  const DD = require("../../main/data-digest");
  const base = { nhanvien: [{ "Mã NV": "A", "Họ và tên": "An" }], chamcong: [{ "Kỳ": "2026-09", "Mã NV": "A", "01": "1" }], ocr_ten: [], chungtu_lienket: [],
    kyluong: [{ ky: "2026-09", version: 2, kq: { bangluong: [{ "Mã NV": "A", "Tổng thu nhập": 10000000, "Thực lĩnh": 9000000 }] } }] };
  const exp = DD.digest(base);
  assert.deepEqual(DD.compare(exp, DD.digest(JSON.parse(JSON.stringify(base)))), [], "bản sao y hệt (khác thứ tự khóa) phải khớp");
  const reordered = JSON.parse(JSON.stringify(base)); reordered.nhanvien[0] = { "Họ và tên": "An", "Mã NV": "A" };
  assert.deepEqual(DD.compare(exp, DD.digest(reordered)), [], "thứ tự khóa không làm lệch");
  const c1 = JSON.parse(JSON.stringify(base)); c1.chamcong[0]["01"] = "0,5";
  assert.match(DD.compare(exp, DD.digest(c1)).join(), /chamcong: nội dung khác/);
  const c2 = JSON.parse(JSON.stringify(base)); c2.kyluong[0].kq.bangluong[0]["Thực lĩnh"] = 9000001;
  assert.ok(DD.compare(exp, DD.digest(c2)).some((x) => /kỳ chốt 2026-09#v2: tổng snapshot khác/.test(x)));
  const c3 = JSON.parse(JSON.stringify(base)); c3.kyluong = [];
  assert.ok(DD.compare(exp, DD.digest(c3)).some((x) => /kyluong|kỳ chốt/.test(x)));
});
test("U-RS-13 (V9) Full Backup ghi digest vào manifest; khôi phục sai nội dung (cùng số dòng) bị POSTCHECK bắt", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file); t.rs.commitAssets(r.rid);
  const live = JSON.parse(s.dataText); live.nhanvien[0]["Họ và tên"] = "Người khác"; t.live = JSON.stringify(live);
  const p = t.rs.postcheck(r.rid); assert.equal(p.ok, false);
  assert.ok(p.checks.some((c) => /nội dung dữ liệu lương/.test(c.name) && !c.ok && /nhanvien/.test(c.detail)), JSON.stringify(p.checks));
  t.live = s.dataText; assert.equal(t.rs.postcheck(r.rid).ok, true); t.rs.rollback(r.rid);
});

test("U-RS-14 (V9) không chạy 2 lần khôi phục đồng thời: stage thứ 2 trong lúc COMMIT bị từ chối; commit lần 2 cùng phiên bị từ chối", () => {
  const s = source(), t = target(), r1 = t.rs.stage(s.pkg.file), r2 = t.rs.stage(s.pkg.file);
  assert.equal(r1.ok, true); assert.equal(r2.ok, true, "chuẩn bị song song được, nhưng chỉ một phiên được COMMIT");
  assert.equal(t.rs.commitAssets(r1.rid).ok, true);
  const again = t.rs.commitAssets(r2.rid); assert.equal(again.ok, false, "phiên thứ 2 không được commit khi phiên 1 đang chạy");
  const st3 = t.rs.stage(s.pkg.file); assert.equal(st3.ok, false); assert.match(st3.error, /khác chưa kết thúc/);
  t.live = s.dataText; assert.equal(t.rs.postcheck(r1.rid).ok, true); t.rs.finish(r1.rid);
  assert.equal(t.rs.busy(), false);
});


test("TC-68 restore phase guards preserve active staging and reject terminal rollback", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(r.ok, true);
  const stagedJournal = fs.readFileSync(t.rs.journalFile, "utf8");
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.rollback(r.rid).ok, false);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), stagedJournal);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  const activeJournal = fs.readFileSync(t.rs.journalFile, "utf8");
  assert.equal(t.rs.discard(r.rid).ok, false);
  assert.equal(t.rs.finish("wrong-rid").ok, false);
  assert.equal(t.rs.busy(), true);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), activeJournal);
  t.live = s.dataText;
  assert.equal(t.rs.postcheck(r.rid).ok, true);
  assert.equal(t.rs.finish(r.rid).ok, true);
  const done = fs.readFileSync(t.rs.journalFile, "utf8"), assets = snap(t);
  assert.equal(t.rs.rollback(r.rid).ok, false);
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), done);
  assert.equal(snap(t), assets);
});

test("TC-68 finish verifies persisted business data before DONE", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  const journal = fs.readFileSync(t.rs.journalFile, "utf8");
  assert.equal(t.rs.finish(r.rid).ok, false);
  const changed = JSON.parse(s.dataText);
  changed.nhanvien[0]["Họ và tên"] = "Sai nội dung";
  t.live = JSON.stringify(changed);
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.busy(), true);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), journal);
  t.live = s.dataText;
  assert.equal(t.rs.finish(r.rid).ok, true);
  assert.equal(t.rs.busy(), false);
});

test("TC-68 finish rejects staging tampering even if live data matches tampered staging", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  const journal = fs.readFileSync(t.rs.journalFile, "utf8");
  const stagedFile = path.join(path.dirname(t.rs.journalFile), "restore-staging", r.rid, "data.json");
  const original = fs.readFileSync(stagedFile);
  const changed = JSON.parse(original.toString("utf8"));
  changed.nhanvien[0]["Họ và tên"] = "Staging bị sửa";
  t.live = JSON.stringify(changed);
  fs.writeFileSync(stagedFile, t.live);
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.busy(), true);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), journal);
  fs.writeFileSync(stagedFile, original);
  t.live = s.dataText;
  assert.equal(t.rs.finish(r.rid).ok, true);
});

test("TC-68 reject modified staging before asset commit and postcheck before commit", () => {
  const s = source(), t = target(), before = snap(t), r = t.rs.stage(s.pkg.file);
  assert.equal(r.ok, true);
  assert.equal(t.rs.postcheck(r.rid).ok, false);
  const journal = fs.readFileSync(t.rs.journalFile, "utf8");
  const file = path.join(path.dirname(t.rs.journalFile), "restore-staging", r.rid, "data.json");
  const original = fs.readFileSync(file);
  fs.appendFileSync(file, " ");
  assert.equal(t.rs.commitAssets(r.rid).ok, false);
  assert.equal(snap(t), before);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), journal);
  assert.equal(t.rs.busy(), false);
  fs.writeFileSync(file, original);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  assert.equal(t.rs.rollback(r.rid).ok, true);
  assert.equal(snap(t), before);
});

test("TC-68 finish rejects unexpected business tables in persisted data", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  const changed = JSON.parse(s.dataText);
  changed.unexpectedBusinessTable = [{ id: "unexpected" }];
  t.live = JSON.stringify(changed);
  const journal = fs.readFileSync(t.rs.journalFile, "utf8");
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.busy(), true);
  assert.equal(fs.readFileSync(t.rs.journalFile, "utf8"), journal);
  t.live = s.dataText;
  assert.equal(t.rs.finish(r.rid).ok, true);
});

test("TC-68 verify every document before finish, including the second document", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  t.live = s.dataText;
  const originalRead = t.v.read.bind(t.v);
  t.v.read = id => id === s.b.id ? { ok: true, data: Buffer.from("changed") } : originalRead(id);
  assert.equal(t.rs.postcheck(r.rid).ok, false);
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.busy(), true);
  t.v.read = originalRead;
  assert.equal(t.rs.finish(r.rid).ok, true);
});

test("TC-68 finish rejects corruption of a non-first OCR image", () => {
  const s = source(), t = target(), r = t.rs.stage(s.pkg.file);
  assert.equal(t.rs.commitAssets(r.rid).ok, true);
  t.live = s.dataText;
  const samples = t.lib.lib.list();
  assert.ok(samples.length > 1);
  const hash = samples[1].pngSha, read = t.lib.readImage.bind(t.lib);
  t.lib.readImage = h => h === hash ? Buffer.from("corrupt") : read(h);
  assert.equal(t.rs.postcheck(r.rid).ok, false);
  assert.equal(t.rs.finish(r.rid).ok, false);
  assert.equal(t.rs.busy(), true);
  t.lib.readImage = read;
  assert.equal(t.rs.finish(r.rid).ok, true);
});

test("TC-68 tệp chứng từ bị ngắt giữa chừng (có tệp, chưa có siêu dữ liệu) được khôi phục lại đúng, không bị EEXIST; tệp khác nội dung thì từ chối, không đè", () => {
  const crypto = require("crypto");
  const v = createVault(path.join(tmp(), "documents"), {});
  const buf = Buffer.from("%PDF-1.4 noi dung day du");
  const m = { id: "DOC-202610-13090000-R00009", sha256: crypto.createHash("sha256").update(buf).digest("hex"), name: "phieu.pdf", ext: "pdf", size: buf.length, addedAt: new Date().toISOString() };
  assert.equal(v.importDoc(m, buf).status, "added");
  // Dấu vết lần ghi bị ngắt ngay sau khi tạo tệp: tệp còn 0 byte, không có siêu dữ liệu
  const info = v.filesOf(m.id); fs.unlinkSync(info.side); fs.truncateSync(info.file, 0);
  const reopened = createVault(v.root(), {});   // mở lại kho như khi app khởi động
  assert.equal(reopened.importDoc(m, buf).status, "added", "phải khôi phục được, không EEXIST");
  assert.deepEqual(fs.readFileSync(reopened.filesOf(m.id).file), buf);
  assert.ok(fs.existsSync(reopened.filesOf(m.id).side));
  // Tệp khác nội dung, không có siêu dữ liệu → từ chối, giữ nguyên
  const other = Buffer.from("noi dung khac han");
  const m2 = Object.assign({}, m, { id: "DOC-202610-13090000-R00010", sha256: crypto.createHash("sha256").update(other).digest("hex"), size: other.length });
  const f2 = path.join(v.root(), "202610", m2.id + ".pdf"); fs.mkdirSync(path.dirname(f2), { recursive: true }); fs.writeFileSync(f2, Buffer.from("KHAC"));
  const r3 = reopened.importDoc(m2, other);
  assert.equal(r3.ok, false); assert.match(r3.error, /không ghi đè/);
  assert.equal(fs.readFileSync(f2, "utf8"), "KHAC");
});
