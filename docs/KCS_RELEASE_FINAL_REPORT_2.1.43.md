# Hồ sơ KCS Pha 3–5 — HAK Lương V10.4, Setup 2.1.43

**Trạng thái G5** Chờ kiểm lại TC-68 và TC-47 trên SHA tích hợp.

## Pha 3 — Bộ cài từ main

| Hạng mục | Provenance |
|---|---|
| Commit main | `30d0e8f3713c44de6ebc27ffe71b3e135a2f33e4`, hợp nhất được duyệt từ `1272744ffcc706ae9a2e4141e76c68529cae0764`. [Phê duyệt chủ sở hữu](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7414024877) |
| Luồng CI | [CI #860](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352448839), 7/7 trên cùng SHA sau khi chạy lại các job lỗi ở lần hai, cổng phiên bản đạt. Job ban hành bỏ qua. [Setup GUI #45](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352453311) đạt trên cùng SHA. |
| Bộ cài | `TinhLuongHAK-V10.4-Setup-2.1.43.exe`, artifact `15854495297`. [Artifact](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352448839/artifacts/15854495297) |
| SHA-256 ZIP | `21b11c5bb2cd4245dca276634a3815da9154f55156a8043dad508ed05ded2d63` |
| SHA-256 EXE | `e4a345b00c72cd1473a76d4cc503b891231dba2c3c3283e61f58791eddabe923` |
| Ghi nhận build | [BUILD_INFO kiểm định](./releases/BUILD_INFO_2.1.43_CANDIDATE.json) · [SHA256SUMS kiểm định](./releases/SHA256SUMS_2.1.43_CANDIDATE.txt) |

Đã tải lại ZIP và đối chiếu hash ZIP/EXE độc lập. Giải nén NSIS và app.asar, 253/253 tệp trong manifest payload khớp SHA-256. Version, Product ID, App ID và policy production khớp nguồn. 155 tệp mã, dữ liệu cấu hình và giao diện khớp main sau khi chuẩn hóa xuống dòng CRLF.

## Pha 4 — Bằng chứng kiểm thử

| Hạng mục | Kết quả và phạm vi |
|---|---|
| CI Windows | 1.790/1.790 test. QA nâng cấp stable 36/36, prerelease 35/35. [Job Windows #860](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47352448839/job/145126705103) |
| Upgrade Gates exact EXE | Hai job GUI và core đạt. Setup–APP fence, bảo toàn SQLite/WAL, Repair cài lại tệp chương trình, rollback và phục hồi metadata trước kích hoạt production. [Windows Upgrade Gates](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011401) |
| Nâng cấp dữ liệu fixture | EXE #860 được ghim ở hai làn, 2.1.38 trực tiếp và qua 2.1.41. Preflight đạt 34/34 trực tiếp và 37/37 chuỗi. Kiểm hai kỳ lương đã chốt, lịch sử mở/chốt, chấm công và chứng từ suất cơm. Dữ liệu giữ nguyên đến cổng kích hoạt. [Lượt production preflight](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011345) · [Chuỗi](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011345/artifacts/15853853563) · [Trực tiếp](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011345/artifacts/15854525707) |
| Repair có giấy phép | Bản dựng QA từ nguồn đúng SHA main giữ installationId, giấy phép DPAPI và hạn dùng qua Repair. Ứng dụng mở lại trực tiếp. [TC-08 Repair QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011337) |
| Recovery | Electron chạy mã đúng SHA main với issuer thử và soát khóa nghiệp vụ khi hết hạn. HAK V4 Company Admin production có Recovery thành công trước/sau nâng cấp, Repair, rollback và cài lại trong run #855. Main và `ae46332` khác ở sáu tệp test/fixture bên trong `LuongHAK_Offline`. Mã ứng dụng và cổng production giống nhau. [RC2 QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47360011405) · [Production #855](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) |

Harness Windows và QA main ở `915d02c880c49bc5e96cd29d5745f355459f9aba`. Các lượt dựa trên nguồn và EXE có provenance riêng. Hai làn preflight #860 dừng ở màn kích hoạt.

## Pha 5 — Kết luận

- Ma trận hiện hành 194 PASS, 1 PARTIAL, 1 FAIL, 2 DEFERRED và 7 N/A. TC-50 và LC-26 giữ theo ngoại lệ đã duyệt. [Ma trận](./HAK_ACCEPTANCE_MATRIX.md) · [Sổ quyết định](./CAU_HOI_CHO_CHU_SO_HUU.md)
- TC-68 chưa đạt. KCS tái hiện lỗi trên fixture cô lập và xác minh `main/restore.js` ở `30d0e8f` vẫn cùng blob `2f468472…`. Cần dừng an toàn và bảo toàn staging khi journal không hợp lệ, sau đó kiểm lại trên build mới.
- Version 2.1.43, Product ID `com.hakgroup.luongoffline`, App ID `vn.hak.luong`, khóa HAK và HAK V4 giữ nguyên. HAKR1/HAKRA1 production OFF. Quyền ban hành Pha 6 thuộc chủ sở hữu.

### Bản sửa TC-68 và TC-47 đang kiểm

PR #238 tại commit 0fc72f460eabb35150646753b2f3b953354895fb đã bổ sung giới hạn journal và giữ staging khi từ chối. Báo cáo cục bộ đạt 1.792/1.792 và Electron SQLite restore 23/23. Bước kiểm nhật ký Windows đã đạt. CI và phần giao diện Setup tiếp tục chạy trên nhánh sửa. TC-47 còn cần bằng chứng luồng ghi qua thời điểm giấy phép hết hạn. Trạng thái main 30d0e8f vẫn là FAIL TC-68 cho tới khi có bản tích hợp được duyệt và kiểm theo đúng SHA. [PR #238](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/238) · [CI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47362457447) · [GUI/journal](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47362522819)

### Kiểm tra sau rà soát PR #238

- Head `0a8c6ec1460c77a663830edac5330bc7098eb1ef` tách khóa ghi vì journal hỏng khỏi trạng thái đang Restore và kiểm metadata Windows trước mọi bước rollback. Electron đạt 25/25 trên đúng mã, gồm chặn lưu toàn phần và delta khi journal hỏng, giữ nguyên dữ liệu, journal và staging. [PR #238](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/238)
- Bước kiểm journal Windows đạt trên đúng head. Ca bổ sung kiểm bị từ chối trước khi sửa chương trình, registry hoặc staging, sau đó thử quy trình phục hồi hợp lệ. GUI và full CI vẫn chạy tại thời điểm cập nhật. [Windows journal và GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47364095441) · [CI PR](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47364110368)
- KCS xác nhận trên nguồn `0fc72f4` phiên Electron có giấy phép QA bị từ chối lưu toàn phần, delta và sao lưu ngay khi hết hạn. Bản ghi và kỳ đã chốt giữ nguyên, SQLite toàn vẹn. Đây là bằng chứng cho bản sửa TC-47 trong PR; ma trận main chưa đổi trước khi tích hợp.

### Head kiểm định hiện tại của PR #238

Head `1ff27528ffbbfb84bbdebf308a2b2181e0ac9d3b` bổ sung xác minh shortcut không đi qua junction hoặc symlink. Hai lượt full CI ở head cũ của PR đã được yêu cầu dừng vì không còn đại diện cho bộ cài đang kiểm. Các ca source Electron 25/25 giữ giá trị với cùng mã ứng dụng. Windows cần kiểm lại helper trên head mới. [PR #238](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/238) · [CI hiện hành](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47364706733) · [Windows journal và GUI hiện hành](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47364695301)

Windows journal và Setup GUI đã đạt trên đúng `1ff2752`. Ca junction dùng thư mục cô lập và giữ nguyên dữ liệu ngoài thư mục shortcut, staging, registry và dữ liệu kích hoạt. KCS độc lập xác nhận phần sửa, gồm chặn ghi toàn phần và delta khi journal không hợp lệ. Bộ test Node trên cùng head đạt 1.792/1.792. PR #238 chờ full CI và phê duyệt merge riêng trước khi dựng bộ cài main mới. [Windows journal và GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47364695301) · [PR #238](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/238)
