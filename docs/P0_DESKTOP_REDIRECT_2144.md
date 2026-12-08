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

## Bằng chứng nghiệm thu: EXE của CI #912 (duy nhất)
Phạm vi: **QA, runner Windows GitHub-hosted, dữ liệu mẫu**. Không phải PRODUCTION, không phải VM QA cách ly.

| Hạng mục | Giá trị |
|---|---|
| CI #912 | run [47871420417](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47871420417), `pull_request`, success, head `e4891c5b9272b539db16af0988728464d62ad0ad`; build job 146826934053 |
| Nguồn thực sự được build | merge-ref `f5194680c0e82834cf93f1a8488f5fff536da97b` (cha: main `03c3505e…` và head `e4891c5b…`) |
| Artifact | 16084309687 `HAK-LUONG-V10.4-Windows-Setup-912` |
| SHA-256 EXE | `241f39db1c2dea32eb5dbdfddd85bd13b7b81bee1ef55e234711dd1e209e2c81` (log CI in "Tested installer SHA-256", workflow QA kiểm lại trước khi chạy) |
| EXE chính thức 2.1.44 | SHA-256 `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d` (khớp) |
| QA nghiệm thu | workflow `QA OneDrive acceptance on pinned CI #912 EXE`, run [47954387240](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47954387240), job 147100479623, **success: 37 dòng PASS/0 FAIL** (35 kiểm tra + 2 dòng thông tin); artifact `qa-912-onedrive-evidence` 16119808048. Workflow chỉ tải artifact #912 đã ghim và kiểm run/SHA; **không build EXE nào**. |

Không dùng kết quả của QA #8 (EXE `c9f1bd38…`, run 47865336888) và CI #911 (EXE `d438d18d…`) làm bằng chứng cho #912; chúng là lịch sử đã bị thay. Lượt QA đầu trên #912 (run 47953018804) lỗi 3 ca Start Menu vì trình đọc lối tắt `WScript.Shell` trả đích rỗng, kể cả với lối tắt của chính bản chính thức; lượt sau (47954387240) đọc thêm bằng `Shell.Application` (đọc ra đúng tệp thực thi) và là lượt chính thức. Artifact không tải được từ phiên này (host blob bị chặn); SHA lấy từ log gốc.

| Ca (trên EXE #912) | Kết quả |
|---|---|
| EXE chính thức tái hiện đúng lỗi: thoát 1117, "Activate: 1 - Setup shortcut may not traverse a junction or symlink", dữ liệu không đổi | ĐẠT |
| Cài mới trên Desktop chuyển hướng; log lý do bỏ qua; Start Menu hợp lệ; Repair (cùng EXE, **không phải nâng cấp**); Desktop thường; gỡ khi chuyển hướng; cài lại | ĐẠT |
| **Cập nhật tại chỗ** 2.1.44 chính thức → #912 khi Desktop chuyển hướng: thoát 0; trình gỡ cài được thay; Start Menu trỏ đúng tệp thực thi; cây thư mục đích junction (tên + SHA-256 từng tệp) không đổi; dữ liệu mẫu không đổi; không dư thư mục tạm/journal | ĐẠT |
| **Gián đoạn ở staging và activating**: dừng đúng pha (pha quan sát = pha mục tiêu, thoát ≠ 0, journal còn và `phase` đúng), chạy lại thoát 0, journal được dọn, payload khớp bản cài sạch của #912, Start Menu đúng, junction và dữ liệu nguyên vẹn | ĐẠT |
| Job journal PowerShell thật | ĐẠT (run 47865336888/47953018804: cùng helper, mã không đổi) |

Giới hạn (KCS): `app.asar` và tệp thực thi ứng dụng **giống hệt** giữa bản chính thức và #912; chỉ trình gỡ cài khác. Vì vậy SHA `app.asar` khớp chứng minh payload đúng và không hỏng, **không** chứng minh mã ứng dụng được thay. Start Menu chỉ kiểm đích. Dữ liệu là tệp giả lập, không phải SQLite/giấy phép thật. Ca gián đoạn chỉ có hai điểm dừng. Chưa kiểm: symlink, TOCTOU, journal giả mạo, chế độ `all`, OneDrive/Known Folder Move thật.

## Mục 2 (hậu kiểm EXE chính thức 2.1.44) — BLOCKED_ENV
106 kiểm tra production, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07: cần VM Windows QA cách ly được phép dùng và hồ sơ QA đã kích hoạt; hiện chưa có máy. Không ghi PASS, không nâng ma trận 205 mục. Quyết định chủ sở hữu: không đưa mã yêu cầu, mã phản hồi hay gói HAKSEAL1 lên GitHub; trao đổi mã chỉ trong phiên chat khi VM sẵn sàng. Xem `QA_WINDOWS_PACKAGE_2144.md`.
Giữ nguyên CI #906 (36/36, 35/35 dist-qa; 79/79, 40/40 ứng viên #898), TC-50, LC-26 DEFERRED, 7 N/A, LU-D17A/B.

## Bổ sung: Desktop là symlink thư mục (Standard User, #912)

Bộ cài thử #912 (artifact 16084309687, SHA-256 `241f39db1c2dea32eb5dbdfddd85bd13b7b81bee1ef55e234711dd1e209e2c81`), EXE chính thức 2.1.44 `46419cd4…8b8d`. Run [48069186837](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/48069186837), job 147487160654, commit `6ac7998`, windows-latest. Người dùng cục bộ `hakstd` (không thuộc Administrators, token Limited, Medium integrity, chỉ bật SeChangeNotifyPrivilege). Không dùng junction thay thế; ca junction không chạy lại.

Kịch bản (`tests/e2e/p0-desktop-symlink.ps1`): cài 2.1.44 chính thức (Desktop thường) → Desktop chuyển sang **symlink thư mục** → nâng cấp tại chỗ bằng #912 → gỡ cài đặt. Chạy hai lần: (A) Standard User thuần, (B) Standard User được cấp riêng quyền SeCreateSymbolicLinkPrivilege. Cả hai tạo được symlink (LinkType=SymbolicLink) và cho cùng kết quả:

| Ca | A | B |
|---|---|---|
| Tạo symlink bằng quyền Standard User | ĐẠT | ĐẠT |
| Nền: cài 2.1.44 chính thức, thoát 0 | ĐẠT | ĐẠT |
| Desktop trỏ vào symlink (tiến trình mới) | ĐẠT | ĐẠT |
| Nâng cấp tại chỗ thoát 0; log "Skipped optional Desktop shortcut" | ĐẠT | ĐẠT |
| Start Menu trỏ đúng tệp cài sau nâng cấp | ĐẠT | ĐẠT |
| Thư mục đích (tên + SHA-256 từng tệp, gồm tệp mẫu của người dùng) không đổi sau nâng cấp | ĐẠT | ĐẠT |
| Symlink còn nguyên; dữ liệu mẫu (data.sqlite/installId/license.fixture) không đổi | ĐẠT | ĐẠT |
| Gỡ cài đặt thoát 0; thư mục đích và tệp mẫu không đổi; symlink không bị theo/xóa; dữ liệu mẫu không đổi; Start Menu được gỡ | ĐẠT | ĐẠT |

Giới hạn (KCS): kiểm đích Start Menu bằng chuỗi đường dẫn trong byte tệp .lnk vì COM `TargetPath` trả rỗng trong phiên tác vụ; lý do symlink tạo được không cần quyền bổ sung chưa xác định (không suy đoán). Dữ liệu là tệp giả lập, không phải SQLite/giấy phép thật; không phải OneDrive/Known Folder Move thật. Nhóm C, TC-68, TC-47/LU-D07 vẫn **chưa chạy** (BLOCKED_ENV: chưa có đường nhận mã); không lặp lượt chờ mã.
