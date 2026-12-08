# HAK Lương Offline 2.1.44 — Gói nghiệm thu Windows QA

Gói này kiểm **EXE công khai 2.1.44** (SHA-256 `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d`) trên **một máy ảo Windows riêng**. Không cần cài Node/Git, không cần GitHub Token, không cần self-hosted runner. Không tắt Defender/SmartScreen/UAC.

## 0. Nguyên tắc an toàn (bắt buộc)
- **Không** chạy trên máy lương đang vận hành. Script **dừng hẳn** nếu thấy dữ liệu/ứng dụng HAK đã có (`%APPDATA%\luong-hak`, `%LOCALAPPDATA%\HAK`, bản cài hiện có) — không có cách bỏ qua. Trên máy chưa có dữ liệu HAK, bạn phải gõ đúng cụm xác nhận máy ảo. Không tạo tay tệp `C:\hak-qa\qa-owned.marker` hay đặt biến `HAK_QA_DRYRUN` (chỉ dành cho runner CI).
- Dữ liệu dùng là **giả lập**; công ty thử `Cong ty thu HAK` (MST `4000123456`) không phải doanh nghiệp thật.
- Không đưa mã yêu cầu HAK4, phản hồi HAKA4, gói HAKSEAL1, `.haksetup`, installId, mật khẩu hay dữ liệu lương lên GitHub. Chỉ `HAK_QA_EVIDENCE.zip` (đã lọc) được phép chuyển đi.

## 1. Chuẩn bị (5 phút)
1. Máy ảo Windows 10/11 sạch (Hyper-V/VirtualBox/VMware), ≥ 10 GB trống, có Internet. Chụp snapshot **`hak-qa-clean-2144`**.
2. Giải nén gói vào `C:\HAK_QA_PACKAGE` (đường dẫn không có dấu cách/ký tự lạ).
3. Kiểm nguồn gốc gói: so SHA-256 của `HAK_LUONG_WINDOWS_QA.zip` với giá trị người bàn giao công bố (trong báo cáo Issue #234); `VERIFY_INSTALLER.ps1` tự kiểm từng tệp theo `MANIFEST.sha256.txt` và tải/so SHA bộ cài chính thức.

## 2. Chạy phần không cần giấy phép
Bấm đúp **`START_QA.cmd`**. Script lần lượt: kiểm manifest + SHA-256 bộ cài → cách ly → cài/mở lần đầu/gỡ EXE 2.1.44 → nhóm A/B của 106 kiểm tra (route chain 2.1.38→2.1.41→2.1.44) → thu bằng chứng đã lọc vào `evidence\`. Chưa có hồ sơ kích hoạt thì TC‑68/TC‑47/nhóm C được ghi **BLOCKED_ENV**, không bao giờ tự thành PASS.

## 3. Snapshot đã kích hoạt
Sau mục 4, chụp snapshot **`hak-qa-activated-2144`**. Các lượt sau khôi phục snapshot này để không cần cấp lại giấy phép.

## 4. Phần cần chủ sở hữu (chỉ khi chạy TC‑68 / TC‑47 / nhóm C)
Không dùng GitHub. Mã chỉ trao đổi trong **chat riêng**.
1. `powershell -File RUN_QA.ps1 -Phase Activate -AdminPassword <mật khẩu giả lập>` — ứng dụng mở, **mã yêu cầu HAK4** ghi vào `C:\hak-qa\out\profile-request.local.txt`.
2. Gửi mã đó trong chat riêng; chủ sở hữu cấp **HAKA4 + `.haksetup`** cho công ty thử (MST `4000123456`, mã `HAKQN`), **thời hạn ≥ 3 giờ** cho TC‑68/nhóm C.
3. Đặt `C:\hak-qa\response.json` với nội dung `{"response":"<HAKA4>","file":"<nội dung .haksetup>"}`; script tự nhập và kích hoạt.
4. `-Phase TC68`, `-Phase GroupC` (cần hồ sơ kích hoạt hợp lệ).
5. **TC‑47/LU‑D07**: cần giấy phép **hết hạn sau ~20–30 phút** (kích hoạt lại hồ sơ bằng giấy phép ngắn) và **một phản hồi đặt lại mật khẩu** do chủ sở hữu cấp khi app đang ở chế độ hết hạn; đặt vào `C:\hak-qa\reset-response.json`. Mã yêu cầu đặt lại ở `C:\hak-qa\out\reset-request.local.txt`. Chạy `-Phase TC47`.

## 5. Thu bằng chứng và khôi phục
`powershell -File COLLECT_EVIDENCE.ps1` → `evidence\HAK_QA_EVIDENCE.zip` + `EVIDENCE_SUMMARY.md` (chỉ dòng PASS/FAIL/NOT_RUN, SHA-256, mã thoát; đã xóa mã/GUID/đường dẫn người dùng; script dừng nếu còn chuỗi nhạy cảm). Sau đó khôi phục snapshot và `-Phase Cleanup`.

## 6. Mẫu Expected / Actual
Dùng `QA_CHECKLIST.html` (mở bằng trình duyệt). Kết quả mong đợi từng pha: `expected\EXPECTED_RESULTS.json`.

## 7. Sự cố thường gặp
| Hiện tượng | Xử lý |
|---|---|
| `DUNG: may nay da co du lieu/ung dung HAK` | Bạn đang ở máy không sạch. Dùng máy ảo, khôi phục snapshot sạch. |
| `SHA-256 sai` | Script đã xóa tệp tải về; tải lại. Không chạy tiếp. |
| SmartScreen cảnh báo bản chưa ký | Đúng thiết kế 2.1.44; chọn "Vẫn chạy" **trên máy ảo**, không tắt SmartScreen. |
| `COLLECT` thoát mã 3 | Không gửi `evidence`; báo trong chat. |
