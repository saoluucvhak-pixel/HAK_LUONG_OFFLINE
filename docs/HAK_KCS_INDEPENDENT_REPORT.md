# HAK_LUONG_OFFLINE — Báo cáo Kiểm định KCS & Bàn giao Nghiệm thu V3.3

> **Hồ sơ KCS hiện hành:** xem mục “Tiếp nhận bằng chứng ứng viên ea2e0e8” cuối tệp. Đây là bản tổng hợp chứng cứ để KCS độc lập xác nhận. Các mục đầu tệp là lịch sử kiểm định.

- **Repository:** `saoluucvhak-pixel/HAK_LUONG_OFFLINE`
- **Main Baseline (#802):** `29060291e69b8fbaff17f9cab37792046876e1d6` (CI Run `46830143036`, `publish-release` `skipped`)
- **Candidate Branch:** `feat/ux01-v33-acceptance` (không ghi đè PR #233 `0e8d3e6cf62abcd67d89841665445db1440ca2b7`)
- **Candidate Code Commit:** `2a891abc5e1edeea70a5e466ec45a47059427df5` (kế thừa `cb9f84b` + gia cố KCS B.3–B.9)
- **CI Run Candidate (#813):** [`46924684511`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511) — **7/7 jobs `success`**, `publish-release` `skipped`
- **Setup GUI Probe (#12):** [`46924686426`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924686426) — **success**

---

## 1. Xác minh Artifact & Checksum (`Build #813`)

| Thành phần | Giá trị xác minh trực tiếp từ Artifact `15632007368` |
|---|---|
| **Artifact Name** | `HAK-LUONG-V10.4-Windows-Setup-813` |
| **File ZIP tải từ Actions** | `142,387,798` bytes · SHA-256: `568ff3fba931b78ffa3fb019f99f1037512c2c5f063bb1e5c40320b7b13be6e5` |
| **File EXE bên trong ZIP** | `TinhLuongHAK-V10.4-Setup-2.1.41.exe` (`142,387,749` bytes) |
| **SHA-256 EXE** | `ce8a90546af077c68e65c4ae4b2e9b241f69633fc8d9e2528ab5b88412e07461` (khớp `Tested installer SHA-256` trong log `Build bộ cài Windows`, `BUILD_INFO.json` & `SHA256SUMS.txt`) |
| **Policy phát hành** | `policy.json` `qa=false`, `OFFICIAL_X`, `productId = com.hakgroup.luongoffline`, `appId = vn.hak.luong` |

*(Lưu ý: `BUILD_INFO.json`, `SHA256SUMS.txt` và báo cáo này cập nhật thông tin provenance cho build `#813` trên `2a891ab`, không làm thay đổi mã nguồn thực thi bên trong bộ cài `#813`.)*

---

## 2. Gia cố KCS Bổ sung (Mục B.3–B.9 trên `2a891ab`)

1. **Khóa Setup ↔ APP theo nguyên tắc fail-closed (`main.js`, `build/installer.nsh`):**
   - `licenseWriteBlocked()` trong `main.js` trả lỗi chặn ghi fail-closed nếu kiểm tra `setup-running.lock` ném ngoại lệ (`"Không kiểm tra được khóa cài đặt (fail-closed) — tạm dừng thao tác ghi dữ liệu."`).
   - `build/installer.nsh` dùng mutex `Global\HAK_LuongOffline_Setup_Mutex` trong `customInit` để chặn hai tiến trình Setup chạy đồng thời (exit `32` ở Silent, `MessageBox` ở GUI), kết hợp kiểm tra app đang chạy (không force-kill) và hàng rào `setup-running.lock`.
2. **Tranh chấp khóa Recovery `o04.lock` bảo vệ PID còn sống (`main/license/recovery-o04.js`):**
   - `isPidAlive(pid)` kiểm tra PID đang giữ `o04.lock`: không thu hồi khóa nếu tiến trình sở hữu vẫn sống, kể cả khi quá `30` giây (`LOCK_STALE_MS`); chỉ thu hồi khi PID đã chết hoặc PID không hợp lệ quá `30` giây.
3. **`installationId` nguyên tử & fail-closed khi hỏng (`main/license/recovery-o04.js`):**
   - `getInstallationId()` dùng cờ `wx` (exclusive create) chống race condition khi hai tiến trình cùng khởi tạo và từ chối fail-closed nếu file `installation-id` hiện có bị hỏng (`!/^[A-Za-z0-9_-]{16,64}$/`).
4. **Recovery Journal, Clock Monotonic & Replay (`tests/unit/recovery-o04.test.js`):**
   - Bổ sung kiểm thử fault injection & tranh chấp khóa (`3/3 PASS` trong `recovery-o04.test.js`), xác nhận không mất dữ liệu, không phát lại phản hồi, không đổi mật khẩu sai phạm vi.

---

## 3. Kết quả Kiểm định Ma trận 205 Tiêu chí & 6 Quyết định (`HAK_ACCEPTANCE_MATRIX.md`)

- **Tổng số dòng đối chiếu:** `205` (`72 TC` + `48 LC` + `25 LU` + `60 RC`) + `6` dòng `LU-D01..D06` (`0` nhãn cũ `PASS_AUTOMATED`/`BASELINE_AUDITED`/`PASS_RC1_MOCK`/`BASELINE_PASS_1734`).
- **Thống kê 205 tiêu chí:** `173 PASS` · `22 PARTIAL` · `7 N/A` · `3 NOT_RUN` · `0 FAIL`.
- **Thống kê 6 quyết định Lương tại mốc #813:** `3 PASS` (`LU-D01`, `LU-D04`, `LU-D05`) · `3 BLOCKED` (`LU-D02`, `LU-D03`, `LU-D06` theo Issue #234).

---

## 4. Kiểm tra Bảo mật, Cách ly Dữ liệu, Lương, RC2 & Wire `TC-56`

- **Kiểm thử tự động trên `2a891ab`:** `eslint . --max-warnings 0` đạt **0 lỗi / 0 cảnh báo**; toàn bộ `node --test tests/unit/*.test.js tests/regression/*.test.js` đạt **1724/1724 PASS** (`0` fail, `0` skipped).
- **Liên thông License Center RC2 (`HAK_APP_FSC` @ `42a17a46`):** Đã xác minh tương thích golden vectors & negative cases qua `rc2-recovery-compat.test.js` và lập patch sẵn sàng áp dụng tại [HAK_RC2_LUONG_ADAPTER_PATCH.md](./HAK_RC2_LUONG_ADAPTER_PATCH.md); **chưa sửa trực tiếp repo `HAK_APP_FSC`**.
- **TC-56 tại mốc #813:** Hồ sơ ghi nhận yêu cầu mẫu Windows. Kết quả kích hoạt hoặc đặt lại bằng phản hồi production cho phiên hiện hành nằm ở phần kiểm thử mới.

---

## 5. Phạm vi Đã Kiểm trên CI / Windows Runner vs Hạng mục Bắt buộc Chủ sở hữu / KCS Độc lập

- **Đã kiểm chứng trên Windows Runner (`#46924684511` & `#46924686426`):**
  - `installed-setup.cjs`: cài bản phát hành trước từ GitHub Releases, nâng cấp đè im lặng cùng thư mục, giữ nguyên dữ liệu nhân sự/nhật ký/SQLite schema v2, gỡ cài không xóa dữ liệu người dùng.
  - `setup-gui.ps1`: kiểm tra luồng wizard Setup có giao diện NSIS trên Windows Runner (`success`).
  - `build/installer.nsh` + `main.js`: kiểm tra mutex `Global\HAK_LuongOffline_Setup_Mutex` và hàng rào `setup-running.lock` fail-closed không force-kill app đang chạy.
- **Các kịch bản cần KCS độc lập / chủ sở hữu xác nhận thêm trước khi phát hành chính thức:**
  1. **Ký KCS độc lập bởi nhân sự/agent tách biệt hoàn toàn với tác giả lập trình** (theo nguyên tắc không tự ký `ĐẠT` cho mã nguồn do mình chỉnh sửa).
  2. **Thử nghiệm thủ công trên máy Windows vật lý sạch:** cài đè tương tác từ `2.1.41` lên `#813` khi APP đang mở ghi SQLite còn WAL chưa checkpoint, rút nguồn/hủy cài giữa chừng, ổ đĩa đầy vật lý (`TC-30`, `TC-64`, `TC-66`, `LU-24`).
  3. **Tích hợp & chạy E2E trực tiếp với HTML RC2 trên repo `HAK_APP_FSC`** (`RC-51`, `RC-57`).
  4. **Ký phản hồi `HAKA4.` / `.haksetup` bằng khóa bí mật production thật của HAK** (`TC-56`, ngoài phạm vi khóa thử QA) và phê duyệt merge/tag/publish lên `main`.

---

## 6. Kết luận Bàn giao

- **Trạng thái kỹ thuật nhánh `feat/ux01-v33-acceptance` (`2a891ab` / Build `#813`):** **SẴN SÀNG BÀN GIAO KCS ĐỘC LẬP** (không tự đánh dấu `ĐẠT` phát hành cuối cùng khi 4 mục kiểm định độc lập/ngoài repo ở Mục 5 chưa hoàn tất).

## Bổ sung hồ sơ bàn giao cho candidate 2.1.43

Hồ sơ này ghi bằng chứng để KCS và chủ sở hữu tiếp tục kiểm. Chưa có quyết định ĐẠT độc lập để ban hành.

- **Candidate** `35147ddd8879f78fba38522118aef426f08a8b9c` trong PR nháp #237. Full CI #822 đạt 7/7 job và cổng phiên bản. Job ban hành bỏ qua. Setup GUI #16 đạt với bản dựng QA trên cùng SHA. [PR #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237) · [CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964) · [Setup GUI #16](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037509038)
- **Bộ cài QA** Tải artifact 15688300673 và tính lại SHA-256 từ tệp. ZIP khớp `a3fe53e2420d8dc06f269e04d48702ab4546f7a2c7dcba7acddf200263d06891`. EXE khớp `30e2819b01c500aff9fe233986e783626bfcc52e38203a256077deb26e2b5930`. Windows Runner kiểm thử đúng EXE này. Chặn ổ đầy và nhả khóa khi dừng trước chép đạt. Dừng giữa chép tệp vẫn làm mất `app.asar` của bản cũ dù SQLite giữ nguyên. Hai ca chạy đồng thời cần tiếp tục xác minh. [Artifact #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964/artifacts/15688300673) · [Windows QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47075865468)
- **Đối chiếu độc lập đã chạy** KCS lặp E2E Electron và Chromium với Lương `35147ddd`, FSC `a241011` và khóa QA. RC-51–54, RC-57 Install Admin, hai bước journal ENOSPC và cổng tắt O04 mặc định đạt. Company Admin đi được đến verifier. Tính nguyên tử khi dừng giữa ghi grant và đổi mật khẩu còn mở. [Hồ sơ QA FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md)
- **Điều kiện còn mở** TC-56 cần phản hồi thật liên kết với phiên đang chờ trên máy Windows thử. KCS giữ mở các ca Windows về mất điện, rollback và tính toàn vẹn sau kích hoạt. Chủ sở hữu đã duyệt LU-D02 và LU-D06 giữ nguyên quyền, cùng chính sách LU-D03 chỉ chạy Recovery mới trong QA. Còn cần đối chiếu các kết quả kỹ thuật theo SHA cuối. [Ma trận 205 tiêu chí](./HAK_ACCEPTANCE_MATRIX.md) · [Bảng quyết định](./CAU_HOI_CHO_CHU_SO_HUU.md#e-sổ-quyết-định-chủ-sở-hữu--setup-2143)

## Quyết định chủ sở hữu ngày 03/12/2026

- `LU-D02` và `LU-D06` đã được duyệt giữ nguyên. `LU-D03` được duyệt tiếp tục RC2 trong QA, giữ luồng Production HAK V4 và chưa bật HAKR1/HAKRA1 production. KCS kiểm theo các quyết định trên khi đối chiếu ma trận và E2E cuối. [Issue #234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432)

## Đối chiếu KCS sau khi tích hợp Company Admin và TC-18

- Checkpoint `b79273da27965876a57a4d9573f5bb7d37e8effc` đưa Company Admin RC2 QA và binding thư mục SQLite vào cùng ứng viên 2.1.43. Windows Runner chạy app nguồn đã đạt tháo và gắn lại VHD. Company Admin đạt bằng HTML FSC thật với khóa QA ở checkpoint tích hợp. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128689894/job/144332081269) · [CI tích hợp](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47232633003)
- Lượt chẩn đoán EXE #822 làm rõ ca APP mở trước Setup là lỗi thật, với 23 lần ghi SQLite trùng thời gian Setup chạy và tiến trình app bị dừng. Ca Setup mở trước đã xác minh app nhận mã thoát 32 sau khi sửa cách quan sát hộp thoại. Bản giao dịch `4f3a6fe` đã dựng được EXE. Lượt GUI của SHA này dừng trước trang chọn Cài mới hoặc Cập nhật, nên rollback mới chưa có xác nhận. [APP mở trước Setup](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47127099835) · [Setup mở trước APP](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128348125) · [GUI giao dịch](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128857631)

## Kết quả rà soát độc lập trên checkpoint 0ed19978

- CI cùng mã nguồn đạt cổng phiên bản và 6 job, lỗi cài im lặng Windows với mã 1117. Setup GUI đạt trên bản dựng QA. Hai bộ cài thuộc các job riêng. [CI kiểm định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234204072) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234208746)
- TC-50 yêu cầu khôi phục Install Admin trên production. Luồng HAK V4 đặt lại Company Admin thuộc TC-49. RC2 Install Admin đã chạy trong QA và production vẫn tắt theo LU-D03. Cần đối chiếu quy trình khôi phục Install Admin production hợp lệ trước khi đóng TC-50.
- KCS cần đối chiếu lại SHA và EXE chính thức sau khi cổng CI đạt. Windows Stress trước đó dùng một EXE dựng riêng. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234300009)
- Windows Stress đạt 16/16 trên EXE dựng từ `1b6a623`, bao gồm ca mở APP lần hai. Đã quan sát 24 lần ghi SQLite thành công, 9 lần trùng lúc Setup chạy và bị từ chối mã 32. Kết quả cần lặp trên đúng EXE cuối. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47270941199/job/144833099500)
- LC-33 đạt trong phạm vi FSC RC2 QA sau kiểm độc lập hai job Windows trên `3bd30d5`. Ma trận hiện có 188 PASS, 10 PARTIAL và 7 N/A. LC-26 giữ PARTIAL vì nhánh batch P2 chưa duyệt và chưa có quyết định loại nhánh này khỏi phạm vi nghiệm thu. [FSC Windows Chrome và Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47271331261)

## Rà soát ma trận kỹ thuật trên ứng viên 0ab1631

- Kiểm đếm độc lập đủ 205 tiêu chí và 6 quyết định riêng. Mở lại TC-08, TC-54, TC-69, LC-23, RC-34 và RC-44 để gắn bằng chứng đúng kỳ vọng. Card Install Admin RC2 QA thiếu xác nhận lại mật khẩu. Luồng Company Admin đi qua cổng giấy phép trước khi đến Recovery khi mở lại. Windows update và Repair còn cần kiểm ID và license hồ sơ đã kích hoạt.
- Electron chạy 300/300 trên ứng viên, gồm LU-D02 và LU-D06. RC2 QA hai phạm vi đã chạy trực tiếp với FSC `52c713c`. Ma trận hiện có 182 PASS, 16 PARTIAL và 7 N/A trong lúc kiểm tra bổ sung. [Ma trận](./HAK_ACCEPTANCE_MATRIX.md)

## Đối chiếu RC-34 và TC-69 trên 9292578

- KCS lặp Electron trên đúng `9292578bd6c4c7500cf7593aea770652f7199255`. Xác nhận sai ở giao diện, sai hoặc thiếu khi gọi IPC đều bị từ chối trước khi ghi. Sau đó cùng phản hồi hợp lệ vẫn đổi được mật khẩu. Hai ca ghi lỗi RC-38 vẫn đạt. [Mã và ca kiểm thử](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/9292578bd6c4c7500cf7593aea770652f7199255)
- Workflow cổng ban hành giống hệt SHA `0ab1631`. KCS đối chiếu lượt Windows chạy đúng hai script PowerShell và đạt 21/21 ca với API giả lập. Ma trận cập nhật 184 PASS, 14 PARTIAL và 7 N/A. [Windows QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47273995422/job/144843189638) · [Ma trận](./HAK_ACCEPTANCE_MATRIX.md)
- KCS tái hiện TC-54 bằng Electron và giấy phép thử đã hết hạn. Company Admin chỉ thấy kích hoạt khi mở lại, dữ liệu credential giữ nguyên. TC-54 còn mở phần cho phép đặt lại hợp lệ mà vẫn chặn nghiệp vụ. Cần bằng chứng production TC-50/56 và nâng cấp sau kích hoạt trước khi chốt.

## Bổ sung 04/12/2026 — chờ KCS xác nhận độc lập

Bằng chứng mới gồm: sửa LU-D07 trên `9268504`, EXE #844, ma trận 189/9/7. Đề nghị KCS kiểm lại TC-30, TC-64, TC-54, LC-23, RC-44 trên đúng EXE `6e4308e4062c9924e05001e17d553f5f615ab14469c63d49baef170bc7e4289f` và xem xét đề nghị DEFERRED cho TC-50 và batch của LC-26. Hồi quy cần chú ý: đường đăng nhập và `auth-recover` khi giấy phép hết hạn, kênh `hak-reset` và `o04-company` không còn bị chặn bởi giấy phép hết hạn (chỉ bởi Setup, thư mục dữ liệu và tác vụ nền). KCS độc lập chưa xác nhận trong phiên này.

## Tiếp nhận bằng chứng ứng viên ea2e0e8

- Checkpoint kiểm định `ea2e0e8252ab704acb4a7e0de444e5a8fe7bddb2`, Setup 2.1.43. [CI #850](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529) và [CI #851](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313529767) đạt 7/7, cổng phiên bản đạt ở #850. [Setup GUI #39](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313529865) đạt. Artifact #850 `15831447998`, EXE SHA-256 `5616bd754635594c7aa21e0bbb0700e30803f193357bb5d631eebead99d4c80e`.
- Electron E2E đạt 300/300 và quét 138 cầu IPC trên từng hồ sơ thử có tài khoản và có kho hỏng. Cổng Main giới hạn IPC cho đặt lại mật khẩu, không trả dữ liệu hoặc metadata sao lưu, không tạo bản sao lưu, không cấp phiên nghiệp vụ khi hết hạn. Unit/integration/regression Windows đạt 1.778/1.778. [Electron E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144975266206) · [Windows CI, 1.778 ca](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149)
- Windows kiểm đúng EXE #850, gồm Setup–APP fence, WAL chưa checkpoint và phục hồi khi dừng giữa cắt chuyển. CI #850 kiểm ba điểm ngắt SQLite giữa giao dịch, ngay trước và ngay sau COMMIT. Các ca xác minh `integrity_check`, tính nguyên tử, kỳ lương đã chốt và nhật ký, cùng khả năng ghi sau khi phục hồi. Lượt mở trùng bản stable lịch sử vẫn có `data_version unchanged=False`, hàng SQLite không đổi. [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069) · [Windows CI, 1.778 ca](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144982671149)
- Đạt trên ứng viên theo phạm vi từng lượt: [TC-08 Repair QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724051), [RC2 QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724012), [LC-40 Windows Chrome và Edge](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313587755) và [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069). TC-08 và Recovery RC2 dùng khóa thử. LC-40 dùng issuer QA trên Chrome/Edge thật. Windows Upgrade Gates kiểm EXE #850 với dữ liệu giả lập, trước khi kích hoạt production.
- Lượt production trên EXE #850 đạt 40 phép kiểm. Phản hồi niêm phong dùng một lần trên máy tạo yêu cầu đã kích hoạt 2.1.41. Nâng cấp lên 2.1.43 giữ giấy phép, đồng hồ, mã cài đặt, quyền và dữ liệu fixture. SQLite integrity_check đạt; sao lưu đọc được; Repair, cài lại 2.1.41 và cài lại 2.1.43 giữ quyền mở ứng dụng. Trước và sau nâng cấp, Recovery tạo được yêu cầu, từ chối phản hồi sai và giữ credential. Còn thiếu phép đặt lại bằng phản hồi chính thức cùng hồ sơ có kỳ lương đã chốt và chứng từ được nạp sẵn. [Windows production](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/job/144988929564) · [Báo cáo kiểm thử](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/artifacts/15833947556)
- Giữ hai ngoại lệ TC-50 và LC-26 theo quyết định chủ sở hữu. Ma trận 205 dòng nằm tại [HAK_ACCEPTANCE_MATRIX.md](./HAK_ACCEPTANCE_MATRIX.md). G5 chờ kết luận KCS và nghiệm thu của chủ sở hữu.
- KCS đã đối chiếu TC-64 trên EXE ghim và ba điểm ngắt SQLite. TC-56 còn mở bước đặt lại mật khẩu bằng phản hồi production chính thức; ca kích hoạt và ca tạo yêu cầu/nhập phản hồi sai không thay cho bước đặt lại thành công. RC-59 còn chờ bằng chứng đặt lại bằng phản hồi production chính thức.
- Rà soát KCS phát hiện bootstrap khi hết hạn vẫn có thể đưa một phần siêu dữ liệu nghiệp vụ vào `_inputReviews`. Bản sửa hẹp đang được kiểm. Bằng chứng của checkpoint `ea2e0e8` được giữ theo phạm vi đã chạy. Cần ghim ứng viên, CI và checksum mới sau khi sửa.
- LU-D07 cho phép khôi phục mật khẩu Company Admin khi giấy phép hết hạn, với nghiệp vụ vẫn khóa. LU-D08 hoãn cấp phép hàng loạt trong 2.1.43. Hai quyết định theo [sổ chủ sở hữu](./CAU_HOI_CHO_CHU_SO_HUU.md).
