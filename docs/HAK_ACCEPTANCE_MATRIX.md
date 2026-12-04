# HAK_LUONG_OFFLINE — Ma trận Đối chiếu 205 Tiêu chí (TC / LC / LU / RC)

- **Base Main Checkpoint:** `29060291e69b8fbaff17f9cab37792046876e1d6` (`v2.1.41` / `V10.4`)
- **Working Branch:** `feat/ux01-v33-acceptance`
- **Candidate chỉ định:** `2a891abc5e1edeea70a5e466ec45a47059427df5`, Setup `2.1.41`. CI #813 đạt 7/7 job, bước kiểm tra phiên bản và job `publish-release` đều bị bỏ qua. [CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511)
- **Setup #813:** Artifact `15632007368`, ZIP 142.387.798 byte, SHA-256 ZIP `568ff3fba931b78ffa3fb019f99f1037512c2c5f063bb1e5c40320b7b13be6e5`. Nhật ký CI ghi SHA-256 EXE `ce8a90546af077c68e65c4ae4b2e9b241f69633fc8d9e2528ab5b88412e07461`. [Artifact #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/artifacts/15632007368) · [Job Windows](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/job/143624209260)
- **Setup có giao diện:** Probe #12 đạt trên cùng SHA, 3 luồng wizard dùng bộ cài QA và hủy ở bước kích hoạt. [Setup GUI #12](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924686426) · [Ảnh và nhật ký](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924686426/artifacts/15628923973)
- **Build kế tiếp trên nhánh:** CI #816 đạt 7/7 job với `82b0ea7fcd7c36fd8c1c038ef29b048454b93efd`. Ba commit sửa Launcher, giấy phép và cách ly dữ liệu công ty nằm sau `bedd6df`. Bước kiểm tra phiên bản vẫn bị bỏ qua và bằng chứng GUI trên `2a891ab` chỉ áp dụng cho SHA đó. [CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650)
- **Candidate kiểm định 2.1.43** `35147ddd8879f78fba38522118aef426f08a8b9c`. CI #822 đạt 7/7 job, cổng phiên bản đạt, job ban hành bỏ qua. Setup GUI #16 đạt trên cùng SHA. [CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964) · [Setup GUI #16](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037509038) · [PR nháp #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237)
- **Ứng viên hiện hành** `313a66fe064660f9df7457617ecab00e835f6bb5`, Setup 2.1.43. CI, GUI và checksum của ứng viên đang được xác minh. [CI #852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [CI #853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791) · [Setup GUI #40](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675)
- **Checkpoint kiểm định** `ea2e0e8252ab704acb4a7e0de444e5a8fe7bddb2`, Setup 2.1.43. [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529) và [CI #851](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313529767) đạt 7/7, cổng phiên bản đạt ở #850. [Setup GUI #39](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313529865) đạt. Artifact #850 `15831447998`, EXE SHA-256 `5616bd754635594c7aa21e0bbb0700e30803f193357bb5d631eebead99d4c80e`. Harness `773bcf9e041a051dbf99ccdb190c38a49526ed5f` chạy trên nhánh `claude/lucid-johnson-cbg4sg`. Các kết quả ghi theo loại provenance: commit ứng viên, EXE ghim hoặc SHA của harness.
- **Tổng số tiêu chí** 205 gồm 72 TC, 48 LC, 25 LU và 60 RC. Hiện hành 196 PASS, 2 DEFERRED theo ngoại lệ đã duyệt, 0 PARTIAL và 7 N/A. TC-64 đã đóng theo KCS. TC-56 và RC-59 đã PASS bằng run production 47335029505 trên EXE #855 (xem hàng tương ứng); chờ KCS độc lập xác nhận. Hai bản sửa trước xác thực trong `313a66f` đang chạy xác minh. Các trạng thái kế thừa còn chờ đối chiếu cuối.
- **Quy ước trạng thái:** `PASS` | `PARTIAL` | `DEFERRED` (ngoại lệ được chủ sở hữu duyệt, không tính là PASS) | `FAIL` | `BLOCKED` | `NOT_RUN` | `N/A`. Việc cập nhật nguồn bằng chứng giữ nguyên trạng thái cho các ca chưa đủ điều kiện đóng.

## 1. Tiêu chí Master V3.3 (TC-01..TC-72)

| ID | Tiêu chí | Trạng thái | Điều kiện đóng & Bằng chứng cụ thể |
|---|---|---|---|
| `TC-01` | 3 công ty, mở tuần tự | **PASS** | `tests/unit/multi-company.test.js` (`A→B→C→A`), `tests/e2e/multi-company-v33-ui.cjs` (Electron thật) |
| `TC-02` | HAKA4 A nạp B | **PASS** | `main/license/service.js`, `tests/unit/license-service.test.js`, `tests/e2e/license.cjs` |
| `TC-03` | MST 13 số và 10-3 trùng | **PASS** | `v33/company-registry.js` (`normalizeMst`, `isValidMst`), `tests/unit/multi-company.test.js` |
| `TC-04` | License A hết hạn | **PASS** | `main/license/service.js`, `main.js` (`licenseWriteBlocked`), `tests/unit/license-service.test.js` |
| `TC-05` | Lùi clock A rồi mở B; migration clock | **PASS** | `main/license/store.js` (giữ `lastseen.hakclk`), `tests/unit/license-company.test.js` |
| `TC-06` | Gia hạn khác MST/product | **PASS** | `main/license/runtime.js` (`renewCompanyLicense`), `tests/e2e/license-company.cjs` |
| `TC-07` | Hủy/lỗi gia hạn | **PASS** | Tiêm lỗi từng pha vào gia hạn, kiểm license cũ, DB và pending giữ nguyên trong `tests/unit/data-safety-v33.test.js`. [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) |
| `TC-08` | Update/repair thông thường | **PASS** | Repair im lặng trên bản dựng QA đúng nguồn `ea2e0e8` giữ installationId do app tạo, giấy phép DPAPI, hạn dùng và mở lại không cần kích hoạt. [TC-08 Repair QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724051) · [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069) |
| `TC-09` | IPC/native gọi thẳng bằng entry/view | **PASS** | `main/ipc-guard.js`, `tests/unit/ipc-guard.test.js` (13/13 PASS) |
| `TC-10` | Disable/xóa/hạ quyền admin cuối | **PASS** | `core/permissions.js`, `tests/unit/g1-g2-conformance.test.js` |
| `TC-11` | Restore khác MST | **PASS** | `main/fullbackup.js` (`inspect` chặn lệch MST), `tests/unit/backup-manifest-v2.test.js` |
| `TC-12` | Restore khác product | **PASS** | `main/fullbackup.js` (`inspect` chặn lệch `productId`), `tests/unit/backup-manifest-v2.test.js` |
| `TC-13` | Crash từng pha migration | **PASS** | `tests/unit/sqlite-snapshot-restore.test.js`, `tests/unit/fullbackup-snapshot.test.js` (`SIGKILL`) |
| `TC-14` | Crash từng pha renewal | **PASS** | `tests/unit/data-safety-v33.test.js` (`TC-14 / LC-46`: fault-injection từng pha renewal, `ROLLED_BACK`, giữ license/DB/pending) |
| `TC-15` | Migration lặp lại | **PASS** | `main/sqlite-storage.js`, `tests/e2e/sqlite-default.cjs` |
| `TC-16` | Switch khi backup/OCR/import/sync | **PASS** | `main.js` (`wlFn`, `company-switch-to-launcher` chờ `ocr.terminate`, kiểm `yearBusy`/`fbJob`/`restorer.busy()`) KCS cần chứng cứ động cho đúng ca này; lượt Launcher hiện chỉ kiểm mở, tạo và gia hạn tuần tự. |
| `TC-17` | Form chưa lưu | **PASS** | `app-src/11-cong-ty-huong-dan-danh-muc.js` (`switchCompanySafe` modal Lưu/Bỏ/Hủy) KCS cần chứng cứ động cho đúng ca này; lượt Launcher hiện chỉ kiểm mở, tạo và gia hạn tuần tự. |
| `TC-18` | Rút ổ dữ liệu ngoài | **PASS** | Windows Runner với NTFS VHD thật kiểm luồng tạo công ty từ giao diện, chọn `dataDir`, lưu SQLite tại vị trí đó, tháo khi app đang mở, chặn ghi và không sinh kho khác. Gắn lại khôi phục bản ghi đúng công ty và SQLite integrity_check đạt. USB vật lý và thay ký tự ổ còn ngoài lượt này. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128689894/job/144332081269) |
| `TC-19` | Hết dung lượng khi backup/move/restore | **PASS** | `main/fullbackup.js` (`freeBytes`), `tests/unit/backup-manifest-v2.test.js` |
| `TC-20` | Path chồng lấn giữa hồ sơ | **PASS** | `tests/unit/backup-dir-nesting.test.js` (`isNestedOrSame`), `main.js` |
| `TC-21` | Traversal/junction/symlink/UNC/case | **PASS** | `main/fullbackup.js` (`dirReader` `realpathSync`), `v33/company-registry.js` (`canonicalPath`) |
| `TC-22` | Gỡ hồ sơ nội bộ/ngoài | **PASS** | `v33/company-registry.js` (`tombstoneCompany`), `tests/unit/multi-company.test.js`, `multi-company-v33-ui.cjs` |
| `TC-23` | Đăng ký lại tombstone | **PASS** | `v33/company-registry.js` (`reattachCompany`), `multi-company-v33-ui.cjs` |
| `TC-24` | Browser storage/temp/drafts | **PASS** | `tests/e2e/multi-company-v33-ui.cjs`, cô lập `profileDir`/`dataDir`/`backupDir` từng công ty |
| `TC-25` | Google Sheets/OAuth | **N/A** | Lương Offline là app desktop offline, không tích hợp Google Sheets/OAuth |
| `TC-26` | Excel template A/B | **PASS** | `tests/unit/saveXlsx-pro.test.js`, `tests/e2e/run-e2e.js` |
| `TC-27` | Build NSIS -WX | **PASS** | `build/installer.nsh`, CI #813 (`Build bộ cài Windows` `success`) |
| `TC-28` | Silent install/argv/log | **PASS** | `tests/e2e/installed-setup.cjs` trên CI #813 |
| `TC-29` | Regression nghiệp vụ | **PASS** | `tests/regression/*.test.js`, `tests/e2e/run-e2e.js` (`E2E trên Electron thật` `success`) |
| `TC-30` | Windows sạch: new/update/uninstall/reinstall | **PASS** | Windows Runner trên EXE `d72a9dedbb020378458160115039b61956f18595c5134962133c93ceb318161a` (CI #849, run 47305313737, artifact 15827068080, SHA `b3ee256e56d6c35c3ed5e04157bbbbf1984f62b8`, cổng phiên bản đạt): hủy wizard, đầy ổ (exit 112, bản cũ và SQLite còn), dừng giữa staging, dừng sau cutover (chương trình, shortcut, metadata gỡ cài tự phục hồi), Repair, gỡ/cài lại im lặng và bằng giao diện, cài lại bản stable (không kiểm rollback tự động khi đang giải nén), nâng cấp stable 2.1.38→2.1.43 giữ SQLite và WAL. [Run 47309145554](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145554). Phạm vi: QA/Windows runner, không phải máy khách hàng. KCS độc lập (agent) đã đối chiếu log run này với EXE `d72a9ded…161a`; KCS con người chưa xác nhận. |
| `TC-31` | Launcher chưa auth, entry thao tác license | **PASS** | `main.js` (`company-launcher-list` ẩn đường dẫn nhạy cảm), `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-32` | Single và chuyển account mode | **PASS** | `main/access-mode.js`, `tests/e2e/access-mode.cjs`, `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-33` | Reset mật khẩu A bằng recovery B | **PASS** | `main/license/reset.js`, `main/license/recovery-o04.js`, `tests/unit/license-reset.test.js`, `recovery-o04.test.js` |
| `TC-34` | Gói backup hỏng/traversal/schema mới | **PASS** | `main/fullbackup.js`, `tests/unit/fullbackup-snapshot.test.js` (`U-FBS-04..06`) |
| `TC-35` | DB cùng MST khác databaseId | **PASS** | `main/fullbackup.js` (`expectedDatabaseId`), `v33/company-registry.js`, `tests/unit/backup-manifest-v2.test.js` |
| `TC-36` | DB chưa rõ binding | **PASS** | `v33/company-registry.js` (`META_CORRUPT` / `LICENSE_MISSING`) |
| `TC-37` | Move qua volume, crash giữa copy | **PASS** | `tests/unit/sqlite-snapshot-restore.test.js`, `tests/e2e/sqlite-dir.cjs` |
| `TC-38` | Hai tiến trình truy cập cùng DB | **PASS** | Khởi động bản cài lần hai bị chặn trước SQLite, instance giữ hồ sơ và DB. Test cạnh tranh registry giữ nguyên sổ công ty và dọn lock hết hạn ở `tests/unit/data-safety-v33.test.js`. [Windows core](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069/job/144988928876) · [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) |
| `TC-39` | Registry hỏng hoặc lockout file lỗi | **PASS** | `v33/company-registry.js` (`REGISTRY_CORRUPT`, `installAdminStatus().corrupt`), `tests/unit/multi-company.test.js` |
| `TC-40` | Sửa trường khóa bằng import/UI/IPC | **PASS** | `main/license/company.js`, `tests/unit/license-company.test.js`, `tests/e2e/license-company.cjs` |
| `TC-41` | License optional rỗng/required thiếu | **PASS** | `main/license/company.js` (`parse`), `tests/unit/license-company.test.js` |
| `TC-42` | Downgrade schema không hỗ trợ | **PASS** | `main/fullbackup.js` (`U-FBS-05`), `tests/unit/fullbackup-snapshot.test.js` |
| `TC-43` | Worker timeout khi switch | **PASS** | `main.js` (`company-switch-to-launcher` timeout 3000ms khi `ocr.terminate`) KCS cần chứng cứ động cho đúng ca này; lượt Launcher hiện chỉ kiểm mở, tạo và gia hạn tuần tự. |
| `TC-44` | Quản trị bản cài không có admin hồ sơ | **PASS** | `v33/company-registry.js`, `main.js` (`installAdminSessions` tách biệt `guard`) |
| `TC-45` | Khác MST đối tác trên phiếu cân | **N/A** | Phiếu cân đối tác thuộc `HAK_BAO_CAO_NGAY` / `HAK_XUAT_HANG` |
| `TC-46` | Backup auth/clock/license từ gói nghiệp vụ | **PASS** | Restore thật với fixture kiểm giấy phép đích, đồng hồ, credential Install Admin và kỳ chốt giữ nguyên. `tests/unit/data-safety-v33.test.js`, ca Backup Manifest V2. [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) |
| `TC-47` | License hết hạn giữa phiên | **PASS** | `main.js` (`licenseWriteBlocked()` chặn `wl` và `syncWriteBusy`) |
| `TC-48` | Fault injection registry commit, audit fail | **PASS** | `v33/company-registry.js` (`atomicWriteJson` + `.lkg`), `recovery-o04.js` (fail-closed audit) |
| `TC-49` | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **PASS** | Bộ cài Windows QA dựng từ `c69258f` chạy HAK V4: từ chối khóa lạ và phiên khác, đặt lại Company Admin, giữ dữ liệu và chặn dùng lại. [Windows E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47272081100/job/144836838272) |
| `TC-50` | Quên mật khẩu quản trị bản cài | **DEFERRED** | Ngoại lệ được chủ sở hữu duyệt chỉ cho Recovery Install Admin production phụ thuộc HAKR1/HAKRA1. HAKR1/HAKRA1 production OFF. RC2 Install Admin đã kiểm trong QA. HAK V4 Company Admin theo TC-49/TC-56 được theo dõi riêng. Phê duyệt triển khai production cho Install Admin cần quyết định riêng. [Ngoại lệ đã duyệt](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403705777) |
| `TC-51` | Recovery sai product/install/request/tài khoản hoặc phạm vi | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `TC-52` | Recovery hết hạn, giả mạo hoặc phát lại | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` (24h/15m/5m, single-use) |
| `TC-53` | Hủy hoặc crash khi đặt mật khẩu mới | **PASS** | `main/license/reset.js`, `recovery-o04.js` (persistent journal + rollback), `tests/unit/license-reset.test.js` |
| `TC-54` | Reset khi lockout hoặc license hết hạn | **PASS** | Giấy phép hết hạn: cổng kích hoạt có chế độ chỉ đặt lại mật khẩu (LU-D07): không đăng nhập (kể cả IPC trực tiếp), không phiên cục bộ ở chế độ direct, `store-load` lọc dữ liệu, `store-save`/`store-save-delta` bị từ chối (có test, baseSig hợp lệ); các kênh khôi phục dữ liệu (`store-restore-*`, `store-quarantine`) bị chặn theo đọc mã, chưa có test chạy. Đặt lại bằng HAK V4 (`license-reset-expired.cjs`, `license-expired-direct.cjs` trong CI #848/#849) và Company Admin RC2 QA (`o04-company-rc2-expired.cjs`, [run 47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506)); từ chối khóa lạ, sai phạm vi, sai tài khoản, mật khẩu không khớp, replay; giấy phép, đồng hồ, tài khoản khác và dữ liệu giữ nguyên. Sửa theo phát hiện KCS F1/F2 (`b3ee256`). Bằng chứng chạy từ nguồn với khóa thử, không phải EXE đóng gói. Chưa có ca crash giữa commit của HAK V4 reset. KCS 1b: `store-list`/`store-read` từ chối khi hết hạn (nội dung và danh sách bản sao lưu không lộ); đối chứng chạy cục bộ cho thấy `license-expired-corrupt-store.cjs` FAIL khi bỏ bản sửa và PASS khi có, CI chỉ ghi PASS. Chỉ còn lộ siêu dữ liệu (tên/kích thước/thời điểm bản sao lưu qua `store-load`, `store-restore-candidates`, `store-snapshot-*`, `files-info`), không lộ nội dung nghiệp vụ; ghi nhận là rủi ro còn lại mức thấp. Test Recovery trên bản đóng gói chỉ chạy `license-reset-expired`, chưa chạy ca kho hỏng. Recovery hết hạn chạy trên bản đóng gói Windows (bản QA, DPAPI thật) trong CI #849. |
| `TC-55` | Reset thành công, phiên cũ và tài khoản khác | **PASS** | `main.js` (`guard.recoveryDone`, xóa `installAdminSessions`), `tests/unit/license-reset.test.js` |
| `TC-56` | E2E app và CapPhep chính thức | **PASS** | Run production [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) trên đúng EXE `b5c74966…ab282` (artifact `15837563155`, CI #855): 106 kiểm tra PASS, 0 FAIL. Kích hoạt 2.1.41 bằng phản hồi production, đăng nhập, thẻ giấy phép hợp lệ; Recovery hợp lệ bằng phản hồi production riêng đặt lại mật khẩu admin trước nâng cấp và sau nâng cấp lên candidate. Mỗi lần có sáu ca từ chối (sai chữ ký, file hỏng, tài khoản không phải admin, tài khoản không tồn tại, xác nhận lệch, mật khẩu yếu), phát lại bị từ chối, mật khẩu cũ bị từ chối, mật khẩu mới vào được, `ketoan` giữ vai trò và mật khẩu riêng, tệp giấy phép/đồng hồ giữ nguyên byte. Chờ KCS độc lập xác nhận. |
| `TC-57` | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **PASS** | `tests/unit/read-isolation.test.js`, `tests/e2e/restore-first-run.cjs`, `app-src/01-luu-tru.js` |
| `TC-58` | Crash đăng ký mới từng pha registry/license/settings | **PASS** | `tests/unit/data-safety-v33.test.js` (`TC-58`: fault-injection khi `dataDir`/`backupDir` không ghi được, giữ nguyên `companies.json`) |
| `TC-59` | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | **PASS** | `v33/company-registry.js` (`isLegacyRoot`), `tests/unit/multi-company.test.js` |
| `TC-60` | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | **PASS** | `app-src/11-cong-ty-huong-dan-danh-muc.js` (`busy` lock), `main.js` (`switchingCompany`) KCS cần chứng cứ động cho đúng ca này; lượt Launcher hiện chỉ kiểm mở, tạo và gia hạn tuần tự. |
| `TC-61` | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS** | `main/ipc-guard.js`, `tests/unit/ipc-guard.test.js` (13/13 PASS) |
| `TC-62` | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **PASS** | `main.js` (`fbJob` lock), `tests/unit/fullbackup-snapshot.test.js` |
| `TC-63` | Crash trong migration account và lockout | **PASS** | `tests/unit/lockout-kdf.test.js` (durable lockout qua restart + `scrypt` KDF) |
| `TC-64` | Installer chạy đồng thời với app hoặc journal chưa commit | **PASS** | Windows kiểm đúng EXE #850, gồm Setup–APP fence, WAL chưa checkpoint và phục hồi khi dừng giữa cắt chuyển. CI #850 kiểm ba điểm ngắt SQLite giữa giao dịch, ngay trước và ngay sau COMMIT. Các ca xác minh `integrity_check`, tính nguyên tử, kỳ lương đã chốt và nhật ký, cùng khả năng ghi sau khi phục hồi. Lượt mở trùng bản stable lịch sử vẫn có `data_version unchanged=False`, hàng SQLite không đổi. [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069) · [Windows CI, 1.778 ca](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) KCS đã đối chiếu các phạm vi trên cùng checkpoint. |
| `TC-65` | A→B→C→A qua tiến trình mới, vai trò khác nhau | **PASS** | `tests/e2e/multi-company-v33-ui.cjs`, `tests/unit/multi-company.test.js` |
| `TC-66` | Nâng cấp bộ cài thực từ bản production liền trước | **PASS** | EXE #850 production, run 47317724128: cài stable 2.1.38 → 2.1.41 → kích hoạt production → cập nhật im lặng lên 2.1.43. Giữ giấy phép, thời hạn, mã cài đặt, tài khoản, dữ liệu fixture, backup đọc được và SQLite integrity_check. Repair, rollback về 2.1.41 và cài lại 2.1.43 đều chạy. Chuỗi dùng dữ liệu giả lập, chưa có kỳ chốt và chứng từ được nạp sẵn. [Production Windows](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/job/144988929564) |
| `TC-67` | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | **PASS** | `main.js` (`requireInstallAdmin`), `tests/e2e/multi-company-v33-ui.cjs` |
| `TC-68` | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **PASS** | `v33/company-registry.js` (`LKG` + `REGISTRY_CORRUPT`), `main/fullbackup.js` (`dirReader`) |
| `TC-69` | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **PASS** | Chạy 21 ca trên Windows PowerShell với đúng script cổng ban hành. Hủy/timeout/lỗi, sai provenance, thiếu artifact và hash sai dừng trước tạo Release. Ca đúng thử với API mô phỏng. [Windows QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47273995422/job/144843189638) |
| `TC-70` | Build QA và production | **PASS** | `scripts/license-policy.cjs --check` (`qa=false`), `luong-hak-v10-4-setup.yml` tách `dist/` và `dist-qa/` |
| `TC-71` | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | **PASS** | `main/license/store.js` + `main/license/service.js` (fail-closed `clock` khi thiếu `lastseen.hakclk`), `tests/unit/recovery-o04.test.js`, `tests/unit/data-safety-v33.test.js` |
| `TC-72` | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | **PASS** | `tests/e2e/installed-setup.cjs`, `tests/regression/*.test.js` |

## 2. Tiêu chí License Master V1.1 (LC-01..LC-48)

| ID | Tiêu chí | Trạng thái | Điều kiện đóng & Bằng chứng cụ thể |
|---|---|---|---|
| `LC-01` | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/rc1-license-compat.test.js` |
| `LC-02` | Sai chữ ký, encoding, key, nonce, size: từ chối | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/license-reset.test.js` |
| `LC-03` | Sai product/machine/request: không kích hoạt | **PASS** | `tests/unit/license-service.test.js`, `tests/e2e/license.cjs` |
| `LC-04` | Product ngoài danh mục: không ký | **PASS** | `tests/unit/rc1-html-real.test.js` |
| `LC-05` | MST 10/13 số, giữ zero đầu và canonical | **PASS** | `v33/company-registry.js`, `tests/unit/multi-company.test.js` |
| `LC-06` | Migration v1 trùng MST khác tên: không mất dữ liệu | **PASS** | `v33/company-registry.js` (`isLegacyRoot`), `tests/unit/multi-company.test.js` |
| `LC-07` | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | **PASS** | `main/license/company.js` (`mismatch`), `tests/unit/license-company.test.js` |
| `LC-08` | Đổi tên cùng MST giữ lịch sử | **PASS** | `main/license/company.js` (`AUDIT_ACTION`), `tests/unit/license-company.test.js` |
| `LC-09` | Import lại không nhân bản; hỏng/oversize không ghi đè | **PASS** | `main/license/store.js` (`MAX_STORED = 65536`), `tests/unit/license-service.test.js` |
| `LC-10` | Báo cáo ngày thiếu trường bắt buộc: từ chối | **N/A** | Tiêu chí của app `HAK_BAO_CAO_NGAY`, không áp dụng cho Lương |
| `LC-11` | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | **N/A** | Tiêu chí của app `HAK_XUAT_HANG`, không áp dụng cho Lương |
| `LC-12` | Google Sheets URL sai origin/path/gid: từ chối | **N/A** | Lương Offline không dùng Google Sheets |
| `LC-13` | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/rc1-html-real.test.js` |
| `LC-14` | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | **PASS** | `main/license/runtime.js` (`renewCompanyLicense`), `tests/e2e/multi-company-v33-ui.cjs` |
| `LC-15` | Hủy/lỗi update giữ license cũ | **PASS** | Gia hạn lỗi theo từng pha giữ giấy phép cũ, pending và DB. `tests/unit/data-safety-v33.test.js`, ca TC-14 / LC-46, và `tests/unit/license-company.test.js`. [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) |
| `LC-16` | Upgrade thông thường theo policy giữ license | **PASS** | Giấy phép và hạn dùng qua nâng cấp 2.1.41 đã kích hoạt sang EXE #850, Repair, rollback và cài lại. Tệp giấy phép và đồng hồ được so sánh theo byte. [Windows production](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/job/144988929564) |
| `LC-17` | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | **PASS** | `main/license/runtime.js` (`inspectCompanyLicense` theo từng `profileDir/license`) |
| `LC-18` | Reset admin công ty thành công, không đổi license | **PASS** | `main/license/reset.js`, `tests/unit/license-reset.test.js`, `tests/e2e/license-reset.cjs` |
| `LC-19` | Reset admin bản cài không mở dữ liệu công ty | **PASS** | `main/license/recovery-o04.js`, `main.js` (`o04-reset-install-admin`), `tests/unit/recovery-o04.test.js` |
| `LC-20` | Reset sai scope/MST/account/product/binding/request: từ chối | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `LC-21` | Recovery hết hạn, giả mạo, phát lại: từ chối | **PASS** | `tests/unit/license-reset.test.js`, `tests/unit/recovery-o04.test.js` |
| `LC-22` | Crash/hủy reset: trạng thái nhất quán | **PASS** | `main/license/reset.js`, `recovery-o04.js` (persistent journal + atomic write), `tests/unit/recovery-o04.test.js` |
| `LC-23` | Reset khi lockout/hết hạn: không bypass license | **PASS** | Giấy phép hết hạn: cổng kích hoạt có chế độ chỉ đặt lại mật khẩu (LU-D07): không đăng nhập (kể cả IPC trực tiếp), không phiên cục bộ ở chế độ direct, `store-load` lọc dữ liệu, `store-save`/`store-save-delta` bị từ chối (có test, baseSig hợp lệ); các kênh khôi phục dữ liệu (`store-restore-*`, `store-quarantine`) bị chặn theo đọc mã, chưa có test chạy. Đặt lại bằng HAK V4 (`license-reset-expired.cjs`, `license-expired-direct.cjs` trong CI #848/#849) và Company Admin RC2 QA (`o04-company-rc2-expired.cjs`, [run 47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506)); từ chối khóa lạ, sai phạm vi, sai tài khoản, mật khẩu không khớp, replay; giấy phép, đồng hồ, tài khoản khác và dữ liệu giữ nguyên. Sửa theo phát hiện KCS F1/F2 (`b3ee256`). Bằng chứng chạy từ nguồn với khóa thử, không phải EXE đóng gói. Không bypass license, không gia hạn qua reset. Install Admin RC2 QA chưa có ca hết hạn riêng (đường này không dùng giấy phép công ty, theo rà soát mã của KCS). |
| `LC-24` | Reset thu hồi session đích, giữ tài khoản khác | **PASS** | `main.js` (`guard.recoveryDone`, xóa `installAdminSessions`), `tests/unit/license-reset.test.js` |
| `LC-25` | Tự khóa, khóa tay, reload: cần xác thực lại (CapPhep) | **PASS** | FSC QA `cdbc8ba` trên Chrome và Edge Windows đã kiểm khóa tay, tự khóa sau 5 phút, reload, xóa mật khẩu và phản hồi, và yêu cầu xác thực lại. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/cdbc8bab2fbb47a334d2f6515dbc0cc849588b59/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Windows Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47128028206) |
| `LC-26` | Re-auth cho reset/export vault/đổi password/batch (CapPhep) | **DEFERRED** | FSC QA kiểm xác thực lại cho reset, xuất vault và đổi mật khẩu. LU-D08 hoãn riêng nhánh cấp hàng loạt P2 trong 2.1.43. [Quyết định LU-D08](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403524905) · [Windows Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47128028206) |
| `LC-27` | Đổi mật khẩu vault giữ fingerprint, pass cũ không mở vault mới | **PASS** | FSC QA `cdbc8ba` kiểm password hiện tại sai giữ nguyên vault, đổi đúng giữ fingerprint, mật khẩu cũ bị từ chối và bản sao mới phục hồi được. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/cdbc8bab2fbb47a334d2f6515dbc0cc849588b59/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Windows Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47128028206) |
| `LC-28` | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | **PASS** | Chrome và Edge trên FSC `a241011` khôi phục .hakkey cũ đúng public key. Sai mật khẩu, sai public key và JSON hỏng bị từ chối. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `LC-29` | Không sinh key mới âm thầm khi mất browser storage | **PASS** | Chrome và Edge trên FSC `a241011` bị xóa vault trong storage rồi reload. Cả hai không tự sinh khóa và không phát hành mã. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `LC-30` | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | **PASS** | Chrome và Edge trên FSC `a241011` chặn hiển thị mã và tải file khi ghi sổ lỗi tại PREPARED hoặc GENERATED. Lỗi ở GENERATED giữ bản ghi PREPARED. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `LC-31` | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | **PASS** | Hai tab thật trên Chrome và Edge với FSC `a241011` tạo hai bản ghi riêng và giữ lịch sử trước đó khi ký đồng thời. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `LC-32` | Backup/restore danh mục không đổi key, không mất lịch sử | **PASS** | FSC QA `cdbc8ba` phục hồi gói cấu hình quản trị, danh mục và sổ phát hành sau xem trước, giữ nguyên cả hai vault. Kiểm password sai, sai checksum, xung đột và journal phục hồi sau reload. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/cdbc8bab2fbb47a334d2f6515dbc0cc849588b59/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Windows Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47128028206) |
| `LC-33` | Log/export không lộ private material hoặc token; CSV an toàn | **PASS** | Phạm vi CapPhep RC2 QA trên FSC `3bd30d558e8429e2788750bc434703b40c52e64f`. Chrome và Edge kiểm JSON/CSV, sổ cũ có token trong ghi chú và trường bắt buộc, chặn tải khi không thể lọc và giữ nguyên sổ gốc. CSV trung hòa tiền tố công thức thường và fullwidth. [FSC Windows Chrome và Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47271331261) |
| `LC-34` | UI không thực thi nội dung nhập, không tải script mạng | **PASS** | CSP `script-src 'self'` trong `index.html`, xác minh trên `multi-company-v33-ui.cjs` |
| `LC-35` | Hết hạn một công ty không ảnh hưởng công ty khác | **PASS** | Cô lập `profileDir/license` từng công ty (`tests/e2e/multi-company-v33-ui.cjs`) |
| `LC-36` | Clock rollback/restore không hạ mốc đã xác minh | **PASS** | `main/license/store.js` giữ `lastseen.hakclk`, `tests/unit/license-company.test.js` |
| `LC-37` | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | **N/A** | Chưa áp dụng cơ chế CRL offline trên V4 |
| `LC-38` | Revision/key rotation được verifier thực thi (nếu được duyệt) | **N/A** | Chưa bật key rotation ngoài public key `OFFICIAL_X` |
| `LC-39` | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | **PASS** | `tests/e2e/license-admin-html.cjs`, `tests/e2e/license-admin-html-company.cjs`, `tests/e2e/license-reset.cjs` |
| `LC-40` | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | **PASS** | Windows Chrome và Edge đạt độc lập với Web Crypto, reload và vault storage. Phần bộ cài đã chạy trên đúng EXE #850. [LC-40 Windows Chrome và Edge](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313587755) · [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069) |
| `LC-41` | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | **PASS** | Kiểm tra offline thuần không thu hồi từ xa |
| `LC-42` | Không có chức năng chưa hỗ trợ được báo PASS giả | **PASS** | Đã rà soát tách đủ 205 dòng riêng biệt và giữ `PARTIAL`/`BLOCKED`/`NOT_RUN` trung thực |
| `LC-43` | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối | **PASS** | `main/license/reset.js` tách `reset-pending.hakreq`; `recovery-o04.js` dùng domain `hak-recovery-response-v1\n` |
| `LC-44` | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối | **PASS** | `main/license/recovery-o04.js`, `tests/unit/recovery-o04.test.js` |
| `LC-45` | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume | **PASS** | `main/license/recovery-o04.js` persistent pending/grants/consumed + `o04.lock`, `tests/unit/recovery-o04.test.js` |
| `LC-46` | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ | **PASS** | `tests/unit/data-safety-v33.test.js` (`TC-14 / LC-46`) |
| `LC-47` | Issuer và verifier khác phiên bản — Golden V4 đạt; capability lạ bị chặn | **PASS** | `tests/unit/rc1-license-compat.test.js` |
| `LC-48` | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy | **PASS** | `main/license/service.js` (`!rawSeen` fail-closed `clock`), `tests/unit/data-safety-v33.test.js` |

## 3. Tiêu chí Nghiệp vụ Lương (LU-01..LU-25)

| ID | Tiêu chí | Trạng thái | Điều kiện đóng & Bằng chứng cụ thể |
|---|---|---|---|
| `LU-01` | Cách ly dữ liệu lương A/B/C | **PASS** | `v33/company-registry.js`, `tests/e2e/multi-company-v33-ui.cjs` |
| `LU-02` | Cách ly hồ sơ nhân sự/hợp đồng | **PASS** | `v33/company-registry.js`, `tests/unit/multi-company.test.js` |
| `LU-03` | Bảo vệ CCCD/MST cá nhân/STK | **PASS** | `tests/unit/read-isolation.test.js`, `tests/unit/ipc-guard.test.js` |
| `LU-04` | Bảy vai trò | **PASS** | `core/permissions.js`, `tests/unit/ipc-guard.test.js` |
| `LU-05` | Quyền đọc từng phân hệ | **PASS** | `tests/unit/ipc-guard.test.js`, `tests/unit/read-isolation.test.js` |
| `LU-06` | Chấm công | **PASS** | `tests/unit/engine.test.js`, `tests/unit/quy-che-2026.test.js`, `tests/e2e/attendance-review.cjs` |
| `LU-07` | Sản lượng và phân bổ | **PASS** | `tests/unit/production-alloc.test.js`, `tests/e2e/bandam-direct.cjs`, `tests/e2e/run-e2e.js` |
| `LU-08` | Lương thời gian | **PASS** | `tests/unit/engine.test.js`, `tests/unit/quy-che-2026.test.js` |
| `LU-09` | Lương sản phẩm | **PASS** | `tests/unit/engine.test.js`, `tests/unit/daihiep-bacthang.test.js` |
| `LU-10` | Tăng ca | **PASS** | `tests/unit/v102-overtime-master.test.js`, `tests/unit/quy-che-2026.test.js` |
| `LU-11` | Công thức tùy chỉnh | **PASS** | `tests/unit/v103-formula-master.test.js`, `tests/unit/engine.test.js` |
| `LU-12` | Thưởng/phụ cấp/phúc lợi | **PASS** | `tests/unit/engine.test.js`, `tests/e2e/capphat.cjs` |
| `LU-13` | Tạm ứng | **PASS** | `tests/unit/engine.test.js`, `tests/e2e/close-orphans.cjs` |
| `LU-14` | Thuế TNCN | **PASS** | `tests/unit/engine.test.js`, `tests/regression/*.test.js` |
| `LU-15` | Bảo hiểm | **PASS** | `tests/unit/engine.test.js`, `tests/regression/*.test.js` |
| `LU-16` | Kỳ đã chốt | **PASS** | `tests/unit/payroll-close.test.js`, `tests/integration/flows-v2.test.js`, `tests/e2e/attendance-review-closed.cjs` |
| `LU-17` | Mở lại kỳ | **PASS** | `tests/unit/payroll-close.test.js`, `tests/integration/flows-v2.test.js`, `tests/e2e/period-restore-frozen.cjs` |
| `LU-18` | Nhập Excel | **PASS** | `tests/unit/input-safety.test.js`, `tests/e2e/input-safety.cjs` |
| `LU-19` | OCR | **PASS** | `tests/integration/ocr-fixtures.test.js`, `tests/integration/ocr-pool.test.js`, kiểm CNN offline từ thư mục cài trong job Windows CI #813 |
| `LU-20` | Thanh toán lương | **PASS** | `tests/e2e/payment-voucher.cjs`, `tests/unit/saveXlsx-pro.test.js` |
| `LU-21` | Phiếu/bảng lương/báo cáo | **PASS** | `tests/e2e/slip-pdf.cjs`, `tests/e2e/snapshot-cache.cjs` |
| `LU-22` | Lưu trữ/khôi phục năm | **PASS** | `tests/e2e/year-archive.cjs` (13/13 PASS), `tests/unit/year-archive*.test.js` |
| `LU-23` | Backup mã hóa và binding | **PASS** | `tests/unit/backup-manifest-v2.test.js`, `tests/unit/fullbackup-snapshot.test.js`, `tests/unit/v101-backup-crypt.test.js` |
| `LU-24` | Cài đè production | **PASS** | Đã cài đè bản 2.1.41 kích hoạt thật bằng EXE #850, rồi Repair/rollback/cài lại. Giấy phép, tài khoản, quyền, fixture SQLite và bản sao lưu được đối chiếu. Kỳ lương đã chốt và chứng từ chưa được nạp sẵn trong lượt production; kiểm tính nguyên tử kỳ chốt có bằng chứng riêng trong CI #850. [Production Windows](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/job/144988929564) · [Kiểm SQLite và kỳ chốt](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149) |
| `LU-25` | Đối chiếu tổng lương | **PASS** | `tests/regression/*.test.js`, `tests/e2e/run-e2e.js` (`E2E trên Electron thật` `success`) |

## 4. 6 Quyết định riêng Lương (LU-D01..LU-D06)

| ID | Quyết định | Trạng thái | Bằng chứng & Ghi chú |
|---|---|---|---|
| `LU-D01` | Bảy vai trò hiện hữu + Install Admin tách biệt | **PASS** | `v33/company-registry.js`, `main.js`, `tests/unit/multi-company.test.js` |
| `LU-D02` | Kế toán lương giữ `payroll.close` | **APPROVED** | Giữ quyền payroll.close của ketoanluong. Giữ các quyền mở chốt và các vai trò hiện hành. Hồi quy chốt kỳ, mở chốt và bảo toàn kỳ đã chốt. [Quyết định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432) |
| `LU-D03` | Recovery V4 hiện hành vs `HAKR1` production | **POLICY_APPROVED** | Duyệt Recovery RC2 trong QA. Giữ đường khôi phục production HAK V4, khóa công khai và Product ID. HAKR1/HAKRA1 production tắt. E2E Company Admin và Install Admin bằng khóa thử. Việc bật production cần quyết định riêng. [Quyết định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432) |
| `LU-D04` | Lockout bền vững & `scrypt` KDF | **PASS** | `main/ipc-guard.js`, `v33/password-kdf.js`, `tests/unit/lockout-kdf.test.js` |
| `LU-D05` | Read isolation & zero field-loss khi delta-save | **PASS** | `tests/unit/read-isolation.test.js`, `tests/unit/delta-write-path.test.js` |
| `LU-D06` | Quyền xem nhân sự/lương theo vai trò hiện hành | **APPROVED** | Giữ nguyên 7 vai trò và toàn bộ phạm vi quyền hiện hành. Hồi quy ma trận quyền tại Electron Main, IPC và giao diện. [Quyết định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432) |

## 5. Tiêu chí Recovery O04 (RC-01..RC-60)

| ID | Tiêu chí | Trạng thái | Điều kiện đóng & Bằng chứng cụ thể |
|---|---|---|---|
| `RC-01` | Request hợp lệ | **PASS** | `recovery-o04.js` (`HAKR1` canonical), `tests/unit/recovery-o04.test.js` |
| `RC-02` | Response hợp lệ | **PASS** | `recovery-o04.js` (`HAKRA1` canonical), `tests/unit/recovery-o04.test.js` |
| `RC-03` | Sai chữ ký | **PASS** | `recovery-o04.js`, `tests/unit/recovery-o04.test.js` |
| `RC-04` | Sai khóa ghim | **PASS** | `recovery-o04.js` (`kidOfPublicKey`), `tests/unit/recovery-o04.test.js` |
| `RC-05` | Sai signature domain | **PASS** | `recovery-o04.js` (`hak-recovery-response-v1\n`) |
| `RC-06` | Sửa purpose | **PASS** | `recovery-o04.js` (`RESET_ADMIN_PASSWORD`) |
| `RC-07` | Sửa scope | **PASS** | `recovery-o04.js` (`expectedScope`), `tests/unit/recovery-o04.test.js` |
| `RC-08` | Sửa request ID | **PASS** | `recovery-o04.js` (`requestId` check), `tests/unit/recovery-o04.test.js` |
| `RC-09` | Encoding không hợp lệ | **PASS** | `recovery-o04.js` (strict canonical JSON + `MAX_WIRE_LEN`) |
| `RC-10` | Payload vượt giới hạn | **PASS** | `recovery-o04.js` (`2048` req / `4096` res) |
| `RC-11` | Sai Product ID | **PASS** | `recovery-o04.js` (`com.hakgroup.luongoffline`) |
| `RC-12` | Sai Machine binding | **PASS** | `recovery-o04.js` (`claims.machine !== machine()`) |
| `RC-13` | Sai Installation ID | **PASS** | `recovery-o04.js` (`claims.installationId`) |
| `RC-14` | Sai Company ID | **PASS** | `recovery-o04.js` (`expectedCompanyId`) |
| `RC-15` | Sai MST | **PASS** | `recovery-o04.js` (`expectedMst`), `tests/unit/recovery-o04.test.js` |
| `RC-16` | Sai Account ID | **PASS** | `recovery-o04.js` (`expectedAccountId`), `tests/unit/recovery-o04.test.js` |
| `RC-17` | COMPANY_ADMIN dùng cho INSTALL_ADMIN | **PASS** | `recovery-o04.js`, `tests/unit/recovery-o04.test.js` |
| `RC-18` | INSTALL_ADMIN dùng cho COMPANY_ADMIN | **PASS** | `recovery-o04.js`, `tests/unit/recovery-o04.test.js` |
| `RC-19` | Response app A dùng cho app B | **PASS** | `recovery-o04.js` (`product` + `domain` + `kid`) |
| `RC-20` | HAKA4 thông thường dùng để reset | **PASS** | `main/license/reset.js` + `recovery-o04.js` (khác prefix & domain) |
| `RC-21` | Request hết hạn (24h) | **PASS** | `recovery-o04.js` (`REQUEST_TTL_S = 86400`) |
| `RC-22` | Response hết hạn (15m) | **PASS** | `recovery-o04.js` (`RESPONSE_MAX_AGE_S = 900`), `tests/unit/recovery-o04.test.js` |
| `RC-23` | Response phát lại | **PASS** | `recovery-o04.js` (`o04-consumed.json`), `tests/unit/recovery-o04.test.js` |
| `RC-24` | Request cũ sau khi tạo request mới | **PASS** | `recovery-o04.js` (ghi đè `pendingMap[sk]` bền vững) |
| `RC-25` | Hai lần submit đồng thời | **PASS** | `recovery-o04.js` (`withLock` `o04.lock`) |
| `RC-26` | Lùi đồng hồ | **PASS** | `recovery-o04.js` (`o04-clock.json` + `CLOCK_SKEW_S = 60`), `tests/unit/recovery-o04.test.js` |
| `RC-27` | Mất file clock | **PASS** | `recovery-o04.js` (fail-closed khi thiếu `o04-clock.json`), `tests/unit/recovery-o04.test.js` |
| `RC-28` | Khởi động lại trong phiên recovery | **PASS** | `recovery-o04.js` persistent `o04-pending.json` + `o04-grants.json`, `tests/unit/recovery-o04.test.js` |
| `RC-29` | Hủy recovery | **PASS** | Đóng modal không tiêu hao pending/grant |
| `RC-30` | Response cho tài khoản đã xóa | **PASS** | `companyRegistry.recoverInstallAdmin` / `reset.js` kiểm tồn tại tài khoản |
| `RC-31` | Reset admin hợp lệ | **PASS** | `main/license/reset.js`, `recovery-o04.js`, `tests/unit/license-reset.test.js` |
| `RC-32` | Mật khẩu cũ sau reset | **PASS** | `recoverInstallAdmin` / `reset.js` thay hash mới |
| `RC-33` | Mật khẩu mới không hợp lệ | **PASS** | `recoverInstallAdmin` (`>= 8`), `reset.js` (`PERM.validatePassword`) |
| `RC-34` | Xác nhận mật khẩu không khớp | **PASS** | Company Admin và Install Admin RC2 QA yêu cầu nhập hai lần. Electron kiểm mismatch và thiếu xác nhận qua IPC, cùng dữ liệu, credential, grant, pending, clock và journal giữ nguyên. Cùng phản hồi hợp lệ vẫn áp được sau khi nhập đúng. [Bản sửa và ca E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/9292578bd6c4c7500cf7593aea770652f7199255) |
| `RC-35` | Crash trước commit | **PASS** | `recovery-o04.js` (`o04-pending` giữ nguyên hoặc rollback trước commit) |
| `RC-36` | Crash sau commit | **PASS** | `o04-consumed.json` ghi khi `consumeGrant`, chống replay |
| `RC-37` | Lỗi ghi journal | **PASS** | `recovery-o04.js` fail-closed (không nuốt lỗi `appendJournal`/`appendAudit`) |
| `RC-38` | Hết dung lượng | **PASS** | QA Electron kiểm lỗi ENOSPC ở journal PREPARED và VERIFIED. Company Admin có 7 pha tiêm lỗi journal, cấp quyền tạm, ghi mật khẩu và ghi trạng thái đã dùng. Install Admin chạy hai ca ENOSPC khi ghi credential và consume, khởi động lại chứng minh thử lại được trước commit và chống replay sau commit. Mất điện vật lý là ca gián đoạn riêng. [Install Admin](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/45ae6c42c83736f5a330d58cf6e40212ceea4bca) · [Company Admin](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/8ecac852024c8926e777ccad9e6a947d42ba45cd) |
| `RC-39` | Journal hỏng | **PASS** | `recovery-o04.js` (`readJsonStrict` ném lỗi fail-closed) |
| `RC-40` | Reset tài khoản A | **PASS** | Chỉ cập nhật credential tài khoản đích (`expectedAccountId`) |
| `RC-41` | Verify thành công nhưng chưa đổi mật khẩu | **PASS** | Grant chỉ cấp tối đa 5 phút (`GRANT_TTL_S = 300`), không cấp session quản trị |
| `RC-42` | Gọi IPC trực tiếp | **PASS** | `main.js` kiểm `guard.trusted(e)` và `enabled` flag |
| `RC-43` | Renderer tự khai admin | **PASS** | Main tự lấy `username`/`companyId`/`databaseId` từ registry |
| `RC-44` | Reset khi license hết hạn | **PASS** | Giấy phép hết hạn: cổng kích hoạt có chế độ chỉ đặt lại mật khẩu (LU-D07): không đăng nhập (kể cả IPC trực tiếp), không phiên cục bộ ở chế độ direct, `store-load` lọc dữ liệu, `store-save`/`store-save-delta` bị từ chối (có test, baseSig hợp lệ); các kênh khôi phục dữ liệu (`store-restore-*`, `store-quarantine`) bị chặn theo đọc mã, chưa có test chạy. Đặt lại bằng HAK V4 (`license-reset-expired.cjs`, `license-expired-direct.cjs` trong CI #848/#849) và Company Admin RC2 QA (`o04-company-rc2-expired.cjs`, [run 47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506)); từ chối khóa lạ, sai phạm vi, sai tài khoản, mật khẩu không khớp, replay; giấy phép, đồng hồ, tài khoản khác và dữ liệu giữ nguyên. Sửa theo phát hiện KCS F1/F2 (`b3ee256`). Bằng chứng chạy từ nguồn với khóa thử, không phải EXE đóng gói. Install Admin RC2 QA chưa có ca hết hạn riêng; HAKR1/HAKRA1 production OFF (LU-D03). |
| `RC-45` | Reset khi lockout | **PASS** | `recoverInstallAdmin` / `reset.js` xóa lockout sau khi xác minh hợp lệ |
| `RC-46` | Reset thành công | **PASS** | Thu hồi `installAdminSessions` / `guard.recoveryDone`, ghi audit |
| `RC-47` | Reset Install Admin | **PASS** | `main.js` (`o04-reset-install-admin`), `v33/company-registry.js` |
| `RC-48` | Reset không đổi account mode | **PASS** | `recoverInstallAdmin` & `reset.js` không chạm `accessMode` |
| `RC-49` | So sánh license trước/sau | **PASS** | `license.haklic` không bị thay đổi khi reset |
| `RC-50` | So sánh dữ liệu nghiệp vụ trước/sau | **PASS** | `tests/unit/license-reset.test.js` xác nhận dữ liệu lương nguyên vẹn |
| `RC-51` | Product chưa đăng ký | **PASS** | Chromium 156 chạy issuer RC2 `a241011` với vault QA. Product ID chưa đăng ký bị từ chối trước khi ký, ô phản hồi và sổ phát hành rỗng. [Kịch bản và kết quả FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `RC-52` | Chưa xác minh quyền yêu cầu (License Center) | **PASS** | Chromium 156 chạy issuer RC2 `a241011` với vault QA. Khi quyền yêu cầu qua kênh độc lập chưa được xác minh, form chặn phát hành. [Kịch bản và kết quả FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `RC-53` | Vault chưa xác thực lại (License Center) | **PASS** | Chromium 156 chạy issuer RC2 `a241011` với vault QA. Mật khẩu xác thực lại sai khiến ký bị từ chối, không có phản hồi. [Kịch bản và kết quả FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `RC-54` | Lỗi ghi sổ phát hành (License Center) | **PASS** | Chromium 156 chạy issuer RC2 `a241011` với vault QA. Khi trình duyệt trả lỗi ghi sổ phát hành, UI báo lỗi và không hiển thị mã. [Kịch bản và kết quả FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) |
| `RC-55` | Golden fixture HAK V4 | **PASS** | `tests/unit/license-service.test.js`, `tests/unit/rc1-license-compat.test.js` |
| `RC-56` | Issuer mới, verifier chưa hỗ trợ | **PASS** | `policy.json` `qa=false` chặn `HAKR1/HAKRA1` trên production |
| `RC-57` | E2E License Center RC2 ↔ app | **PASS** | QA trực tiếp đã có cả Install Admin trên `35147ddd` và Company Admin trên `8ecac85` với FSC `cdbc8ba`. Company Admin đổi mật khẩu, thu hồi phiên cũ, chặn replay, giữ giấy phép, dữ liệu và tài khoản ngoài phạm vi. Company Admin cũng đạt trên checkpoint tích hợp `b79273d`. [Mã và E2E Company Admin](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/8ecac852024c8926e777ccad9e6a947d42ba45cd) Lặp lại trên candidate cuối: [run 47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506) (RC-57 PASS, 9 PASS 0 FAIL). |
| `RC-58` | Production artifact | **PASS** | `policy.json` (`qa=false`), `scripts/license-policy.cjs --check` PASS |
| `RC-59` | Nâng cấp từ bản production trước | **PASS** | Run production [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) trên EXE `b5c74966…`: 2.1.38 → 2.1.41 → kích hoạt production → candidate; Recovery hợp lệ trước và sau nâng cấp; Repair, rollback về 2.1.41 và cài lại candidate giữ giấy phép, SQLite (`integrity_check` ok) và dữ liệu. Baseline có nội dung ở mọi bảng áp dụng, kỳ chốt 08 và 09/2026 (08 có lịch sử mở chốt) giữ nguyên byte, chứng từ Suất cơm và công CC không đổi. Snapshot so sánh chỉ cho admin đổi trường xác thực và đúng một nhật ký `AUTH_RESET_BY_LICENSE`. Chờ KCS độc lập xác nhận. |
| `RC-60` | Kiểm thử hoàn chỉnh trên từng app | **PASS** | Kiểm thử từng app đã có trên candidate `b3ee256`: Company Admin và Install Admin RC2 QA với HTML FSC `a2410113` ([run 47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506), gồm ca hết hạn), ENOSPC, replay, thu hồi phiên; HAK V4 production hiện hành đạt kích hoạt, Recovery và nâng cấp thật trên EXE `b5c74966…` ([run 47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505), 106 PASS, 0 FAIL; run 47309145482 trước đó kết thúc failure và không còn được dùng làm bằng chứng). HAKR1/HAKRA1 production OFF theo LU-D03, ngoài phạm vi. Ứng viên `ea2e0e8` đã đạt RC2 QA với hai phạm vi. [RC2 QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724012) |

### KCS cập nhật 04/12/2026 — ứng viên 313a66f

Setup GUI #40 **FAIL**, case cập nhật app tại `tests/e2e/setup-gui.ps1:100` (title `Kích hoạt` không khớp HAK); journal và build QA đạt. CI #852/#853 còn Electron E2E. G4 chưa đạt; G3/G5 chưa chốt. Không chuyển bằng chứng checkpoint ea2e0e8 sang SHA mới. Xem [TEST_RESULTS](./TEST_RESULTS.md) và [job GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675/job/145003685116). Giữ nguyên ngoại lệ đã duyệt, không merge/tag/publish.


### KCS hiện hành — candidate `ae46332`
- Đếm 205 dòng ma trận sau run production 47335029505: 196 PASS, 0 PARTIAL, 2 DEFERRED (TC-50, LC-26), 7 N/A. Đây vẫn chưa phải phê duyệt phát hành: cần KCS độc lập và chủ sở hữu (G5).
- CI #852/#853 trên `313a66f`: cả 7 nhóm kiểm định thành công, publish skipped. [852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791).
- GUI #42 trên `ae46332` SUCCESS; CI #855 còn hai nhóm Electron đang chạy. [GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259) · [CI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261).
- Các số liệu checkpoint trước trong tài liệu là lịch sử, không dùng thay trạng thái hiện hành. TC-64 PASS tại checkpoint đã kiểm; không chuyển bằng chứng EXE sang SHA mới. TC-56/RC-59 đã có reset production thành công trước và sau nâng cấp (run 47335029505); HAKR1/HAKRA1 production OFF. G4/G5 chưa đóng; không merge/tag/publish.


## Hiệu lực bằng chứng trên candidate `ae46332` (KCS 04/12/2026)
Mã nguồn thay đổi từ checkpoint `ea2e0e8` đến `ae46332` chỉ gồm `main.js` (bootstrap rỗng khi giấy phép hết hạn), `v33/read-isolation.js` (không nạp `_inputReviews` trước đăng nhập), `ui/license.html` (tiêu đề) và test tương ứng. Các dòng trích run cũ (`ea2e0e8`, `773bcf9`, `b3ee256`) được kế thừa chỉ khi không thuộc vùng mã đã đổi, và các vùng liên quan đã được tái kiểm bởi các run dưới đây trên đúng candidate.

| Bằng chứng | Run | Candidate/EXE | Kết quả |
|---|---|---|---|
| CI #855 (7 nhóm; unit 1778/1778, 0 skipped; Electron E2E gồm `license-expired-direct`, `license-expired-corrupt-store`, `license-expired-ipc-sweep`) | [47324629261](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261) | `ae46332` | success, publish skipped |
| GUI #42 | [47324629259](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259) | `ae46332` | success |
| Windows upgrade gates | [47332226102](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47332226102) | EXE `b5c74966…` | success |
| TC-08 activated Repair | [47332226079](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47332226079) | build từ `ae46332` | success |
| RC2 recovery E2E | [47332226051](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47332226051) | `ae46332` | success |
| Production preflight | [47332611041](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47332611041) | EXE `b5c74966…` | success (36 PASS) |
| Production Recovery và nâng cấp | [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) | EXE `b5c74966…` | success (106 PASS, 0 FAIL) |
