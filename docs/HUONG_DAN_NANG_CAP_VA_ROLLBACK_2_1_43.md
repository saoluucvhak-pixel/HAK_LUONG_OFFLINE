# Hướng dẫn nâng cấp và rollback — Tính Lương HAK V10.4 Setup 2.1.43

Phạm vi bằng chứng: Windows runner cô lập, dữ liệu giả lập (xem `HAK_ACCEPTANCE_MATRIX.md`). Chưa phải bằng chứng trên máy khách hàng.

## Trước khi nâng cấp
1. Đóng ứng dụng. Setup từ chối nếu app đang chạy hoặc đang ghi (mã thoát không phải 0, dữ liệu không đổi).
2. Sao lưu thư mục dữ liệu (`data.sqlite`, `data.json`, `backups`) và ghi lại bản đang dùng. Bản production liền trước là stable `2.1.38`, SHA-256 EXE `7a7617410d51d164e43ab1ca4f9f5890c986df0035f757ecdf21b7d6abd4404c`. Prerelease `2.1.41` không phải bản nguồn.
3. Kiểm SHA-256 của EXE 2.1.43 với `SHA256SUMS.txt` của release trước khi chạy.
4. Còn trống đủ dung lượng ổ cài. Thiếu chỗ thì Setup dừng với mã 112 và giữ nguyên bản cũ.

## Nâng cấp
- Cài đè lên cùng thư mục. Chọn **Cập nhật** (mặc định khi đã có bản cài). Dữ liệu, tài khoản và phân quyền được giữ.
- Từ `2.1.38` lên `2.1.43`: lần mở đầu tiên đòi **kích hoạt HAK4** vì bản cũ chưa có giấy phép. Gửi mã yêu cầu cho HAK, nhập HAKA4 và file `.haksetup`. Nếu dữ liệu đã có MST, MST trong giấy phép phải khớp; khác MST thì bị từ chối ở chế độ Cập nhật. Muốn đổi công ty hãy chạy lại Setup và chọn **Cài mới**.
- Cài đặt được thực hiện theo giao dịch: chép vào thư mục tạm, ghi journal, cắt chuyển. Nếu bị ngắt giữa chừng, lần chạy Setup kế tiếp tự khôi phục chương trình, shortcut và thông tin gỡ cài.
- Hết hạn giấy phép: ứng dụng chỉ cho đặt lại mật khẩu quản trị, không đăng nhập, không gia hạn qua đặt lại. Cần HAK cấp giấy phép mới.

## Rollback
1. Đóng ứng dụng, chạy lại Setup của bản trước (đã kiểm SHA-256). Chương trình được phục hồi, `data.sqlite` không bị đổi.
2. Nếu dữ liệu cần quay về, khôi phục từ bản sao lưu đã làm ở bước trước (hoặc từ bản sao lưu tự động trong `backups`).
3. Bản `2.1.38` không có cổng giấy phép; giấy phép HAK4 đã cấp không bị xóa khi gỡ bản cũ, nhưng chỉ có tác dụng với 2.1.43 trở lên.
4. Không xóa tệp giấy phép hoặc đồng hồ thủ công; việc này làm hỏng chống lùi đồng hồ.

## Không nằm trong bằng chứng
Dữ liệu thật và máy khách hàng ngoài thực tế (toàn bộ chuỗi nâng cấp 2.1.38 → 2.1.41 → 2.1.43, kích hoạt/recovery production, Repair, Rollback và TC-64/TC-68 đều đã được kiểm trên Windows runner cô lập với dữ liệu giả lập chuẩn).
