# KCS — Ma trận 205 tiêu chí (Agent 02)
Ngày 04/12/2026. Đọc trực tiếp `docs/HAK_ACCEPTANCE_MATRIX.md` và đếm bằng script (không dùng số của báo cáo khác).

## Đếm
- 205 dòng, 205 mã duy nhất, không trùng. TC 72/72, LC 48/48, LU 25/25, RC 60/60; không thiếu mã, không mã ngoài dải.
- Trạng thái: **196 PASS · 0 PARTIAL · 0 FAIL · 0 BLOCKED · 0 NOT_RUN · 2 DEFERRED (TC-50, LC-26) · 7 N/A (TC-25, TC-45, LC-10, LC-11, LC-12, LC-37, LC-38)**. Không có trạng thái ngoài bảng quy ước.

## Chất lượng bằng chứng
- 186 dòng PASS có mô tả bằng chứng đủ dài hoặc dẫn chiếu run/liên kết; **10 dòng chỉ ghi tên test/mã nguồn** (LC-04, LC-41, LC-47, RC-14, RC-29, RC-40, RC-41, RC-43, RC-46, RC-49). KCS đã đối chiếu: các tệp/ký hiệu tồn tại tại candidate (`tests/unit/rc1-html-real.test.js`, `rc1-license-compat.test.js`, `main/license/recovery-o04.js` có `GRANT_TTL_S = 5*60`, `expectedAccountId`, `expectedCompanyId`, `installAdminSessions`), và các test unit chạy trong CI #855 (1778/1778 pass, 0 skipped). Chấp nhận, khuyến nghị bổ sung liên kết run ở lượt hồ sơ sau.
- **Lỗi hồ sơ đã sửa:** RC-60 trích run [47309145482](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145482) là run kết thúc **failure** làm bằng chứng. Đã thay bằng run [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) (106 PASS, 0 FAIL) và ghi chú run cũ không còn dùng.
- 15 run khác được trích trong các dòng PASS. KCS tra từng run (nhánh, SHA, kết luận): tất cả success trừ run lỗi nêu trên; hai run (`47128028206`, `47271331261`) thuộc repository FSC (License Center), dùng cho LC-25/27/32/33.

## Hiệu lực đối với candidate `ae463321`
Mã nguồn đổi từ checkpoint `ea2e0e8` sang `ae46332` chỉ gồm: `main.js` (bootstrap rỗng khi giấy phép hết hạn), `v33/read-isolation.js` (không nạp `_inputReviews` trước đăng nhập), `ui/license.html` (tiêu đề) và test đi kèm. Các dòng trích bằng chứng ở `ea2e0e8`/`773bcf9`/`b3ee256` chỉ được kế thừa khi không thuộc vùng đã đổi. Vùng đã đổi (pre-auth IPC, Recovery, kích hoạt, Windows upgrade/Repair) đã được chạy lại trên đúng candidate: CI #855, GUI #42, upgrade gates 47332226102, TC-08 47332226079, RC2 47332226051, production 47335029505. Bảng "Hiệu lực bằng chứng" đã thêm cuối ma trận.

## TC-56, RC-59, TC-64
- **TC-56 và RC-59** chuyển PASS dựa trên run 47335029505 (xem `KCS_PRODUCTION_RECOVERY_REPORT.md`). KCS đối chiếu từng assertion trong `results.json`.
- **TC-64** giữ PASS: bằng chứng Windows (Setup–APP fence, WAL, journal) chạy lại trên EXE `b5c74966…` ở upgrade gates 47332226102; thêm test `U-DUR-07` (kill -9 giữa giao dịch, trước COMMIT) trên dữ liệu đầy đủ.
- **N/A:** căn cứ phù hợp phạm vi (Lương Offline không dùng Google Sheets/OAuth, báo cáo ngày, xuất hàng, phiếu cân đối tác, CRL offline, key rotation chưa được duyệt). Chấp nhận.

**Kết luận Agent 02: đạt**, với một lỗi hồ sơ đã sửa (RC-60) và khuyến nghị liên kết run cho 10 dòng nêu trên.
