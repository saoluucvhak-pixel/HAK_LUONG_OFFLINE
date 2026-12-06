'use strict';
// TC-68 SOURCE: real SQLite and app restore modules. No installed EXE or production licence.
const assert = require("node:assert/strict"), crypto = require("node:crypto"), fs = require("node:fs");
const os = require("node:os"), path = require("node:path"), cp = require("node:child_process");
const { createVault } = require("../../main/documents");
const { createStore } = require("../../main/ocr-library");
const { createSqliteStorage } = require("../../main/sqlite-storage");
const { createRestorer } = require("../../main/restore");
const { decode, TABLES } = require("../../main/year-archive");
const FB = require("../../main/fullbackup");
const S = require("../fixtures/synth-digits");
const CHILD = path.join(__dirname, "../fixtures/tc68-restore-child.cjs");
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const BASE = fs.mkdtempSync(path.join(os.tmpdir(), "tc68-sqlite-"));
const setup = (n) => {
  const ud = path.join(BASE, n), docs = path.join(ud, "documents"), lib = path.join(ud, "lib"), year = path.join(ud, "year-archives");
  fs.mkdirSync(ud, { recursive: true });
  return { ud, docs, lib, year };
};
const openAssets = (d) => ({
  v: createVault(d.docs, {}),
  o: createStore(d.lib, { spoolDir: path.join(d.ud, "spool") })
});
const db = (d) => createSqliteStorage(d.ud, { exportSync: true });
const doc = (s) => {
  const l = s.load(); assert.equal(l.ok, true, JSON.stringify(l)); assert.ok(l.text);
  return JSON.parse(l.text);
};
const put = (s, data) => assert.equal(s.save(JSON.stringify(data)), true);
const status = (d) => {
  const f = path.join(d.ud, "restore-journal.json");
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")).state : null;
};
const uid = (a, b) => a.id.localeCompare(b.id);
const signature = (d) => {
  const { v, o } = openAssets(d);
  const documents = v.list().sort(uid).map(({ id }) => {
    const x = v.read(id); assert.equal(x.ok, true, JSON.stringify(x));
    return [id, sha(x.data)];
  });
  assert.equal(o.verify().ok, true, "OCR image digests and history must be valid");
  const images = o.files().filter((f) => f.rel.endsWith(".png"))
    .sort((a, b) => a.rel.localeCompare(b.rel)).map((f) => [f.rel, sha(fs.readFileSync(f.abs))]);
  const samples = o.lib.list().sort(uid);
  const history = o.lib.edits().sort(uid);
  return { documents, images, samples, history };
};
const makeRestorer = (d, s) => {
  const { v, o } = openAssets(d);
  return createRestorer({ userData: d.ud, getVault: () => v, getOcrLib: () => o, readData: s.load, maxSchema: 5 });
};
const payroll = (mst = "0100000001") => ({
  schemaVersion: 3,
  congty: [{ "Tên công ty": "Công ty TC68", "Mã số thuế": mst }],
  nhanvien: [{ "Mã NV": "NV999", "Họ và tên": "Bản trước khôi phục" }]
});
function fixture() {
  const d = setup("source"), { v, o } = openAssets(d), s = db(d);
  const a = v.add(Buffer.from("anh bang cong".repeat(500)), { name: "bang-cong.png" });
  const b = v.add(Buffer.from("%PDF phieu luong"), { name: "phieu.pdf" });
  assert.equal(a.ok, true); assert.equal(b.ok, true);
  ["1", "7", "3"].forEach((n, i) => {
    const im = S.render(n, S.prng(i + 1));
    o.record({ raw: im.g, clean: im.g, w: im.w, h: im.h, cellType: "digit",
      docId: a.id, page: 1, bbox: { x0: i * 50, y0: 0, x1: i * 50 + 40, y1: 60 },
      before: "", after: n, employeeId: "NV00" + (i + 1), period: "2026-10", source: "tc68" });
  });
  const archived = Object.fromEntries(TABLES.map(t => [t, []]));
  const payload = { format: "HAK-YEAR-ARCHIVE", version: 1, year: 2025, data: archived, context: { fixture: "TC-68" } };
  const yearBytes = Buffer.from(JSON.stringify({ payload, sha256: sha(JSON.stringify(payload)) }));
  assert.equal(decode(yearBytes).year, 2025);
  const yearName = "year-2025-" + "1".repeat(32) + ".json";
  fs.mkdirSync(d.year, { recursive: true }); fs.writeFileSync(path.join(d.year, yearName), yearBytes);
  const value = {
    ...payroll(), nhanvien: [{ "Mã NV": "NV001", "Họ và tên": "Nguyễn Văn Á" }, { "Mã NV": "NV002" }],
    chamcong: [{ "Kỳ": "2026-09", "Mã NV": "NV001", "01": "1" }],
    kyluong: [{ "Kỳ": "2026-08", chot: true }], chungtu: [{ id: a.id, ten: "bang-cong.png" }],
    _yearArchives: [{ year: 2025, file: yearName, sha256: sha(yearBytes), active: true }]
  };
  put(s, value);
  // Generate Full Backup from reopened SQLite, not the secondary JSON export.
  s.close();
  const reopened = db(d);
  let expected, p;
  try {
    expected = doc(reopened);
    p = FB.create({ dataText: reopened.load().text, vault: v, ocrLib: o,
      yearArchiveDir: d.year, destDir: path.join(d.ud, "out"), mst: "0100000001" });
  } finally { reopened.close(); }
  assert.equal(p.status, "SUCCESS", JSON.stringify(p));
  const assets = signature(d);
  assert.equal(assets.documents.length, 2); assert.equal(assets.samples.length, 3);
  assert.equal(assets.images.length, 3);
  return { file: p.file, expected, assets, yearName, yearSha: sha(yearBytes) };
}
function child(d, pkg, phase) {
  return new Promise((resolve, reject) => {
    const marker = path.join(d.ud, "tc68-barrier.json"), nonce = crypto.randomUUID();
    const proc = cp.spawn(process.execPath, [CHILD, d.ud, pkg.file, phase, d.docs, d.lib, marker, nonce],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let output = "", err = "", reason = "", found = null, killed = false;
    proc.stdout.on("data", b => { output += b; });
    proc.stderr.on("data", b => { err += b; });
    const poll = setInterval(() => {
      if (found || reason || phase === "none" || !fs.existsSync(marker)) return;
      try {
        found = JSON.parse(fs.readFileSync(marker, "utf8"));
        assert.deepEqual([found.pid, found.nonce, found.phase], [proc.pid, nonce, phase]);
        killed = proc.kill("SIGKILL");
        assert.equal(killed, true, "Parent could not terminate the intended child");
      } catch (e) {
        reason = String(e); proc.kill("SIGKILL"); // cleanup only, never a PASS
      }
    }, 15);
    const timeout = setTimeout(() => { reason = "Timed out waiting for exact crash barrier or exit"; proc.kill("SIGKILL"); }, 60000);
    const cleanup = () => { clearInterval(poll); clearTimeout(timeout); };
    proc.on("error", (error) => { cleanup(); reject(error); });
    proc.on("close", (code, signal) => {
      cleanup();
      if (reason) return reject(Error(reason));
      if (phase === "none" ? code === 0 && signal === null && /^DONE /m.test(output)
          : found && killed && code === null && signal === "SIGKILL") resolve(found);
      else reject(Error("Unexpected child outcome: " + JSON.stringify({ phase, code, signal, found, killed, output, stderr: err.slice(-1800) })));
    });
  });
}
function prep(d, data) {
  const s = db(d);
  try { put(s, data); assert.equal(fs.readFileSync(s.dbFile).subarray(0, 16).toString("ascii"), "SQLite format 3\x00"); }
  finally { s.close(); }
}
function checkFull(d, s, p) {
  assert.deepEqual(doc(s), p.expected, "SQLite payroll including ownership/year refs must equal source");
  assert.deepEqual(signature(d), p.assets, "documents, OCR image hashes and OCR records must match");
  assert.deepEqual(fs.readdirSync(d.year), [p.yearName], "no duplicate Year Archive");
  const archive = fs.readFileSync(path.join(d.year, p.yearName));
  assert.equal(sha(archive), p.yearSha); assert.equal(decode(archive).year, 2025);
  assert.equal(status(d), "DONE");
}
function retry(d, s, r, p) {
  const st = r.stage(p.file); assert.equal(st.ok, true, JSON.stringify(st));
  const cm = r.commitAssets(st.rid); assert.equal(cm.ok, true, JSON.stringify(cm));
  assert.equal(s.save(st.text), true);
  const pc = r.postcheck(st.rid); assert.equal(pc.ok, true, JSON.stringify(pc));
  const fn = r.finish(st.rid); assert.equal(fn.ok, true, JSON.stringify(fn));
  assert.equal(fs.readdirSync(path.join(d.ud, "restore-staging")).length, 0);
}
async function main() {
  const p = fixture();
  const scenarios = [
    ["journal:STAGED", "STAGED", "STAGED", false],
    ["journal:COMMITTING", "COMMITTING", "ROLLED_BACK", false],
    ["document-open", "COMMITTING", "ROLLED_BACK", false],
    ["year-open", "COMMITTING", "ROLLED_BACK", false],
    ["ocr-image", "COMMITTING", "ROLLED_BACK", false],
    ["journal:ASSETS_DONE", "ASSETS_DONE", "ROLLED_BACK", false],
    ["sqlite-saved", "ASSETS_DONE", "DONE", true],
    ["postcheck", "ASSETS_DONE", "DONE", true]
  ];
  for (const [phase, atKill, after, forward] of scenarios) {
    const d = setup("case-" + phase.replace(/:/g, "-"));
    prep(d, payroll());
    const pristine = signature(d);
    const m = await child(d, p, phase);
    assert.equal(m.state, atKill);
    assert.equal(status(d), atKill);
    const s = db(d);
    try {
      const r = makeRestorer(d, s), rc = r.recover();
      assert.notEqual(rc.ok, false, JSON.stringify(rc));
      assert.equal(status(d), after);
      assert.equal(fs.readdirSync(path.join(d.ud, "restore-staging")).length, 0);
      if (forward) checkFull(d, s, p);
      else {
        assert.deepEqual(doc(s), payroll(), "no payroll/year ref carried over on rollback");
        assert.deepEqual(signature(d), pristine, "rollback preserves document and OCR state");
      }
      retry(d, s, r, p);
      checkFull(d, s, p);
    } finally { s.close(); }
    const reopened = db(d); try { checkFull(d, reopened, p); } finally { reopened.close(); }
    console.log("TC68 SOURCE PASS " + phase + " pid=" + m.pid + " SIGKILL " + atKill + " -> " + after + "; replay and checksum");
  }
  { const d = setup("no-kill"); prep(d, payroll()); await child(d, p, "none");
    const s = db(d); try { checkFull(d, s, p); } finally { s.close(); }
    console.log("TC68 SOURCE PASS no-kill SQLite and assets");
  }
  { const d = setup("cross-company"); const wrong = payroll("0999999999"); prep(d, wrong);
    const before = signature(d), s = db(d);
    try {
      const v = createVault(d.docs, {});
      const result = FB.inspect(p.file, v, { expectedMst: "0999999999" });
      assert.equal(result.ok, false); assert.ok(result.problems.some(x => /khác công ty|chặn khôi phục chéo/.test(x)));
      assert.deepEqual(doc(s), wrong); assert.deepEqual(signature(d), before); assert.equal(status(d), null);
    } finally { s.close(); }
    console.log("TC68 SOURCE PASS cross-company package precheck (not app IPC)");
  }
}
main().catch(e => { console.error("TC68 SOURCE FAIL", e); process.exitCode = 1; })
  .finally(() => fs.rmSync(BASE, { recursive: true, force: true }));
