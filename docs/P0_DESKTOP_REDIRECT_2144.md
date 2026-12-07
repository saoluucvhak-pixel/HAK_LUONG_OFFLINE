# P0 — Setup lỗi khi Desktop chuyển hướng (OneDrive/junction), phát hành 2.1.44

Phạm vi: **QA (Windows GitHub-hosted, hồ sơ cách ly)**. Không phải PRODUCTION; không dùng hồ sơ đã kích hoạt.

## Nguyên nhân gốc
`Activate` gọi `Confirm-Link` cho cả lối tắt Desktop; mọi thư mục cha là reparse point làm Setup thoát mã 1117
("Activate: 1 - Setup shortcut may not traverse a junction or symlink"). Lối tắt Desktop không bắt buộc nhưng bị coi là bắt buộc.

## Sửa (không nới kiểm tra an toàn)
- `build/setup-transaction.ps1`: Desktop là lối tắt tùy chọn (`optional`); chỉ riêng lỗi "traverse junction/symlink" được bỏ qua và ghi `setup-shortcut-log.txt`.
  Start Menu và mọi lỗi khác (vd. vị trí bị sửa trong journal) vẫn fail closed. Phục hồi bỏ qua lối tắt tùy chọn bị liên kết, không đọc/ghi qua nó.
- `build/installer.nsh`: kiểm tra cùng thuật toán trước khi cài/gỡ; nếu không an toàn thì trỏ biến lối tắt Desktop vào tệp tạm vô hại,
  ghi `setup-shortcut-skip-nsis.txt`; trình gỡ cài không xóa qua đường dẫn bị chặn. Lỗi khi dò = coi là không an toàn.

## Bằng chứng (workflow `QA P0 Desktop redirect`, run 47861975275, nguồn ứng viên 56c1b2f; đối chiếu run 47859392114 → 47858365041 → 47857593251 là các lần sửa kịch bản)
EXE chính thức: `TinhLuongHAK-V10.4-Setup-2.1.44.exe`, SHA-256 `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d` (khớp).
EXE ứng viên: dựng từ nguồn 56c1b2f (SHA-256 EXE trong artifact `p0-desktop-redirect-evidence/candidate-info.txt`; mỗi commit đổi lại EXE).

| Mục | Kết quả |
|---|---|
| EXE chính thức tái hiện đúng lỗi (exit 1117, đúng thông điệp), dữ liệu không đổi | ĐẠT |
| Ứng viên: cài mới trên Desktop chuyển hướng, log lý do bỏ qua, không đụng lối tắt qua junction | ĐẠT |
| Ứng viên: Start Menu hợp lệ vẫn có; Repair tại chỗ; Desktop thường tạo lối tắt; gỡ khi Desktop chuyển hướng không xóa qua junction; cài lại | ĐẠT |
| Job `journal` PowerShell thật: Recover/Activate với junction, metadata giả mạo vẫn bị từ chối | ĐẠT |
| Dữ liệu giả lập (data.sqlite, installId, giấy phép mẫu) giữ nguyên byte qua mọi thao tác | ĐẠT (tệp giả lập, **không** phải SQLite/giấy phép thật) |
| Gián đoạn giữa chừng rồi phục hồi trên EXE | CHƯA CHẠY trên EXE; chỉ có bằng chứng ở mức helper (job journal) |
| Cập nhật tại chỗ từ 2.1.44 đã cài sang ứng viên | CHƯA CHẠY (chỉ Repair cùng EXE ứng viên) |
| SQLite thật, tài khoản, giấy phép, installId | CHƯA CHẠY (cần hồ sơ QA đã kích hoạt) |

## Mục 2 (hậu kiểm EXE công khai 2.1.44) — CHƯA CHẠY
Nâng cấp/Repair/rollback, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07 hết hạn trong phiên và đối chiếu ma trận 205 mục
đều cần hồ sơ Windows cách ly đã kích hoạt và kênh cấp phép riêng do chủ sở hữu duyệt. Chưa có; không nâng trạng thái mục nào.
Giữ nguyên các kết quả CI #906 (36/36, 35/35 dist-qa; 79/79, 40/40 ứng viên #898). TC-50, LC-26 DEFERRED; 7 N/A; LU-D17A/B giữ nguyên.
KCS độc lập: CHƯA THỰC HIỆN.
