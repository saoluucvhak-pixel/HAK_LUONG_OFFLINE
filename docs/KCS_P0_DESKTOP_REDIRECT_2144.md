# Báo cáo KCS độc lập — P0 Desktop chuyển hướng (PR #242, nguồn `24e6af5`)

Phạm vi: **QA trên GitHub-hosted Windows, dữ liệu giả lập**. Không phải PRODUCTION. Người kiểm: một tác nhân KCS riêng, chỉ đọc log gốc (`gh api …/jobs/<id>/logs`), không ghi/đẩy gì; không tải được artifact.

| # | Hạng mục | Kết luận | Căn cứ log gốc |
|---|---|---|---|
| 1 | QA #8 run 47865336888, head `24e6af5…`, job 146790011208 success; tự đếm 33 PASS / 0 FAIL (11 P0, 8 U, 14 I) | ĐẠT | log job |
| 2 | SHA-256 EXE chính thức khớp `46419cd4…98b8d`; `P0-official-reproduces` exit=1117 đúng thông điệp | ĐẠT | log job |
| 3 | CI #911 (47865349364) và GUI #58 (47865349232) success; `publish-release` skipped | ĐẠT | API run/jobs |
| 4 | CI #911 build từ merge-ref `ed990e88…` (cha: main `03c3505e…`, head `24e6af5…`); EXE `d438d18d…f803` | ĐẠT (lưu ý nguồn là merge-ref) | log Build job 146800255046 |
| 5 | EXE ứng viên của QA #8 `c9f1bd38…962d`; khác `d438d18d…` | ĐẠT; không hoán đổi bằng chứng | log job |
| 6 | Diff `build/`: không đường nào đọc/tạo/sửa/xóa lối tắt qua junction; Start Menu vẫn nghiêm ngặt; lỗi khác vẫn fail closed | Không thấy hồi quy an toàn | đọc diff |

## Hạn chế KCS nêu (đã chấp nhận, chưa khắc phục trong lượt này)
- `I-*-interrupted` chỉ assert đã quan sát pha; exit≠0 và journal còn lại chỉ nằm trong dòng chi tiết (log thật: exit=1, journalLeft=True ở cả hai pha). Chỉ có hai điểm kill (staging, activating).
- Nhãn `exe=` trong log thực là SHA-256 trình gỡ cài; "payload replaced" chỉ chứng minh trình gỡ cài được thay, không chứng minh toàn bộ `app.asar`.
- `*-junction-untouched` loại trừ theo tên `Tính Lương HAK.lnk` trong thư mục đích junction; `P0-cand-skip-logged` chỉ kiểm log của helper (không kiểm log NSIS); bước gỡ không kiểm Start Menu bị gỡ.
- Không kiểm: symlink (chỉ junction), TOCTOU giữa kiểm tra NSIS và lúc tạo lối tắt, journal giả mạo có `optional=true`, Start Menu qua đường dẫn bị liên kết trong gỡ cài, chế độ `all` (CommonDesktop), OneDrive/Known Folder Move thật, máy khách thật.
- So sánh thông điệp lỗi theo chuỗi: đổi câu chữ sẽ chuyển từ "bỏ qua" sang "dừng" (hướng an toàn, nhưng gây hồi quy chức năng).
- Hai bản cài đặt thuật toán kiểm tra liên kết (PowerShell và NSIS) có thể lệch nhau về lâu dài.
- Chưa có P0 chạy trên EXE CI #911 (`d438d18d…`); trình EXE nào thì phải chạy lại QA đúng EXE đó.

## Phần chưa chạy (BLOCKED_ENV)
106 kiểm tra production, TC-68 qua app với SQLite thật, TC-47/LU-D07 trên EXE công khai 2.1.44: thiếu VM Windows QA được phép dùng và hồ sơ QA đã kích hoạt. Không ghi PASS; ma trận 205 mục không đổi.

## Kết luận
Bản sửa P0 **ĐẠT trong phạm vi QA runner/dữ liệu giả lập, kèm các hạn chế trên**. Chưa đủ để kết luận production. Không merge, tag, ký, phát hành.
