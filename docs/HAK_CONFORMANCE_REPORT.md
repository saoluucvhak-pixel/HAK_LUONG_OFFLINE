# HAK_LUONG_OFFLINE — Báo cáo Tuân thủ Chuẩn V3.3 (G0–G5)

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

- Ma trận ghi 181 PASS, 17 PARTIAL, 0 NOT_RUN và 7 N/A trong 205 tiêu chí sau khi xác minh RC-51–54 và LC-28–31 theo expected gốc trên issuer QA. Sáu quyết định nghiệp vụ ghi riêng. Cần xác minh bằng chứng trên SHA ứng viên cuối trước khi duyệt ban hành. [Ma trận nghiệm thu](./HAK_ACCEPTANCE_MATRIX.md)
- TC-30, TC-64, TC-66, LU-24 và RC-59 có thêm bằng chứng Windows Runner trên bộ cài thử đã đối chiếu SHA-256 và hồ sơ giả lập. Setup #813 từ chối quy trình cài trong khi app ghi SQLite, hủy wizard nhả khóa, nâng cấp GUI từ stable `2.1.38` giữ DB và WAL trước kích hoạt, Repair và gỡ/cài lại giữ SQLite, cài lại stable thủ công giữ fixture. Dừng Setup đột ngột còn khóa sót. Ổ cài VHD đầy làm mất bản cũ ở mức `app.asar`, dù SQLite còn nguyên. Cần kiểm định lại trên SHA mới và đối chiếu từng nhóm dữ liệu, giấy phép và tài khoản sau kích hoạt. [Windows QA và lỗi đầy ổ](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996823949/job/143878374114) · [Lỗi khóa sau dừng Setup](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996076172/job/143875724966) TC-18 đạt tháo/gắn lại khi profile SQLite được đặt thực sự trên VHD. Luồng chọn `dataDir` thông thường vẫn phải đối chiếu với đường dẫn SQLite thực tế. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47036977866/job/144015517384)
- Lượt Windows QA chạy trên đúng EXE #822 đã đạt hủy wizard, nâng cấp stable 2.1.38 trước kích hoạt với 24.752 byte WAL giữ nguyên, Repair, gỡ/cài lại, cài lại stable thủ công và nhả khóa khi dừng Setup trước lúc chép. Lỗi ổ đầy đã được chặn với mã 112 và giữ nguyên bản cũ cùng SQLite. Dừng giữa chép tệp vẫn làm mất `app.asar` của bản cũ dù SQLite giữ nguyên và khóa được nhả. Hai ca chạy đồng thời còn mở. Playwright lỗi khi lấy tiến trình app stable. Ca mở candidate trong lúc Setup chạy không thấy thông báo khóa dự kiến. [Windows QA trên EXE #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47075865468/job/144146812610)
- License Center RC2 `a2410113e53a8982a917123cccac799aed17200b` trên Chromium 156 đã từ chối product chưa đăng ký, chặn yêu cầu chưa xác minh, từ chối xác thực lại vault sai và xử lý lỗi ghi sổ với màn phản hồi trống. RC-57 Install Admin đạt luồng trực tiếp với Lương QA `35147ddd8879f78fba38522118aef426f08a8b9c` trên Electron 45.3.2. Company Admin chạy tới verifier đúng công ty/DB/MST, còn thiếu đổi mật khẩu. RC-38 có hai ca `ENOSPC` ở `PREPARED` và `VERIFIED` giữ nguyên trạng thái cần bảo toàn. Còn cần kiểm chứng lỗi sau khi ghi một phần và mất điện. [Checklist Recovery gốc](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/67a4fa47989eb2df1df35b02dc249d0b39cbec89/docs/standards/04_RECOVERY_DRAFT/HAK_RECOVERY_ACCEPTANCE_CHECKLIST.md) · [Bằng chứng RC2 QA](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Ca PREPARED](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/4b8c3ca83334a726f4ef9f202f43fef40c8904b5)
- Với TC-56, máy Windows thử đã được chủ sở hữu xác nhận còn hoạt động. Vẫn cần đối chiếu mã HAK4 đang hiển thị với phiên cấp phép đang chờ, chuyển yêu cầu hợp lệ cho chủ sở hữu và kiểm phản hồi production trên chính máy đó. [Ma trận nghiệm thu](./HAK_ACCEPTANCE_MATRIX.md)
- Quyết định 03/12/2026 áp dụng cho QA 2.1.43. LU-D02 giữ `payroll.close` cho `ketoanluong`. LU-D06 giữ phạm vi 7 vai trò. LU-D03 duyệt Recovery RC2 trong QA và giữ luồng khôi phục production HAK V4, với `qa=false`. Kết quả hồi quy và E2E vẫn ghi theo từng SHA. [Sổ quyết định](./CAU_HOI_CHO_CHU_SO_HUU.md#e-sổ-quyết-định-chủ-sở-hữu--setup-2143) · [Issue #234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432)
