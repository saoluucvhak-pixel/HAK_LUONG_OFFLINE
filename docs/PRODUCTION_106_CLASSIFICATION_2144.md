# Phân loại 106 kiểm tra production (EXE chính thức 2.1.44)

Nguồn danh sách: nhật ký run 47598553768 (EXE #882, KHÔNG phải 2.1.44 – chỉ dùng làm danh mục, không dùng làm bằng chứng cho 2.1.44).
EXE chính thức: SHA-256 `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d`. Harness `production-upgrade.cjs` @ 302d78cf.

| Nhóm | Ý nghĩa | Số kiểm tra | Trạng thái |
|---|---|---|---|
| A | Chạy được trên EXE chính thức, không cần kích hoạt, không cần máy production | xấp xỉ 1–34 (chuẩn bị, cài 2.1.38, baseline dữ liệu giả lập, nâng cấp 2.1.38→2.1.41→2.1.44 chưa kích hoạt, cổng HAK4, mã yêu cầu dạng HAK4, dữ liệu giữ nguyên) | **PASS preflight (dữ liệu giả lập)** (xem dưới) |
| B | Chạy được trên EXE chính thức, cần hạ tầng CI (runner Windows), không cần giấy phép | gộp vào nhóm A ở trên (route chain và direct) | **PASS preflight (dữ liệu giả lập)** |
| C | Cần hồ sơ đã kích hoạt bằng giấy phép production thật (đáp ứng HAK4 ký bằng khóa riêng của chủ sở hữu) | 35–106 (kích hoạt, recovery trước/sau nâng cấp, giữ giấy phép/đồng hồ, Repair, rollback…) | **BLOCKED_ENV** – chưa có phản hồi giấy phép thật |
| D | Cần chủ sở hữu duyệt/cấp | cấp giấy phép cho mã yêu cầu từ máy QA | chờ chủ sở hữu, chỉ trao đổi trong chat |

## Bằng chứng nhóm A/B
- Workflow `qa-official-2144-groupB.yml`, run 47957576898, commit ba5b184, harness 302d78cf, `HAK_OWNER_GATE=0`, dữ liệu giả lập, runner GitHub (không phải máy lương).
- Route chain: ALL PASS (38 PASS); route direct: ALL PASS (35 PASS). Ba EXE (2.1.38, 2.1.41, 2.1.44 chính thức) được kiểm SHA-256 trước khi chạy.
- Tên kiểm tra trong run này là bộ "preflight" của harness, khớp về nội dung với mục 1–34 nhưng không trùng từng dòng chữ; không gán chúng cho mục 35–106.

## Nhóm C – điều kiện còn thiếu
Mục 35–106 chỉ ghi PASS khi chạy trên EXE chính thức 2.1.44 với giấy phép production thật. Bản QA (khóa thử) là loại bằng chứng KHÁC: có thể chứng minh logic, KHÔNG thay thế PASS của nhóm C. Chưa có phản hồi giấy phép → BLOCKED_ENV; chủ sở hữu: cấp giấy phép khi có mã yêu cầu thật từ máy QA (kênh riêng, không qua GitHub).
