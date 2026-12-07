# Gói chạy trên Windows QA cách ly — LƯƠNG 2.1.44 (PR #242, điều phối #234)

Gói gồm **hai phần tách biệt**. Không lấy kết quả phần này gán cho phần kia, và không lấy kết quả EXE này gán cho EXE khác.

| Phần | EXE | Mục đích | Cần hồ sơ đã kích hoạt? |
|---|---|---|---|
| **A. Nghiệm thu bản sửa OneDrive** | chính thức 2.1.44 + ứng viên | Tái hiện lỗi, xác nhận bản sửa (cài mới, cập nhật tại chỗ, Repair, gián đoạn/phục hồi, gỡ, cài lại) | Không (dữ liệu QA giả lập) |
| **B. Hậu kiểm EXE chính thức** | chính thức 2.1.44 | 106 kiểm tra production, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07 | **Có** → hiện `BLOCKED_ENV` |

## 1. Lấy EXE và kiểm SHA-256
- **EXE chính thức** (Release v2.1.44): <https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.44>, tệp `TinhLuongHAK-V10.4-Setup-2.1.44.exe`.
  SHA-256 phải là `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d`.
- **EXE ứng viên:** artifact `candidate-exe` của lượt workflow *QA P0 Desktop redirect* trên đúng SHA nguồn ứng viên cuối. SHA nguồn, SHA-256 EXE, run, artifact được CI ghi trong `candidate-manifest.json` (artifact `p0-desktop-redirect-evidence`); chỉ dùng EXE có SHA-256 khớp manifest đó.
  EXE của CI chính (`LUONG HAK V10.4 Windows Setup`) là một bản dựng khác của cùng nguồn và có SHA-256 riêng; ghi riêng, không đổi chỗ cho nhau.
```powershell
(Get-FileHash .\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Algorithm SHA256).Hash
(Get-FileHash .\candidate.exe -Algorithm SHA256).Hash
```

## 2. Điều kiện máy
- VM Windows 10/11 **riêng cho QA**, không phải máy lương đang vận hành, không có dữ liệu lương thật, tài khoản người dùng thường (không cần Administrator cho cài theo người dùng).
- Có snapshot sạch trước khi chạy. Tạo đánh dấu xác nhận máy cách ly (chỉ người vận hành tạo, trên VM QA):
```powershell
New-Item C:\HAK_QA_ISOLATED_VM.marker -ItemType File
$env:HAK_QA_ISOLATED_VM = '1'
```
Các kịch bản từ chối chạy nếu thiếu dấu này (và ngoài GitHub-hosted runner).

## 3. Snapshot (Hyper-V; hypervisor khác dùng chức năng tương đương)
```powershell
Checkpoint-VM -Name <TênVM-QA> -SnapshotName hak-qa-clean-2144     # trước khi chạy
Restore-VMSnapshot -VMSnapshot (Get-VMSnapshot -VMName <TênVM-QA> -Name hak-qa-clean-2144) -Confirm:$false   # khôi phục sau mỗi lượt
```
Khôi phục snapshot sau mỗi lượt để cấu hình Desktop chuyển hướng, thư mục cài và dữ liệu QA trở về trạng thái sạch.

## 4. Phần A — lệnh chạy (đã chạy trên GitHub runner; chạy lại trên VM nếu cần)
Từ thư mục chứa kho mã (nhánh PR #242), PowerShell 7 hoặc Windows PowerShell:
```powershell
cd LuongHAK_Offline\tests\e2e
.\p0-desktop-redirect.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Candidate C:\qa\candidate.exe -Evidence C:\qa\evidence
# khôi phục snapshot, rồi:
.\p0-update-interrupt.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Candidate C:\qa\candidate.exe -Evidence C:\qa\evidence-update
```
Hai kịch bản đặt Desktop chuyển hướng qua junction `%USERPROFILE%\OneDriveFake`, cài vào `%LOCALAPPDATA%\Programs\hak-p0*`, dùng tệp dữ liệu giả lập, và luôn trả Desktop về giá trị ban đầu (khối `finally`).

## 5. Nơi lưu log
- Kết quả: `<Evidence>\p0-results.json`, `<Evidence-update>\update-interrupt-results.json` (PASS/FAIL từng ca kèm chi tiết).
- Log Setup: `<Evidence>\*-setup-transaction-error.txt`, `*-setup-shortcut-log.txt` (helper, UTF-8), `*-setup-shortcut-skip-nsis.txt` (NSIS, UTF-16LE).
- Nguồn gốc trên máy: `%LOCALAPPDATA%\HAK\LuongOffline\` (`setup-transaction-error.txt`, `setup-shortcut-log.txt`, `setup-shortcut-skip-nsis.txt`).
- Chỉ đưa lên GitHub phần kết quả đã lọc (PASS/FAIL, SHA, run/ID). **Không** đưa mã yêu cầu, mã phản hồi, gói HAKSEAL1, `.haksetup`, installId hay dữ liệu lương lên GitHub.

## 6. Phần B — hậu kiểm EXE chính thức 2.1.44: `BLOCKED_ENV`
Thiếu: (1) VM Windows QA được phép dùng và gắn vào phiên làm việc; (2) hồ sơ QA đã kích hoạt hợp lệ (hoặc cấp mới qua phiên chat khi VM sẵn sàng).
Harness production hiện có (nhánh `claude/lucid-johnson-cbg4sg`) trao đổi cấp phép qua Issue #234; theo quyết định chủ sở hữu, kênh đó **không dùng**.
Phần B phải chạy trên VM với kênh trao đổi trong chat, nên cần chỉnh harness trước. Trạng thái: 106 kiểm tra `BLOCKED_ENV`, TC-68 qua app `BLOCKED_ENV`, TC-47/LU-D07 `BLOCKED_ENV`. Không ghi PASS; không nâng ma trận 205 mục.
