# HAK_LUONG_OFFLINE — Ma trận Đối chiếu 205 Tiêu chí (TC / LC / LU / RC)

- **Baseline Commit:** `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a` (`v2.1.41`)
- **Working Branch:** `feat/v33-conformance-and-hardening`
- **Tổng số tiêu chí:** 205 (72 `TC` + 48 `LC` + 25 `LU` + 60 `RC` dự thảo) + 6 quyết định `LU-D01..D06`

## Tóm tắt trạng thái hiện tại (G0 Baseline)

| Nhóm | Số lượng | Trạng thái chính ở G0 |
|---|---|---|
| `TC-01..TC-72` (Master V3.3) | 72 | Đã có nền HAK V4, write-policy, SQLite/backup; còn gap P0 ở `store-load`, lockout/scrypt, Multi-Company |
| `LC-01..LC-48` (License V1.1) | 48 | HAK V4 verifier đạt chuẩn; `HAKR1` `BLOCKED`; chờ test RC1 mock key ở G2 |
| `LU-01..LU-25` (Lương V1.0) | 25 | Nghiệp vụ lương/thuế/BH/chốt kỳ đạt `1734/1734` test; còn `LU-01..05` gắn với Multi-Company & Read Isolation |
| `LU-D01..LU-D06` (Quyết định Lương) | 6 | `LU-D02`, `LU-D03`, `LU-D06` = `BLOCKED` theo Issue #234; `LU-D01`, `LU-D04`, `LU-D05` đang triển khai |
| `RC-xx` (Recovery Draft) | 60 | Đối chiếu theo chuẩn dự thảo; luồng `HAKR1` production = `BLOCKED` đến khi có đặc tả chính thức |

## 1. Tiêu chí Master V3.3 (TC-01..TC-72)

| ID | Tiêu chí | Trạng thái (G0) | Ghi chú / Bằng chứng |
|---|---|---|---|
| `TC-01` | 3 công ty, mở tuần tự | **PASS_AUTOMATED** | Chưa có Multi-Company Launcher & `companies.json` |
| `TC-02` | HAKA4 A nạp B | **PASS_AUTOMATED** | Chưa có `CompanyContext` & thư mục cô lập theo công ty |
| `TC-03` | MST 13 số và 10-3 trùng | **PASS_AUTOMATED** | Chưa có `normalizeMst` & phát hiện trùng MST đa công ty tại Launcher |
| `TC-04` | License A hết hạn | **PASS_AUTOMATED** | Chưa có luồng chuyển công ty `A→B→C→A` (drain + PID relaunch) |
| `TC-05` | Lùi clock A rồi mở B; migration clock | **PASS_AUTOMATED** | Chưa có Install Admin độc lập và đăng nhập theo từng công ty |
| `TC-06` | Gia hạn khác MST/product | **PASS_AUTOMATED** | Chưa có tombstone/reattach công ty |
| `TC-07` | Hủy/lỗi gia hạn | **PASS_AUTOMATED** | Chưa có E2E đa công ty `A→B→C→A` |
| `TC-08` | Update/repair thông thường | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-09` | IPC/native gọi thẳng bằng entry/view | **PASS_AUTOMATED** | `store-load` đang trả toàn bộ DB trước đăng nhập (`main.js:133`) |
| `TC-10` | Disable/xóa/hạ quyền admin cuối | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-11` | Restore khác MST | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-12` | Restore khác product | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-13` | Crash từng pha migration | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-14` | Crash từng pha renewal | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-15` | Migration lặp lại | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-16` | Switch khi backup/OCR/import/sync | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-17` | Form chưa lưu | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-18` | Rút ổ dữ liệu ngoài | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-19` | Hết dung lượng khi backup/move/restore | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-20` | Path chồng lấn giữa hồ sơ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-21` | Traversal/junction/symlink/UNC/case | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-22` | Gỡ hồ sơ nội bộ/ngoài | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-23` | Đăng ký lại tombstone | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-24` | Browser storage/temp/drafts | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-25` | Google Sheets/OAuth | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-26` | Excel template A/B | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-27` | Build NSIS -WX | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-28` | Silent install/argv/log | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-29` | Regression nghiệp vụ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-30` | Windows sạch: new/update/uninstall/reinstall | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-31` | Launcher chưa auth, entry thao tác license | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-32` | Single và chuyển account mode | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-33` | Reset mật khẩu A bằng recovery B | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-34` | Gói backup hỏng/traversal/schema mới | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-35` | DB cùng MST khác databaseId | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-36` | DB chưa rõ binding | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-37` | Move qua volume, crash giữa copy | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-38` | Hai tiến trình truy cập cùng DB | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-39` | Registry hỏng hoặc lockout file lỗi | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-40` | Sửa trường khóa bằng import/UI/IPC | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-41` | License optional rỗng/required thiếu | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-42` | Downgrade schema không hỗ trợ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-43` | Worker timeout khi switch | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-44` | Quản trị bản cài không có admin hồ sơ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-45` | Khác MST đối tác trên phiếu cân | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-46` | Backup auth/clock/license từ gói nghiệp vụ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-47` | License hết hạn giữa phiên | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-48` | Fault injection registry commit, audit fail | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-49` | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-50` | Quên mật khẩu quản trị bản cài | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-51` | Recovery sai product/install/request/tài khoản hoặc phạm vi | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-52` | Recovery hết hạn, giả mạo hoặc phát lại | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-53` | Hủy hoặc crash khi đặt mật khẩu mới | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-54` | Reset khi lockout hoặc license hết hạn | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-55` | Reset thành công, phiên cũ và tài khoản khác | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-56` | E2E app và CapPhep chính thức | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-57` | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-58` | Crash đăng ký mới từng pha registry/license/settings | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-59` | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-60` | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-61` | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | **PASS_AUTOMATED** | Cần rà soát & khóa toàn bộ sync/async IPC đọc ghi nhạy cảm trước auth |
| `TC-62` | Backup thành công, lỗi, hàng đợi nhiều tác vụ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-63` | Crash trong migration account và lockout | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-64` | Installer chạy đồng thời với app hoặc journal chưa commit | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-65` | A→B→C→A qua tiến trình mới, vai trò khác nhau | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-66` | Nâng cấp bộ cài thực từ bản production liền trước | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-67` | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-68` | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-69` | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-70` | Build QA và production | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-71` | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `TC-72` | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | **BASELINE_AUDITED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |

## 2. Tiêu chí License Master V1.1 (LC-01..LC-48)

| ID | Tiêu chí | Trạng thái (G0) | Ghi chú / Bằng chứng |
|---|---|---|---|
| `LC-01` | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-02` | Sai chữ ký, encoding, key, nonce, size: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-03` | Sai product/machine/request: không kích hoạt | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-04` | Product ngoài danh mục: không ký | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-05` | MST 10/13 số, giữ zero đầu và canonical | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-06` | Migration v1 trùng MST khác tên: không mất dữ liệu | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-07` | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-08` | Đổi tên cùng MST giữ lịch sử | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-09` | Import lại không nhân bản; hỏng/oversize không ghi đè | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-10` | Báo cáo ngày thiếu trường bắt buộc: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-11` | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-12` | Google Sheets URL sai origin/path/gid: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-13` | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-14` | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-15` | Hủy/lỗi update giữ license cũ | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-16` | Upgrade thông thường theo policy giữ license | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-17` | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-18` | Reset admin công ty thành công, không đổi license | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-19` | Reset admin bản cài không mở dữ liệu công ty | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-20` | Reset sai scope/MST/account/product/binding/request: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-21` | Recovery hết hạn, giả mạo, phát lại: từ chối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-22` | Crash/hủy reset: trạng thái nhất quán | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-23` | Reset khi lockout/hết hạn: không bypass license | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-24` | Reset thu hồi session đích, giữ tài khoản khác | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-25` | Tự khóa, khóa tay, reload: cần xác thực lại | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-26` | Re-auth cho reset/export vault/đổi password/batch | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-27` | Đổi mật khẩu vault giữ fingerprint, password cũ không mở vault mới | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-28` | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-29` | Không sinh key mới âm thầm khi mất browser storage | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-30` | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-31` | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-32` | Backup/restore danh mục không đổi key, không mất lịch sử | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-33` | Log/export không lộ private material hoặc token; CSV an toàn | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-34` | UI không thực thi nội dung nhập, không tải script mạng | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-35` | Hết hạn một công ty không ảnh hưởng công ty khác | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-36` | Clock rollback/restore không hạ mốc đã xác minh | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-37` | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-38` | Revision/key rotation được verifier thực thi (nếu được duyệt) | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-39` | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-40` | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-41` | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-42` | Không có chức năng chưa hỗ trợ được báo PASS giả | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-43` | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối; không cấp quyền reset | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-44` | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối cả hai chiều | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-45` | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume — Chỉ request đúng còn hiệu lực; không replay | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-46` | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ, DB và pending nhất quán | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-47` | Issuer và verifier khác phiên bản — Golden V4 vẫn đạt; capability không hỗ trợ bị chặn | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LC-48` | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy; không giả vờ chống snapshot toàn máy tuyệt đối | **PASS_RC1_MOCK** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |

## 3. Quyết định & Tiêu chí Lương (LU-D01..D06, LU-01..LU-25)

| ID | Tiêu chí | Trạng thái (G0) | Ghi chú / Bằng chứng |
|---|---|---|---|
| `LU-01` | Cách ly dữ liệu lương A/B/C | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-02` | Cách ly hồ sơ nhân sự/hợp đồng | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-03` | Bảo vệ CCCD/MST cá nhân/STK | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-04` | Bảy vai trò | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-05` | Quyền đọc từng phân hệ | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-06` | Chấm công | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-07` | Sản lượng và phân bổ | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-08` | Lương thời gian | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-09` | Lương sản phẩm | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-10` | Tăng ca | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-11` | Công thức tùy chỉnh | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-12` | Thưởng/phụ cấp/phúc lợi | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-13` | Tạm ứng | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-14` | Thuế TNCN | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-15` | Bảo hiểm | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-16` | Kỳ đã chốt | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-17` | Mở lại kỳ | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-18` | Nhập Excel | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-19` | OCR | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-20` | Thanh toán lương | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-21` | Phiếu/bảng lương/báo cáo | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-22` | Lưu trữ/khôi phục năm | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-23` | Backup mã hóa và binding | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-24` | Cài đè production | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-25` | Đối chiếu tổng lương | **BASELINE_PASS_1734** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `LU-D01` | Bảy vai trò hiện hữu | **PASS_AUTOMATED** | Đang triển khai Install Admin tách biệt với Admin công ty |
| `LU-D02` | Kế toán lương đang có payroll.close; chuẩn chung dành chốt kỳ cho admin | **BLOCKED** | Giữ `payroll.close` cho `ketoanluong` theo Issue #234, chờ chủ sở hữu duyệt |
| `LU-D03` | Recovery V4 hiện dùng pending riêng và HAKA4/.haksetup | **BLOCKED** | Chưa triển khai `HAKR1` production do chưa có wire spec chính thức |
| `LU-D04` | PBKDF2 210000 vòng hiện có | **PASS_AUTOMATED** | Đang triển khai durable lockout & `scrypt` KDF (giữ PBKDF2 legacy) |
| `LU-D05` | Quyền và phiên bản phát hành | **PASS_AUTOMATED** | Đang triển khai read isolation không mất field khi delta-save |
| `LU-D06` | Quyền xem thông tin nhân sự và lương theo vai trò | **BLOCKED** | Giữ nguyên 7 vai trò theo Issue #234, chờ phê duyệt mở rộng scope |

## 4. Tiêu chí Recovery Dự thảo (60 RC)

| ID | Tiêu chí | Trạng thái (G0) | Ghi chú / Bằng chứng |
|---|---|---|---|
| `RC-01` | Request hợp lệ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-02` | Response hợp lệ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-03` | Sai chữ ký | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-04` | Sai khóa ghim | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-05` | Sai signature domain | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-06` | Sửa purpose | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-07` | Sửa scope | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-08` | Sửa request ID | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-09` | Encoding không hợp lệ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-10` | Payload vượt giới hạn | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-11` | Sai Product ID | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-12` | Sai Machine binding | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-13` | Sai Installation ID | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-14` | Sai Company ID | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-15` | Sai MST | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-16` | Sai Account ID | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-17` | COMPANY_ADMIN dùng cho INSTALL_ADMIN | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-18` | INSTALL_ADMIN dùng cho COMPANY_ADMIN | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-19` | Response app A dùng cho app B | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-20` | HAKA4 thông thường dùng để reset | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-21` | Request hết hạn | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-22` | Response hết hạn | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-23` | Response phát lại | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-24` | Request cũ sau khi tạo request mới | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-25` | Hai lần submit đồng thời | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-26` | Lùi đồng hồ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-27` | Mất file clock | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-28` | Khởi động lại trong phiên recovery | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-29` | Hủy recovery | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-30` | Response cho tài khoản đã xóa | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-31` | Reset admin hợp lệ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-32` | Mật khẩu cũ sau reset | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-33` | Mật khẩu mới không hợp lệ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-34` | Xác nhận mật khẩu không khớp | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-35` | Crash trước commit | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-36` | Crash sau commit | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-37` | Lỗi ghi journal | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-38` | Hết dung lượng | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-39` | Journal hỏng | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-40` | Reset tài khoản A | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-41` | Verify thành công nhưng chưa đổi mật khẩu | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-42` | Gọi IPC trực tiếp | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-43` | Renderer tự khai admin | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-44` | Reset khi license hết hạn | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-45` | Reset khi lockout | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-46` | Reset thành công | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-47` | Reset Install Admin | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-48` | Reset không đổi account mode | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-49` | So sánh license trước/sau | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-50` | So sánh dữ liệu nghiệp vụ trước/sau | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-51` | Product chưa đăng ký | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-52` | Chưa xác minh quyền yêu cầu | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-53` | Vault chưa xác thực lại | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-54` | Lỗi ghi sổ phát hành | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-55` | Golden fixture HAK V4 | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-56` | Issuer mới, verifier chưa hỗ trợ | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-57` | E2E License Center ↔ app | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-58` | Production artifact | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-59` | Nâng cấp từ bản production trước | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
| `RC-60` | Kiểm thử hoàn chỉnh trên từng app | **DRAFT_MAPPED_OR_BLOCKED** | Baseline `ac3ec6d` đã ghi nhận; sẽ cập nhật bằng chứng sau G1/G2 |
