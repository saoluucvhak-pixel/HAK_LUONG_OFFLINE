'use strict';
// SOURCE fixture only: the same restorer and SQLite storage modules, not an installed EXE.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const [ud, pkg, phase, docs, libDir, marker, nonce] = process.argv.slice(2);
const { createVault } = require("../../main/documents");
const { createStore } = require("../../main/ocr-library");
const { createRestorer } = require("../../main/restore");
const { createSqliteStorage } = require("../../main/sqlite-storage");

const journal = path.join(ud, "restore-journal.json");
const park = (name) => {
  if (name !== phase) return;
  const state = JSON.parse(fs.readFileSync(journal, "utf8")).state;
  // Atomically announce the completed hook, then make further writes impossible.
  fs.writeFileSync(marker + ".tmp", JSON.stringify({ pid: process.pid, nonce, phase: name, state }), { flag: "wx" });
  fs.renameSync(marker + ".tmp", marker);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
  throw Error("Unexpected continuation at crash barrier " + name);
};
const rename = fs.renameSync;
fs.renameSync = function (src, dest) {
  const result = rename.apply(this, arguments);
  if (dest === journal) park("journal:" + JSON.parse(fs.readFileSync(journal, "utf8")).state);
  else if (String(dest).startsWith(path.join(libDir, "images") + path.sep) && String(dest).endsWith(".png")) park("ocr-image");
  return result;
};
const open = fs.openSync;
fs.openSync = function (file, flags) {
  const fd = open.apply(this, arguments);
  if (flags === "wx" && String(file).startsWith(docs + path.sep) && !String(file).endsWith(".json")) park("document-open");
  else if (flags === "wx" && String(file).startsWith(path.join(ud, "year-archives") + path.sep)) park("year-open");
  return fd;
};
const storage = createSqliteStorage(ud, { exportSync: true });
try {
  assert.equal(storage.load().ok, true, "SQLite fixture must open");
  const vault = createVault(docs, {}), lib = createStore(libDir, { spoolDir: path.join(ud, "spool") });
  const rs = createRestorer({ userData: ud, getVault: () => vault, getOcrLib: () => lib, readData: storage.load, maxSchema: 5 });
  const st = rs.stage(pkg); assert.equal(st.ok, true, JSON.stringify(st));
  const commit = rs.commitAssets(st.rid); assert.equal(commit.ok, true, JSON.stringify(commit));
  assert.equal(storage.save(st.text), true, "Fixture must persist to SQLite before postcheck");
  park("sqlite-saved");
  const postcheck = rs.postcheck(st.rid); assert.equal(postcheck.ok, true, JSON.stringify(postcheck));
  park("postcheck");
  const done = rs.finish(st.rid); assert.equal(done.ok, true, JSON.stringify(done));
  assert.equal(phase, "none", "Required crash barrier never reached");
  console.log("DONE " + st.rid);
} finally { storage.close(); }
