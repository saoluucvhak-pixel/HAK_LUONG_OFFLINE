# KCS RELEASE FINAL REPORT — HAK_LUONG_OFFLINE V10.4, Setup 2.1.43

**Ngày lập:** 06/12/2026  
**Kết luận kỹ thuật:** `KCS_PASS — READY_FOR_REVIEW_AND_OWNER_RELEASE_APPROVAL`  
**Phạm vi:** Tổng hợp nghiệm thu cuối cùng cho **PR #240** (`integration/luong-2.1.43-tc68`), ứng viên **EXE #882**, làm căn cứ trình chủ sở hữu phê duyệt bước **O07** (hợp nhất PR #240 vào `main`) và **O08** (chạy workflow phát hành thủ công `release_mode=publish`).

---

## 1. Nhận diện ứng viên & Phân biệt các loại SHA

| Loại | Giá trị | Ghi chú |
|---|---|---|
| **Sản phẩm & Phiên bản** | `TinhLuongHAK V10.4` · Setup `2.1.43` | Product ID `com.hakgroup.luongoffline` · App ID `vn.hak.luong` · `qa: false` |
| **SHA nguồn sản phẩm (EXE #882)** | `5cdc211` | Nhánh `integration/luong-2.1.43-tc68` |
| **SHA-256 EXE #882** | `c0d21cc921dae62ad766371cce32120807c54c7984cb9ecab678585c7ae4a54e` | `TinhLuongHAK-V10.4-Setup-2.1.43.exe` (Artifact `15934150279`) |
| **SHA-256 ZIP Artifact #882** | `68953c6b9cb7e52ad42878d2719e38e3f1abe0454e25603aa1cf2fe46f924b6d` | `HAK-LUONG-V10.4-Windows-Setup-882` (`142.412.993` byte, khớp digest GitHub API) |
| **SHA harness production** | `302d78c` | Run `47598553768` (`106 PASS / 0 FAIL`) |
| **SHA tài liệu checkpoint bàn giao** | `44baf4d9077b66a321de7ed430c7dfc1e82ef895` | Chỉ sửa `docs/HAK_ACCEPTANCE_MATRIX.md` so với `5cdc211`; được đồng bộ tiếp trong gói cuối |
| **SHA `main` hiện hành** | `30d0e8f3713c44de6ebc27ffe71b3e135a2f33e4` | Base của PR #240 |

---

## 2. Xác minh chuỗi CI & Production trên đúng EXE #882

| Hạng mục | Run / Lệnh | Kết quả |
|---|---|---|
| **CI #882 (`workflow_dispatch`, 7/7 job)** | [47520892999](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520892999) | `success` (`publish-release` `skipped`) |
| **CI #881 (`pull_request`, 7/7 job)** | [47520889263](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520889263) | `success` |
| **Setup GUI #51 (`5cdc211`)** | [47520895260](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520895260) | `success` |
| **Production 106 ca trên EXE #882** | [47598553768](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47598553768) | **106 PASS / 0 FAIL** (Artifact `15966617064`, `2.1.38 → 2.1.41 → #882`, kích hoạt production, Recovery trước & sau nâng cấp, Repair, rollback, tái cài, giữ kỳ chốt 08/09/2026 & chứng từ) |
| **TC-68 Full Restore (SIGKILL thật)** | [47516405529](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47516405529) | **47/47 PASS** trên Windows và Ubuntu (`b9e7967`, mã sản phẩm giữ nguyên tới `5cdc211`) |
| **Legacy upgrade probe (Windows)** | `47520448841`, `47520658571` | **48/48 PASS** (2 lượt × 2 job × 12 vòng) |
| **CI #883 trên `44baf4d`** | [47603075408](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47603075408) | `success` (7/7 job) |
| **Kiểm thử tự động cục bộ (`44baf4d`)** | `npm test` + `check-consolidation` + `verify-shared-modules` + `license-policy.cjs --check` | **1.800/1.800 PASS**, `0` fail, `0` skip, `policy.json` (`qa=false`) hợp lệ |

---

## 3. Khóa phạm vi 205 tiêu chí & Đóng các khoảng trống (Mục VI)

- **Tổng hợp ma trận 205 tiêu chí** ([HAK_ACCEPTANCE_MATRIX.md](./HAK_ACCEPTANCE_MATRIX.md)): **196 PASS · 0 PARTIAL · 0 FAIL · 2 DEFERRED (`TC-50`, `LC-26`) · 7 N/A (`TC-25`, `TC-45`, `LC-10`, `LC-11`, `LC-12`, `LC-37`, `LC-38`)**.
- **Database ID:** Hồ sơ legacy dùng `legacy-root`, công ty mới dùng UUID (`v33/company-registry.js`), gắn kết qua `company-meta.json`, `hak-company-data.json`, `company_binding` SQLite và Backup Manifest V2 (`tests/unit/multi-company.test.js`, `tests/unit/backup-manifest-v2.test.js`). Không thêm cột SQLite, giữ nguyên kiến trúc.
- **Installation ID:** Triển khai độc lập với `machine`, `companyId`, `databaseId` (`main/license/recovery-o04.js`, `tests/unit/recovery-o04.test.js`, giữ nguyên qua Repair/nâng cấp trên Windows).
- **Year Archive:** Đủ 15/15 unit test (`tests/unit/year-archive.test.js`, gồm đóng gói vào Full Backup và khôi phục sang máy mới) và 13/13 E2E trên Electron thật (`tests/e2e/year-archive.cjs`: tạo hồ sơ năm → lưu trữ → xem readonly → xuất Excel/PDF → phục hồi → đối chiếu dữ liệu).
- **LC-40:** Phần Chrome/Edge Web Crypto (`47313587755`) kế thừa hợp lệ do `ui/license*` và `main/license/` không đổi logic Web Crypto từ `#850` tới `#882`; phần bộ cài Windows đã xác minh trực tiếp trên EXE #882 qua CI #882, GUI #51 và Production `47598553768`.
- **TC-47, TC-64, TC-68 & Full Restore:** Đã đóng hoàn toàn qua #238, #239 và bản sửa `importDoc` / `restore.js` tại `b9e7967` (`47/47` SIGKILL thật trên Windows & Ubuntu).

---

## 4. Trạng thái Cổng G0–G5 & Bảo toàn quy trình phát hành

| Cổng | Trạng thái | Căn cứ |
|---|---|---|
| **G0** | **DONE** | Baseline sạch, kiểm kê mã nguồn, thiết lập ma trận 205 tiêu chí |
| **G1** | **DONE** | Lockout, KDF `scrypt`, IPC guards (`13/13`), read isolation, bảo vệ tài khoản |
| **G2** | **DONE** (có 2 ngoại lệ duyệt) | E2E đa công ty, nghiệp vụ lương, HAK V4, RC2 QA (`TC-50`, `LC-26` `DEFERRED`) |
| **G3** | **DONE** | Production `47598553768` (106/106 PASS) trên EXE #882 + TC-18 VHD + TC-68 SIGKILL |
| **G4** | **DONE** | CI #882, CI #883, GUI #51, kiểm thử cục bộ 1.800/1.800 |
| **G5** | **KCS_PASS — Chờ O07/O08** | Sẵn sàng chuyển PR #240 sang Ready for Review, chờ phê duyệt merge (`O07`) và publish (`O08`) |

- **Cảnh báo PR #236:** Cơ chế cổng phát hành thủ công (`workflow_dispatch` với `release_mode=publish`, `approved_commit`, `approved_run`, `approved_setup_sha256`) **đã có sẵn trên `main`** (`.github/workflows/luong-hak-v10-4-setup.yml`). Merge PR #240 vào `main` sẽ chỉ chạy CI kiểm định thường (`publish-release` bị bỏ qua), **không** tự động tạo Release/Tag ngoài ý muốn.

---

## 5. Trình tự phát hành O07 → O08 & Phương án Rollback

1. **O07 (Hợp nhất PR #240):** Chuyển PR #240 từ Draft sang Ready for Review, phê duyệt hợp nhất vào `main` (giữ nguyên lịch sử, không force-push).
2. **Kiểm tra sau merge trên `main`:** Ghi nhận `main` SHA mới, chờ CI `LUONG HAK V10.4 Windows Setup` hoàn tất (`success`), ghi nhận Run ID và EXE SHA-256 của bản dựng trên `main`.
3. **O08 (Ban hành thủ công):** Chủ sở hữu / người có quyền chạy workflow `LUONG HAK V10.4 Windows Setup` với `release_mode=publish`, điền đúng `approved_commit`, `approved_run` và `approved_setup_sha256`.
4. **Xác minh sau phát hành:** Kiểm tra GitHub Release `v2.1.43`, đính kèm EXE, `BUILD_INFO.json`, `SHA256SUMS.txt` và trạng thái `Latest` theo phê duyệt.
5. **Rollback Plan:** Giữ nguyên bản production liền trước `v2.1.38` (`7a7617410d51d164e43ab1ca4f9f5890c986df0035f757ecdf21b7d6abd4404c`) và `v2.1.41`. Nếu phát sinh sự cố, đóng ứng dụng và chạy lại bộ cài `2.1.38` / `2.1.41` (đã kiểm thực tế trong `47598553768`: `data.sqlite`, kỳ chốt và giấy phép được giữ nguyên). Chi tiết xem [HUONG_DAN_NANG_CAP_VA_ROLLBACK_2_1_43.md](./HUONG_DAN_NANG_CAP_VA_ROLLBACK_2_1_43.md).

---

## 6. Hậu kiểm sau phát hành & Bản vá PR #241 (`06/12/2026` — 3 phạm vi tách biệt)

1. **Phạm vi Production `2.1.43` (EXE `#885`, SHA-256 `1283771b90b1ec8065b7f3c3849f3c2d70c9152fef4c761863b320fe1f361f1b`):**
   - Đã phát hành trên `main` (`26334c6`), đạt kiểm định Windows chưa kích hoạt (`47612858813`: `34/34` nâng cấp thẳng từ `2.1.38`, `57/57` qua `2.1.41`).
   - **TC-47: `FAIL` trên Production `2.1.43`:** Khi giấy phép hết hạn giữa phiên, bản phát hành chưa chặn đầy đủ các luồng đọc/ghi/job chạy nền (`yearJob`, `fbJob`, `auth-recover`, `store-load`...).
   - **Chờ giấy phép QA `HAKA4` (kênh riêng `HAKSEAL1`):** Các ca production có giấy phép trên `#885` (106 assertion production, `TC-68` Full Restore qua EXE `qa=false`) và pha đã kích hoạt trên ứng viên PR #241 đang chờ cấp phép `HAKA4`.
2. **Phạm vi Ứng viên PR #241 (`fix/luong-2143-mid-session-read-block`, mã sản phẩm `6bafd3b`, EXE `#897`):**
   - Đã vá `TC-47 / LU-D07` trong `main.js`, `main/year-job.js` kèm kiểm thử `U-A01-10` và `audit-mid-session-read-check.cjs` (bao gồm `backupOnClose` và kích hoạt lại).
   - Cục bộ (`6bafd3b`): **1.801/1.801 PASS** (`0` fail, `0` skip), `npm run lint` (`0` errors, `0` warnings), `check-consolidation`, `verify-shared-modules`, `license-policy.cjs --check` (`qa=false`) đều đạt.
   - CI `#897` ([47630623462](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47630623462)): `7/7` job đạt (`publish-release` skipped), artifact `15979969979` (`142.413.656` byte, ZIP SHA-256 `1d237edaebabf442d8599f09decea76425a8fbbb05f132c1a5928b376e6200d9`, EXE SHA-256 `d61f33bc4e77edba71f8f3c112d10dba50fbb7959badace18fec91508d2a679c`). Workflow `QA mid-session expiry read & write block` ([47630619499](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47630619499), [47630623495](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47630623495)) đều `success`.
   - Windows lifecycle chưa kích hoạt: đã đạt `34/34` (`direct`) & `57/57` (`chain`) trên EXE `#895` (`47630328789`), đang tái kiểm trên EXE `#897`.
   - Rà soát PR tồn đọng: `#233`, `#236`, `#237`, `#238`, `#239` đều đã cũ/bị thay thế bởi PR `#240` và `main` (`26334c6`).
3. **Phạm vi KCS độc lập:**
   - Agent KCS độc lập đã rà soát tĩnh `26334c6..36d2b55` (`engine.js`, `hr.js`, `core/` 0 diff) và đối chiếu lại `26334c6..HEAD` sau đồng bộ tài liệu; chưa phát hành/chưa merge khi chưa có pha kiểm thử production `HAKA4`.
