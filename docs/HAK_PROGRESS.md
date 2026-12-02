# HAK_LUONG_OFFLINE — Tiến độ Triển khai Chuẩn V3.3 (G0–G5)

- **Branch làm việc:** `feat/ux01-v33-acceptance` (ứng viên tại `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f`, tách từ `main` @ `29060291e69b8fbaff17f9cab37792046876e1d6`)
- **PR #233 (draft 2.1.42):** `claude/lucid-johnson-cbg4sg` @ `0e8d3e6cf62abcd67d89841665445db1440ca2b7` — **KHÔNG ghi đè / KHÔNG merge** (đã tiếp nhận phần sửa hợp lệ `.confirm[hidden]`)
- **Bộ chuẩn tham chiếu:** `9dd7d3195f9af3d9f9f8190aa9e68b8344c1399d` (`docs/standards/`)
- **Phiên bản ứng dụng:** `2.1.41` (Business `V10.4`), `productId = com.hakgroup.luongoffline`, `appId = vn.hak.luong`

---

## Trạng thái các Cổng (Gates)

| Cổng | Nội dung | Trạng thái | Commit SHA | Bằng chứng |
|---|---|---|---|---|
| **G0** | Đồng bộ repo, chạy baseline sạch, kiểm kê 1.151 file, lập ma trận 205 tiêu chí | **DONE** | `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a` | `npm run lint` PASS; `build:app --check` PASS (31 file); `verify-shared-modules.cjs` PASS (8 file); `check-consolidation.cjs` PASS (11 heads); `license-policy.cjs --check` OK; `npm test`: **1734/1734 PASS**; `docs/HAK_SOURCE_TREE_INVENTORY.json` |
| **G1** | Bảo mật & Toàn vẹn P0 (Lockout bền vững, `scrypt` KDF, cô lập đọc `store-load`, Multi-Company `CompanyContext` + Registry + Install Admin, last-admin, zero field-loss) | **DONE** | `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f` | `lockout-kdf.test.js`, `read-isolation.test.js`, `multi-company.test.js`, `g1-g2-conformance.test.js`, `ipc-guard.test.js` PASS; GitHub Actions Run `#46883426862` (`check`, `electron-e2e`, `E2E trên Electron thật` **success**) |
| **G2** | E2E đa công ty `A→B→C→A`, Launcher UX-01, kiểm thử `LU-01..25`, tương thích `HAK_LICENSE_CENTER_V2.0_RC1.html` | **DONE** | `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f` | `multi-company-v33-ui.cjs` PASS trên Electron thật (Launcher, tìm kiếm Tên/MST, Install Admin step-up, tạo công ty bằng giấy phép, chống trùng MST, gia hạn, gỡ/đăng ký lại); `rc1-html-real.test.js`, `rc1-license-compat.test.js`, `multi-company.test.js`, `license-company.cjs` PASS trên Run `#46883426862` |
| **G3** | Đóng gói & nâng cấp Windows (`v2.1.40/41` → candidate), kiểm tra `installed-setup.cjs` / Issue #115 | **DONE (CI Silent)** | `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f` | Run `#46883426862` job `Build bộ cài Windows` **success**: cài mới, nâng cấp đè từ bản phát hành trước, giữ dữ liệu/SQLite schema v2, gỡ cài không xóa dữ liệu. Artifact: `HAK-LUONG-V10.4-Windows-Setup-808` (`142,382,142` bytes, SHA-256: `1bb081e3c45898e2ed02a1642a86072437d6f1ad857e699996c7a01e6b8fe500`) |
| **G4** | CI xanh 7/7 job trên candidate `HEAD` SHA, hoàn thiện hồ sơ nghiệm thu | **DONE** | `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f` | Run `#46883426862` (`7/7` jobs `success`, `publish-release` `skipped`): `consolidation`, `inherited-quality`, `Cú pháp·Lint·Unit/Integration/Regression`, `workspace-visual`, `electron-e2e`, `E2E trên Electron thật`, `Build bộ cài Windows` |
| **G5** | Báo cáo `SẴN SÀNG KIỂM` & gộp PR khi chủ sở hữu phê duyệt | **READY** | `e39fb3247be2207ed45cbd474ab2416c2e4c5b5f` | Sẵn sàng bàn giao bộ cài Windows Setup; còn 2 mục ngoài CI tự động là cài nâng cấp tương tác có giao diện NSIS trên máy sạch và đối chiếu khóa production thật |

---

## Bổ sung hoàn thiện quy trình Cài đặt & Đa công ty (02/12/2026)

- **Registry & MST (`v33/company-registry.js`):** chuẩn hóa MST 10 / 10-3 nghiêm ngặt (giữ số 0 đầu, từ chối ký tự sai không tách lọc ký tự lạ, mã lỗi `INVALID_MST`), kiểm tra trùng MST cả khi đã gỡ (`tombstone`), khóa liên tiến trình (`companies.lock`), journal + LKG (`companies.json.lkg`, không fallback rỗng khi hỏng, không fallback `default-legacy` khi context sai), `reattachCompany` kiểm tra `product`, `databaseId`, `normalizedMst`.
- **Install Admin (`v33/company-registry.js`, `main.js`):** phát hiện file credential bị hỏng (`CORRUPT`, không ghi đè), khóa bền vững (`install-admin-lockout.json`), session riêng (`15` phút), step-up cho tạo/gỡ/đăng ký lại/gắn dữ liệu có sẵn, nhật ký `install-admin-audit.jsonl`.
- **Launcher & Đổi công ty (`main.js`, `preload.js`, `app-src/`):** mở app không truyền `--company-id` khi đã có sổ công ty sẽ vào Launcher (tìm theo tên/MST, nút "Tìm lại thư mục", ẩn đường dẫn nhạy cảm trước xác thực, không tự mở công ty gần nhất, không đòi Install Admin để mở công ty); tạo công ty bằng giấy phép (`HAK4.` + `HAKA4` + `.haksetup`), tùy chọn thư mục dữ liệu/sao lưu và chế độ sử dụng; đổi công ty hỏi Lưu/Bỏ/Hủy nếu có thay đổi chưa lưu, đợi OCR/tác vụ nền kết thúc, gọi `backupOnClose` + đóng DB, thu hồi session và quay về Launcher.
- **Bảo vệ đồng hồ, Chặn ghi giữa phiên & PR #233 (`main/license/store.js`, `company.js`, `main.js`, `ui/license.css`):** `saveLicense` không xóa `lastseen.hakclk`; `company.sync` không cho phép `confirmedMst` ghi đè dữ liệu công ty khác; `main.js` chặn thao tác ghi/xuất/chốt/sao lưu nếu giấy phép hết hạn hoặc đồng hồ lùi giữa phiên; thêm `.confirm[hidden] { display: none; }` trong `ui/license.css`.
- **Backup Manifest V2 & O04 Recovery QA (`main/fullbackup.js`, `main/license/recovery-o04.js`):** bổ sung `backupFormat: "manifest-v2"`, `productId`, `companyId`, `databaseId`, `mst` vào manifest; chuẩn bị module O04 `HAKR1`/`HAKRA1` (`COMPANY_ADMIN` / `INSTALL_ADMIN`, mặc định `enabled=false` trên production).
- **Gia hạn & Cảnh báo (`main/license/runtime.js`, `main/license/update-ipc.js`, `main/license/info.js`):** cảnh báo 30/15/7/3/1 ngày, journal gia hạn (`renewal-journal.json`) + rollback `license.hak.bak` khi lỗi, cô lập thư mục `license` từng công ty.
- **Bộ cài (`build/installer.nsh`):** phân biệt cài mới (`new`) và cập nhật (`update`), giữ nguyên `license.hak` hợp lệ khi cập nhật.
- **Kiểm thử & CI đã xác nhận:** GitHub Actions Run [`#46883426862`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46883426862) (`e39fb3247be2207ed45cbd474ab2416c2e4c5b5f`, `run_number=808`) đạt **7/7 jobs `success`** (`consolidation`, `inherited-quality`, `Cú pháp · Lint · Unit/Integration/Regression`, `workspace-visual`, `electron-e2e` gồm `multi-company-v33-ui.cjs`, `E2E trên Electron thật`, `Build bộ cài Windows`), `publish-release` `skipped`. Artifact Windows Setup: `HAK-LUONG-V10.4-Windows-Setup-808` (`142,382,142` bytes, SHA-256: `1bb081e3c45898e2ed02a1642a86072437d6f1ad857e699996c7a01e6b8fe500`). *(Ghi chú: còn 2 điều kiện ngoài CI tự động là chạy bộ cài tương tác có giao diện NSIS trên máy sạch và đối chiếu kích hoạt bằng khóa production thật từ HAK.)*

---

## Hạng mục `BLOCKED` (giữ nguyên theo Issue #234 — KHÔNG tự ý thay đổi)

1. **`LU-D02` (Xung đột `payroll.close`):** `core/permissions.js` giữ `payroll.close` cho `ketoanluong`, chờ phê duyệt chủ sở hữu.
2. **`LU-D03` / `HAKR1` (Signed Recovery Protocol):** Chưa có wire specification chính thức cho `HAKR1` production; giữ nguyên HAK V4.
3. **`LU-D06` (Phân quyền theo phòng ban / trường nhạy cảm):** Giữ nguyên 7 vai trò nghiệp vụ hiện hành.
