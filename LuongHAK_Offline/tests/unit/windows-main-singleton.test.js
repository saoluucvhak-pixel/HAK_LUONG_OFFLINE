"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { wrap } = require("node:module");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

test("duplicate startup quits before loading the Setup fence or company data", () => {
  const file = path.join(__dirname, "../../main.js");
  const calls = [];
  const main = vm.runInNewContext(wrap(fs.readFileSync(file, "utf8")), {
    process: { env: { HAK_USER_DATA: "isolated-test-profile" } }
  }, { filename: file });
  const app = {
    setPath(name, value) { calls.push([name, value]); },
    requestSingleInstanceLock() { calls.push("lock"); return false; },
    quit() { calls.push("quit"); }
  };
  main({}, (name) => {
    assert.equal(name, "electron", "duplicate startup must stop before loading any other module");
    return { app };
  });
  assert.deepEqual(calls, [["userData", "isolated-test-profile"], "lock", "quit"]);
});
