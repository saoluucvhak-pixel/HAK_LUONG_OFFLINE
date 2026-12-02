# HAK_LUONG_OFFLINE — Báo cáo Tuân thủ Chuẩn V3.3 (G0–G5)

- **Main Checkpoint:** `29060291e69b8fbaff17f9cab37792046876e1d6` (`v2.1.41` / `V10.4`)
- **Working Branch:** `feat/ux01-v33-acceptance`
- **PR #233 Reference:** `0e8d3e6cf62abcd67d89841665445db1440ca2b7` (`claude/lucid-johnson-cbg4sg` — đã tiếp nhận `.confirm[hidden]` CSS; giữ nguyên không ghi đè).

## 1. Kết quả Kiểm thử G0–G4
- **G0 (`ac3ec6d`):** Baseline sạch (`1734/1734` test, lint 0 warning, `policy.json` `qa=false`).
- **G1–G4 (`feat/ux01-v33-acceptance`):**
  - Thực thi đầy đủ UX-01 (`v33/company-registry.js`, Launcher, Install Admin, `main.js`, `app-src/`), Backup Manifest V2 (`main/fullbackup.js`), O04 QA (`main/license/recovery-o04.js`, mặc định `qa=false` trên production), và AUTO-ENV (`multi-company-v33-ui.cjs` chạy trên Electron + Playwright `1.64.1`).
  - GitHub Actions Run [`#46883426862`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46883426862) đạt **7/7 jobs `success`** (`publish-release` `skipped`), Artifact `HAK-LUONG-V10.4-Windows-Setup-808` (`142,382,142` bytes, SHA-256 `1bb081e3c45898e2ed02a1642a86072437d6f1ad857e699996c7a01e6b8fe500`).
  - Các bổ sung sau `#46883426862` (tích hợp O04 IPC/UI `24h/15m/5m`, kiểm tra cross-company/cross-product Backup Manifest V2, tạo/kiểm quyền `dataDir`/`backupDir`, và đồng bộ ma trận 205 tiêu chí) được chạy lại đầy đủ trên CI ở commit `HEAD` cuối cùng trước khi bàn giao KCS.

| Lệnh kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `npm run lint` | **PASS** | `eslint . --max-warnings 0` (0 lỗi, 0 cảnh báo) |
| `npm run build:app -- --check` | **PASS** | `app.js` khớp 31 file trong `app-src/` |
| `node ../scripts/verify-shared-modules.cjs` | **PASS** | 8 file shared modules khớp `shared-modules.lock.json` |
| `node ../scripts/check-consolidation.cjs` | **PASS** | 11 branch heads retained, công thức lương/thuế/BH được bảo toàn |
| `node scripts/license-policy.cjs --check` | **PASS** | `policy.json` là bản phát hành (`qa=false`, khóa công khai HAK `OFFICIAL_X`) |
| `npm test` | **PASS** | **1734 / 1734** tests passed (0 fail, 0 cancel, 0 skip, 0 todo, `55965.157 ms`) |

## 2. Đã đạt chuẩn trên `main` (v2.1.36–v2.1.41)
- Giao thức **HAK V4** (`main/license/protocol.js`, `policy.js`, `service.js`, `store.js` DPAPI `safeStorage`, `lastseen.hakclk` chống tua ngược đồng hồ, `company.js` khóa trường danh tính & phát hiện xung đột MST, `data-probe.js`, `update-ipc.js`).
- **Access modes** (`direct` / `account` / `legacy` / `setup`) qua `main/access-mode.js` và `core/access-mode.js`.
- **Write-policy tại Main** (`main/write-policy.js`) kiểm soát 7 vai trò và state machine của `dm_congthuc`, `nghiepvu_nhansu`, `ttluong`, `kyluong`, `kyluong_lichsu`.
- **Delta Write Path** (`save(table)`, `saveFlush`, `saveDelta`, `baseSig`).
- **Crash-safe SQLite + Backup/Restore/Year Archive** (`node:sqlite`, `WAL TRUNCATE`, `main/fullbackup.js`, `main/restore.js`).

## 3. Khoảng trống (Gaps) & Hạng mục `BLOCKED` cần xử lý

### P0 — Bảo mật & Toàn vẹn dữ liệu
1. **`store-load` đọc toàn bộ DB trước đăng nhập (`DESIGN_GAP`, V3.3 §04, §09, §18.3):** `LuongHAK_Offline/main.js:133` trả toàn bộ payload `storage.load()` khi renderer chưa đăng nhập. Cần tách bootstrap metadata trước đăng nhập và kiểm soát đọc theo phiên/vai trò sau đăng nhập, đảm bảo delta-save không ghi đè mất dữ liệu ẩn.
2. **Lockout chỉ nằm trong RAM & KDF PBKDF2 cũ (`LU-D04`, V3.3 §08):** `main/ipc-guard.js:20` dùng `Map` trong bộ nhớ (mất khi khởi động lại). Cần lưu lockout bền vững ra đĩa và nâng cấp hỗ trợ `scrypt` (giữ tương thích ngược PBKDF2-210k).
3. **Multi-Company Context, Registry & Install Admin (`V3.3 §02, §05, §06, §08, §12`):** `main.js` hiện khởi động trực tiếp vào một thư mục `userData` duy nhất. Cần `CompanyContext`, `companies.json` atomic registry, `normalizeMst`, thư mục cô lập theo công ty, Install Admin riêng biệt và luồng chuyển công ty `A→B→C→A` (drain + PID relaunch).

### P1 — Kiểm thử tương thích & Hồ sơ
4. **Kiểm thử tương thích `License Center V2.0 RC1` ↔ Lương** bằng cặp khóa giả lập (mock keys).
5. **Bộ kiểm thử hồi quy `LU-01..25`** và đối chiếu đầy đủ 205 tiêu chí trong `docs/HAK_ACCEPTANCE_MATRIX.md`.

### Hạng mục `BLOCKED` (giữ nguyên theo Issue #234)
- **`LU-D02`**: `ketoanluong` giữ `payroll.close` cho đến khi có phê duyệt thay đổi từ chủ sở hữu.
- **`LU-D03` / `HAKR1`**: Không triển khai `HAKR1` production khi chưa có đặc tả chính thức.
- **`LU-D06`**: Chưa thay đổi cấu trúc 7 vai trò / phân quyền theo phòng ban khi chưa có phê duyệt.
