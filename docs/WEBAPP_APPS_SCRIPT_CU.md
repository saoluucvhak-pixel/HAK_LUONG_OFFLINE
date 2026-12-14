# Web app Google Apps Script cũ ở gốc repo

Các tệp `.gs`, `index.html` và `appsscript.json` ở gốc repo là nguồn web app lương cũ chạy trên Google Apps Script. App lương phát hành hiện nay là bản Electron trong `LuongHAK_Offline/`.

## Vì sao cần kiểm tra

`appsscript.json` đặt `webapp.access = "ANYONE_ANONYMOUS"` và `executeAs = "USER_DEPLOYING"`. Nếu một bản triển khai web app còn hoạt động, ai có link, không cần đăng nhập, cũng gọi được các hàm `gui*` trong `Webapp.gs` bằng quyền của chủ file: xem danh sách nhân sự, thêm/sửa/cho nghỉ nhân viên, tính lương, thêm/sửa/xóa giao dịch, đổi ID file nguồn, khởi tạo lại sheet.

Sửa tệp trong repo **không** đổi bản đang chạy trên Google. Quyền truy cập của bản đang chạy do người triển khai đặt trong trình soạn Apps Script. Repo cũng không chứa link triển khai, nên chỉ chủ tài khoản Google mới kiểm tra được.

## Cách kiểm tra và tắt link (chủ tài khoản tự làm)

1. Mở Google Sheet lương, chọn **Tiện ích mở rộng > Apps Script** (hoặc mở dự án tại script.google.com).
2. Bấm **Triển khai > Quản lý tác vụ triển khai** (Deploy > Manage deployments).
3. Xem từng bản có loại **Ứng dụng web** (Web app):
   - mục **Ai có quyền truy cập** (Who has access) ghi **Bất kỳ ai** (Anyone) hoặc **Bất kỳ ai, kể cả ẩn danh** là link đang mở;
   - nếu không còn dùng, bấm **Lưu trữ** (Archive). Link sẽ ngừng hoạt động ngay.
4. Nếu còn dùng, sửa bản triển khai: đổi quyền truy cập thành **Chỉ mình tôi** hoặc **Bất kỳ ai trong tổ chức**, rồi chọn **Phiên bản mới** và **Triển khai**.

## Thay đổi trong repo

- Các hàm `gui*` không còn gửi stack trace về trình duyệt; chi tiết lỗi chỉ ghi vào nhật ký Apps Script qua `loiAnToan_()`.
- Kiểm tra tự động: `npm run test:gs`.
