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

Mốc lịch sử #808, #809 và #812 được thay bằng #813 trong ma trận hiện hành. Đối chiếu #816 theo SHA riêng. Gate phiên bản, thử nghiệm còn thiếu, SHA phát hành được duyệt và xác nhận KCS độc lập vẫn là điều kiện để chốt G5.

## 2. Đối chiếu số lượng và phạm vi test

Lệnh chung trong nhật ký CI là `node --test "tests/unit/*.test.js" "tests/integration/*.test.js" "tests/regression/*.test.js"`.

| Mốc | SHA | Kết quả | Số tệp test khớp ba glob |
|---|---|---:|---:|
| [G0 · CI #784](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46337955314/job/141582566264) | `ac3ec6d` | 1.734/1.734 | 237 |
| [Baseline main · CI #802](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46830143036/job/143284875943) | `29060291` | 1.748/1.748 | 243 |
| KCS bàn giao · chỉ unit và regression | `2a891ab` | 1.724/1.724 | 239 |
| [Candidate · CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/job/143615941874) | `2a891ab` | 1.764/1.764 | 247 |
| [Build kế tiếp · CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650/job/143657700154) | `82b0ea7` | 1.764/1.764 | 247 |

- Lượt 1.724 bài trong hồ sơ KCS bàn giao bỏ glob integration. CI #813 có 40 bài từ 8 tệp integration, khớp phép đối chiếu `1.724 + 40 = 1.764`. Cả bốn lượt CI đầy đủ đều có 0 lỗi và 0 bài bỏ qua.
- So với G0, CI #813 tăng 30 bài và 10 tệp test. `git diff --diff-filter=D ac3ec6d..2a891ab -- LuongHAK_Offline/tests` không có tệp bị xóa. Đối chiếu tên ca TAP cho thấy 35 tên mới và 5 tên cũ được thay bằng ca trong cùng nhóm. So với #802, tăng 16 bài và 4 tệp. #813 và #816 có cùng danh sách ca TAP.
- Năm ca có kỳ vọng được sửa thuộc ba nhóm. `PV-12`, `U-PA-05` và `U-QC-03` thay kỳ vọng số tiền về công lễ và ngày không có sản lượng của công nhân sản phẩm. Một ca đổi kỳ vọng về đồng hồ khi gia hạn giấy phép. Một ca đổi kỳ vọng về quyền ghi khi MST không khớp. Review nghiệp vụ phải đối chiếu các kỳ vọng theo đặc tả và bộ dữ liệu tham chiếu. Kết quả đếm xác nhận phạm vi tệp và số ca, còn kết quả nghiệp vụ dựa trên phép đối chiếu riêng.

## 3. Phần chưa đủ điều kiện chốt

- Ma trận kế thừa ghi 173 PASS, 22 PARTIAL, 3 NOT_RUN và 7 N/A trong 205 tiêu chí. Sáu quyết định nghiệp vụ ghi riêng. [Ma trận và bằng chứng từng ca](./HAK_ACCEPTANCE_MATRIX.md)
- CI #813 xác minh cài, nâng cấp và gỡ im lặng. Nâng cấp dùng prerelease `2.1.40` và dữ liệu kiểm thử, còn Probe #12 xác minh luồng wizard của bản QA. TC-30, TC-64, TC-66, LU-24 và RC-59 còn phần Windows chưa chạy đủ, gồm nâng cấp từ stable `2.1.38`, WAL chưa checkpoint, app/Setup mở đồng thời, hủy cài, đầy ổ, dừng đột ngột, Repair và Rollback. [Job Windows #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511/job/143624209260)
- TC-56 cần phản hồi production thật từ chủ sở hữu cho mã yêu cầu tương ứng với máy Windows và phiên đang chờ. RC-51, RC-52, RC-53, RC-54, RC-57 và RC-60 còn chờ bằng chứng trực tiếp từ License Center RC2. [Checklist Recovery gốc](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/blob/67a4fa47989eb2df1df35b02dc249d0b39cbec89/docs/standards/04_RECOVERY_DRAFT/HAK_RECOVERY_ACCEPTANCE_CHECKLIST.md)
- LU-D02 giữ `payroll.close` cho `ketoanluong` và LU-D06 giữ phạm vi của 7 vai trò đến khi chủ sở hữu quyết định. Luồng QA LU-D03 chạy độc lập với quyết định cutover. Chính sách production tiếp tục `qa=false`. [Issue #234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234)
