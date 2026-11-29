"use strict";
// Mã máy HAK: SHA-256("hak-device-v1\n" + định danh hệ điều hành + "\n" + số seri phần cứng), lấy 16 byte đầu, base64url.
// Cùng công thức với bản tham chiếu Windows (MachineGuid + seri bo mạch → UUID máy → seri đĩa 0) để mã máy thống nhất giữa các app HAK.
// Linux/macOS chỉ phục vụ phát triển và kiểm thử; bộ cài phát hành là Windows.
const crypto = require("node:crypto");
const fs = require("node:fs");
const cp = require("node:child_process");

const PLACEHOLDER = /^(?:0+|F+|[0-]+|[F-]+|DEFAULT STRING|TO BE FILLED BY O\.?E\.?M\.?|UNKNOWN|NONE|NOT SPECIFIED|SYSTEM SERIAL NUMBER)$/;
function normalize(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const v = value.trim().toUpperCase();
  return PLACEHOLDER.test(v) ? null : v;
}
const run = (file, args, timeout) => { try { return cp.execFileSync(file, args, { encoding: "utf8", timeout: timeout || 8000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { return ""; } };
const readText = (p) => { try { return fs.readFileSync(p, "utf8"); } catch (e) { return ""; } };

function windowsIdentity() {
  const reg = run("reg.exe", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid", "/reg:64"]);
  const machine = normalize((/MachineGuid\s+REG_SZ\s+(\S+)/i.exec(reg) || [])[1]);
  const script = "$ErrorActionPreference='SilentlyContinue';" +
    "(Get-CimInstance Win32_BaseBoard).SerialNumber;'--';(Get-CimInstance Win32_ComputerSystemProduct).UUID;'--';(Get-CimInstance Win32_DiskDrive | Where-Object {$_.Index -eq 0}).SerialNumber";
  const out = run("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", script], 15000).split(/\r?\n/);
  const parts = [[]];
  for (const line of out) { if (line.trim() === "--") parts.push([]); else parts[parts.length - 1].push(line); }
  const serial = parts.map((p) => normalize(p.find((l) => l.trim()))).find(Boolean) || "";
  return { machine, serial };
}
function linuxIdentity() {
  const machine = normalize(readText("/etc/machine-id").trim() || readText("/var/lib/dbus/machine-id").trim());
  const serial = normalize(readText("/sys/class/dmi/id/board_serial").trim()) || normalize(readText("/sys/class/dmi/id/product_uuid").trim()) || "";
  return { machine, serial };
}
function darwinIdentity() {
  const out = run("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"]);
  return { machine: normalize((/"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(out) || [])[1]), serial: normalize((/"IOPlatformSerialNumber"\s*=\s*"([^"]+)"/.exec(out) || [])[1]) || "" };
}

/** @param {{platform?:string, identity?:{machine:string|null, serial:string}}} [opts] */
function fingerprint(opts) {
  const o = opts || {}, platform = o.platform || process.platform;
  const id = o.identity || (platform === "win32" ? windowsIdentity() : platform === "darwin" ? darwinIdentity() : linuxIdentity());
  if (!id.machine) throw new Error("Không đọc được định danh của hệ điều hành trên máy này.");
  const hash = crypto.createHash("sha256").update("hak-device-v1\n" + id.machine + "\n" + (id.serial || ""), "utf8").digest();
  return hash.subarray(0, 16).toString("base64url");
}

module.exports = { fingerprint, normalize };
