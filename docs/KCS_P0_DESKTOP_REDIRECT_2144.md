# Báo cáo KCS độc lập — P0 Desktop chuyển hướng (PR #242, EXE CI #912)

Phạm vi: **QA trên GitHub-hosted Windows, dữ liệu mẫu**. Không phải PRODUCTION. Người kiểm: tác nhân KCS riêng, chỉ đọc log gốc qua `gh api`; không tải được artifact. Đợt kiểm trước (nguồn `24e6af5`, EXE QA #8 `c9f1bd38…` và CI #911 `d438d18d…`) đã bị thay bởi đợt này và chỉ còn là lịch sử.

| # | Hạng mục | Kết luận | Căn cứ |
|---|---|---|---|
| 1 | CI #912 run 47871420417: success, head `e4891c5b…`, artifact 16084309687 thuộc run, chưa hết hạn, "Tested installer SHA-256" = `241f39db…2c81` | ĐẠT | API + log build job 146826934053 |
| 2 | Nguồn được build là merge-ref `f5194680…` (cha: main `03c3505e…`, head `e4891c5b…`), không phải head thuần | LƯU Ý (đã ghi rõ) | log checkout |
| 3 | QA run 47954387240 (head `1fd467f…`), job 147100479623: success; EXE ghim `241f39db…` khớp #912; EXE chính thức `46419cd4…` khớp; workflow không build EXE nào | ĐẠT | log + workflow file |
| 4 | 37 dòng PASS/FAIL, 0 FAIL: P0-official-reproduces (exit 1117, đúng thông điệp), cập nhật tại chỗ, gián đoạn staging/activating (đúng pha, journal còn rồi được dọn), P0 cài/Repair/gỡ/cài lại | ĐẠT | log job |
| 5 | Chất lượng assertion: dừng-đúng-pha ép đủ 3 điều kiện; so cây junction đệ quy bằng SHA-256; Start Menu so đích với tệp thực thi đã cài | ĐẠT có điều kiện | đọc script |
| 6 | Không có PASS giả cho 106 kiểm tra production, TC-68 qua app, TC-47/LU-D07 | ĐẠT | đọc tài liệu |

## Hạn chế / không được nói quá
- `app.asar` và tệp thực thi giống hệt giữa bản chính thức và #912 (log `official asar equals candidate asar: True`); chỉ trình gỡ cài khác. "Payload khớp" nghĩa là đúng bản cài sạch của #912, không phải "mã ứng dụng được thay".
- Lượt QA đầu trên #912 (47953018804) lỗi 3 ca Start Menu do `WScript.Shell` trả đích rỗng kể cả với lối tắt của bản chính thức; đã chứng minh bằng chẩn đoán đối chứng và đọc thêm bằng `Shell.Application`. Check chỉ kiểm đích (không kiểm tham số/biểu tượng); đích rỗng hoặc sai vẫn FAIL.
- Dữ liệu là tệp giả lập; runner GitHub-hosted, không phải VM QA cách ly; chỉ hai điểm dừng; chưa kiểm symlink, TOCTOU, journal giả mạo, Start Menu khi gỡ qua đường dẫn bị liên kết, chế độ `all`, OneDrive/KFM thật.

## Phần chưa chạy (BLOCKED_ENV)
106 kiểm tra production, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07 trên EXE công khai 2.1.44: thiếu VM Windows QA cách ly được phép dùng, hồ sơ QA đã kích hoạt, và kịch bản mức EXE cho TC-68/TC-47. Không ghi PASS; ma trận 205 mục không đổi.

## Kết luận
Bản sửa OneDrive **ĐẠT trong phạm vi QA runner/dữ liệu mẫu trên EXE #912, kèm các hạn chế trên**. Chưa đủ để kết luận production. Không merge, tag, ký, phát hành.
