# HAK_LUONG_OFFLINE — Tiến độ Triển khai Chuẩn V3.3 (G0–G5)

- **Branch làm việc:** `feat/v33-conformance-and-hardening` (tách từ `main` @ `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a`)
- **PR #233 (draft 2.1.42):** `claude/lucid-johnson-cbg4sg` @ `0e8d3e6cf62abcd67d89841665445db1440ca2b7` — **KHÔNG ghi đè / KHÔNG merge**
- **Bộ chuẩn tham chiếu:** `67a4fa47989eb2df1df35b02dc249d0b39cbec89` (`docs/standards/`, 17 tài liệu)
- **Phiên bản ứng dụng:** `2.1.41` (Business `V10.4`), `productId = com.hakgroup.luongoffline`, `appId = vn.hak.luong`

---

## Trạng thái các Cổng (Gates)

| Cổng | Nội dung | Trạng thái | Commit SHA | Bằng chứng |
|---|---|---|---|---|
| **G0** | Đồng bộ repo, chạy baseline sạch, kiểm kê 1.151 file, lập ma trận 205 tiêu chí | **DONE** | `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a` | `npm run lint` PASS; `build:app --check` PASS (31 file); `verify-shared-modules.cjs` PASS (8 file); `check-consolidation.cjs` PASS (11 heads); `license-policy.cjs --check` OK; `npm test`: **1734/1734 PASS**; `docs/HAK_SOURCE_TREE_INVENTORY.json` |
| **G1** | Bảo mật & Toàn vẹn P0 (Lockout bền vững, `scrypt` KDF, cô lập đọc `store-load`, Multi-Company `CompanyContext` + Registry + Install Admin, last-admin, zero field-loss) | **DONE** | `668a24e4bf124217d76376e2a05d82711b1dad8e` | `lockout-kdf.test.js`, `read-isolation.test.js`, `multi-company.test.js`, `g1-g2-conformance.test.js` PASS; GitHub Actions Run `#46823859237` (`electron-e2e` & `E2E trên Electron thật` **success**, xác minh `LU-D04` giữ khóa 30s qua restart, `scrypt` hash, khôi phục & `sqlite-default.cjs` PASS) |
| **G2** | E2E đa công ty `A→B→C→A`, kiểm thử `LU-01..25`, tương thích `HAK_LICENSE_CENTER_V2.0_RC1.html` (mock key) | **DONE** | `668a24e4bf124217d76376e2a05d82711b1dad8e` | `rc1-html-real.test.js` (chạy JS thật của RC1 qua `node:vm` + WebCrypto), `rc1-license-compat.test.js`, `multi-company.test.js` (`A→B→C→A`), `g1-g2-conformance.test.js` PASS; `npm test`: **1748/1748 PASS**; Run `#46823859237` E2E PASS |
| **G3** | Đóng gói & nâng cấp Windows (`v2.1.41` → candidate), kiểm tra `installed-setup.cjs` / Issue #115 | **DONE (CI Windows)** | `668a24e4bf124217d76376e2a05d82711b1dad8e` | Run `#46823859237` job `Build bộ cài Windows` **success**: cài mới, nâng cấp đè từ bản phát hành trước, giữ nguyên dữ liệu/SQLite schema, gỡ cài không xóa dữ liệu. Artifact: `HAK-LUONG-V10.4-Windows-Setup-799` (`142,366,286` bytes, SHA-256: `00cb76073f1ddb784c215a9bef5ee7d804dae28880aea8e45ac7b68f1b5d8f62`) |
| **G4** | CI xanh 7/7 job trên candidate `HEAD` SHA, hoàn thiện hồ sơ nghiệm thu | **DONE** | `668a24e4bf124217d76376e2a05d82711b1dad8e` | Run `#46823859237` (`7/7` jobs `success`: `consolidation`, `inherited-quality`, `Cú pháp·Lint·Unit/Integration/Regression`, `workspace-visual`, `electron-e2e`, `E2E trên Electron thật`, `Build bộ cài Windows`) |
| **G5** | Báo cáo `SẴN SÀNG KIỂM` & gộp PR khi CI xanh theo phê duyệt chủ sở hữu | **READY** | `668a24e4bf124217d76376e2a05d82711b1dad8e` | Sẵn sàng bàn giao bộ cài Windows Setup & gộp PR vào `main` |

---

## Hạng mục `BLOCKED` (giữ nguyên theo Issue #234 — KHÔNG tự ý thay đổi)

1. **`LU-D02` (Xung đột `payroll.close`):** `core/permissions.js` giữ `payroll.close` cho `ketoanluong`, chờ phê duyệt chủ sở hữu.
2. **`LU-D03` / `HAKR1` (Signed Recovery Protocol):** Chưa có wire specification chính thức cho `HAKR1` production; giữ nguyên HAK V4.
3. **`LU-D06` (Phân quyền theo phòng ban / trường nhạy cảm):** Giữ nguyên 7 vai trò nghiệp vụ hiện hành.
