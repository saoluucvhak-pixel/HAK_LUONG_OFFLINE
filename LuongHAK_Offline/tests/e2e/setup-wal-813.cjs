"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");

const [mode, filename, ready, resume] = process.argv.slice(2);
const readProbe = db => db.prepare("SELECT json FROM records WHERE tbl='auditlog' AND id='QA_WAL_UPGRADE'").get();
if (mode === "inspect") {
  const reader = new DatabaseSync(filename, { readOnly: true });
  try {
    assert.deepEqual(reader.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    assert.equal(JSON.parse(readProbe(reader).json).thaoTac, "QA committed WAL sentinel");
    console.log("SQLite integrity_check=ok; uncheckpointed QA sentinel readable");
  } finally {
    reader.close();
  }
} else if (mode === "hold") {
  const db = new DatabaseSync(filename);
  db.exec("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; BEGIN IMMEDIATE");
  db.prepare(`
    INSERT INTO records(tbl,id,pos,json)
    SELECT 'auditlog','QA_WAL_UPGRADE',COALESCE(MAX(pos),-1)+1,?
    FROM records WHERE tbl='auditlog'
  `).run(JSON.stringify({ luc: new Date().toISOString(), nguoi: "admin", thaoTac: "QA committed WAL sentinel" }));
  db.exec("COMMIT");
  const walSize = fs.statSync(filename + "-wal").size;
  assert.ok(walSize > 32, "WAL must contain at least one journal frame");
  fs.writeFileSync(ready, String(walSize));
  const timer = setInterval(() => {
    if (fs.existsSync(resume)) {
      clearInterval(timer);
      db.close();
    }
  }, 100);
} else {
  throw new Error("Expected hold or inspect");
}
