# Gói chạy trên Windows QA cách ly — LƯƠNG 2.1.44 (PR #242, điều phối #234)

Gói gồm **hai phần tách biệt**. Không lấy kết quả phần này gán cho phần kia, và không lấy kết quả EXE này gán cho EXE khác.

| Phần | EXE | Mục đích | Cần hồ sơ đã kích hoạt? |
|---|---|---|---|
| **A. Nghiệm thu bản sửa OneDrive** | chính thức 2.1.44 + ứng viên | Tái hiện lỗi, xác nhận bản sửa (cài mới, cập nhật tại chỗ, Repair, gián đoạn/phục hồi, gỡ, cài lại) | Không (dữ liệu QA giả lập) |
| **B. Hậu kiểm EXE chính thức** | chính thức 2.1.44 | 106 kiểm tra production, TC-68 Full Restore qua app với SQLite thật, TC-47/LU-D07 | **Có** → hiện `BLOCKED_ENV` |

## 1. Lấy EXE và kiểm SHA-256
- **EXE chính thức** (Release v2.1.44): <https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.44>, tệp `TinhLuongHAK-V10.4-Setup-2.1.44.exe`.
  SHA-256 phải là `46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d`.
- **EXE ứng viên nghiệm thu: CI #912**, run 47871420417, artifact 16084309687 (`HAK-LUONG-V10.4-Windows-Setup-912`), SHA-256 `241f39db1c2dea32eb5dbdfddd85bd13b7b81bee1ef55e234711dd1e209e2c81`. Không dùng EXE khác thay thế; EXE của QA #8 (`c9f1bd38…`) và CI #911 (`d438d18d…`) là lịch sử.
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

**Phần mềm cần cài trên VM (một lần, rồi tạo snapshot sạch):** Windows 10/11 x64 cập nhật; Node.js 22 LTS; PowerShell 7; Git; (tùy chọn) Hyper-V để snapshot. Không cài sẵn bản HAK nào, không đăng nhập OneDrive thật.

**Preflight (chạy trước MỖI lượt; ghi `preflight.json`):**
```powershell
cd <kho>\LuongHAK_Offline	ests\e2e\qa-vm
.\preflight.ps1 -Out C:\hak-qa\out -SnapshotName hak-qa-clean-2144 `
  -ExePaths C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe,C:\qa\candidate.exe `
  -ExpectedSha256 46419cd4e1bee18b5aa061f8abd4b5e0fbe5048c4e3d87c375e30e4039c98b8d,241f39db1c2dea32eb5dbdfddd85bd13b7b81bee1ef55e234711dd1e209e2c81
```
Kiểm: dấu VM cách ly, HĐH, dung lượng, Node/pwsh/git, không có dữ liệu HAK sẵn (snapshot sạch; với snapshot đã kích hoạt thêm `-AllowExistingHakData`), tên snapshot, SHA-256 từng EXE. Thoát mã 1 nếu có FAIL — không chạy tiếp.

## 3. Snapshot (Hyper-V; hypervisor khác dùng chức năng tương đương)
```powershell
Checkpoint-VM -Name <TênVM-QA> -SnapshotName hak-qa-clean-2144     # trước khi chạy
Restore-VMSnapshot -VMSnapshot (Get-VMSnapshot -VMName <TênVM-QA> -Name hak-qa-clean-2144) -Confirm:$false   # khôi phục sau mỗi lượt
```
Khôi phục snapshot sau mỗi lượt để cấu hình Desktop chuyển hướng, thư mục cài và dữ liệu QA trở về trạng thái sạch.

**Hai snapshot:** (1) `hak-qa-clean-2144` — sạch, chưa cài HAK, dùng cho Phần A và preflight 106; (2) `hak-qa-activated-2144` — tạo SAU KHI công ty thử đã kích hoạt giấy phép QA hợp lệ (xem 6.4), dùng cho nhóm C, TC-68 và TC-47/LU-D07. Ghi tên snapshot vào `preflight.json`.

## 4. Phần A — lệnh chạy (đã chạy trên GitHub runner; chạy lại trên VM nếu cần)
Từ thư mục chứa kho mã (nhánh PR #242), PowerShell 7 hoặc Windows PowerShell:
```powershell
cd LuongHAK_Offline\tests\e2e
.\p0-desktop-redirect.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Candidate C:\qa\candidate.exe -Evidence C:\qa\evidence
# khôi phục snapshot, rồi:
.\p0-update-interrupt.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Candidate C:\qa\candidate.exe -Evidence C:\qa\evidence-update
```
Trên GitHub runner, workflow `QA OneDrive acceptance on pinned CI #912 EXE` tải đúng artifact #912 và chạy hai kịch bản này (run 47954387240). Hai kịch bản đặt Desktop chuyển hướng qua junction `%USERPROFILE%\OneDriveFake`, cài vào `%LOCALAPPDATA%\Programs\hak-p0*`, dùng tệp dữ liệu giả lập, và luôn trả Desktop về giá trị ban đầu (khối `finally`).

### 4.1 Standard User (đã chạy trên GitHub runner)
Workflow `QA Standard User on pinned CI #912 EXE` (`qa-912-standard-user.yml`, script `qa-vm/run-standard-user.ps1` + `std-user-inner.ps1`) tạo tài khoản cục bộ tạm `hakstd` (chỉ nhóm Users), đăng ký tác vụ `RunLevel=Limited` và chạy hai kịch bản P0 bằng tài khoản đó; quyền thực tế được ghi vào `rights-outer.json` / `rights-inner.json`. Quyền quản trị chỉ dùng để tạo tài khoản và sao chép tệp. Trên VM, cách tương đương: đăng nhập bằng tài khoản người dùng thường và chạy trực tiếp mục 4.

## 5. Nơi lưu log
- Kết quả: `<Evidence>\p0-results.json`, `<Evidence-update>\update-interrupt-results.json` (PASS/FAIL từng ca kèm chi tiết).
- Log Setup: `<Evidence>\*-setup-transaction-error.txt`, `*-setup-shortcut-log.txt` (helper, UTF-8), `*-setup-shortcut-skip-nsis.txt` (NSIS, UTF-16LE).
- Nguồn gốc trên máy: `%LOCALAPPDATA%\HAK\LuongOffline\` (`setup-transaction-error.txt`, `setup-shortcut-log.txt`, `setup-shortcut-skip-nsis.txt`).
- Chỉ đưa lên GitHub phần kết quả đã lọc (PASS/FAIL, SHA, run/ID). **Không** đưa mã yêu cầu, mã phản hồi, gói HAKSEAL1, `.haksetup`, installId hay dữ liệu lương lên GitHub.

## 6. Phần B — hậu kiểm EXE chính thức 2.1.44 (VM QA cách ly)
Trạng thái từng khâu: xem bảng cuối mục. Nhóm C và PASS production của TC-47/LU-D07/TC-68 **chỉ** tính khi chạy trên đúng EXE công khai 2.1.44 (`46419cd4…8b8d`); EXE QA-key, #912 hay #925 **không** thay thế.

### 6.1 106 kiểm tra production (chuỗi 2.1.38 → 2.1.41 → **2.1.44 công khai**)
Harness: nhánh `claude/lucid-johnson-cbg4sg`, commit `302d78cf00a5351262e8f7b4ec18bbc8b510435b`, `tests/e2e/production-upgrade.cjs`, với EXE công khai 2.1.44 làm `--candidate`. Kênh trao đổi Issue được thay bằng **kênh cục bộ** (`qa-vm/production-upgrade-local-channel.patch`): yêu cầu ghi ra tệp trên VM, phản hồi đọc từ `C:\hak-qa\response.json`; không đăng GitHub.
```powershell
git clone https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE harness; git -C harness checkout 302d78cf00a5351262e8f7b4ec18bbc8b510435b
$env:HAK_QA_ISOLATED_VM='1'
.\run-official-106.ps1 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Stable C:\qa\...-2.1.38.exe -Prev41 C:\qa\...-2.1.41.exe -Harness C:\qa\harness -Out C:\qa\out-preflight          # nhóm A/B, không cần giấy phép
.\run-official-106.ps1 -Full ... -Out C:\qa\out-full                                                                                          # nhóm C, cần hồ sơ đã kích hoạt
```
Nhóm A/B (mục xấp xỉ 1–34) **đã đạt** trên EXE công khai ở GitHub runner (run 47957576898): không cần chạy lại nếu EXE và kịch bản không đổi. Phân loại đầy đủ: `docs/PRODUCTION_106_CLASSIFICATION_2144.md`.

### 6.2 TC-68 qua giao diện app trên EXE công khai
Kịch bản `tests/e2e/tc68-ui.cjs` (Playwright điều khiển EXE đã cài): tạo Full Backup bằng app, rồi với từng ca dừng đúng pha — sau `stage` (journal `STAGED`), sau `commit` tài sản (`ASSETS_DONE`), sau khi app thay dữ liệu sống, sau `postcheck`, và ca không kill — **kill tiến trình app thật**, mở lại app (tự recover), kiểm: dữ liệu về đúng trước/sau khôi phục, chứng từ đủ/không nửa tài sản/không trùng, journal kết thúc hợp lệ, khôi phục lại sau sự cố không nhân đôi, `PRAGMA integrity_check = ok`. Chạy bằng:
```powershell
.\run-official-tc68-tc47.ps1 -Which tc68 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Repo C:\qa\repo -ProfileData C:\hak-qa\profile\data -ProfileLic C:\hak-qa\profile\lic -Password <mật khẩu admin công ty thử> -Out C:\hak-qa\out-tc68
```
Script không cấp phép; cần hồ sơ đã kích hoạt của công ty thử (snapshot `hak-qa-activated-2144`). Ca "gói của công ty khác bị chặn" mức giao diện cần công ty thứ hai: hiện chỉ có bằng chứng mức module (`tc68-full-restore-kill.cjs`, ca `[wrongco]`).

### 6.3 TC-47 / LU-D07 trên EXE công khai
Kịch bản `tests/e2e/tc47-profile.cjs`: dùng hồ sơ đã kích hoạt bằng giấy phép **sống ngắn** (khuyến nghị 20–30 phút; script từ chối chờ quá `TC47_MAX_WAIT_MIN`, mặc định 180). Script đăng nhập, ghi một bản ghi dấu, chờ tới hạn rồi kiểm: màn khôi phục, phiên bị thu hồi, không còn dữ liệu nghiệp vụ trong DOM, quét toàn bộ hàm cầu IPC không lộ dữ liệu/đường dẫn, ghi và đọc (store/chứng từ/kho năm) bị chặn, không xuất tệp; rồi hiện mã yêu cầu đặt lại mật khẩu (ghi cục bộ `reset-request.local.txt`, không in, không đưa lên GitHub). Bước **đặt lại mật khẩu hợp lệ vẫn khóa nghiệp vụ** chỉ chạy khi có phản hồi do chủ sở hữu cấp trong chat (tệp `C:\hak-qa\reset-response.json` dạng `{"response":"HAKA4...","file":"<nội dung .haksetup>"}`); thiếu → ghi `NOT_RUN` (không phải PASS).
```powershell
.\run-official-tc68-tc47.ps1 -Which tc47 -Official C:\qa\TinhLuongHAK-V10.4-Setup-2.1.44.exe -Repo C:\qa\repo -ProfileData ... -ProfileLic ... -Password ... -Out C:\hak-qa\out-tc47
```

### 6.4 Đường chuẩn bị giấy phép QA (không cấp phép tại đây)
1. Trên VM (snapshot sạch): cài EXE công khai 2.1.44, mở app → màn kích hoạt hiện **mã yêu cầu HAK4**; công ty thử là công ty giả lập của QA.
2. Mã yêu cầu **chỉ** được gửi cho chủ sở hữu trong chat riêng khi VM đã sẵn sàng và yêu cầu còn hiệu lực; chủ sở hữu cấp lại phản hồi HAKA4 + `.haksetup`. Không đăng GitHub.
3. Kiểm trước khi dùng (app tự kiểm; ghi vào log đã lọc): Product ID, installId khớp máy, phiên bản, chữ ký người cấp, toàn vẹn phản hồi, ràng buộc máy, hạn dùng, đúng công ty, phản hồi đã dùng không phát lại được.
4. Với TC-47 cần thêm một giấy phép **hết hạn sau ~20–30 phút** (và một phản hồi đặt lại mật khẩu cho LU-D07 sau khi hết hạn): đây là các lần trao đổi duy nhất cần chủ sở hữu.

### 6.5 Thu kết quả và đối chiếu
```powershell
.\collect-results.ps1 -In C:\hak-qa\out-tc68 -Out C:\hak-qa\to-github -Label tc68
```
Giữ chỉ các dòng PASS/FAIL/NOT_RUN, SHA-256 và mã thoát; xóa mẫu `HAK4.`/`HAKA4.`/`HAKSEAL1`, GUID (installId), khóa riêng, đường dẫn người dùng; loại tệp có tên chứa request/response/haksetup/seal/license/installId; thoát mã 3 nếu còn mẫu nhạy cảm; ghi `filtered-manifest.json` (SHA-256 từng tệp). Chỉ nội dung thư mục `filtered` được báo lên GitHub.

## 7. Mẫu Expected / Actual
| ID | Expected | Actual (dán dòng đã lọc) | EXE SHA-256 | Snapshot | Run/Ngày | Kết quả (PASS/FAIL/NOT_RUN/BLOCKED_ENV) | Ghi chú |
|---|---|---|---|---|---|---|---|
| TC-68 / [swap] | Roll-forward: dữ liệu = gói; đủ 2 chứng từ; journal DONE | | | | | | |
| TC-47 | Hết hạn giữa phiên: ghi/đọc bị chặn; không lộ dữ liệu | | | | | | |
| LU-D07 | Đặt lại mật khẩu hợp lệ nhưng nghiệp vụ vẫn khóa | | | | | | |

## 8. Khôi phục môi trường
Sau mỗi lượt: (1) chạy `collect-results.ps1`; (2) sao chép thư mục `to-github` và `preflight.json` ra ngoài VM; (3) `Restore-VMSnapshot` về `hak-qa-clean-2144` hoặc `hak-qa-activated-2144`; (4) xác nhận snapshot đã khôi phục bằng `preflight.ps1` (không còn dữ liệu của lượt trước).

## 9. Xử lý sự cố
| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| `Chỉ chạy trên VM QA cách ly` | thiếu dấu hoặc biến môi trường | tạo `C:\HAK_QA_ISOLATED_VM.marker`, `$env:HAK_QA_ISOLATED_VM='1'` (chỉ trên VM QA) |
| `SHA-256 không khớp` | tải sai/hỏng EXE | tải lại từ Release; không chạy tiếp |
| `Timed out` ở TC-47 | hạn giấy phép dài hơn `TC47_MAX_WAIT_MIN` | xin giấy phép hạn ngắn hơn hoặc tăng biến, không hạ assertion |
| App không mở lại sau kill | khóa tiến trình cũ | `taskkill /IM "Tinh Luong HAK.exe" /T /F`, chạy lại từ snapshot |
| `collect-results` thoát mã 3 | còn mẫu nhạy cảm | không đưa lên GitHub; kiểm tệp nguồn, báo trong chat |
| Defender/UAC chặn Setup | chính sách máy | dùng VM mặc định; không tắt kiểm tra SHA-256 |

## 10. Trạng thái từng khâu của gói
| Khâu | Trạng thái |
|---|---|
| Phần A trên GitHub runner (#912), Standard User | run 47979539172 @22ba798: người dùng `hakstd` (không phải Administrators, Medium integrity, chỉ `SeChangeNotifyPrivilege`), EXE #912 SHA-256 `241f39db…2c81` + 2.1.44 chính thức `46419cd4…8b8d`; 37 PASS / 0 FAIL (cài mới, cập nhật + gián đoạn staging/activating, Repair, gỡ/cài lại, Start Menu, không ghi qua junction, dữ liệu mẫu giữ nguyên) |
| Chuẩn bị gói (preflight, lọc kết quả, từ chối SHA sai) | đã chạy thử bằng dữ liệu giả lập: `qa-package-dryrun.yml`, run 47979965226 @8d041a5 — success |
| `tc68-ui.cjs` / `tc47-profile.cjs` | chạy thử bằng EXE QA-key (không phải EXE công khai) và hồ sơ giả lập, `qa-packaged-tc47.yml` run 47985269543 @998e209 — success (EXE QA-key `dist-qa` SHA-256 `8D3421E3…9982`, asar `331F26E0…`; chỉ dùng thử, không phải EXE công khai): TC68-UI 47/47 PASS (5 ca dừng đúng pha stage/commit/swap/postcheck/none, phục hồi qua app, SQLite integrity ok, chứng từ không trùng); TC47-PROFILE 11/11 PASS (LU-D07 reset bằng phản hồi do issuer thử cấp). Chưa chạy trên EXE công khai |
| Nhóm A/B của 106 kiểm tra (EXE công khai) | PASS preflight, run 47957576898 |
| Nhóm C, PASS production TC-47/LU-D07/TC-68 | **BLOCKED_ENV**: cần VM QA cách ly gắn vào phiên + giấy phép QA do chủ sở hữu cấp |

### Ghi chú KCS độc lập (đối chiếu log thô, ACCEPT WITH NOTES)
- Standard User 37 PASS gồm 2 dòng thông tin (`U-official-asar-info`, `U-official-startmenu-diagnostic`): số kiểm tra thực chất là 35. asar của bản chính thức và #912 giống nhau; phần thay đổi là bộ cài/uninstaller (bản vá NSIS). Lỗi 1117 của bản chính thức được tái hiện ở ca cài mới; ca cập nhật chỉ chạy ứng viên #912. Quyền "không nâng quyền" đo ở token phiên cha (Medium) và bộ cài gọi không `-Verb RunAs`; dữ liệu mẫu là tệp giả lập, không phải SQLite thật.
- Journal `STAGED` còn lại sau khi app bị dừng ở pha stage là hành vi thiết kế (`main/restore.js` `recover()` chỉ hoàn tác khi `COMMITTING`/`ASSETS_DONE`, và dọn thư mục staging mồ côi); `tc68-ui.cjs` kiểm thêm staging rỗng.
- Bước dry-run "từ chối SHA sai" đã được sửa để kiểm đúng nội dung thông báo lỗi (tệp giả có thật + dấu VM cách ly tạm).
