"use strict";
// Kho giấy phép trên đĩa. Nội dung luôn qua `protector` (Electron safeStorage → DPAPI trên Windows) nên chép file sang máy/người dùng khác không đọc được.
// Nằm NGOÀI thư mục dữ liệu lương (khôi phục sao lưu / xóa dữ liệu không làm mất hay mang theo giấy phép).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_STORED = 65536;
function defaultDir(env, platform) {
  const e = env || process.env;
  if (e.HAK_LICENSE_DIR) return path.resolve(e.HAK_LICENSE_DIR);
  if ((platform || process.platform) === "win32") return path.join(e.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "HAK", "LuongOffline");
  return path.join(e.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share"), "HAK", "LuongOffline");
}

function createStore(dir, protector, files) {
  const licenseFile = path.join(dir, "license.haklic"), pendingFile = path.join(dir, (files && files.pending) || "pending.hakreq"), markerFile = path.join(dir, "install-pending"), seenFile = path.join(dir, "lastseen.hakclk"), confirmFile = path.join(dir, "mst-confirmed");
  function write(file, value) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = path.join(dir, "." + crypto.randomBytes(6).toString("hex") + ".tmp");
    try { fs.writeFileSync(tmp, protector.protect(Buffer.from(JSON.stringify(value), "utf8"))); fs.renameSync(tmp, file); }
    finally { try { fs.unlinkSync(tmp); } catch (e) { /* đã đổi tên */ } }
  }
  function read(file) {
    let raw;
    try { raw = fs.readFileSync(file); } catch (e) { if (e.code === "ENOENT") return null; throw e; }
    if (!raw.length || raw.length > MAX_STORED) throw new Error("Tệp giấy phép HAK không hợp lệ.");
    return JSON.parse(protector.unprotect(raw).toString("utf8"));
  }
  return {
    dir,
    readLicense: () => read(licenseFile),
    saveLicense: (session, file) => { try { fs.unlinkSync(seenFile); } catch (e) { /* chưa có */ } write(licenseFile, { v: 1, session: { wire: session.wire, secret: session.secret }, authorization: Buffer.from(file).toString("base64") }); },
    // Thời điểm chạy thành công gần nhất (chống chỉnh lùi đồng hồ). Lỗi đọc/ghi không chặn app: coi như chưa có.
    readLastSeen: () => { try { const v = read(seenFile); return v && Number.isFinite(v.t) ? v.t : 0; } catch (e) { return 0; } },
    writeLastSeen: (t) => { try { write(seenFile, { v: 1, t }); } catch (e) { /* không chặn */ } },
    // Người dùng đã xác nhận (khi Cài mới) đổi sang công ty có MST này: lần đồng bộ kế tiếp được phép đè hồ sơ công ty cũ có MST khác; dùng một lần.
    setMstConfirmed: (mst) => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(confirmFile, String(mst || ""), "utf8"); } catch (e) { /* không chặn */ } },
    takeMstConfirmed: () => { try { const v = fs.readFileSync(confirmFile, "utf8").trim(); fs.unlinkSync(confirmFile); return v; } catch (e) { return ""; } },
    readPending: () => { try { return read(pendingFile); } catch (e) { return null; } },
    savePending: (session, createdAt) => write(pendingFile, { v: 1, session: { wire: session.wire, secret: session.secret }, createdAt }),
    clearPending: () => { try { fs.unlinkSync(pendingFile); } catch (e) { /* chưa có */ } },
    // Dấu "bộ cài mới cần phê duyệt": Setup (có giao diện) ghi file này; mọi lần mở app sau đó đều đòi kích hoạt lại cho tới khi phê duyệt xong.
    installMarkerTime: () => { try { return Math.floor(fs.statSync(markerFile).mtimeMs / 1000); } catch (e) { return 0; } },
    // Chế độ Setup chọn: "new" (cài mới: thông tin công ty theo giấy phép) | "update" (cập nhật: đối chiếu mã số thuế với dữ liệu hiện có). Dấu rỗng/cũ = update.
    installMarkerMode: () => { try { return fs.readFileSync(markerFile, "utf8").trim() === "new" ? "new" : "update"; } catch (e) { return ""; } },
    clearInstallMarker: () => { try { fs.unlinkSync(markerFile); } catch (e) { /* chưa có */ } }
  };
}
/** Bộ bảo vệ thử nghiệm (không mã hóa): chỉ dùng khi chạy từ mã nguồn trong kiểm thử, không bao giờ trên bản đóng gói. */
const plainProtector = { name: "plain", protect: (b) => Buffer.concat([Buffer.from("PLAIN:"), b]), unprotect: (b) => { if (b.subarray(0, 6).toString() !== "PLAIN:") throw new Error("Tệp giấy phép không đúng bộ bảo vệ."); return b.subarray(6); } };
const safeStorageProtector = (safeStorage) => ({
  name: "safeStorage",
  available: () => { try { return !!safeStorage && safeStorage.isEncryptionAvailable(); } catch (e) { return false; } },
  protect: (b) => { if (!safeStorage.isEncryptionAvailable()) throw new Error("Hệ điều hành chưa cung cấp kho lưu trữ bảo vệ để lưu giấy phép."); return safeStorage.encryptString(b.toString("utf8")); },
  unprotect: (b) => Buffer.from(safeStorage.decryptString(b), "utf8")
});

module.exports = { defaultDir, createStore, plainProtector, safeStorageProtector };
