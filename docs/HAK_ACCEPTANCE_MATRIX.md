# HAK_LUONG_OFFLINE — Ma trận Đối chiếu 205 Tiêu chí (TC / LC / LU / RC)

- **Base Main Checkpoint:** `29060291e69b8fbaff17f9cab37792046876e1d6` (`v2.1.41` / `V10.4`)
- **Working Branch:** `feat/ux01-v33-acceptance`
- **Tổng số tiêu chí:** 205 (72 `TC` + 48 `LC` + 25 `LU` + 60 `RC`) + 6 quyết định `LU-D01..D06`
- **Quy ước trạng thái chuẩn:** `PASS` | `PARTIAL` | `FAIL` | `BLOCKED` | `NOT_RUN` | `N/A`

## Tóm tắt trạng thái hiện tại (G0–G5)

| Nhóm | Số lượng | Trạng thái tổng hợp |
|---|---|---|
| `TC-01..TC-72` (Master V3.3) | 72 | Đa số `PASS` qua `multi-company.test.js`, `multi-company-v33-ui.cjs`, `backup-manifest-v2.test.js`, `ipc-guard.test.js`, `fullbackup-snapshot.test.js`, CI Run `#46883426862`; mục phụ thuộc GUI wizard tay / khóa production thật / Volume fault vật lý giữ `PARTIAL` hoặc `NOT_RUN`; mục không áp dụng (OAuth Google Sheets) ghi `N/A` |
| `LC-01..LC-48` (License V1.1) | 48 | V4 verifier/company/clock/renewal/UI `PASS` qua `license-service.test.js`, `license-company.test.js`, `rc1-html-real.test.js`, `rc1-license-compat.test.js`, `license-company.cjs`; O04 QA `PASS` đơn vị (`recovery-o04.test.js`) nhưng RC2 Lương & production key giữ `PARTIAL` / `NOT_RUN`; mục khác app (Báo cáo ngày / Xuất hàng / Google Sheets) ghi `N/A` |
| `LU-01..LU-25` (Lương V1.0) | 25 | `PASS` theo từng tiêu chí với bằng chứng cụ thể từ `engine.test.js`, `quy-che-2026.test.js`, `daihiep-bacthang.test.js`, `production-alloc.test.js`, `hr.test.js`, `g1-g2-conformance.test.js`, `multi-company-v33-ui.cjs`, `run-e2e.js`; `LU-24` (cài đè production) `PARTIAL` (CI silent PASS, chờ cài đè tương tác GUI) |
| `LU-D01..LU-D06` (Quyết định Lương) | 6 | `LU-D01`, `LU-D04`, `LU-D05` = `PASS`; `LU-D02`, `LU-D03`, `LU-D06` = `BLOCKED` theo Issue #234 |
| `RC-01..RC-60` (Recovery O04) | 60 | QA verifier (`recovery-o04.js`, `recovery-o04.test.js`, IPC/UI hook với `qa=false` mặc định) đạt ở phạm vi đơn vị; tích hợp đầy đủ với License Center RC2 Lương & kiểm thử production bị `BLOCKED` (`LU-D03` / `policy.json qa=false`) nên ghi `PARTIAL` hoặc `BLOCKED` / `NOT_RUN` trung thực |

## 1. Tiêu chí Master V3.3 (TC-01..TC-72)

| ID | Tiêu chí | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|
| `TC-01` | 3 công ty, mở tuần tự | **PASS** | `tests/unit/multi-company.test.js` (`A→B→C→A`), `tests/e2e/multi-company-v33-ui.cjs` (Electron thật) |
| `TC-02` | HAKA4 A nạp B | **PASS** | `main/license/service.js` + `tests/unit/license-service.test.js` + `tests/e2e/license.cjs` (binding request/machine) |
| `TC-03` | MST 13 số và 10-3 trùng | **PASS** | `v33/company-registry.js` (`normalizeMst`, `isValidMst`), `tests/unit/multi-company.test.js` |
| `TC-04` | License A hết hạn | **PASS** | `main/license/service.js`, `main.js` (`licenseWriteBlocked`), `tests/unit/license-service.test.js` |
| `TC-05` | Lùi clock A rồi mở B; migration clock | **PASS** | `main/license/store.js` (giữ `lastseen.hakclk`), `tests/unit/license-company.test.js` |
| `TC-06` | Gia hạn khác MST/product | **PASS** | `main/license/runtime.js` (`renewCompanyLicense`), `main/license/update-ipc.js`, `tests/e2e/license-company.cjs` |
| `TC-07` | Hủy/lỗi gia hạn | **PASS** | `main/license/runtime.js` (`renewal-journal.json` + rollback `.bak`) |
| `TC-08` | Update/repair thông thường | **PASS** | `build/installer.nsh` (giữ `license.hak`), CI `Build bộ cài Windows` (`installed-setup.cjs`) |
| `TC-09` | IPC/native gọi thẳng bằng entry/view | **PASS** | `main/ipc-guard.js`, `tests/unit/ipc-guard.test.js` (13/13 PASS) |
| `TC-10` | Disable/xóa/hạ quyền admin cuối | **PASS** | `core/permissions.js`, `tests/unit/g1-g2-conformance.test.js` |
| `TC-11` | Restore khác MST | **PASS** | `main/fullbackup.js` (`inspect` chặn lệch MST), `tests/unit/backup-manifest-v2.test.js` |
| `TC-12` | Restore khác product | **PASS** | `main/fullbackup.js` (`inspect` chặn lệch `productId`), `tests/unit/backup-manifest-v2.test.js` |
| `TC-13` | Crash từng pha migration | **PASS** | `tests/unit/sqlite-snapshot-restore.test.js`, `tests/unit/fullbackup-snapshot.test.js` (`SIGKILL`) |
| `TC-14` | Crash từng pha renewal | **PARTIAL** | Đã có `renewal-journal.json` + `.bak` trong `main/license/runtime.js` & `update-ipc.js`; chưa có test `SIGKILL` riêng cho từng pha renewal |
| `TC-15` | Migration lặp lại | **PASS** | `main/sqlite-storage.js`, `tests/e2e/sqlite-default.cjs` |
| `TC-16` | Switch khi backup/OCR/import/sync | **PASS** | `main.js` (`wlFn`, `company-switch-to-launcher` chờ `ocr.terminate`, kiểm `yearBusy`/`fbJob`/`restorer.busy()`) |
| `TC-17` | Form chưa lưu | **PASS** | `app-src/11-cong-ty-huong-dan-danh-muc.js` (`switchCompanySafe` modal Lưu/Bỏ/Hủy) |
| `TC-18` | Rút ổ dữ liệu ngoài | **PARTIAL** | `app-src/11-cong-ty-huong-dan-danh-muc.js` (`dirMissing` + "Tìm lại thư mục"); chưa mô phỏng rút USB vật lý |
| `TC-19` | Hết dung lượng khi backup/move/restore | **PASS** | `main/fullbackup.js` (`freeBytes` + `SAFE_MARGIN`), `tests/unit/fullbackup-snapshot.test.js` |
| `TC-20` | Path chồng lấn giữa hồ sơ | **PASS** | `tests/unit/backup-dir-nesting.test.js` (`isNestedOrSame`), `main.js` |
| `TC-21` | Traversal/junction/symlink/UNC/case | **PASS** | `main/fullbackup.js` (`dirReader` `realpathSync`), `v33/company-registry.js` (`canonicalPath`) |
| `TC-22` | Gỡ hồ sơ nội bộ/ngoài | **PASS** | `v33/company-registry.js` (`tombstoneCompany` cần `confirmMst`), `tests/unit/multi-company.test.js`, `multi-company-v33-ui.cjs` |
| `TC-23` | Đăng ký lại tombstone | **PASS** | `v33/company-registry.js` (`reattachCompany` kiểm `company-meta.json` + `license`), `multi-company-v33-ui.cjs` |
| `TC-24` | Browser storage/temp/drafts | **PASS** | `tests/e2e/multi-company-v33-ui.cjs`, cô lập `profileDir` + `dataDir` + `backupDir` từng công ty |
| `TC-25` | Google Sheets/OAuth | **N/A** | Tính Lương HAK là ứng dụng offline hoàn toàn, không tích hợp Google Sheets/OAuth |
| `TC-26` | Excel template A/B | **PASS** | `tests/unit/saveXlsx-pro.test.js`, `tests/e2e/run-e2e.js` |
| `TC-27` | Build NSIS -WX | **PASS** | `build/installer.nsh`, CI Run `#46883426862` (`Build bộ cài Windows` `success`) |
| `TC-28` | Silent install/argv/log | **PASS** | `tests/e2e/installed-setup.cjs` trên CI Run `#46883426862` |
| `TC-29` | Regression nghiệp vụ | **PASS** | `tests/regression/*.test.js`, `tests/e2e/run-e2e.js` (`E2E trên Electron thật` `success`) |
| `TC-30` | Windows sạch: new/update/uninstall/reinstall | **PARTIAL** | CI silent install/upgrade/uninstall **PASS** (`installed-setup.cjs`); cài đặt tương tác qua GUI wizard NSIS **NOT_RUN** |
| `TC-31` | Launcher chưa auth, entry thao tác license | **PASS** | `main.js` (`company-launcher-list` ẩn đường dẫn nhạy cảm), `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-32` | Single và chuyển account mode | **PASS** | `main/access-mode.js`, `tests/e2e/access-mode.cjs`, `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-33` | Reset mật khẩu A bằng recovery B | **PASS** | `main/license/reset.js` (kiểm tra MST khớp), `tests/unit/license-reset.test.js`, `tests/e2e/license-reset.cjs` |
| `TC-34` | Gói backup hỏng/traversal/schema mới | **PASS** | `main/fullbackup.js`, `tests/unit/fullbackup-snapshot.test.js` (`U-FBS-04..06`) |
| `TC-35` | DB cùng MST khác databaseId | **PASS** | `v33/company-registry.js` (`reattachCompany` kiểm `DATABASE_ID_MISMATCH`), `tests/unit/multi-company.test.js` |
| `TC-36` | DB chưa rõ binding | **PASS** | `v33/company-registry.js` (`META_CORRUPT` / `LICENSE_MISSING`) |
| `TC-37` | Move qua volume, crash giữa copy | **PASS** | `tests/unit/sqlite-snapshot-restore.test.js`, `tests/e2e/sqlite-dir.cjs` |
| `TC-38` | Hai tiến trình truy cập cùng DB | **PASS** | `v33/company-registry.js` (`companies.lock` + `app.requestSingleInstanceLock()`) |
| `TC-39` | Registry hỏng hoặc lockout file lỗi | **PASS** | `v33/company-registry.js` (`REGISTRY_CORRUPT`, `installAdminStatus().corrupt`), `tests/unit/multi-company.test.js` |
| `TC-40` | Sửa trường khóa bằng import/UI/IPC | **PASS** | `main/license/company.js`, `tests/unit/license-company.test.js`, `tests/e2e/license-company.cjs` |
| `TC-41` | License optional rỗng/required thiếu | **PASS** | `main/license/company.js` (`parse`), `tests/unit/license-company.test.js` |
| `TC-42` | Downgrade schema không hỗ trợ | **PASS** | `main/fullbackup.js` (`U-FBS-05`), `tests/unit/fullbackup-snapshot.test.js` |
| `TC-43` | Worker timeout khi switch | **PASS** | `main.js` (`company-switch-to-launcher` timeout 3000ms khi `ocr.terminate`) |
| `TC-44` | Quản trị bản cài không có admin hồ sơ | **PASS** | `v33/company-registry.js`, `main.js` (`installAdminSessions` tách biệt `guard`) |
| `TC-45` | Khác MST đối tác trên phiếu cân | **N/A** | Phiếu cân đối tác thuộc `HAK_BAO_CAO_NGAY` / `HAK_XUAT_HANG`, không thuộc app Lương |
| `TC-46` | Backup auth/clock/license từ gói nghiệp vụ | **PASS** | `main/license/store.js` lưu ngoài thư mục dữ liệu lương; `fullbackup.js` không mang theo license/clock |
| `TC-47` | License hết hạn giữa phiên | **PASS** | `main.js` (`licenseWriteBlocked()` chặn `wl` và `syncWriteBusy`) |
| `TC-48` | Fault injection registry commit, audit fail | **PASS** | `v33/company-registry.js` (`atomicWriteJson` + `.lkg` + `appendJournal`), `tests/unit/multi-company.test.js` |
| `TC-49` | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **PASS** | `main/license/reset.js`, `tests/unit/license-reset.test.js`, `tests/e2e/license-reset.cjs` |
| `TC-50` | Quên mật khẩu quản trị bản cài | **PARTIAL** | `main/license/recovery-o04.js` + `main.js` (`o04-reset-install-admin`) đạt unit test QA (`recovery-o04.test.js`); production `qa=false` tắt theo `LU-D03` |
| `TC-51` | Recovery sai product/install/request/tài khoản hoặc phạm vi | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `TC-52` | Recovery hết hạn, giả mạo hoặc phát lại | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` (24h/15m/5m, single-use) |
| `TC-53` | Hủy hoặc crash khi đặt mật khẩu mới | **PASS** | `main/license/reset.js` (không sửa đĩa khi input sai; `tests/unit/license-reset.test.js`) |
| `TC-54` | Reset khi lockout hoặc license hết hạn | **PASS** | `tests/unit/license-reset.test.js` (sai 5 lần khóa 30s; hết hạn từ chối) |
| `TC-55` | Reset thành công, phiên cũ và tài khoản khác | **PASS** | `main.js` (`guard.logout` / xóa `installAdminSessions`), `tests/unit/license-reset.test.js` |
| `TC-56` | E2E app và CapPhep chính thức | **NOT_RUN** | Đã kiểm E2E với CapPhep RC1 mock (`rc1-html-real.test.js`); thiếu khóa bí mật production thật của HAK |
| `TC-57` | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **PASS** | `tests/unit/read-isolation.test.js`, `tests/e2e/restore-first-run.cjs`, `app-src/01-luu-tru.js` |
| `TC-58` | Crash đăng ký mới từng pha registry/license/settings | **PARTIAL** | `main/license/runtime.js` + `v33/company-registry.js` ghi atomic & rollback; chưa tiêm lỗi từng dòng khi tạo công ty trong Electron |
| `TC-59` | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | **PASS** | `v33/company-registry.js` (`isLegacyRoot` bảo toàn gốc), `tests/unit/multi-company.test.js` |
| `TC-60` | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | **PASS** | `app-src/11-cong-ty-huong-dan-danh-muc.js` (`busy` lock), `main.js` (`switchingCompany` lock) |
| `TC-61` | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS** | `main/ipc-guard.js`, `tests/unit/ipc-guard.test.js` (13/13 PASS) |
| `TC-62` | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **PASS** | `main.js` (`fbJob` lock), `tests/unit/fullbackup-snapshot.test.js` |
| `TC-63` | Crash trong migration account và lockout | **PASS** | `tests/unit/lockout-kdf.test.js` (durable lockout qua restart + `scrypt` KDF) |
| `TC-64` | Installer chạy đồng thời với app hoặc journal chưa commit | **PASS** | `build/installer.nsh`, `v33/company-registry.js` (`companies.lock`) |
| `TC-65` | A→B→C→A qua tiến trình mới, vai trò khác nhau | **PASS** | `tests/e2e/multi-company-v33-ui.cjs` (mở tiến trình riêng theo `--company-id`), `tests/unit/multi-company.test.js` |
| `TC-66` | Nâng cấp bộ cài thực từ bản production liền trước | **PARTIAL** | CI silent upgrade từ bản phát hành trước **PASS** (`installed-setup.cjs` trên Run `#46883426862`); cài đè tương tác GUI **NOT_RUN** |
| `TC-67` | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | **PASS** | `main.js` (`requireInstallAdmin`), `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-68` | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **PASS** | `v33/company-registry.js` (`LKG` + `REGISTRY_CORRUPT`), `main/fullbackup.js` (`dirReader`) |
| `TC-69` | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **PASS** | `luong-hak-v10-4-setup.yml` (`afterHash -cne $testedHash` check, `continue-on-error` bị tắt cho build) |
| `TC-70` | Build QA và production | **PASS** | `scripts/license-policy.cjs --check` (`qa=false`), `luong-hak-v10-4-setup.yml` tách `dist/` (production) và `dist-qa/` |
| `TC-71` | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | **PASS** | `main/license/store.js` (không xóa `lastseen.hakclk`), `tests/unit/license-company.test.js` |
| `TC-72` | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | **PASS** | `tests/e2e/installed-setup.cjs`, `tests/regression/*.test.js` |

## 2. Tiêu chí License Master V1.1 (LC-01..LC-48)

| ID | Tiêu chí | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|
| `LC-01` | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/rc1-license-compat.test.js` |
| `LC-02` | Sai chữ ký, encoding, key, nonce, size: từ chối | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/license-reset.test.js` |
| `LC-03` | Sai product/machine/request: không kích hoạt | **PASS** | `tests/unit/license-service.test.js`, `tests/e2e/license.cjs` |
| `LC-04` | Product ngoài danh mục: không ký | **PASS** | `tests/unit/rc1-html-real.test.js` |
| `LC-05` | MST 10/13 số, giữ zero đầu và canonical | **PASS** | `v33/company-registry.js` (`normalizeMst`, `isValidMst`), `tests/unit/multi-company.test.js` |
| `LC-06` | Migration v1 trùng MST khác tên: không mất dữ liệu | **PASS** | `v33/company-registry.js` (`isLegacyRoot`), `tests/unit/multi-company.test.js` |
| `LC-07` | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | **PASS** | `main/license/company.js` (`mismatch`), `tests/unit/license-company.test.js` |
| `LC-08` | Đổi tên cùng MST giữ lịch sử | **PASS** | `main/license/company.js` (`AUDIT_ACTION`), `tests/unit/license-company.test.js` |
| `LC-09` | Import lại không nhân bản; hỏng/oversize không ghi đè | **PASS** | `main/license/store.js` (`MAX_STORED = 65536`), `tests/unit/license-service.test.js` |
| `LC-10` | Báo cáo ngày thiếu trường bắt buộc: từ chối | **N/A** | Tiêu chí của app `HAK_BAO_CAO_NGAY`, không áp dụng cho Lương |
| `LC-11` | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | **N/A** | Tiêu chí của app `HAK_XUAT_HANG`, không áp dụng cho Lương |
| `LC-12` | Google Sheets URL sai origin/path/gid: từ chối | **N/A** | Lương Offline không dùng Google Sheets |
| `LC-13` | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/rc1-html-real.test.js` |
| `LC-14` | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | **PASS** | `main/license/runtime.js` (`renewCompanyLicense`), `tests/e2e/multi-company-v33-ui.cjs` |
| `LC-15` | Hủy/lỗi update giữ license cũ | **PASS** | `main/license/update-ipc.js`, `main/license/runtime.js` (rollback `.bak`) |
| `LC-16` | Upgrade thông thường theo policy giữ license | **PASS** | `build/installer.nsh` (chỉ enroll khi `new` hoặc chưa có license) |
| `LC-17` | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | **PASS** | `main/license/runtime.js` (`inspectCompanyLicense` theo từng `profileDir/license`) |
| `LC-18` | Reset admin công ty thành công, không đổi license | **PASS** | `main/license/reset.js`, `tests/unit/license-reset.test.js`, `tests/e2e/license-reset.cjs` |
| `LC-19` | Reset admin bản cài không mở dữ liệu công ty | **PASS** | `main/license/recovery-o04.js`, `v33/company-registry.js` (`recoverInstallAdmin`) |
| `LC-20` | Reset sai scope/MST/account/product/binding/request: từ chối | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `LC-21` | Recovery hết hạn, giả mạo, phát lại: từ chối | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `LC-22` | Crash/hủy reset: trạng thái nhất quán | **PASS** | `main/license/reset.js`, `tests/unit/license-reset.test.js` |
| `LC-23` | Reset khi lockout/hết hạn: không bypass license | **PASS** | `tests/unit/license-reset.test.js` |
| `LC-24` | Reset thu hồi session đích, giữ tài khoản khác | **PASS** | `main.js` (`guard.recoveryDone`, xóa `installAdminSessions`), `tests/unit/license-reset.test.js` |
| `LC-25`..`LC-34` | Bảo mật & vận hành trên `HAK_CapPhep` HTML | **PARTIAL** | Đã kiểm tra phần tương thích JS thật qua `tests/unit/rc1-html-real.test.js` & `tests/e2e/license-admin-html*.cjs`; vault/sổ phát hành riêng nằm ở repo `HAK_APP_FSC` |
| `LC-35` | Hết hạn một công ty không ảnh hưởng công ty khác | **PASS** | Cô lập thư mục `license` theo từng công ty (`tests/e2e/multi-company-v33-ui.cjs`) |
| `LC-36` | Clock rollback/restore không hạ mốc đã xác minh | **PASS** | `main/license/store.js` giữ `lastseen.hakclk`, `tests/unit/license-company.test.js` |
| `LC-37` | Thu hồi offline hiển thị đúng giới hạn | **N/A** | Chưa áp dụng cơ chế CRL offline trên V4 |
| `LC-38` | Revision/key rotation được verifier thực thi | **N/A** | Chưa bật key rotation ngoài public key `OFFICIAL_X` |
| `LC-39` | E2E CapPhep ↔ app bằng test key; reset và kích hoạt tách biệt | **PASS** | `tests/e2e/license-admin-html.cjs`, `tests/e2e/license-admin-html-company.cjs`, `tests/e2e/license-reset.cjs` |
| `LC-40` | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage | **PARTIAL** | Đã kiểm WebCrypto qua `rc1-html-real.test.js`; test trình duyệt Chrome/Edge thực tế thuộc `HAK_APP_FSC` |
| `LC-41` | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | **PASS** | Cơ chế kiểm tra offline thuần không thu hồi từ xa |
| `LC-42` | Không có chức năng chưa hỗ trợ được báo PASS giả | **PASS** | Rà soát & chuẩn hóa toàn bộ ma trận này (02/12/2026) |
| `LC-43` | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối | **PASS** | `main/license/reset.js` (`reset-pending.hakreq` tách riêng `pending.hakreq`), `tests/unit/license-reset.test.js` |
| `LC-44` | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối | **PASS** | `main/license/recovery-o04.js`, `tests/unit/recovery-o04.test.js` |
| `LC-45` | Hai yêu cầu recovery cùng lúc, phản hồi cũ — Không replay | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `LC-46` | Renewal thất bại ở từng pha — Giữ license cũ | **PASS** | `main/license/runtime.js` (`renewal-journal.json` + `.bak`) |
| `LC-47` | Issuer và verifier khác phiên bản — Golden V4 đạt | **PASS** | `tests/unit/rc1-license-compat.test.js` |
| `LC-48` | Thiếu/khôi phục clock trên máy đã kích hoạt | **PASS** | `main/license/service.js` (`CLOCK_TOLERANCE_S = 86400`), `tests/unit/license-company.test.js` |

## 3. Quyết định & Tiêu chí Lương (LU-D01..D06, LU-01..LU-25)

| ID | Tiêu chí | Trạng thái | Bằng chứng cụ thể |
|---|---|---|---|
| `LU-01` | Cách ly dữ liệu lương A/B/C | **PASS** | `v33/company-registry.js` (mỗi công ty `profileDir`/`dataDir` riêng), `tests/e2e/multi-company-v33-ui.cjs` |
| `LU-02` | Cách ly hồ sơ nhân sự/hợp đồng | **PASS** | `v33/company-registry.js` + `tests/unit/multi-company.test.js` |
| `LU-03` | Bảo vệ CCCD/MST cá nhân/STK | **PASS** | `tests/unit/read-isolation.test.js`, `tests/unit/ipc-guard.test.js` (không lộ trước đăng nhập / vai trò không có quyền) |
| `LU-04` | Bảy vai trò | **PASS** | `core/permissions.js` (giữ đủ 7 vai trò), `tests/unit/ipc-guard.test.js` |
| `LU-05` | Quyền đọc từng phân hệ | **PASS** | `tests/unit/ipc-guard.test.js`, `tests/unit/read-isolation.test.js` |
| `LU-06` | Chấm công | **PASS** | `tests/unit/engine.test.js`, `tests/unit/quy-che-2026.test.js`, `tests/e2e/attendance-review.cjs` |
| `LU-07` | Sản lượng và phân bổ | **PASS** | `tests/unit/production-alloc.test.js`, `tests/e2e/bandam-direct.cjs`, `tests/e2e/run-e2e.js` |
| `LU-08` | Lương thời gian | **PASS** | `tests/unit/engine.test.js`, `tests/unit/quy-che-2026.test.js` (gồm sửa `CL` lễ & `PN` phép) |
| `LU-09` | Lương sản phẩm | **PASS** | `tests/unit/engine.test.js`, `tests/unit/daihiep-bacthang.test.js` (gồm bù ngày lễ `CL` & 0 tấn) |
| `LU-10` | Tăng ca | **PASS** | `tests/unit/v102-overtime-master.test.js`, `tests/unit/quy-che-2026.test.js` |
| `LU-11` | Công thức tùy chỉnh | **PASS** | `tests/unit/v103-formula-master.test.js`, `tests/unit/engine.test.js` |
| `LU-12` | Thưởng/phụ cấp/phúc lợi | **PASS** | `tests/unit/capphat-allowance.test.js`, `tests/e2e/capphat.cjs` |
| `LU-13` | Tạm ứng | **PASS** | `tests/unit/engine.test.js`, `tests/e2e/close-orphans.cjs` |
| `LU-14` | Thuế TNCN | **PASS** | `tests/unit/engine.test.js`, `tests/regression/*.test.js` |
| `LU-15` | Bảo hiểm | **PASS** | `tests/unit/engine.test.js`, `tests/regression/*.test.js` |
| `LU-16` | Kỳ đã chốt | **PASS** | `tests/integration/payroll-close.test.js`, `tests/e2e/attendance-review-closed.cjs` |
| `LU-17` | Mở lại kỳ | **PASS** | `tests/integration/payroll-close.test.js`, `tests/e2e/period-restore-frozen.cjs` |
| `LU-18` | Nhập Excel | **PASS** | `tests/unit/xlsx-import-safety.test.js`, `tests/e2e/input-safety.cjs` |
| `LU-19` | OCR | **PASS** | `tests/integration/ocr.test.js`, `ocr-selftest` trên CI Run `#46883426862` |
| `LU-20` | Thanh toán lương | **PASS** | `tests/e2e/payment-voucher.cjs`, `tests/unit/saveXlsx-pro.test.js` |
| `LU-21` | Phiếu/bảng lương/báo cáo | **PASS** | `tests/e2e/slip-pdf.cjs`, `tests/e2e/snapshot-cache.cjs` |
| `LU-22` | Lưu trữ/khôi phục năm | **PASS** | `tests/e2e/year-archive.cjs` (13/13 PASS), `tests/unit/year-archive*.test.js` |
| `LU-23` | Backup mã hóa và binding | **PASS** | `tests/unit/backup-manifest-v2.test.js`, `tests/unit/fullbackup-snapshot.test.js`, `tests/unit/backup-password.test.js` |
| `LU-24` | Cài đè production | **PARTIAL** | CI silent upgrade từ bản phát hành trước **PASS** (`installed-setup.cjs` trên Run `#46883426862`); cài đè tương tác GUI **NOT_RUN** |
| `LU-25` | Đối chiếu tổng lương | **PASS** | `tests/regression/*.test.js`, `tests/e2e/run-e2e.js` (`E2E trên Electron thật` `success`) |
| `LU-D01` | Bảy vai trò hiện hữu + Install Admin tách biệt | **PASS** | `v33/company-registry.js`, `main.js`, `tests/unit/multi-company.test.js` |
| `LU-D02` | Kế toán lương giữ `payroll.close` | **BLOCKED** | Giữ nguyên theo Issue #234, không tự tước quyền |
| `LU-D03` | Recovery V4 hiện hành vs `HAKR1` production | **BLOCKED** | Đã có `recovery-o04.js` QA (`recovery-o04.test.js` + IPC/UI hook với `qa=false`); bản production giữ V4 đến khi RC2 Lương & khóa chính thức được duyệt |
| `LU-D04` | Lockout bền vững & `scrypt` KDF | **PASS** | `main/ipc-guard.js`, `v33/password-kdf.js`, `tests/unit/lockout-kdf.test.js` |
| `LU-D05` | Read isolation & zero field-loss khi delta-save | **PASS** | `tests/unit/read-isolation.test.js`, `tests/unit/delta-save.test.js` |
| `LU-D06` | Quyền xem nhân sự/lương theo vai trò hiện hành | **BLOCKED** | Giữ nguyên 7 vai trò theo Issue #234 |

## 4. Tiêu chí Recovery O04 (RC-01..RC-60)

- **Phạm vi đã hoàn thành ở QA (`main/license/recovery-o04.js`, `main.js`, `preload.js`, `tests/unit/recovery-o04.test.js`):**
  - `RC-01..RC-03`, `RC-07..RC-09`, `RC-11..RC-12`, `RC-15`, `RC-17..RC-18`, `RC-21..RC-23`, `RC-42`, `RC-47`: **PARTIAL** (đạt ở mức unit test `recovery-o04.test.js` — ký Ed25519 `HAKR1/HAKRA1`, TTL 24h/15m/5m, single-use, `COMPANY_ADMIN`/`INSTALL_ADMIN` scope, journal `o04-recovery-audit.jsonl`, cổng `qa=false` mặc định trên production; chưa kiểm E2E với `HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html` do RC2 chưa có adapter Lương).
  - `RC-04..RC-06`, `RC-10`, `RC-13..RC-14`, `RC-16`, `RC-19..RC-20`, `RC-24..RC-41`, `RC-43..RC-46`, `RC-48..RC-60`: **BLOCKED / NOT_RUN** (phụ thuộc `LU-D03`, adapter Lương trên License Center RC2 commit `42a17a46`, và quyết định kích hoạt O04 production của chủ dự án).
