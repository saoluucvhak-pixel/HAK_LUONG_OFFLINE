"use strict";
const assert = require("node:assert/strict");
const cp = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createHash, pbkdf2Sync } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { _electron } = require("playwright");
const { fixture } = require("../fixtures/production-carry");

const [previousExe, candidateSetup, data, output] = process.argv.slice(2);
const install = path.dirname(previousExe);
const sqlite = path.join(data, "data.sqlite");
const asar = () => createHash("sha256").update(fs.readFileSync(path.join(install, "resources", "app.asar"))).digest("hex");
const sample = fixture();
const password = "WindowsQAFixture2026";
const salt = "9e4ac7326223da0c2aca519c2dfe3e8e";
const iter = 210000;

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
    const original = asar();
    setup = cp.spawn(candidateSetup, ["/S", "/D=" + install], { windowsHide: true });
    const exit = new Promise((resolve, reject) => {
      setup.on("error", reject);
      setup.on("exit", resolve);
    });
    const db = new DatabaseSync(sqlite, { readOnly: true });
    let writes;
    try {
      const counts = () => db.prepare("SELECT count(*) AS n FROM records WHERE tbl='auditlog'").get().n;
      const before = counts();
      writes = await window.evaluate(() => {
        const entries = [];
        for (let i = 1; i <= 8; i++) {
          const snapshot = JSON.parse(window.hakStore.load().text);
          snapshot.auditlog.push({ luc: new Date().toISOString(), nguoi: "admin", thaoTac: "Windows QA ghi đồng thời " + i });
          entries.push(window.hakStore.save(JSON.stringify(snapshot), window.hakStore.sig()));
        }
        return entries;
      });
      assert.equal(counts() - before, writes.filter(x => x === true).length);
    } finally {
      db.close();
    }
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Overlapping Setup did not exit")), 45000);
    });
    const code = await Promise.race([exit, timeout]).finally(() => clearTimeout(timer));
    const result = { setupExit: code, appAlive: !app.process().killed && app.process().exitCode === null, appAsarUnchanged: asar() === original, committedWrites: writes.filter(x => x === true).length };
    fs.writeFileSync(output, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    assert.equal(code, 32, "Setup must refuse while the installed app is already open");
    assert.ok(result.appAlive && result.appAsarUnchanged && result.committedWrites > 0);
  } finally {
    if (setup && setup.exitCode === null) setup.kill();
    await app.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
