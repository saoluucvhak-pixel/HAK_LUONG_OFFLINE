# Tiêu chí còn phụ thuộc Windows QA / giấy phép production — LƯƠNG 2.1.44

Nguồn: `docs/HAK_RECONCILIATION_2144.md` (205 dòng TC/LC/LU/RC, đối chiếu từng ID). **Ma trận hiện có 205 tiêu chí (+ các quyết định LU-D01…D08); không có bảng 210 dòng** — số 210 trong chỉ đạo chưa tìm thấy ở đâu trong kho; không tự thêm/bớt dòng nào. Trạng thái trong ma trận **không đổi**: 196 PASS · 0 PARTIAL · 0 FAIL · 2 DEFERRED (`TC-50`, `LC-26`) · 7 N/A, `LU-D17A/B` giữ nguyên.

## Kết luận phân loại
- **198/205** dòng không còn điều kiện thiếu: bằng chứng là kiểm thử đơn vị/tích hợp/E2E chạy trên GitHub-hosted Windows runner (CI), không cần máy QA.
- **2 dòng DEFERRED có điều kiện** (`TC-50`, `LC-26`): giữ nguyên theo LU-D03, không mở rộng.
- **Còn lại 5 dòng + nhóm C của bộ 106 kiểm tra**: điều kiện chặn **không phải “thiếu máy Windows”** mà là **phản hồi cấp phép production do chủ sở hữu ký bằng khóa riêng** (khóa này không bao giờ đưa lên GitHub/runner; owner đã chốt “phương án 2”). Runner GitHub không thể tự có phản hồi đó; máy Windows riêng chỉ là nơi chạy trên **đúng EXE công khai**.

## Bảng từng tiêu chí còn thiếu
| Mã | Nội dung bắt buộc | Vì sao CI hiện tại không đáp ứng | Phương án cục bộ (gói `HAK_LUONG_WINDOWS_QA`) | Bằng chứng cần thu | Thao tác chủ sở hữu |
|---|---|---|---|---|---|
| `TC-47` | License hết hạn giữa phiên: chặn đọc/ghi, không lộ dữ liệu, quét IPC | PASS production phải chạy trên EXE công khai (khóa HAK); EXE QA-key không thay thế; CI không có giấy phép ngắn hạn do chủ sở hữu ký | `RUN_QA.ps1 -Phase TC47` → `tests/tc47-profile.cjs` (đã đạt 11/11 trên EXE QA-key, run 47985269543) | 11 dòng `PASS TC-47-*` + SHA-256 EXE `46419cd4…8b8d` | Cấp giấy phép **hết hạn sau ~20–30 phút** cho công ty thử qua chat riêng |
| `TC-54` | Reset khi lockout hoặc license hết hạn | như TC-47 + cần phản hồi đặt lại thật | cùng pha TC47 (bước `LU-D07-reset-keeps-business-locked`) | `PASS LU-D07-request-code-shown`, `PASS LU-D07-reset-keeps-business-locked` | Cấp **phản hồi đặt lại mật khẩu** (LU-D07) khi app đang ở chế độ hết hạn |
| `LC-23` | Reset khi lockout/hết hạn: không bypass license | như TC-54 | như TC-54 | như TC-54 | như TC-54 |
| `RC-44` | Reset khi license hết hạn | như TC-54 | như TC-54 | như TC-54 | như TC-54 |
| `TC-68` | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist; dừng đúng pha, phục hồi qua app, SQLite + chứng từ nguyên vẹn, không trùng/lẫn công ty | PASS production phải qua giao diện app trên EXE công khai đã kích hoạt | `RUN_QA.ps1 -Phase TC68` → `tests/tc68-ui.cjs` (đã đạt 47/47 trên EXE QA-key) | 47 dòng PASS (5 ca stage/commit/swap/postcheck/none, `integrity_check=ok`) | Cấp giấy phép thường (≥ 3 giờ) cho công ty thử |
| Nhóm C (≈35–106 của 106) | Kích hoạt, recovery trước/sau nâng cấp, giữ giấy phép trên chuỗi 2.1.38→2.1.41→2.1.44 công khai | cần HAKA4 production thật ở nhiều bước | `RUN_QA.ps1 -Phase GroupC` (harness 302d78cf, kênh cục bộ, không GitHub) | `results.json` đã lọc: tên kiểm tra + PASS/FAIL; không gán cho ID nào ngoài ánh xạ trong `PRODUCTION_106_CLASSIFICATION_2144.md` | Trả lời các yêu cầu cấp phép của harness trong chat riêng (mỗi yêu cầu thay thế yêu cầu trước) |

## Phần đã/ có thể hoàn thành trên GitHub-hosted runner (không cần máy QA)
Cài/khởi động/gỡ, nâng cấp, Repair, Desktop OneDrive chuyển hướng (Standard User, run 47979539172); nhóm A/B chuỗi 2.1.38→2.1.41→2.1.44 trên EXE công khai (run 47957576898); TC-47/LU-D07/TC-54, TC-68 module + giao diện trên EXE QA-key (run 47985269543); cách ly dữ liệu công ty, công thức lương, BHXH/TNCN/đoàn phí/KPCĐ, nhập/xuất Excel, in hồ sơ, backup/restore/migration/rollback, hồi quy toàn bộ: bộ kiểm thử đơn vị/tích hợp/E2E của CI (xanh tại HEAD của PR #242, xem CI của PR). Các bằng chứng này **không** được dùng thay PASS production cho các dòng ở bảng trên.

## Không thay đổi
`HAKR1`/`HAKRA1` production OFF; `LU-D07` đặt lại mật khẩu theo đúng quyết định; `LU-D08` chưa cấp phép hàng loạt; `TC-50` DEFERRED theo `LU-D03`; không dùng giấy phép QA thay bằng chứng production.
