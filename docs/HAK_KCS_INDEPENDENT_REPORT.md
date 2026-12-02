# HAK_LUONG_OFFLINE — Báo cáo Kiểm định KCS & Bàn giao Nghiệm thu V3.3

- **Repository:** `saoluucvhak-pixel/HAK_LUONG_OFFLINE`
- **Main Baseline (#802):** `29060291e69b8fbaff17f9cab37792046876e1d6` (CI Run `46830143036`, `publish-release` `skipped`)
- **Candidate Branch:** `feat/ux01-v33-acceptance` (chưa tạo PR trùng, không ghi đè PR #233 `0e8d3e6cf62abcd67d89841665445db1440ca2b7`)
- **Candidate Code Commit:** `cb9f84b2aee778285e556550b665d2ca834c55f5` (`diff` `43` files, `+4276 / -489` so với `29060291`)
- **CI Run Candidate (#812):** [`46912573276`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46912573276) — **7/7 jobs `success`**, `publish-release` `skipped`
- **Setup GUI Probe (#812):** [`46912580303`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46912580303) — **success**

---

## 1. Xác minh Artifact & Checksum (`Build #812`)

| Thành phần | Giá trị xác minh trực tiếp từ Artifact `15624634106` |
|---|---|
| **Artifact Name** | `HAK-LUONG-V10.4-Windows-Setup-812` |
| **File ZIP tải từ Actions** | `142,387,377` bytes · SHA-256: `b05cf7127f44269856fbc71196cbf284f2e8cedc07b46110a1605c19201fd5c0` |
| **File EXE bên trong ZIP** | `TinhLuongHAK-V10.4-Setup-2.1.41.exe` (`142,387,288` bytes) |
| **SHA-256 EXE** | `16fe0253178b043555a17b054794f184ab3a4107de894f7efcbe7841a75972fa` (khớp `BUILD_INFO.json` & `SHA256SUMS.txt`) |
| **Policy phát hành** | `policy.json` `qa=false`, `OFFICIAL_X`, `productId = com.hakgroup.luongoffline`, `appId = vn.hak.luong` |

*(Lưu ý workspace cục bộ: có 5 mục untracked ngoài phạm vi commit là `HAK_AI_SKILLS/crud-directory-standard/`, `HAK_AI_SKILLS/master-detail-design/` và `reports-*.json` — không thuộc candidate `cb9f84b`.)*

---

## 2. Kết quả Kiểm định Ma trận 205 Tiêu chí & 6 Quyết định (`HAK_ACCEPTANCE_MATRIX.md`)

- **Tổng số dòng đối chiếu:** `205` (`72 TC` + `48 LC` + `25 LU` + `60 RC`) + `6` dòng `LU-D01..D06` (`0` nhãn cũ `PASS_AUTOMATED`/`BASELINE_AUDITED`/`PASS_RC1_MOCK`/`BASELINE_PASS_1734`).
- **Thống kê 205 tiêu chí:** `173 PASS` · `22 PARTIAL` · `7 N/A` · `3 NOT_RUN` · `0 FAIL`.
- **Thống kê 6 quyết định Lương:** `3 PASS` (`LU-D01`, `LU-D04`, `LU-D05`) · `3 BLOCKED` (`LU-D02`, `LU-D03`, `LU-D06` theo Issue #234).

---

## 3. Kiểm tra Bảo mật, Cách ly Dữ liệu, Lương & RC2

- **Kiểm định bảo mật & dữ liệu độc lập (`node --test` trên 12 bộ kiểm thử chuyên sâu):** **82/82 PASS** (`ipc-guard`, `read-isolation`, `lockout-kdf`, `multi-company`, `backup-manifest-v2`, `recovery-o04`, `rc2-recovery-compat`, `data-safety-v33`, `license-service`, `license-company`, `license-reset`, `fullbackup-snapshot`).
- **Nghiệp vụ Lương & 7 vai trò:** Bảo toàn `payroll.close` cho `ketoanluong` (`LU-D02`), giữ nguyên 7 vai trò (`LU-D06`), toàn bộ unit + regression đạt **1723/1723 PASS**, `eslint . --max-warnings 0` đạt **0 lỗi / 0 cảnh báo**.
- **Liên thông License Center RC2 (`HAK_APP_FSC` @ `42a17a46`):** Đã xác minh tương thích golden vectors & negative cases qua `rc2-recovery-compat.test.js` (**4/4 PASS**) và lập patch sẵn sàng áp dụng tại [HAK_RC2_LUONG_ADAPTER_PATCH.md](file:///D:/PROJECT_IT/LUONG_OFFLINE/HAK_LUONG_OFFLINE/docs/HAK_RC2_LUONG_ADAPTER_PATCH.md); **chưa sửa trực tiếp repo `HAK_APP_FSC`**.

---

## 4. Kiểm định Nâng cấp Production `2.1.41` & Các Hạng mục Chưa Kiểm Độc lập

- **Đã kiểm chứng trên Windows Runner (`#46912573276` & `#46912580303`):**
  - `installed-setup.cjs`: cài bản phát hành trước từ GitHub Releases, nâng cấp đè im lặng cùng thư mục, giữ nguyên dữ liệu nhân sự/nhật ký/SQLite schema v2, gỡ cài không xóa dữ liệu người dùng.
  - `setup-gui.ps1`: kiểm tra luồng wizard Setup có giao diện NSIS trên Windows Runner (`success`).
  - `build/installer.nsh` + `main.js`: kiểm tra hàng rào `setup-running.lock` không force-kill app đang chạy.
- **Các kịch bản cần KCS độc lập / chủ sở hữu xác nhận thêm trước khi phát hành chính thức:**
  1. **Ký KCS độc lập bởi nhân sự/agent tách biệt hoàn toàn với tác giả lập trình** (theo nguyên tắc không tự ký nghiệm thu mã của chính mình).
  2. **Thử nghiệm thủ công trên máy Windows sạch:** cài đè tương tác khi APP đang mở ghi SQLite còn WAL chưa checkpoint, rút nguồn/hủy cài giữa chừng, ổ đĩa đầy vật lý (`TC-30`, `TC-64`, `TC-66`, `LU-24`).
  3. **Tích hợp & chạy E2E trực tiếp với HTML RC2 trên repo `HAK_APP_FSC`** (`RC-51`, `RC-57`).
  4. **Kiểm chứng giấy phép production thật từ HAK** (`TC-56`, ngoài phạm vi khóa thử QA) và phê duyệt merge/tag/publish lên `main`.

---

## 5. Kết luận Bàn giao

- **Trạng thái kỹ thuật nhánh `feat/ux01-v33-acceptance` (`cb9f84b`):** **SẴN SÀNG BÀN GIAO KCS ĐỘC LẬP** (không tự đánh dấu `ĐẠT` phát hành cuối cùng khi 4 mục kiểm định độc lập/ngoài repo ở Mục 4 chưa hoàn tất).
