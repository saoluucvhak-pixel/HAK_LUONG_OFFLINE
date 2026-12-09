# HAK_ACCEPTANCE — Nghiệm thu V4.0 · LƯƠNG 2.1.47

Nguồn thật: `HAK_MASTER_V4.0.md` (30 tiêu chí TC01–TC30) và `docs/HAK_ACCEPTANCE_MATRIX.md` (205 tiêu chí, không đổi). Quy ước: **PASS** có bằng chứng đạt; **N/A** không áp dụng (có lý do); **DEFERRED** ngoại lệ chủ sở hữu đã phê duyệt; **NOT_RUN** chưa chạy (ghi trung thực, không tự coi là đạt). Ô `(điền sau CI)` được điền bằng số liệu thật của run, không điền trước.

## Định danh bản phát hành
| Mục | Giá trị |
|---|---|
| Phiên bản | 2.1.47 |
| Commit SHA (main) | (điền sau CI) |
| CI Run ID (push trên main) | (điền sau CI) |
| Artifact ID / tên | (điền sau CI) |
| EXE `TinhLuongHAK-V10.4-Setup-2.1.47.exe` SHA-256 | (điền sau CI) |
| Release / link bộ cài | (điền sau khi phát hành) |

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
| 13 | Khôi phục hoạt động | `period-restore*`, `tc68-*`; workflow `qa-tc68-restore` (điền sau CI) | (điền sau CI) |
| 14 | Không mất dữ liệu khi nâng cấp | `legacy-upgrade.cjs`, `installed-setup.cjs` (cài đè từ bản Stable trước) | (điền sau CI) |
| 15 | Phục hồi khi nâng cấp lỗi | P0 gián đoạn staging/activating (`qa-2147-p0`), `installed-setup.cjs` | (điền sau CI) |
| 16 | Không còn rủi ro bảo mật nghiêm trọng chưa kiểm soát | `security_audit.py` `high: 0` (51 phát hiện mức thấp/trung bình, không `high`); `license-policy --check` | PASS |
| 17 | Cấp phép offline thống nhất | `LICENSING_HAK_V4.md`; `license-*` tests | PASS |
| 18 | Kích hoạt giấy phép hợp lệ | Khóa QA cách ly (`license-test-provision.cjs`); production không chạy | PASS với khóa QA; production NOT_RUN |
| 19 | Từ chối giấy phép sai, giả mạo, hết hạn | `license-*`, `tc47-profile` (khóa QA) | PASS với khóa QA |
| 20 | Bảo toàn giấy phép hợp lệ khi nâng cấp | `installed-setup.cjs` (cài đè giữ license) | (điền sau CI) |
| 21 | Bảo vệ khóa ký production của chủ sở hữu | `license-policy --check`: `policy.json` bản phát hành, `qa=false`; không có khóa riêng trong repo | PASS |
| 22 | Kiểm thử QA tự động, cách ly production | Workflows `qa-*`, khóa QA chỉ trong CI | PASS |
| 23 | Tạo bộ cài Windows | Job "Build bộ cài Windows" (CI) | (điền sau CI) |
| 24 | Kiểm thử cài đặt, khởi động, gỡ cài đặt | `installed-setup.cjs` | (điền sau CI) |
| 25 | Kiểm thử nâng cấp | `installed-setup.cjs`, `qa-2147-p0` (nâng cấp tại chỗ, Standard User) | (điền sau CI) |
| 26 | Không còn lỗi nghiêm trọng ảnh hưởng vận hành | Mục "Giới hạn thực tế"; không có lỗi mở mức nghiêm trọng đã biết | PASS (kèm giới hạn) |
| 27 | Giao diện thuận tiện | workspace-visual, `ui/*` tests (kiểm tự động) | PASS (tự động) |
| 28 | Kiểm thử bắt buộc đạt | 8/8 job bắt buộc của `luong-hak-v10-4-setup.yml` | (điền sau CI) |
| 29 | Bộ cài có phiên bản, SHA-256, commit nguồn | `BUILD_INFO.json`, `SHA256SUMS.txt`, bảng định danh ở trên | (điền sau CI) |
| 30 | Kiểm tra độc lập và bàn giao bộ cài | `scripts/post-merge-check.cjs 2.1.47 --wait` + báo cáo bàn giao | (điền sau phát hành) |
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
(điền sau CI: bảng run/job/kết quả của PR, của main, của `qa-2147-p0`, `qa-packaged-tc47`, `qa-tc68-restore`)
