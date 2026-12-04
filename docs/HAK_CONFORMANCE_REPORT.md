# HAK_LUONG_OFFLINE — Báo cáo Tuân thủ Chuẩn V3.3 (G0–G5)

> **Hiện hành** Main `30d0e8f`, CI #860 và hồ sơ Pha 3–5 ở cuối tệp. Các mốc trước áp dụng theo SHA và artifact ghi trong từng phần.

- **Baseline trên `main`** — `29060291e69b8fbaff17f9cab37792046876e1d6`. [CI #802](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46830143036)
- **Nhánh nghiệm thu** — `feat/ux01-v33-acceptance`. Candidate chỉ định là `2a891abc5e1edeea70a5e466ec45a47059427df5` và bản cài `2.1.41`. [CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511)
- **PR #233** — head `0e8d3e6cf62abcd67d89841665445db1440ca2b7`, dự kiến dùng `2.1.42`. [PR #233](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/233)

## 1. Build và bằng chứng đã đối chiếu

| Bằng chứng | SHA | Kết quả và phạm vi |
|---|---|---|
| [CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511) | `2a891abc5e1edeea70a5e466ec45a47059427df5` | 7/7 job đạt. Gate phiên bản và job `publish-release` đều bị bỏ qua. |
| [Artifact #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/artifacts/15632007368) | `2a891ab` | ZIP `15632007368`, 142.387.798 byte, SHA-256 ZIP `568ff3fba931b78ffa3fb019f99f1037512c2c5f063bb1e5c40320b7b13be6e5`. SHA-256 EXE theo nhật ký job Windows là `ce8a90546af077c68e65c4ae4b2e9b241f69633fc8d9e2528ab5b88412e07461`. |
| [Setup GUI #12](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924686426) | `2a891ab` | Thành công. Artifact ảnh và nhật ký `15628923973`. Ba luồng wizard chạy trên bộ cài QA, với thao tác hủy ở màn hình kích hoạt. |
| [CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650) | `82b0ea7fcd7c36fd8c1c038ef29b048454b93efd` | 7/7 job đạt sau ba commit sửa Launcher, giấy phép và cách ly dữ liệu công ty. Gate phiên bản và job `publish-release` đều bị bỏ qua. |
| [Artifact #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650/artifacts/15638773178) | `82b0ea7` | ZIP `15638773178`, 142.388.466 byte, SHA-256 ZIP `21e5f1c68975e9882d7e5741e60ec5841c4a9a37028bc70aefb2ba453e11614a`. SHA-256 EXE theo nhật ký job Windows là `e56c3d172b2df5751ec24b0ca1a0bebd540a64c0449d1e291845c6f052a1c991`. |
| [CI kiểm định 2.1.43](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964) | `35147ddd8879f78fba38522118aef426f08a8b9c` | Phiên bản được duyệt cho QA. 7/7 job đạt, gồm cổng phiên bản với `release_mode=verify`. Job ban hành bỏ qua. |
| [Setup GUI #16](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037509038) | `35147ddd` | Thành công trên bộ cài QA. |
| [Artifact #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964/artifacts/15688300673) | `35147ddd` | ZIP 142.386.656 byte, SHA-256 `a3fe53e2420d8dc06f269e04d48702ab4546f7a2c7dcba7acddf200263d06891`. EXE SHA-256 `30e2819b01c500aff9fe233986e783626bfcc52e38203a256077deb26e2b5930` theo job Windows. |

Mốc lịch sử #808, #809 và #812 được thay bằng #813 trong ma trận hiện hành. Đối chiếu #816 theo SHA riêng. Cổng phiên bản trên 2.1.43 đã chạy đạt ở lượt kiểm tra riêng. CI #822 đã đạt trên candidate 2.1.43. Cần hoàn thành thử nghiệm còn thiếu và xác nhận KCS độc lập để chốt G5. [PR #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237)

## 2. Đối chiếu số lượng và phạm vi test

Lệnh chung trong nhật ký CI là `node --test "tests/unit/*.test.js" "tests/integration/*.test.js" "tests/regression/*.test.js"`.

| Mốc | SHA | Kết quả | Số tệp test khớp ba glob |
|---|---|---:|---:|
| [G0 · CI #784](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46337955314/job/141582566264) | `ac3ec6d` | 1.734/1.734 | 237 |
| [Baseline main · CI #802](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46830143036/job/143284875943) | `29060291` | 1.748/1.748 | 243 |
| KCS bàn giao · chỉ unit và regression | `2a891ab` | 1.724/1.724 | 239 |
| [Candidate · CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/job/143615941874) | `2a891ab` | 1.764/1.764 | 247 |
| [Build kế tiếp · CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650/job/143657700154) | `82b0ea7` | 1.764/1.764 | 247 |
| [Candidate 2.1.43 · CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964/job/144016272729) | `35147ddd` | 1.765/1.765 | 247 |

- Lượt 1.724 bài trong hồ sơ KCS bàn giao bỏ glob integration. CI #813 có 40 bài từ 8 tệp integration, khớp phép đối chiếu `1.724 + 40 = 1.764`. Các lượt CI đầy đủ đều có 0 lỗi và 0 bài bỏ qua.
- So với G0, CI #813 tăng 30 bài và 10 tệp test. `git diff --diff-filter=D ac3ec6d..2a891ab -- LuongHAK_Offline/tests` không có tệp bị xóa. Đối chiếu tên ca TAP cho thấy 35 tên mới và 5 tên cũ được thay bằng ca trong cùng nhóm. So với #802, tăng 16 bài và 4 tệp. #813 và #816 có cùng danh sách ca TAP.
- Năm ca có kỳ vọng được sửa thuộc ba nhóm. `PV-12`, `U-PA-05` và `U-QC-03` thay kỳ vọng số tiền về công lễ và ngày không có sản lượng của công nhân sản phẩm. Một ca đổi kỳ vọng về đồng hồ khi gia hạn giấy phép. Một ca đổi kỳ vọng về quyền ghi khi MST không khớp. Review nghiệp vụ phải đối chiếu các kỳ vọng theo đặc tả và bộ dữ liệu tham chiếu. Kết quả đếm xác nhận phạm vi tệp và số ca, còn kết quả nghiệp vụ dựa trên phép đối chiếu riêng.

## 3. Bằng chứng bổ sung và ca còn mở

- Ma trận ghi 188 PASS, 10 PARTIAL, 0 NOT_RUN và 7 N/A trong 205 tiêu chí sau khi xác minh TC-18, RC-38/51–54/57 và LC-25/27–33. Sáu quyết định nghiệp vụ ghi riêng. Cần xác minh bằng chứng trên SHA ứng viên cuối trước khi duyệt ban hành. [Ma trận nghiệm thu](./HAK_ACCEPTANCE_MATRIX.md)
- TC-30, TC-64, TC-66, LU-24 và RC-59 có thêm bằng chứng Windows Runner trên bộ cài thử đã đối chiếu SHA-256 và hồ sơ giả lập. Setup #813 từ chối quy trình cài trong khi app ghi SQLite, hủy wizard nhả khóa, nâng cấp GUI từ stable `2.1.38` giữ DB và WAL trước kích hoạt, Repair và gỡ/cài lại giữ SQLite, cài lại stable thủ công giữ fixture. Dừng Setup đột ngột còn khóa sót. Ổ cài VHD đầy làm mất bản cũ ở mức `app.asar`, dù SQLite còn nguyên. Cần kiểm định lại trên SHA mới và đối chiếu từng nhóm dữ liệu, giấy phép và tài khoản sau kích hoạt. [Windows QA và lỗi đầy ổ](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996823949/job/143878374114) · [Lỗi khóa sau dừng Setup](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996076172/job/143875724966) TC-18 đạt tháo/gắn lại khi profile SQLite được đặt thực sự trên VHD. Luồng chọn `dataDir` thông thường vẫn phải đối chiếu với đường dẫn SQLite thực tế. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47036977866/job/144015517384)
- Lượt Windows QA chạy trên đúng EXE #822 đã đạt hủy wizard, nâng cấp stable 2.1.38 trước kích hoạt với 24.752 byte WAL giữ nguyên, Repair, gỡ/cài lại, cài lại stable thủ công và nhả khóa khi dừng Setup trước lúc chép. Lỗi ổ đầy đã được chặn với mã 112 và giữ nguyên bản cũ cùng SQLite. Dừng giữa chép tệp vẫn làm mất `app.asar` của bản cũ dù SQLite giữ nguyên và khóa được nhả. Hai ca chạy đồng thời còn mở. Playwright lỗi khi lấy tiến trình app stable. Ca mở candidate trong lúc Setup chạy không thấy thông báo khóa dự kiến. [Windows QA trên EXE #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47075865468/job/144146812610)
- License Center RC2 `a2410113e53a8982a917123cccac799aed17200b` trên Chromium 156 đã từ chối product chưa đăng ký, chặn yêu cầu chưa xác minh, từ chối xác thực lại vault sai và xử lý lỗi ghi sổ với màn phản hồi trống. RC-57 Install Admin đạt luồng trực tiếp với Lương QA `35147ddd8879f78fba38522118aef426f08a8b9c` trên Electron 45.3.2. Company Admin chạy tới verifier đúng công ty/DB/MST, còn thiếu đổi mật khẩu. RC-38 có hai ca `ENOSPC` ở `PREPARED` và `VERIFIED` giữ nguyên trạng thái cần bảo toàn. Còn cần kiểm chứng lỗi sau khi ghi một phần và mất điện. [Checklist Recovery gốc](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/67a4fa47989eb2df1df35b02dc249d0b39cbec89/docs/standards/04_RECOVERY_DRAFT/HAK_RECOVERY_ACCEPTANCE_CHECKLIST.md) · [Bằng chứng RC2 QA](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Ca PREPARED](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/4b8c3ca83334a726f4ef9f202f43fef40c8904b5)
- FSC QA `cdbc8ba` bổ sung khóa vault, đổi mật khẩu giữ fingerprint và phục hồi gói quản trị bằng journal. Hai job Chrome/Edge Windows đạt. LC-26 còn luồng batch P2. LC-33 giữ mở phạm vi ledger cũ, LC-40 giữ mở phần bộ cài Lương cuối. [PR FSC #125](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/125) · [Windows Chrome/Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47128028206)
- GitHub Releases xác nhận **2.1.38** là bản stable công bố gần nhất. **2.1.41** mang nhãn prerelease thử nghiệm có kiểm soát. Ca nâng cấp production dùng 2.1.38 làm bản trước chính thức. Ca tương thích với máy từng cài 2.1.41 được theo dõi riêng. [Stable 2.1.38](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.38) · [Thử nghiệm 2.1.41](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/tag/v2.1.41)
- Với TC-56, máy Windows thử đã được chủ sở hữu xác nhận còn hoạt động. Vẫn cần đối chiếu mã HAK4 đang hiển thị với phiên cấp phép đang chờ, chuyển yêu cầu hợp lệ cho chủ sở hữu và kiểm phản hồi production trên chính máy đó. [Ma trận nghiệm thu](./HAK_ACCEPTANCE_MATRIX.md)
- Hồi quy chính sách trên Electron thật, commit `6a87b8d4b3ea789ef92fa8e82600cc8b9e8ce680`. Luồng Admin mở chốt rồi Kế toán lương chốt lại đạt. Checksum và kết quả bản chốt cũ được giữ trong lịch sử. Đã đối chiếu toàn bộ tập quyền IPC `auth-state` của 7 vai trò, luồng nạp dữ liệu và menu đại diện, đồng thời xác nhận IPC từ chối mở chốt đối với vai trò không được cấp quyền. Bộ Electron cùng lượt đạt 300/300. Cần chạy lại trên SHA tích hợp cuối.
- Quyết định 03/12/2026 áp dụng cho QA 2.1.43. LU-D02 giữ `payroll.close` cho `ketoanluong`. LU-D06 giữ phạm vi 7 vai trò. LU-D03 duyệt Recovery RC2 trong QA và giữ luồng khôi phục production HAK V4, với `qa=false`. Kết quả hồi quy và E2E vẫn ghi theo từng SHA. [Sổ quyết định](./CAU_HOI_CHO_CHU_SO_HUU.md#e-sổ-quyết-định-chủ-sở-hữu--setup-2143) · [Issue #234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432)

## Bằng chứng sau checkpoint #822

- Checkpoint tích hợp `b79273da27965876a57a4d9573f5bb7d37e8effc` đã hợp nhất hồi quy vai trò, Company Admin RC2 và binding `dataDir`. Chạy cục bộ đạt 1.774 test và hai luồng Electron tập trung. CI riêng dùng chế độ `verify` cho SHA này. [CI kiểm định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47232633003)
- TC-18 chạy app nguồn trên Windows Runner với VHD có thể tháo. Dùng luồng chọn thư mục của wizard, ghi SQLite ở thư mục đã chọn, từ chối ghi khi mất ổ, nhận đúng công ty sau khi gắn lại. Đây là kết quả bổ sung cho kiểm định bộ cài. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128689894/job/144332081269)
- Company Admin đã chạy trọn từ tạo yêu cầu trong Electron đến HTML RC2 FSC `cdbc8ba` và áp phản hồi trong Electron. Phiên cũ, mật khẩu cũ và replay bị từ chối. Giấy phép, bảng lương, công ty và tài khoản ngoài phạm vi giữ nguyên. [Mã và kịch bản E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/8ecac852024c8926e777ccad9e6a947d42ba45cd)

- RC-38 Install Admin tiêm ENOSPC khi ghi mật khẩu và khi ghi trạng thái đã dùng. Khởi động lại cho phép dùng cùng phản hồi nếu mật khẩu chưa commit. Nếu đã commit, journal sửa chỉ mục và chặn phát lại. Hai ca này đã chạy trực tiếp trong Electron bên cạnh các pha journal của Company Admin. Ca gián đoạn vật lý cần bằng chứng riêng. [Kịch bản và bản sửa](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/45ae6c42c83736f5a330d58cf6e40212ceea4bca)

## Đối chiếu Windows và phạm vi production

- Windows Stress dựng từ `0ed19978` xác nhận APP đang ghi SQLite thì Setup từ chối với mã 32, APP mở sau Setup cũng thoát mã 32, ổ đầy được chặn với mã 112. Khi dừng trong staging, bản cũ và SQLite giữ nguyên. Khi dừng giữa cắt chuyển, lần mở Setup kế tiếp tự phục hồi EXE và SQLite. Phép đo cũ có thể đối chiếu danh sách rỗng cho shortcut và thông tin gỡ cài nên cần đo lại hai mục đó. Ca mở APP lần hai còn lỗi trên bản dựng này. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234300009)
- CI cùng mã nguồn đạt cổng phiên bản và 6 job, lỗi cài im lặng Windows với mã 1117. Setup GUI đạt trên bản dựng QA. Hai bộ cài thuộc các job riêng. [CI kiểm định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234204072) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234208746)
- Nâng cấp stable 2.1.38 trên Windows giữ SQLite và 12.392 byte WAL của fixture trước kích hoạt. TC-66, LU-24 và RC-59 còn cần bằng chứng tài khoản, giấy phép và dữ liệu sau kích hoạt. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234300009)
- TC-50 yêu cầu khôi phục Install Admin trên production. Luồng HAK V4 đặt lại Company Admin thuộc TC-49. RC2 Install Admin đã chạy trong QA và production vẫn tắt theo LU-D03. Cần đối chiếu quy trình khôi phục Install Admin production hợp lệ trước khi đóng TC-50.

## Đối chiếu bộ cài và nghiệp vụ 2.1.43

- Bản dựng Windows kiểm định riêng từ `c69258f` cài/gỡ EXE policy production, hiển thị đúng HAK V4 và từ chối chữ ký thử. Bản QA nâng cấp từ stable 2.1.38 đạt 36/36, gồm TC-49. Nhánh từ prerelease 2.1.41 đạt 35/35. Dữ liệu là fixture và phần mở nghiệp vụ dùng khóa thử. [Windows E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47272081100/job/144836838272)
- Electron trên `0ab1631` đạt 300/300, gồm chốt lại và bảo toàn kỳ đã chốt theo LU-D02, ma trận quyền 7 vai trò tại Main, IPC và giao diện theo LU-D06. Luồng RC2 Company Admin và Install Admin cùng issuer FSC `52c713c` đạt lại với khóa thử. [Mã Lương](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/0ab16310d462b27a77922ce8a3a31251ef3d5db9) · [Hồ sơ FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/125#issuecomment-7402122365)

## Cập nhật 04/12/2026 — candidate `b3ee256`

- **CI:** [#848](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47305283701) 7/7 job; [#849](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47305313737) (`verify`) 7/7 và cổng phiên bản đạt. Unit/integration/regression 1.775/1.775 trên cùng cây mã. EXE `d72a9ded…161a`, artifact `15827068080`.
- **Ma trận:** 194 PASS, 2 DEFERRED (TC-50, LC-26: ngoại lệ chủ sở hữu duyệt), 2 PARTIAL (TC-64, RC-59), 7 N/A trên 205 tiêu chí.
- **LU-D07 / Recovery khi hết hạn:** chế độ chỉ đặt lại mật khẩu; không đăng nhập, không phiên cục bộ, không đọc/ghi/khôi phục dữ liệu; kiểm bằng E2E nguồn, kho hỏng, chế độ direct, Company Admin RC2 và bản đóng gói Windows (QA).
- **Production:** kích hoạt bằng HAKA4 thật và nâng cấp từ bản đã kích hoạt lên EXE cuối đạt ([run 47309145482](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145482)): giấy phép giữ nguyên byte, dữ liệu, tài khoản (cả hash) và nhật ký cũ giữ nguyên, SQLite `integrity_check` ok.
- **Giới hạn còn lại:** Repair/rollback khi đã kích hoạt production chưa chạy; Recovery trước/sau nâng cấp trên bản production chưa kiểm (RC-59); ca ngắt giữa giao dịch SQLite (TC-64); siêu dữ liệu sao lưu còn đọc được trước đăng nhập khi hết hạn và kho hỏng; kênh nhận HAKSEAL1 chưa lọc tác giả bình luận (QA, không ảnh hưởng bản phát hành).

## Đối chiếu ứng viên 313a66f và checkpoint #850

- **Ứng viên `313a66f`** bổ sung hai bản sửa giới hạn bootstrap Recovery và ẩn dữ liệu đã duyệt trước xác thực. Đang chờ CI, GUI và checksum đúng SHA. [CI #852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [CI #853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791) · [Setup GUI #40](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675)
- **Checkpoint `ea2e0e8`** CI #850 và #851 đạt 7/7, cổng phiên bản #850 đạt, GUI #39 đạt. Windows CI đạt 1.778/1.778 test. Electron đạt 300/300 và quét 138 cầu IPC trên từng hồ sơ có tài khoản và kho hỏng. Windows Upgrade Gates xác minh exact EXE, gồm TC-64. [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529) · [IPC E2E](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313517529/job/144975266206) · [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724069)
- **Production trên checkpoint** Đạt 40 phép kiểm trên Windows cô lập với EXE #850. Kích hoạt 2.1.41 bằng phản hồi chính thức trên đúng máy tạo yêu cầu. Nâng cấp lên 2.1.43 giữ quyền truy cập, giấy phép, đồng hồ, mã cài đặt, quyền và dữ liệu fixture. SQLite integrity_check và đọc sao lưu đạt. Repair, rollback 2.1.41 rồi cài lại 2.1.43 giữ trạng thái kích hoạt. [Production Windows](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/job/144988929564) · [Báo cáo kiểm thử](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724128/artifacts/15833947556)
- **Giới hạn production** Recovery trước và sau nâng cấp tạo được yêu cầu, từ chối phản hồi sai và không thay credential. Chưa có ca đặt lại thành công bằng phản hồi production riêng. Fixture của lượt này chưa nạp hồ sơ kỳ lương đã chốt và chứng từ. TC-56 và RC-59 còn mở.
- **QA kế thừa** TC-08 Repair và Recovery khi hết hạn dùng khóa thử. LC-40 kiểm độc lập trên Chrome và Edge Windows. [TC-08 Repair QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724051) · [RC2 Recovery QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47317724012) · [LC-40](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47313587755)

### KCS cập nhật 04/12/2026 — ứng viên 313a66f

Setup GUI #40 **FAIL**, case cập nhật app tại `tests/e2e/setup-gui.ps1:100` (title `Kích hoạt` không khớp HAK); journal và build QA đạt. CI #852/#853 còn Electron E2E. G4 chưa đạt; G3/G5 chưa chốt. Không chuyển bằng chứng checkpoint ea2e0e8 sang SHA mới. Xem [TEST_RESULTS](./TEST_RESULTS.md) và [job GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675/job/145003685116). Giữ nguyên ngoại lệ đã duyệt, không merge/tag/publish.


### KCS hiện hành — candidate `ae46332`
- Hiện hành: 196 PASS, 0 PARTIAL, 2 DEFERRED (TC-50, LC-26), 7 N/A (đếm trực tiếp 205 dòng). TC-56 và RC-59 PASS theo [run production 47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) trên EXE `b5c74966…` (106 PASS, 0 FAIL). Các dòng 188/190/194 PASS ở trên là lịch sử. Chờ KCS độc lập; G5 chưa đóng.
- CI #852/#853 trên `313a66f`: cả 7 nhóm kiểm định thành công, publish skipped. [852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791).
- GUI #42 trên `ae46332` SUCCESS; CI #855 còn hai nhóm Electron đang chạy. [GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259) · [CI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261).
- Các số liệu checkpoint trước trong tài liệu là lịch sử, không dùng thay trạng thái hiện hành. TC-64 PASS tại checkpoint đã kiểm; không chuyển bằng chứng EXE sang SHA mới. TC-56/RC-59 còn thiếu reset production thành công; HAKR1/HAKRA1 production OFF. G4/G5 chưa đóng; không merge/tag/publish.

## Đối chiếu main 30d0e8f

| Phạm vi | Bằng chứng |
|---|---|
| Build main | CI #860 7/7, cổng phiên bản đạt, 1.790/1.790 test, bộ cài QA 36/36 stable và 35/35 prerelease. [CI #860](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352448839) |
| Cài đặt và giao dịch Windows | Exact artifact #860, Setup GUI, app/Setup fence, WAL, dừng giữa giải nén và cutover, phục hồi metadata. [Setup GUI #45](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352453311) · [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011401) |
| Nâng cấp fixture | Preflight main 37/37 chuỗi và 34/34 trực tiếp. Kỳ lương đã chốt, dữ liệu chấm công, khoản suất cơm và quyền trong fixture giữ nguyên trước kích hoạt. [Hai làn main](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011345) |
| Recovery và Repair | Company Admin RC2 và HAK V4 dùng khóa QA trên nguồn đúng SHA, QA Repair kiểm installationId/DPAPI thực. HAK V4 thành công với phản hồi chính thức kế thừa từ #855 có cùng mã ứng dụng. [RC2 QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011405) · [Repair QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011337) · [Production #855](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) |

TC-68 chưa đạt. KCS tái hiện lỗi trên fixture cô lập và xác minh `main/restore.js` ở `30d0e8f` vẫn cùng blob `2f468472…`. Cần dừng an toàn và bảo toàn staging khi journal không hợp lệ, sau đó kiểm lại trên build mới. [Hồ sơ KCS Pha 3–5](./KCS_RELEASE_FINAL_REPORT_2.1.43.md)
