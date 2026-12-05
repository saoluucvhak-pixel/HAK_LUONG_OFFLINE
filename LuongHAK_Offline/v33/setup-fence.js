"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { defaultDir } = require("../main/license/store");

const busyMessage = "Bộ cài Tính Lương HAK đang chạy — vui lòng đợi bộ cài kết thúc.";
const unreadableMessage = "Không kiểm tra được khóa cài đặt. Thử lại sau khi bộ cài kết thúc.";

function setupLockError({ verifyMutex = false } = {}) {
  if (process.platform !== "win32") return "";
  const directory = defaultDir({ LOCALAPPDATA: process.env.LOCALAPPDATA });
  try {
    fs.lstatSync(path.join(directory, "setup-running.lock"));
    return busyMessage;
  } catch (error) {
    if (error.code !== "ENOENT") return unreadableMessage;
  }
  const journal = path.join(directory, "setup-transaction", "journal.json");
  try {
    const state = JSON.parse(fs.readFileSync(journal, "utf8"));
    if (state.version !== 1 || !["staging", "activating", "committed"].includes(state.phase)) return unreadableMessage;
    if (state.phase === "activating") {
      return "Lần cài đặt trước chưa hoàn tất. Mở lại bộ cài để phục hồi chương trình trước khi mở ứng dụng.";
    }
  } catch (error) {
    if (error.code !== "ENOENT") return unreadableMessage;
  }
  if (!verifyMutex) return "";
  // The DELETE_ON_CLOSE marker can be reported missing during Windows delete-pending.
  // The kernel mutex also covers that interval without trusting a stale PID file.
  const powershell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = "try { $m = [Threading.Mutex]::OpenExisting('Global\\HAK_LuongOffline_Setup_Mutex'); $m.Dispose(); exit 32 } " +
    "catch [Threading.WaitHandleCannotBeOpenedException] { exit 0 } catch { exit 31 }";
  const probe = spawnSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
    windowsHide: true, stdio: "ignore", timeout: 8000
  });
  if (probe.status === 0) return "";
  return probe.status === 32 ? busyMessage : unreadableMessage;
}

module.exports = { setupLockError };
