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

## 6. Phần B — hậu kiểm EXE chính thức 2.1.44 (VM QA cách ly)
**Trạng thái hiện tại: `BLOCKED_ENV`** — chưa có VM Windows QA cách ly được phép dùng và chưa có hồ sơ QA đã kích hoạt. Không ghi PASS; không nâng ma trận 205 mục; không hỏi mã cho đến khi phiên sẵn sàng.

### 6.1 106 kiểm tra production (chuỗi 2.1.38 → 2.1.41 → **2.1.44 công khai**)
Dùng harness production sẵn có (nhánh `claude/lucid-johnson-cbg4sg`, commit `302d78cf00a5351262e8f7b4ec18bbc8b510435b`, `tests/e2e/production-upgrade.cjs`) với EXE công khai 2.1.44 làm `--candidate`.
Đường trao đổi qua Issue được thay bằng **kênh cục bộ**: `tests/e2e/qa-vm/production-upgrade-local-channel.patch` (đã kiểm `git apply --check` trên đúng commit và `node --check`) thêm `HAK_REQUEST_CHANNEL=local`: yêu cầu ghi ra tệp `local-request-<phiên>.txt` trên VM (không in log, không đăng GitHub), phản hồi đọc từ `HAK_LOCAL_RESPONSE_FILE` (JSON `{"response","file"}`) do người vận hành đặt vào trong phiên QA riêng.
```powershell
# Lấy 2.1.38 (SHA 7a761741…404c) và 2.1.41 (da72d0f6…1918) từ Releases; kiểm SHA trước khi chạy (script tự kiểm).
git clone https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE harness; git -C harness checkout 302d78cf00a5351262e8f7b4ec18bbc8b510435b
$env:HAK_QA_ISOLATED_VM='1'
# Preflight (không cần giấy phép): dữ liệu giữ nguyên qua 2.1.38 -> 2.1.41 -> 2.1.44 chưa kích hoạt
.\run-official-106.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Stable C:\qa\...-2.1.38.exe -Prev41 C:\qa\...-2.1.41.exe -Harness C:\qa\harness -Out C:\qa\out-preflight
# Đầy đủ (cần hồ sơ đã kích hoạt; phản hồi đặt vào C:\hak-qa\response.json khi harness yêu cầu):
.\run-official-106.ps1 -Full ... -Out C:\qa\out-full
```
Kết quả: `<Out>\results.json` (từng ca) và `<Out>\filtered-summary.json` (chỉ số ca PASS/FAIL và SHA — phần duy nhất được báo lên GitHub).
Lưu ý: preflight **không** phải bằng chứng TC-56/RC-59 (harness tự ghi `preflight.txt`).

### 6.2 TC-68 và TC-47/LU-D07 trên EXE công khai
Repo chỉ có kịch bản mức SOURCE (`tc68-full-restore-kill.cjs`, `audit-mid-session-read-check.cjs`, khóa phát hành thử): **không thay** cho EXE công khai. Chưa có kịch bản mức EXE nối kênh cục bộ; cần dựng trên VM có hồ sơ đã kích hoạt. Trạng thái `BLOCKED_ENV` (thiếu VM, hồ sơ và kịch bản mức EXE).

### 6.3 Còn thiếu để mở khóa
VM Windows QA có snapshot được gắn vào phiên; hồ sơ QA đã kích hoạt hợp lệ (nếu cần cấp mới: chỉ trao đổi mã trong chat này khi VM sẵn sàng); viết kịch bản mức EXE cho TC-68 và TC-47/LU-D07.
