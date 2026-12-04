# KCS — Bảo mật và ngoại lệ (Agent 05)
## Ngoại lệ
| Mã | Quyết định | Căn cứ | Phạm vi và rủi ro còn lại |
|---|---|---|---|
| TC-50 | DEFERRED | Issue #234 [7403705777](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403705777) mục 3 và [7403524905](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403524905) (LU-D03/LU-D07) | Chỉ phần Recovery Install Admin production phụ thuộc HAKR1/HAKRA1 (chưa được duyệt). RC2 QA và cơ chế production hiện hành vẫn được kiểm và PASS. Rủi ro: chưa có đường Recovery Install Admin production cho đến khi HAKR1 được duyệt |
| LC-26 | DEFERRED | [7403524905](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403524905) (LU-D08) | Chỉ nhánh cấp phép hàng loạt P2; kiểm re-auth bắt buộc vẫn chạy. Rủi ro: chưa có cấp hàng loạt trong 2.1.43 |
Cả hai ngoại lệ có phê duyệt của chủ sở hữu bằng văn bản, phạm vi hẹp, không che lỗi P0/P1. Không bị mở rộng, không bị đổi sang PASS.

## Cấu hình bất biến
- Product ID `com.hakgroup.luongoffline`, App ID `vn.hak.luong` (`package.json`), phiên bản `2.1.43`: không đổi.
- Public key production `aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E`, `qa:false`: **giống hệt `main`**; CI chạy `license-policy.cjs --check`.
- Giao thức HAK V4 không đổi; hai lần Recovery và kích hoạt dùng HAKA4 production thật.
- HAKR1/HAKRA1 production: OFF (`productionRecoveryEnabled=false`); không có thay đổi mã bật chúng.
- RC2 QA không được dùng thay production: TC-56/RC-59 dựa run production riêng; RC2 chỉ dùng cho nhóm RC QA.

## Rò rỉ dữ liệu nhạy cảm
- Issue #234 (36 bình luận), `request.md`, `results.json`: không có HAKA4 thô, `.haksetup` thô, khóa riêng, vault, mật khẩu. Gói HAKSEAL1 bị xóa sau khi runner giải mã.
- Harness chỉ ghi mật khẩu thử giả lập trong bộ nhớ; log không in phản hồi (`::add-mask::`).

## IPC và cô lập (đọc mã và test)
- `main.js`: wrapper trung tâm; khi giấy phép hết hạn chỉ cho `EXPIRED_ON`/`EXPIRED_HANDLE` (đặt lại mật khẩu, trạng thái công ty), mọi kênh khác trả lỗi trước handler. `store-load` hết hạn chỉ trả bootstrap rỗng (`_preAuthBootstrap`).
- `v33/read-isolation.js`: trước đăng nhập không nạp `_inputReviews`.
- E2E chạy trên candidate trong CI #855: `license-expired-direct`, `license-expired-corrupt-store`, `license-expired-ipc-sweep`, `license-reset-expired`, đa công ty A→B→C→A (`multi-company-v33`); unit 1778/1778.
- Không tìm thấy lỗi P0/P1 chưa xử lý.

## Giới hạn
Không có pentest bên ngoài; không có kiểm trên máy khách hàng; ca hết hạn production không kiểm được (xem báo cáo Agent 03).

**Kết luận Agent 05: đạt**; ngoại lệ hợp lệ, không có blocker bảo mật.
