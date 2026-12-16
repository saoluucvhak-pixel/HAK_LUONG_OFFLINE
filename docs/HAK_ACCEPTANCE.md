# HAK_ACCEPTANCE — Nghiệm thu V4.0 · LƯƠNG 2.1.47

Nguồn thật: `HAK_MASTER_V4.0.md` (30 tiêu chí TC01–TC30) và `docs/HAK_ACCEPTANCE_MATRIX.md` (205 tiêu chí, không đổi). Quy ước: **PASS** có bằng chứng đạt; **N/A** không áp dụng (có lý do); **DEFERRED** ngoại lệ chủ sở hữu đã phê duyệt; **NOT_RUN** chưa chạy (ghi trung thực, không tự coi là đạt).

## Định danh bản phát hành
| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.47 |
| Commit SHA (main) | `46f31be54f021530162f01dec7ad7bbcf677dfec` |
| CI Run ID (push trên main) | [48208819060](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48208819060) (CI #977, 7 job kiểm thử/build xanh) |
| Artifact ID / tên | 16240263220 / `HAK-LUONG-V10.4-Windows-Setup-977` (digest `sha256:b752f3e0a96097f8c5db6274955ac5e80587d1ab95d12f08728d06f6e7ff25e4`) |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.47.exe` SHA-256 | `8e8d57e542822a338f0f4710fe198b3223e95f0983024494883aa040f414f635` |
| Release / link bộ cài | [v2.1.47](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.47) (workflow publish run [48213576822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48213576822)) |

## 30 tiêu chí
| TC | Nội dung | Bằng chứng | Trạng thái |
|---|---|---|---|
| 01 | Đầy đủ chức năng nghiệp vụ | Ma trận 205; `npm test` 1820/1820; E2E Electron (CI) | PASS |
| 02 | Công thức tính toán | `docs/PAYROLL_FORMULAS.md`; file khóa SHA-256 trong `check-consolidation` không đổi; `v40-independent-reconciliation.test.js` (số tính tay) | PASS (đoàn phí: xem giới hạn) |
| 03 | Nhập, sửa, xóa đúng nghiệp vụ | `integration/flows`, `payroll-scenarios`, `v40-logic-fixes` (V40-03/04/08/14) | PASS |
| 04 | Kiểm soát dữ liệu sai và trùng | `import-*`, write-policy, gate lương (V40-05/06) | PASS |
| 05 | Tổng hợp, báo cáo, đối chiếu | Σ thu nhập − Σ khấu trừ = Σ thực lĩnh (V40 đối chiếu độc lập); `integration` báo cáo | PASS |
| 06 | Nhập xuất đúng định dạng | `bh-xlsx`, `exports`, `import-*`, `pdf-*` | PASS |
| 07 | Hồ sơ in đầy đủ, chính xác | `slip-pdf.cjs`, `payment-voucher.cjs`, `pdf-*` (kiểm tự động) | PASS (tự động; không có người xem trực quan trên Windows thật) |
| 08 | Bố cục, phân trang, chữ ký | `pdf-*`, workspace-visual (CI) | PASS (tự động) |
| 09 | Lưu trữ ổn định | SQLite/crash-durability, `sqlite-storage` tests, V40-08/13 | PASS |
| 10 | Cách ly dữ liệu giữa công ty | `multi-company*`, `company-external-data`; V40-07/11/12/13 (binding nội bộ, tráo `data.sqlite`, giả mạo `company-meta.json`) | PASS |
| 11 | Phân quyền và bảo vệ tài khoản | `read-isolation`, V40-01/02/09/10/14 (`canhan`, `chitiethd`, `thanhtoan`, `baomat`, bảng ẩn) | PASS |
| 12 | Sao lưu hoạt động | `fullbackup*` | PASS |
| 13 | Khôi phục hoạt động | `period-restore*`, `tc68-*`; workflow `qa-tc68-restore` | PASS (`qa-tc68-restore` Windows+Ubuntu, run 48205453286 thành công; `fullbackup*`, `period-restore*`) |
| 14 | Không mất dữ liệu khi nâng cấp | `legacy-upgrade.cjs`, `installed-setup.cjs` (cài đè từ bản Stable trước) | PASS (`installed-setup.cjs` trên EXE #977: cài đè giữ dữ liệu, 81 dòng PASS, 0 FAIL) |
| 15 | Phục hồi khi nâng cấp lỗi | P0 gián đoạn staging/activating (`qa-2147-p0`), `installed-setup.cjs` | PASS (`qa-2147-p0` run 48212549592 trên EXE #977: gián đoạn staging/activating, junction, 65 PASS, 0 FAIL) |
| 16 | Không còn rủi ro bảo mật nghiêm trọng chưa kiểm soát | `security_audit.py` `high: 0` (51 phát hiện mức thấp/trung bình, không `high`); `license-policy --check` | PASS |
| 17 | Cấp phép offline thống nhất | `LICENSING_HAK_V4.md`; `license-*` tests | PASS |
| 18 | Kích hoạt giấy phép hợp lệ | Khóa QA cách ly (`license-test-provision.cjs`); production không chạy | PASS với khóa QA; production NOT_RUN |
| 19 | Từ chối giấy phép sai, giả mạo, hết hạn | `license-*`, `tc47-profile` (khóa QA) | PASS với khóa QA |
| 20 | Bảo toàn giấy phép hợp lệ khi nâng cấp | `installed-setup.cjs` (cài đè giữ license) | PASS (`installed-setup.cjs` trên EXE #977, giữ license khi cài đè) |
| 21 | Bảo vệ khóa ký production của chủ sở hữu | `license-policy --check`: `policy.json` bản phát hành, `qa=false`; không có khóa riêng trong repo | PASS |
| 22 | Kiểm thử QA tự động, cách ly production | Workflows `qa-*`, khóa QA chỉ trong CI | PASS |
| 23 | Tạo bộ cài Windows | Job "Build bộ cài Windows" (CI) | PASS (job "Build bộ cài Windows" run 48208819060 thành công) |
| 24 | Kiểm thử cài đặt, khởi động, gỡ cài đặt | `installed-setup.cjs` | PASS (`installed-setup.cjs` trên EXE #977: cài, khởi động, gỡ cài không xóa dữ liệu; 81 PASS, 0 FAIL) |
| 25 | Kiểm thử nâng cấp | `installed-setup.cjs`, `qa-2147-p0` (nâng cấp tại chỗ, Standard User) | PASS (`installed-setup.cjs` và `qa-2147-p0` Standard User: nâng cấp tại chỗ, junction/symlink Desktop) |
| 26 | Không còn lỗi nghiêm trọng ảnh hưởng vận hành | Mục "Giới hạn thực tế"; không có lỗi mở mức nghiêm trọng đã biết | PASS (kèm giới hạn) |
| 27 | Giao diện thuận tiện | workspace-visual, `ui/*` tests (kiểm tự động) | PASS (tự động) |
| 28 | Kiểm thử bắt buộc đạt | 8/8 job bắt buộc của `luong-hak-v10-4-setup.yml` | PASS (7 job kiểm thử/build của run 48208819060 xanh; 1820/1820 test cục bộ; `qa-packaged-tc47` run 48205449550 và `qa-tc68-restore` run 48205453286 thành công) |
| 29 | Bộ cài có phiên bản, SHA-256, commit nguồn | `BUILD_INFO.json`, `SHA256SUMS.txt`, bảng định danh ở trên | PASS (`BUILD_INFO.json`, `SHA256SUMS.txt`, EXE tự băm khớp; bảng định danh ở trên) |
| 30 | Kiểm tra độc lập và bàn giao bộ cài | `scripts/post-merge-check.cjs 2.1.47 --wait` + báo cáo bàn giao | PASS kỹ thuật (`post-merge-check`: tag, 3 tệp, SHA-256, BUILD_INFO khớp); xem lưu ý nhãn Stable bên dưới |
| — | `TC-50` / `LC-26` | Ngoại lệ chủ sở hữu | DEFERRED |
| — | 7 mục N/A trong ma trận 205; `LU-D17A/B` | Ma trận | N/A |

## Giới hạn thực tế
- **Giấy phép production:** không chạy trong CI (V4.0). Nhóm C harness 106, TC-68 giao diện và TC-47/LU-D07 trên khóa production: **NOT_RUN**; chỉ có bằng chứng với khóa QA cách ly.
- **Đoàn phí:** engine không có khoản "đoàn phí" riêng; phần đang tính là KPCĐ. Nếu đoàn phí là khoản nhập tay thì đi qua "Trừ khác". Chưa tuyên bố đã kiểm công thức đoàn phí riêng.
- **Mẫu in:** kiểm tự động bằng PDF/ảnh, không có người xem trực quan trên Windows thật.
- **Ký số / SmartScreen:** không ký OV/EV, không đánh giá SmartScreen (theo V4.0).
- **`company_binding` hồ sơ nội bộ:** tự đóng dấu ở lần mở ghi sau khi kho đã có bảng `meta`; lần mở đầu của kho mới chưa có dấu.
- **Phạm vi bản phát hành:** `HAK_MASTER_V4.0.md` ghi "không nâng phiên bản trong đợt này"; 2.1.47 là bản gộp 2.1.45 + 2.1.46 (chưa từng phát hành riêng) + khép kín cô lập đọc/binding theo yêu cầu của chủ sở hữu ngày 09/12/2026.

## Bằng chứng CI
| Hạng mục | Run | Kết quả |
|---|---|---|
| PR #244 (head `707e17a`) | [48205435287](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48205435287) | 7 job kiểm thử + build xanh |
| Main `46f31be54f021530162f01dec7ad7bbcf677dfec` (CI #977) | [48208819060](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48208819060) | 7 job xanh; `publish-release` bỏ qua đúng thiết kế |
| QA TC-47/LU-D07 (khóa QA) | [48205449550](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48205449550) | thành công |
| QA TC-68 Full Restore (Windows+Ubuntu) | [48205453286](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48205453286) | thành công |
| QA mid-session expiry | [48205435375](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48205435375) | thành công |
| QA P0 Desktop junction+symlink, Standard User, EXE #977 | [48212549592](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48212549592) | thành công, 65 PASS, 0 FAIL |
| Phát hành | [48213576822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48213576822) | `publish-release` thành công; release `v2.1.47` |

## Lưu ý sau phát hành
- `scripts/post-merge-check.cjs 2.1.47 --wait`: mục 1, 4, 5, 6 PASS. Mục 3 FAIL là do script lấy run mới nhất của commit (run `publish`, nơi các job build/test bị bỏ qua theo thiết kế); run push #977 của cùng commit xanh. Mục 7 FAIL vì release được phát hành với nhãn **Stable (không phải Pre-release)**: ghi chú bản này khai "Stable nội bộ" theo `HAK_MASTER_V4.0.md`, trong khi script cũ kỳ vọng nhãn Pre-release và để CEO đổi nhãn. Quyết định nhãn thuộc chủ sở hữu.

---

# Bản ứng viên 2.1.49 (chưa phát hành)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.49 (`main`, PR [#248](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/248)) |
| Commit | `0c7e06fcd3528422ca45d76a9fe8b9ed2d8ba2d3` |
| CI push `luong-hak-v10-4-setup.yml` | [#985 — 48707708008](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48707708008): success (lint/unit, inherited-quality, mid-expiry-read, E2E Electron, build Windows, workspace-visual) |
| Bộ cài (artifact CI) SHA-256 | `9e93ffce41791be37f65283ac8ef2a334373c5ea594239ef3796329a357e9bb8` |
| Phát hành | CHƯA — chờ chủ sở hữu cho phép (`workflow_dispatch release_mode=publish`) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` (Standard User, trên EXE của run #985) | [48710651536](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48710651536) | success |
| `qa-packaged-tc47.yml` | [48710654232](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48710654232) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [48710658932](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48710658932) | success |

Kiểm cục bộ trước PR: `npm test` 1839 PASS / 0 FAIL; lint, build:app, license-policy OK; security_audit high = 0. Test mới `tests/unit/v40-security-stability.test.js` (8 ca).

## Bổ sung rà soát dependency và Apps Script — 12/12/2026

- Ứng viên rà soát dependency nằm trên nhánh `fix/bao-mat-webapp-luong-2026-12-12`, chưa merge/phát hành; cập nhật Electron và dependency build không thay đổi công thức lương, bản phát hành, test scope hoặc trạng thái tiêu chí. Xem [báo cáo bảo mật](./SECURITY_REVIEW_2026-12-12.md) để biết kết quả kiểm chứng và giới hạn.
- Báo cáo xác định rủi ro source Apps Script công khai nếu deployment đang hoạt động, nhưng deployment thực tế chưa được xác định. Không có kết luận nghiệm thu bảo mật deployment nào; đang chờ chủ sở hữu chọn archive deployment đã xác nhận không còn dùng, hoặc tiếp tục dùng và duyệt hardening trước khi phát hành phiên bản mới.
- Ma trận giữ nguyên **205 tiêu chí**, `TC-50`/`LC-26` `DEFERRED`, bảy `N/A` và quyết định `LU-D01..D08`. Không lấy dependency audit/build làm bằng chứng cho tiêu chí nghiệp vụ.

**Không chạy / chưa kiểm:** kiểm thử giấy phép production (NOT_RUN, chỉ dùng khóa QA trong CI); `TC-50`/`LC-26`/`LU-D01..D08` vẫn DEFERRED; chưa nghiệm thu thủ công trên máy Windows sạch; không ký số (SmartScreen có thể cảnh báo).

---

# Bản ứng viên 2.1.53 (chưa phát hành)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.53 (`main`, PR [#255](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/255); gồm thay đổi dependency của PR [#251](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/251), Electron 45.3.2 → 45.7.0) |
| Commit | `1321bba236d03babb0912b1d97d969936d63e4b7` |
| CI PR #255 (head `7ab0854`) | [#1009 — 49057362379](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49057362379): success (lint/unit, inherited-quality, consolidation, E2E Electron, electron-e2e, workspace-visual, build Windows) |
| CI push `luong-hak-v10-4-setup.yml` | [#1010 — 49059558697](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49059558697): success; `publish-release` bỏ qua đúng thiết kế |
| Artifact | 16653822283 / `HAK-LUONG-V10.4-Windows-Setup-1010` (digest `sha256:0c5d0f900801beda3b0825e7214497884e47c11b8ff52c7efc5aab341606dba6`) |
| Bộ cài (artifact CI) SHA-256 | `c7d84e8d34620cc2ec5bc246869d6a963b727b1b70b3ebead97beaf8a4b5430b` (theo log build "Tested installer SHA-256") |
| Phát hành | CHƯA — chờ chủ sở hữu cho phép (`workflow_dispatch release_mode=publish`) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` (Standard User, P0 Desktop junction + symlink, trên EXE của run #1010, đối chiếu SHA-256 trên) | [49061590239](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49061590239) | success |
| `qa-packaged-tc47.yml` (TC-47/LU-D07) | [49061591977](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49061591977) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [49061593451](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49061593451) | success |
| `luong-hak-setup-gui-probe.yml` (Setup có giao diện trên Windows) | [49061635782](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49061635782) | success |
| `qa-legacy-setup-probe.yml` trên `main` | [49061637219](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49061637219) | probe a success; probe b FAIL do probe còn chờ `alert()` cũ: từ 2.1.53 thông báo "Đã nâng cấp dữ liệu" là hộp của app và chặn cú nhấp của probe |
| `qa-legacy-setup-probe.yml` sau khi sửa probe (nhánh `qa/luong-2.1.53-acceptance`, chỉ sửa tệp test) | [49062557916](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49062557916) | probe a + probe b success (12 vòng mỗi probe) |

Kiểm cục bộ trước PR: `npm test` 1867 PASS / 0 FAIL; lint, build:app (`--check`), license-policy, kiểm hợp nhất OK; security_audit high = 0. Năm tệp chốt SHA-256 (`engine.js`, `hr.js`, `core/integrity.js`, `core/production-alloc.js`, `core/importer.js`) không đổi so với `bbe272a`. Test mới `tests/unit/v40-logic-ui-sync.test.js` (11 ca V2153-01..11).

- Ngoại lệ CI do chủ sở hữu duyệt ngày 13/12/2026: thêm `core/tax-config.js` vào danh sách loại trừ của bước `inherited-quality` (sửa điều kiện chồng lấn hiệu lực cấu hình thuế, mục 1.4 đặc tả; test V2153-05). Công thức tính lương không đổi.
- Ma trận giữ nguyên **205 tiêu chí**, `TC-50`/`LC-26` `DEFERRED`, bảy `N/A` và quyết định `LU-D01..D08`. Product ID `com.hakgroup.luongoffline`, App ID `vn.hak.luong`, khóa công khai HAK V4 không đổi; `HAKR1/HAKRA1` production vẫn `OFF`.
- `node scripts/post-merge-check.cjs 2.1.53 --stable` (13/12/2026): FAIL mục 1, 3, 4, 5, 6, 7 vì chưa có tag/bản phát hành `v2.1.53`. Đúng trạng thái "chưa phát hành"; cần chạy lại sau khi chủ sở hữu phát hành.

**Không chạy / chưa kiểm:** kiểm thử giấy phép production (NOT_RUN, chỉ dùng khóa QA trong CI); `TC-50`/`LC-26`/`LU-D01..D08` vẫn DEFERRED; chưa nghiệm thu thủ công trên máy Windows sạch; không ký số (SmartScreen có thể cảnh báo); không tự băm lại EXE ngoài CI (SHA-256 lấy từ log build).

---

# Bản 2.1.55 (đã phát hành Stable nội bộ)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.55 (PR [#258](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/258)) |
| Commit (tag `v2.1.55`) | `f7bf8773678d48b50cc68639d4a5c72ee80745a9` |
| CI push `luong-hak-v10-4-setup.yml` | [#1020 — 49131489394](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49131489394): success |
| Phát hành (`release_mode=publish`, chủ sở hữu bấm) | [#1021 — 49134421192](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49134421192): success; [v2.1.55](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.55) Stable nội bộ, Latest |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.55.exe` SHA-256 | `c15abc25f99efa791bdd6150c63def1aa05a81ffb5df004979e17f671aafd1ca` (khớp `SHA256SUMS.txt`) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` | [49140884785](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49140884785) | success |
| `qa-packaged-tc47.yml` | [49140880160](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49140880160) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [49140875401](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49140875401) | success |
| `qa-legacy-setup-probe.yml` | [49140877950](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49140877950) | success |
| `luong-hak-setup-gui-probe.yml` | [49140882434](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49140882434) | success |

- `node scripts/post-merge-check.cjs 2.1.55 --stable` (14/12/2026): **PASS** mục 1, 3 (15/15 job xanh ở commit tag), 4, 5, 6, 7.
- Bằng chứng nghiệp vụ: Đợt 1 và Đợt 2 bỏ hộp thoại gốc (`U-UI-BTN-07..10`), cô lập đọc `payrollApprovals` (`read-isolation-approvals.test.js`, 8 ca), tương phản `.tone-1..3` (`T-25.3`). Không đổi trạng thái tiêu chí nào.

# Bản 2.1.56 (đã phát hành Pre-release)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.56 (PR [#262](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/262), gồm PR [#261](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/261)) |
| Commit (tag `v2.1.56`) | `45546121144734138ab463c8378b6fada97e68dd` |
| CI PR #262 (head `e585134`) | [49209652293](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49209652293): success (8 job) |
| CI push `luong-hak-v10-4-setup.yml` | [#1031 — 49212392574](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49212392574): success; `publish-release` bỏ qua đúng thiết kế |
| Phát hành (`release_mode=publish`) | [#1032 — 49216212154](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49216212154): success; [v2.1.56](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.56) Pre-release (thử nghiệm có kiểm soát), Latest vẫn `v2.1.55` |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.56.exe` SHA-256 | `b2efede78bc7d5a81e629c62ce0a7b26c331bdb6acf5c1a94bcbafa35f871438` (log build `SETUP_SHA256`, khớp `SHA256SUMS.txt`) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` (trên EXE của run #1031, đối chiếu SHA-256 trên) | [49215147102](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49215147102) | success |
| `qa-packaged-tc47.yml` (tự build trên `main` `4554612`) | [49215191517](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49215191517) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [49215193618](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49215193618) | success |
| `qa-legacy-setup-probe.yml` | [49215195816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49215195816) | success |
| `luong-hak-setup-gui-probe.yml` | [49215198042](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49215198042) | success |

- `node scripts/post-merge-check.cjs 2.1.56 --stable` (14/12/2026): **PASS** mục 1, 3 (15/15 job xanh ở commit tag), 4, 5, 6, 7 (nhãn Pre-release).
- Bằng chứng nghiệp vụ: `v2156-phu-cap-cong-tac.test.js` (PC1–PC6), `U-UI-BTN-11`/`11b` (Đợt 3, `retroAsk`). Kiểm cục bộ trước PR: `npm test` 1908/1908, E2E 303/303. Ngoại lệ CI do chủ sở hữu duyệt 14/12/2026: `core/payroll/formula-master.js`, `core/payroll/formula-approval.js`.
- Ma trận giữ nguyên **205 tiêu chí**, `TC-50`/`LC-26` `DEFERRED`, bảy `N/A` và quyết định `LU-D01..D08`. Product ID `com.hakgroup.luongoffline`, App ID `vn.hak.luong`, khóa công khai HAK V4 không đổi; `HAKR1/HAKRA1` production vẫn `OFF`.

**Không chạy / chưa kiểm:** kiểm thử giấy phép production (NOT_RUN); chưa nghiệm thu thủ công trên máy Windows sạch; không ký số (SmartScreen có thể cảnh báo).

# Bản 2.1.57 (đã phát hành Pre-release)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.57 (PR [#263](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/263)) |
| Commit (tag `v2.1.57`) | `0aa4545a2c11bcac2451bb840ff489488d1e64dc` |
| CI PR #263 (head `ded5ee9`) | [#1033 — 49240189968](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49240189968): success |
| CI push `luong-hak-v10-4-setup.yml` | [#1034 — 49270817412](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49270817412): success ở lần chạy thứ 2. Lần 1 job `electron-e2e` đỏ một lần (`year-archive.cjs` hết giờ chờ màn đăng nhập), cùng cây mã với PR #263 đã xanh; chạy lại job một lần thì xanh. `publish-release` bỏ qua đúng thiết kế |
| Phát hành (`release_mode=publish`) | [#1035 — 49277923306](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49277923306): success; [v2.1.57](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.57) Pre-release (thử nghiệm có kiểm soát) |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.57.exe` SHA-256 | `da2466091167c6101e47de7d0fed075d11d755cd953f0a1e71642fd9e4bf2a0b` (log build `SETUP_SHA256`, khớp `SHA256SUMS.txt`) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` (trên EXE của run #1034, đối chiếu SHA-256 trên) | [49276613710](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49276613710) | success |
| `qa-packaged-tc47.yml` (tự build trên `main` `0aa4545`) | [49276617928](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49276617928) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [49276621801](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49276621801) | success |
| `qa-legacy-setup-probe.yml` | [49276625401](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49276625401) | success |
| `luong-hak-setup-gui-probe.yml` | [49276629946](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49276629946) | success |

- `node scripts/post-merge-check.cjs 2.1.57 --stable` (14/12/2026): **PASS**.
- Bằng chứng nghiệp vụ: `v2157-mst-cccd.test.js` (MST1–MST5: thêm nhân viên và người phụ thuộc nhận Mã số thuế 12 số theo số CCCD; 10/13/10-3 số vẫn nhận; độ dài khác vẫn chặn).
- Ngoại lệ CI do chủ sở hữu duyệt 14/12/2026: `core/hr-create.js`, `core/dependents.js` (chỉ nới quy tắc Mã số thuế). Năm tệp khóa SHA-256 và hai tệp ngoại lệ (`core/tax-config.js`, `core/payroll/formula-evaluator.js`) không đổi.
- Ma trận, `TC-50`/`LC-26`, `LU-D01..D08`, Product ID, App ID, khóa HAK V4, `HAKR1/HAKRA1` production `OFF`: không đổi.

**Không chạy / chưa kiểm:** kiểm thử giấy phép production (NOT_RUN); chưa nghiệm thu thủ công trên máy Windows sạch; không ký số (SmartScreen có thể cảnh báo).

# Bản 2.1.58 (đã phát hành; nay là Stable nội bộ)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.58 (PR [#265](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/265), gồm PR [#264](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/264)) |
| Commit (tag `v2.1.58`) | `0f362a2bbf2310307bd8d64dfa6a37308dc0d8e5` |
| CI PR #265 (head `a7c1dec`) | [#1038 — 49464214195](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49464214195): success |
| CI push `luong-hak-v10-4-setup.yml` | [#1039 — 49467160063](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49467160063): success; `publish-release` bỏ qua đúng thiết kế |
| Phát hành (`release_mode=publish`) | [#1040 — 49471354272](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49471354272): success; [v2.1.58](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.58). Ghi chú khai "thử nghiệm có kiểm soát"; nhãn hiện tại trên GitHub là bản phát hành thường (Stable nội bộ), đổi nhãn là việc của chủ sở hữu |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.58.exe` SHA-256 | `55c604c82e18b6fd504369825d7a060608db132e4ab926680215ec9c8f837b3e` (khớp `SHA256SUMS.txt`, `post-merge-check` tự băm lại) |

| QA (khóa QA chỉ trong CI) | Run | Kết quả |
|---|---|---|
| `qa-2147-p0.yml` (trên EXE của run #1039, đối chiếu SHA-256 trên) | [49470209654](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49470209654) | success |
| `qa-packaged-tc47.yml` (tự build trên `main` `0f362a2`) | [49470212267](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49470212267) | success |
| `qa-tc68-restore.yml` (Windows + Ubuntu) | [49470214820](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49470214820) | success |
| `qa-legacy-setup-probe.yml` | [49470217288](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49470217288) | success |
| `luong-hak-setup-gui-probe.yml` | [49470220253](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49470220253) | success |

- `node scripts/post-merge-check.cjs 2.1.58 --stable` (16/12/2026): **PASS** mục 1, 3 (15/15 job xanh ở commit tag), 4, 5, 6, 7 (nhãn Stable nội bộ).
- Bằng chứng nghiệp vụ: `ngay-vn-utc.test.js` (NGAY-VN0..5, chạy `TZ=UTC` lúc 00:30 giờ Việt Nam: ngày hôm nay, mốc hợp đồng sắp hết hạn, khóa bộ đệm báo cáo); `snapshot-cache.cjs` chạy lặp 30 lần liên tiếp đều 21/21. Kiểm cục bộ: `npm test` 1919/1919, E2E 303/303.
- Không đổi tệp nào trong `core/`, `main/`, năm tệp khóa SHA-256 và các tệp ngoại lệ; không thêm ngoại lệ CI.
- Ma trận, `TC-50`/`LC-26`, `LU-D01..D08`, Product ID, App ID, khóa HAK V4, `HAKR1/HAKRA1` production `OFF`: không đổi.

**Không chạy / chưa kiểm:** kiểm thử giấy phép production (NOT_RUN); chưa nghiệm thu thủ công trên máy Windows sạch; không ký số (SmartScreen có thể cảnh báo).

# Bản ứng viên 2.1.59 (chưa phát hành)

| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.59 (gồm PR [#266](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/266), gộp `ea757f5`) |
| CI PR #266 (head `2bfd45d`) | [#1042 — 49749391226](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/49749391226): success (lần chạy thứ 2) |
| Bằng chứng nghiệp vụ | `txn-delta-write.test.js` (2 ca mới: hoàn tác `txn()` giữ nguyên object dòng, "Vẫn lưu thay đổi" ở kỳ hồi tố lưu được); `core.test.js` (Mã số thuế 9/11 số được bù số 0 đầu) |
| CI push, bộ cài, QA | Cập nhật vào đây ở bản kế tiếp |
| Phát hành | CHƯA |

- Trong `core/` chỉ đổi `core/validate.js` (quy tắc chuẩn hóa Mã số thuế); không đổi `main/`, `hr.js`, năm tệp khóa SHA-256 và các tệp ngoại lệ; không thêm ngoại lệ CI.
- Ma trận, `TC-50`/`LC-26`, `LU-D01..D08`, Product ID, App ID, khóa HAK V4, `HAKR1/HAKRA1` production `OFF`: không đổi.
