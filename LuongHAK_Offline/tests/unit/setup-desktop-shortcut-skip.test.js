"use strict";
// Static contract for the 2.1.44 P0 fix: a linked/redirected Desktop path must not abort Setup,
// and must never be read, created, changed or deleted. Runtime behaviour is covered on Windows
// by tests/e2e/setup-transaction-journal.ps1 and the Windows CI probes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const build = path.join(__dirname, "..", "..", "build");
const ps = fs.readFileSync(path.join(build, "setup-transaction.ps1"), "utf8");
const nsh = fs.readFileSync(path.join(build, "installer.nsh"), "utf8");

test("Setup helper keeps the strict link check but treats Desktop links as optional", () => {
  assert.match(ps, /Setup shortcut may not traverse a junction or symlink/);
  assert.match(ps, /function Confirm-OptionalLink/);
  assert.match(ps, /@\(\$OldDesktop, \$NewDesktop\)[^\n]*\n\s*\$link = Confirm-OptionalLink/);
  // Start Menu links stay strict.
  assert.match(ps, /@\(\$OldStart, \$NewStart\)[^\n]*\n\s*\$link = Confirm-Link /);
  // Only the linked-path rejection is skippable.
  assert.match(ps, /-ne 'Setup shortcut may not traverse a junction or symlink'\) \{ throw \}/);
  assert.match(ps, /optional = \$true/);
});

test("NSIS skips Desktop shortcut creation and deletion through linked paths and logs it", () => {
  assert.match(nsh, /!macro HakDesktopLinkCheck/);
  assert.match(nsh, /setup-shortcut-skip-nsis\.txt/);
  assert.match(nsh, /StrCpy \$newDesktopLink "\$PLUGINSDIR\\hak-desktop-shortcut-skipped\.lnk"/);
  assert.match(nsh, /!macro customUnInstall[\s\S]*HakDesktopLinkCheck "\$oldDesktopLink"[\s\S]*StrCpy \$oldDesktopLink/);
  assert.match(nsh, /exit 41/); // fail closed when the probe itself errors
});
