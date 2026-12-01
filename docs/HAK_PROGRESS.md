# HAK_LUONG_OFFLINE — Tiến độ Triển khai Chuẩn V3.3 (G0–G5)

- **Branch làm việc:** `feat/v33-conformance-and-hardening` (tách từ `main` @ `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a`)
- **PR #233 (draft 2.1.42):** `claude/lucid-johnson-cbg4sg` @ `0e8d3e6cf62abcd67d89841665445db1440ca2b7` — **KHÔNG ghi đè / KHÔNG merge**
- **Bộ chuẩn tham chiếu:** `67a4fa47989eb2df1df35b02dc249d0b39cbec89` (`docs/standards/`, 17 tài liệu)
- **Phiên bản ứng dụng:** `2.1.41` (Business `V10.4`), `productId = com.hakgroup.luongoffline`, `appId = vn.hak.luong`

---

## Trạng thái các Cổng (Gates)

| Cổng | Nội dung | Trạng thái | Commit SHA | Bằng chứng |
|---|---|---|---|---|
| **G0** | Đồng bộ repo, chạy baseline sạch, kiểm kê 1.151 file, lập ma trận 205 tiêu chí | **DONE** | `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a` | `npm run lint` PASS; `build:app --check` PASS (31 file); `verify-shared-modules.cjs` PASS (8 file); `check-consolidation.cjs` PASS (11 heads); `license-policy.cjs --check` OK; `npm test`: **1734/1734 PASS** (0 fail, 0 skip, 55.96s); `docs/HAK_SOURCE_TREE_INVENTORY.json` |
| **G1** | Bảo mật & Toàn vẹn P0 (Lockout bền vững, `scrypt` KDF, cô lập đọc `store-load`, Multi-Company `CompanyContext` + Registry + Install Admin) | **DONE** | `feat/v33-conformance-and-hardening` | `lockout-kdf.test.js` (2/2), `read-isolation.test.js` (2/2), `multi-company.test.js` (3/3), `ipc-guard.test.js` + `v101-security.test.js` PASS, `eslint --max-warnings 0` PASS |
| **G2** | E2E đa công ty `A→B→C→A`, kiểm thử `LU-01..25`, tương thích `License Center V2.0 RC1` (mock key) | **DONE (Automated)** | `feat/v33-conformance-and-hardening` | `rc1-license-compat.test.js` (2/2 mock key), `multi-company.test.js` (`A→B→C→A`), toàn bộ `npm test` (chạy lại ngay sau commit) |
| **G3** | Đóng gói & nâng cấp Windows (`v2.1.41` → candidate), kiểm tra `BUILD_INFO.json` / `SHA256SUMS.txt` / Issue #115 | **PENDING_MANUAL_WIN** | — | Cần chạy CI build Windows installer & kiểm thử thủ công theo checklist Issue #115 |
| **G4** | CI xanh trên candidate `HEAD` SHA, hoàn thiện hồ sơ nghiệm thu, `merge-gate.cjs` | **IN_PROGRESS** | — | Đang chạy full suite trên candidate commit |
| **G5** | Báo cáo `SẴN SÀNG KIỂM` trên Issue #234 (KHÔNG tự merge/tag/release) | **PENDING** | — | Chờ G4 & phê duyệt chủ sở hữu |

---

## Hạng mục `BLOCKED` (chờ quyết định / đặc tả chính thức — KHÔNG tự ý thay đổi)

1. **`LU-D02` (Xung đột `payroll.close`):** `core/permissions.js` đang cấp `payroll.close` cho `ketoanluong`, khác với chuẩn V3.3 §08 (chỉ Admin được chốt kỳ). Theo Issue #234: **giữ nguyên**, gắn `BLOCKED` chờ phê duyệt chủ sở hữu.
2. **`LU-D03` / `HAKR1` (Signed Recovery Protocol):** Chưa có wire specification chính thức cho `HAKR1` production. Theo Issue #234 & License Master V1.1 §16: **không triển khai `HAKR1` production**, gắn `BLOCKED`; giữ nguyên luồng HAK V4 hiện tại (`HAK4`/`HAKA4`/`.haksetup` + `reset-pending.hakreq`).
3. **`LU-D06` (Phân quyền theo phòng ban / trường nhạy cảm):** Theo Issue #234: giữ nguyên 7 vai trò nghiệp vụ hiện hành, gắn `BLOCKED` nếu cần mở rộng scope theo phòng ban/field-level ngoài phạm vi bảo vệ đọc trước đăng nhập & theo vai trò hiện tại.
