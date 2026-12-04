"use strict";
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { createHash, pbkdf2Sync } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require("playwright");
const { fixture } = require("../fixtures/production-carry");

const [previousExe, candidateSetup, data, output] = process.argv.slice(2);
const install = path.dirname(previousExe);
const sqlite = path.join(data, "data.sqlite");
function asar() {
  try {
    return createHash("sha256").update(fs.readFileSync(path.join(install, "resources", "app.asar"))).digest("hex");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
const sample = fixture();
const password = "WindowsQAFixture2026";
const salt = "9e4ac7326223da0c2aca519c2dfe3e8e";
const iter = 210000;

function processExit(proc, timeoutMs) {
  let timer;
  const exit = new Promise((resolve, reject) => {
    proc.once("error", reject);
    proc.once("exit", (code, signal) => resolve({ code, signal, endedAt: Date.now() }));
  });
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Fixture process did not exit")), timeoutMs);
  });
  return Promise.race([exit, timeout]).finally(() => clearTimeout(timer));
}

async function secondApp(app, db, identity) {
  const changeCounter = () => db.prepare("PRAGMA data_version").get().data_version;
  // Capture actual SQLite records rather than treating unrelated data_version
  // notifications on the historical release as evidence of a business mutation.
  const digest = () => {
    db.exec("BEGIN");
    try {
      const rows = [
        db.prepare("SELECT * FROM records ORDER BY tbl, id").all(),
        db.prepare("SELECT * FROM top_value ORDER BY pos").all(),
        db.prepare("SELECT * FROM audit ORDER BY seq").all()
      ];
      return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    } finally {
      db.exec("ROLLBACK");
    }
  };
  // The initial login can schedule an audit save after the home tab first appears.
  // Establish a quiet profile before attributing a SQLite write to a second launch.
  let quietSince = Date.now();
  const settleDeadline = quietSince + 6000;
  let lastVersion = changeCounter();
  while (Date.now() - quietSince < 1000) {
    await delay(100);
    const currentVersion = changeCounter();
    if (currentVersion !== lastVersion) {
      lastVersion = currentVersion;
      quietSince = Date.now();
    }
    assert.ok(Date.now() < settleDeadline, "The stable app never settled after login");
  }
  const versionBefore = changeCounter();
  const dataBefore = digest();
  const windowsBefore = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
  const child = cp.spawn(identity.exe, [], {
    windowsHide: true, env: { ...process.env, HAK_USER_DATA: data, HAK_NO_SHELL: "1" }
  });
  try {
    const outcome = await processExit(child, 12000).catch(error => ({ error: error.message }));
    return {
      pid: child.pid, code: outcome.code, signal: outcome.signal, error: outcome.error,
      stableMainUnaffected: await app.evaluate(() => process.pid) === identity.pid,
      singleWindowSet: await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length) === windowsBefore,
      sqliteUnchanged: digest() === dataBefore,
      dataVersionUnchanged: changeCounter() === versionBefore
    };
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

async function main() {
  fs.mkdirSync(data, { recursive: true });
  sample.schemaVersion = 2;
  sample.auditlog = [];
  sample.baomat = [];
  sample.nguoidung = [{
    id: "QAADMIN", tenDangNhap: "admin", hoTen: "Quản trị kiểm thử", vaiTro: "admin",
    salt, iter, hash: pbkdf2Sync(password, Buffer.from(salt, "hex"), iter, 32, "sha256").toString("hex")
  }];
  sample.kyluong = [{ ky: "2025-08", version: 1, kq: { bangluong: [{ "Mã NV": "A", "Thực lĩnh": 1000000 }] } }];
  fs.writeFileSync(path.join(data, "data.json"), JSON.stringify(sample));

  const app = await _electron.launch({
    executablePath: previousExe,
    args: [],
    env: { ...process.env, HAK_USER_DATA: data, HAK_NO_SHELL: "1", HAK_SQLITE_EXPORT_SYNC: "0", HAK_SQLITE_ADOPT_EXTERNAL: "0" }
  });
  let setup;
  try {
    const window = await app.firstWindow();
    await window.locator("#main input[data-f=u]").fill("admin");
    await window.locator("#main input[data-f=p]").fill(password);
    await window.locator("#main button.big").click();
    await window.locator("#nav button[data-k=home]").waitFor();
    assert.ok(fs.existsSync(sqlite), "Installed stable app must use SQLite");
    // Capture the real main-process identity over IPC while it is connected.
    const identity = await app.evaluate(({ app: electron }) => ({ pid: process.pid, exe: electron.getPath("exe") }));
    assert.equal(path.resolve(identity.exe).toLowerCase(), path.resolve(previousExe).toLowerCase());
    const original = asar();
    assert.ok(original, "Stable app payload must exist before starting Setup");

    const db = new DatabaseSync(sqlite, { readOnly: true });
    let result;
    try {
      const duplicateApp = await secondApp(app, db, identity);
      console.log("Second launch", JSON.stringify(duplicateApp));
      const counts = () => db.prepare("SELECT count(*) AS n FROM records WHERE tbl='auditlog'").get().n;
      const before = counts();
      const saveLoop = window.evaluate(async () => {
        const entries = [];
        for (let i = 1; i <= 24; i++) {
          const snapshot = JSON.parse(window.hakStore.load().text);
          const startedAt = Date.now();
          snapshot.auditlog.push({ luc: new Date().toISOString(), nguoi: "admin", thaoTac: "Windows QA ghi đồng thời " + i });
          const committed = window.hakStore.save(JSON.stringify(snapshot), window.hakStore.sig()) === true;
          entries.push({ startedAt, endedAt: Date.now(), committed });
          await new Promise(resolve => setTimeout(resolve, 75));
        }
        return entries;
      }).then(writes => ({ writes }), error => ({ writes: [], ipcError: error.message }));
      const startDeadline = Date.now() + 10000;
      while (counts() === before && Date.now() < startDeadline) await delay(15);
      assert.ok(counts() > before, "Stable app must commit its first write before Setup starts");
      const setupStartedAt = Date.now();
      setup = cp.spawn(candidateSetup, ["/S", "/D=" + install], { windowsHide: true });
      const [outcome, { writes, ipcError }] = await Promise.all([
        processExit(setup, 45000),
        saveLoop
      ]);
      const confirmed = writes.filter(entry => entry.committed);
      const overlapped = confirmed.filter(entry => entry.startedAt <= outcome.endedAt && entry.endedAt >= setupStartedAt);
      const mainResponds = await app.evaluate(() => process.pid).then(
        pid => pid === identity.pid, () => false
      );
      let osAlive = false;
      try { osAlive = process.kill(identity.pid, 0); }
      catch (error) { if (error.code !== "ESRCH") throw error; }
      result = {
        appPid: identity.pid, osAlive, mainResponds, setupPid: setup.pid, duplicateApp,
        setupExit: outcome.code, setupSignal: outcome.signal,
        appAsarUnchanged: asar() === original, sqliteValid: db.prepare("PRAGMA quick_check").get().quick_check === "ok",
        committedWrites: counts() - before, observedWrites: confirmed.length, overlappedWrites: overlapped.length, ipcError
      };
    } finally {
      db.close();
    }
    fs.writeFileSync(output, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    assert.equal(result.setupExit, 32, "Setup must refuse while the installed app is already open");
    assert.ok(result.osAlive && result.mainResponds && result.appAsarUnchanged, "Setup must leave the stable app intact and responsive");
    assert.ok(result.sqliteValid && !result.ipcError && result.committedWrites === result.observedWrites
      && result.overlappedWrites > 0, "Real IPC saves must commit to SQLite during the Setup attempt");
  } finally {
    if (setup && setup.exitCode === null && setup.signalCode === null) setup.kill();
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
