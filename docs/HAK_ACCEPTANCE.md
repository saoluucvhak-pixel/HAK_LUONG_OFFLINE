# HAK_ACCEPTANCE — Nghiệm thu tinh gọn V4.0 · LƯƠNG 2.1.45

Nguồn thật: `docs/HAK_ACCEPTANCE_MATRIX.md` (205 tiêu chí, không đổi). Tài liệu này ánh xạ 15 mục chỉ đạo V4.0 vào bằng chứng; mục "CI" điền run/job/SHA-256 sau khi chạy.

| # | Yêu cầu V4.0 | Bằng chứng | Trạng thái |
|---|---|---|---|
| 1 | Chính sách tinh gọn V4.0, dừng thủ tục V3.3 | Tài liệu này; không thêm cổng V3.3 | Áp dụng |
| 2 | Tận dụng kết quả 2.1.43 và candidate mới | Ma trận 205 giữ nguyên; P0 #912 | Đạt |
| 3 | Công thức lương, phụ cấp, tăng ca, tạm ứng, BHXH/BHYT/BHTN, TNCN, đoàn phí, KPCĐ | `docs/PAYROLL_FORMULAS.md`; unit/integration/regression 1.803 PASS; `v40-independent-reconciliation.test.js` (số tính tay) | Đạt (đoàn phí: xem ghi chú) |
| 4 | Đối chiếu tổng lương, tổng khấu trừ, thực lĩnh | V40-03; `integration/flows`, `payroll-scenarios` | Đạt |
| 5 | Cách ly HAK ĐN / HAK QN / Đại Hiệp / CN Quế Sơn | `multi-company*.test.js`, `tests/e2e/multi-company-v33*.cjs`, `company-external-data.cjs` | Đạt (CI) |
| 6 | Chuyển công ty, tài khoản, dữ liệu, backup, restore, nâng cấp | `fullbackup*`, `period-restore*`, `tc68-*`, `legacy-upgrade.cjs`, `installed-setup.cjs` (nâng cấp từ bản Stable trước) | Đạt (CI) |
| 7 | Nhập/xuất Excel, mẫu in bảng lương/chấm công/chứng từ | `bh-xlsx`, `exports`, `import-*`, `slip-pdf.cjs`, `payment-voucher.cjs`, `pdf-*` | Đạt (CI); mẫu in kiểm bằng PDF/ảnh tự động, không có người xem trực quan ngoài CI |
| 8 | Giữ LU-D01..D08, HAKR1 production OFF | `LICENSING_HAK_V4.md`; `license-policy.cjs --check` | Giữ nguyên |
| 9 | LU-D07 đặt lại mật khẩu hợp lệ, nghiệp vụ vẫn khóa | `license-reset*.test.js`, `tc47-profile` (khóa QA 11/11) | Đạt với khóa QA |
| 10 | LU-D08 không cấp phép hàng loạt | Không có thay đổi cấp phép | Giữ nguyên |
| 11 | TC-50 DEFERRED | Ma trận | DEFERRED |
| 12 | Kiểm thử giấy phép bằng khóa QA tự động | `scripts/license-test-provision.cjs`, workflows `qa-*` | Đạt với khóa QA |
| 13 | Không cần Windows QA riêng/ký số/SmartScreen | Không dùng | Theo chỉ đạo |
| 14 | GitHub-hosted Windows runner | Workflow `luong-hak-v10-4-setup.yml`, `qa-*` | Đạt |
| 15 | Kiểm tra độc lập, cập nhật HAK_ACCEPTANCE và CHANGELOG | Tài liệu này, `docs/CHANGELOG.md`, `docs/releases/v2.1.45.md` | Cập nhật |

## Ghi chú trung thực
- **Đoàn phí:** engine không có khoản "đoàn phí" riêng; không có test nào mang tên đó. Phần đang tính là KPCĐ (NLĐ/DN). Nếu đoàn phí là khoản nhập tay thì đi qua "Trừ khác". Chưa tuyên bố đã kiểm công thức đoàn phí riêng.
- **Giấy phép production:** không chạy (V4.0 mục 12). Nhóm C harness 106, TC-68 UI, TC-47/LU-D07 trên khóa production chưa chạy; không chấm PASS production.
- **Mẫu in:** kiểm tự động, không phải xem trực quan bằng mắt trên Windows thật.
- Lỗi tính tay lần đầu trong test V40-01 là của người viết kỳ vọng (cộng sai 100.000), không phải của engine; đã sửa kỳ vọng sau khi đối chiếu từng bước.

## Kết quả CI trên EXE 2.1.45
EXE `TinhLuongHAK-V10.4-Setup-2.1.45.exe`, SHA-256 `1964ec0e68e607ce6c36dce3e4432f059a233ae8b37705a66d63b7a9de633f53` (artifact `HAK-LUONG-V10.4-Windows-Setup-969`, id 16173644659).

| Hạng mục | Run / job | Kết quả |
|---|---|---|
| Build + kiểm thử đầy đủ trên commit `96279f94` | run [48071600156](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48071600156) (CI #969); job build 147512782499 | 8/8 job bắt buộc xanh: lint, unit/integration/regression, DOM, E2E Electron, workspace-visual, build Windows |
| Cài thử bộ cài thật: cài mới, nâng cấp đè từ bản Stable trước, đổi thư mục, gỡ cài, giữ dữ liệu | cùng job 147512782499 | 98 PASS / 0 FAIL |
| P0 junction + gián đoạn staging/activating, Standard User, đúng EXE 2.1.45 | run [48078810787](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48078810787), job 147520928712 | đạt toàn bộ; EXE 2.1.44 chính thức tái hiện lỗi 1117, EXE 2.1.45 đạt |
| P0 symlink (nâng cấp tại chỗ + gỡ cài), Standard User, 2 lượt (thuần / cấp SeCreateSymbolicLinkPrivilege) | cùng run/job | 14/14 mỗi lượt |
| QA mid-session expiry (TC-47/LU-D07 với khóa QA) | run 48071600137 | success |

Chưa làm: merge và phát hành. Cổng gộp (`docs/handoff/CONG_GOP.md`) cần bình luận `/dong-y-gop` của CEO_LUONG đúng SHA và xử lý mục 7 (PR sửa `.github/workflows/**`); lệnh `publish` cần `approved_commit`/`approved_run`/`approved_setup_sha256`.
