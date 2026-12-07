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

## Bằng chứng trên ứng viên cuối (nguồn `24e6af51c32e39f750d9db03aec4cc5dd9f51d79`)
Các commit sau `24e6af5` chỉ đổi `docs/`; cây mã sản phẩm và kịch bản test giữ nguyên.

| Hạng mục | Giá trị |
|---|---|
| QA P0 (workflow `QA P0 Desktop redirect`, #8) | run [47865336888](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47865336888), job 146790011208, success; artifact `p0-desktop-redirect-evidence` 16079582961, `candidate-exe` 16080032406 |
| EXE chính thức 2.1.44 | `TinhLuongHAK-V10.4-Setup-2.1.44.exe`, SHA-256 `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d` (khớp trong log) |
| EXE ứng viên **của QA #8** (dựng từ head `24e6af5`) | SHA-256 `c9f1bd380d9bb877d63902c47c3c7352cc999ca09d8436d9fe69ff1ec3bf962d` |
| CI #911 (`LUONG HAK V10.4 Windows Setup`) | run [47865349364](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47865349364), success, `publish-release` skipped; build từ merge-ref `ed990e88…` (cha: main `03c3505e…` và head `24e6af5`); artifact `HAK-LUONG-V10.4-Windows-Setup-911` 16083111993; EXE SHA-256 `d438d18d39959aba55105debae268fab731962b13f00186e04ed2e9bc0cef803` |
| GUI #58 | run [47865349232](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47865349232), success (không thay bằng chứng hai ca cập nhật/gián đoạn) |

**Hai EXE ứng viên là hai bản dựng khác nhau.** Bằng chứng P0/cập nhật/gián đoạn thuộc EXE `c9f1bd38…`; bằng chứng CI #911 và GUI #58 thuộc EXE `d438d18d…`. Chưa có P0 chạy trên `d438d18d…`: nếu chọn EXE này để trình, phải chạy lại QA trên đúng EXE đó. Bằng chứng QA trước `47861975275` (nguồn `56c1b2f`) được giữ nguyên làm lịch sử, không phải bằng chứng ứng viên cuối.
Runner Windows GitHub-hosted, dữ liệu giả lập. Artifact không tải về được từ phiên này (host blob bị chặn), nên SHA-256 lấy từ log gốc, chưa băm lại từ tệp.

| Ca | Kết quả |
|---|---|
| EXE chính thức tái hiện đúng lỗi (exit 1117, đúng thông điệp), dữ liệu không đổi | ĐẠT |
| Ứng viên: cài mới trên Desktop chuyển hướng, log lý do bỏ qua, không đụng lối tắt qua junction | ĐẠT |
| Start Menu hợp lệ vẫn có; Repair (cùng EXE ứng viên, **không phải nâng cấp**); Desktop thường tạo lối tắt; gỡ khi chuyển hướng; cài lại | ĐẠT |
| **Cập nhật tại chỗ** từ EXE chính thức 2.1.44 sang ứng viên khi Desktop chuyển hướng (thay payload, Start Menu, junction nguyên vẹn, dữ liệu nguyên, không dư thư mục tạm) | ĐẠT (33/33 PASS toàn lượt, 0 FAIL) |
| **Gián đoạn** (kill Setup ở pha staging và activating) rồi chạy lại: phục hồi, payload đúng, Start Menu, junction, dữ liệu, không dư journal/thư mục tạm | ĐẠT (cả hai pha thoát mã 1 và còn journal sau khi kill; chạy lại thoát 0) |
| Job journal PowerShell thật (junction, journal giả mạo bị từ chối) | ĐẠT |
| SQLite thật, tài khoản, giấy phép, installId | **BLOCKED_ENV** (dữ liệu trong lượt này là tệp giả lập) |

## Mục 2 (hậu kiểm EXE chính thức 2.1.44) — BLOCKED_ENV
106 kiểm tra production, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07: cần VM Windows QA cách ly được phép dùng và hồ sơ QA đã kích hoạt; hiện chưa có máy. Không ghi PASS, không nâng ma trận 205 mục. Quyết định chủ sở hữu: không đưa mã yêu cầu, mã phản hồi hay gói HAKSEAL1 lên GitHub; trao đổi mã chỉ trong phiên chat khi VM sẵn sàng. Xem `QA_WINDOWS_PACKAGE_2144.md`.
Giữ nguyên CI #906 (36/36, 35/35 dist-qa; 79/79, 40/40 ứng viên #898), TC-50, LC-26 DEFERRED, 7 N/A, LU-D17A/B.
