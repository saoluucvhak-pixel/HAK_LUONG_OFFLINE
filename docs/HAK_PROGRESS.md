# HAK_LUONG_OFFLINE — Tiến độ Triển khai Chuẩn V3.3 (G0–G5)

> **Hiện hành (06/12/2026)** Ứng viên EXE #882 (`5cdc211` / `44baf4d`, nhánh `integration/luong-2.1.43-tc68`, PR #240), Setup 2.1.43. Xem “Tiến độ tiếp quản PR #240 — EXE #882” ở cuối tệp. Các bảng cổng bên dưới là lịch sử theo từng SHA.

- **Nhánh nghiệm thu** `feat/ux01-v33-acceptance`, xuất phát từ `main` tại `29060291e69b8fbaff17f9cab37792046876e1d6`. Candidate chỉ định `2a891abc5e1edeea70a5e466ec45a47059427df5` là bản cài `2.1.41` của CI #813. [CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511)
- **PR #233 (draft 2.1.42):** `claude/lucid-johnson-cbg4sg` @ `0e8d3e6cf62abcd67d89841665445db1440ca2b7` — **KHÔNG ghi đè / KHÔNG merge** (đã tiếp nhận phần sửa hợp lệ `.confirm[hidden]`)
- **Bộ chuẩn tham chiếu:** `9dd7d3195f9af3d9f9f8190aa9e68b8344c1399d` (`docs/standards/`)
- **Phiên bản kiểm định tiếp theo** `2.1.43` đã được chủ sở hữu duyệt để kiểm định. Stable đang công bố là `2.1.38`, tag `2.1.41` đã tồn tại và PR #233 dự kiến dùng `2.1.42`. Quyết định ban hành và quyền chạy phát hành còn chờ phê duyệt riêng. [Release stable](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/releases/latest) · [PR #233](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/233)

---

## Trạng thái các Cổng (Gates)

| Cổng | Nội dung | Trạng thái | Commit SHA | Bằng chứng |
|---|---|---|---|---|
| **G0** | Đồng bộ repo, chạy baseline sạch, kiểm kê 1.151 file, lập ma trận 205 tiêu chí | **DONE** | `ac3ec6d286f01a2b93214fe8924fe91f5a7b4b6a` | `npm run lint` PASS; `build:app --check` PASS (31 file); `verify-shared-modules.cjs` PASS (8 file); `check-consolidation.cjs` PASS (11 heads); `license-policy.cjs --check` OK; `npm test`: **1734/1734 PASS**; `docs/HAK_SOURCE_TREE_INVENTORY.json` |
| **G1** | Lockout, KDF, cô lập dữ liệu đọc/ghi và bảo vệ tài khoản quản trị | **ĐẠT phạm vi CI** | `2a891ab`, `82b0ea7` | Bộ kiểm thử đầy đủ cùng lệnh và cùng danh sách 1.764 ca. [CI #813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511) · [CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650) |
| **G2** | E2E đa công ty, nghiệp vụ lương và cấp phép | **PARTIAL** | `2a891ab`, `82b0ea7` và bản sửa QA ghi riêng | CI đạt Electron trên hai SHA. RC2 Install Admin đã chạy trực tiếp trên bộ QA. Company Admin còn thiếu bước áp dụng phản hồi để đổi mật khẩu. [PR QA FSC #124](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/124) |
| **G3** | Đóng gói và nâng cấp Windows | **PARTIAL** | `2a891ab` và bộ thử Windows riêng | #813 có artifact và cài im lặng. Chạy GUI stable sang #813 với dữ liệu giả lập cho thấy SQLite và WAL giữ nguyên trước kích hoạt. Phát hiện lỗi đầy ổ đích và khóa sót khi dừng Setup đột ngột. [Windows QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996823949) |
| **G4** | Full CI và cổng phiên bản trên ứng viên được duyệt | **ĐẠT trên nhánh QA** | `35147ddd8879f78fba38522118aef426f08a8b9c` | 7/7 job và cổng phiên bản đạt. Job ban hành bỏ qua. [CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964) |
| **G5** | KCS độc lập, nghiệm thu và duyệt ban hành | **BLOCKED** | SHA cuối đang chờ | Cần đối chiếu đủ ma trận, TC-56 production, kết quả hồi quy theo quyết định đã duyệt, full CI và bộ cài theo đúng SHA cuối. [Hồ sơ bàn giao KCS](./HAK_KCS_INDEPENDENT_REPORT.md) |

---

## Bổ sung hoàn thiện quy trình Cài đặt & Đa công ty (02/12/2026)

- **Registry & MST (`v33/company-registry.js`):** chuẩn hóa MST 10 / 10-3 nghiêm ngặt (giữ số 0 đầu, từ chối ký tự sai không tách lọc ký tự lạ, mã lỗi `INVALID_MST`), kiểm tra trùng MST cả khi đã gỡ (`tombstone`), khóa liên tiến trình (`companies.lock`), journal + LKG (`companies.json.lkg`, không fallback rỗng khi hỏng, không fallback `default-legacy` khi context sai), `reattachCompany` kiểm tra `product`, `databaseId`, `normalizedMst`.
- **Install Admin (`v33/company-registry.js`, `main.js`):** phát hiện file credential bị hỏng (`CORRUPT`, không ghi đè), khóa bền vững (`install-admin-lockout.json`), session riêng (`15` phút), step-up cho tạo/gỡ/đăng ký lại/gắn dữ liệu có sẵn, nhật ký `install-admin-audit.jsonl`.
- **Launcher & Đổi công ty (`main.js`, `preload.js`, `app-src/`):** mở app không truyền `--company-id` khi đã có sổ công ty sẽ vào Launcher (tìm theo tên/MST, nút "Tìm lại thư mục", ẩn đường dẫn nhạy cảm trước xác thực, không tự mở công ty gần nhất, không đòi Install Admin để mở công ty); tạo công ty bằng giấy phép (`HAK4.` + `HAKA4` + `.haksetup`), tùy chọn thư mục dữ liệu/sao lưu và chế độ sử dụng; đổi công ty hỏi Lưu/Bỏ/Hủy nếu có thay đổi chưa lưu, đợi OCR/tác vụ nền kết thúc, gọi `backupOnClose` + đóng DB, thu hồi session và quay về Launcher.
- **Bảo vệ đồng hồ, Chặn ghi giữa phiên & PR #233 (`main/license/store.js`, `company.js`, `main.js`, `ui/license.css`):** `saveLicense` không xóa `lastseen.hakclk`; `company.sync` không cho phép `confirmedMst` ghi đè dữ liệu công ty khác; `main.js` chặn thao tác ghi/xuất/chốt/sao lưu nếu giấy phép hết hạn hoặc đồng hồ lùi giữa phiên; thêm `.confirm[hidden] { display: none; }` trong `ui/license.css`.
- **Backup Manifest V2 & O04 Recovery QA (`main/fullbackup.js`, `main/license/recovery-o04.js`):** bổ sung `backupFormat: "manifest-v2"`, `productId`, `companyId`, `databaseId`, `mst` vào manifest; chuẩn bị module O04 `HAKR1`/`HAKRA1` (`COMPANY_ADMIN` / `INSTALL_ADMIN`, mặc định `enabled=false` trên production).
- **Gia hạn & Cảnh báo (`main/license/runtime.js`, `main/license/update-ipc.js`, `main/license/info.js`):** cảnh báo 30/15/7/3/1 ngày, journal gia hạn (`renewal-journal.json`) + rollback `license.hak.bak` khi lỗi, cô lập thư mục `license` từng công ty.
- **Bộ cài (`build/installer.nsh`):** phân biệt cài mới (`new`) và cập nhật (`update`), giữ nguyên `license.hak` hợp lệ khi cập nhật.
- **Kiểm thử & CI đã xác nhận:** GitHub Actions Run [`#46924684511`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924684511) (`2a891abc5e1edeea70a5e466ec45a47059427df5`, `run_number=813`) đạt **7/7 jobs `success`** (`publish-release` `skipped`) và Setup GUI Probe [`#46924686426`](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46924686426) (`run_number=12`) đạt **`success`**. Artifact `HAK-LUONG-V10.4-Windows-Setup-813` (`15632007368`: ZIP `142,387,798` bytes SHA-256 `568ff3fba931b78ffa3fb019f99f1037512c2c5f063bb1e5c40320b7b13be6e5`; EXE `142,387,749` bytes SHA-256 `ce8a90546af077c68e65c4ae4b2e9b241f69633fc8d9e2528ab5b88412e07461`). Xem chi tiết bàn giao KCS tại [HAK_KCS_INDEPENDENT_REPORT.md](./HAK_KCS_INDEPENDENT_REPORT.md).

---

## Tiến độ kiểm định tiếp theo (03/12/2026)

- **CI và cổng phiên bản.** Kiểm tra độc lập SHA-256 của ZIP và EXE #813 khớp hồ sơ. CI #816 đạt 7/7 trên `82b0ea7fcd7c36fd8c1c038ef29b048454b93efd`. PR nháp #236 tách thao tác ban hành khỏi CI thường, yêu cầu lệnh ban hành thủ công trên `main` và đúng commit được duyệt. Gate trên 2.1.41 từ chối tag trùng. Gate thử 2.1.43 đạt trên `ed78a4c9aacbe79de0c3976079a032b1f2596eae`, nhưng full CI của SHA này còn lỗi `consolidation`. [CI #816](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46935976650) · [PR #236](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/236) · [Lượt từ chối tag trùng](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996261130) · [Lượt kiểm định 2.1.43](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47036990415) Sau khi đồng bộ phiên bản trong giao diện, SHA `35147ddd8879f78fba38522118aef426f08a8b9c` đạt 7/7 job và cổng phiên bản. Job ban hành bỏ qua. [CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964)
- **Windows.** Runner dùng EXE stable 2.1.38 và EXE #813 đã đối chiếu SHA-256. Đã quan sát Setup từ chối khi app ghi thật, hủy wizard trước khi cài, nâng cấp giao diện với DB và 24.752 byte WAL giữ nguyên trước kích hoạt, Repair, gỡ/cài lại và cài lại bản stable theo cách thủ công. Dừng đột ngột #813 để lại khóa. Ca VHD đích chỉ còn 87.183.360 byte trống giữ được SQLite, nhưng Setup báo lỗi và mất `app.asar` của bản cũ. Phạm vi là fixture, còn thiếu kiểm định dữ liệu và tài khoản sản xuất sau kích hoạt, phục hồi khi mất điện, rollback tự động và kiểm lại trên SHA cuối. [Lượt dừng Setup](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996076172/job/143875724966) · [Lượt WAL và VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/46996823949/job/143878374114) · [GUI 2.1.43](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47036986563) Ca TC-18 đặt profile trên VHD đạt từ chối ghi, nhận ổ mất và gắn lại. Cách chọn `dataDir` thông thường còn khác vị trí SQLite thực tế. [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47036977866/job/144015517384)
- **License Center RC2.** Chromium 156 và Electron 45.3.2 chạy issuer thật với vault QA riêng. RC-51–54 đạt theo expected gốc trên FSC `a2410113e53a8982a917123cccac799aed17200b`. E2E Install Admin và xác minh `ENOSPC` đã được lặp trên Lương `35147ddd8879f78fba38522118aef426f08a8b9c`. Company Admin đã tới verifier đúng ngữ cảnh, còn thiếu đổi mật khẩu. Hai ca `ENOSPC` kiểm riêng bước chuẩn bị và xác minh journal, còn mở ca mất điện giữa các tệp. Chrome và Edge đạt LC-28–31 trên SHA issuer này. LC-25–27 và LC-32/33/40 giữ PARTIAL. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/blob/a2410113e53a8982a917123cccac799aed17200b/10_LICENSE_CENTER/RECOVERY_QA_README.md) · [Ca ENOSPC khi tạo yêu cầu](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/4b8c3ca83334a726f4ef9f202f43fef40c8904b5)
- **TC-56.** Chủ sở hữu xác nhận máy Windows thử còn hoạt động. Cần đối chiếu mã HAK4 hiện hiển thị với phiên cấp phép đang chờ trên máy đó trước khi gửi yêu cầu cấp phản hồi thật. Cần kiểm tra kết quả nhập phản hồi trên chính máy đó. [Ma trận nghiệm thu](./HAK_ACCEPTANCE_MATRIX.md)

## Điểm bàn giao

- **Candidate 2.1.43.** PR #237 đang ở dạng nháp, dùng SHA `35147ddd8879f78fba38522118aef426f08a8b9c`. Unit, integration và regression đạt 1.765/1.765. Setup GUI #16 chạy thành công trên cùng SHA với bản dựng dùng khóa thử. Bộ cài trong artifact #822 được giữ để kiểm định. [PR #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237) · [CI #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964) · [Setup GUI #16](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037509038) · [Artifact #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47037200964/artifacts/15688300673)
- **Windows trên đúng EXE #822.** Runner đã xác minh SHA-256 và chạy bộ ca bổ sung. Đạt hủy wizard, nâng cấp từ stable 2.1.38 trước kích hoạt, Repair, gỡ/cài lại, cài lại stable thủ công, nhả khóa khi dừng trước lúc chép và chặn ổ đầy với mã 112. Khi dừng giữa chép tệp, SQLite còn nguyên và khóa đã nhả, nhưng bản cũ mất `app.asar`. Hai ca chạy đồng thời chưa đạt. Ca app stable đang ghi dừng vì lỗi Playwright khi truy vấn tiến trình. Ca mở candidate khi Setup chạy không quan sát được thông báo khóa dự kiến. [Windows QA #822](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47075865468)
- **KCS độc lập.** Trên đúng SHA Lương và FSC đã lặp lại E2E RC2 Install Admin và hai ca journal ENOSPC. KCS vẫn giữ kết luận bàn giao kiểm định vì còn lỗi dữ liệu ngoài, thiếu Company Admin O04, thiếu bằng chứng xử lý lỗi ghi dấu kích hoạt và ngắt khi Setup đang chép tệp. TC-56 cần mã yêu cầu đang chờ từ máy Windows đã xác nhận còn hoạt động. [Báo cáo đối chiếu](./HAK_CONFORMANCE_REPORT.md)

## Quyết định chủ sở hữu ngày 03/12/2026

Áp dụng cho Setup 2.1.43. Phê duyệt chính sách được ghi riêng với kết quả kỹ thuật và quyết định ban hành. [Issue #234](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7381455432)

| Mục | Đã duyệt | Kiểm thử áp dụng |
|---|---|---|
| `LU-D02` | Giữ quyền payroll.close của ketoanluong. Giữ các quyền mở chốt và các vai trò hiện hành. | Hồi quy chốt kỳ, mở chốt và bảo toàn kỳ đã chốt. |
| `LU-D06` | Giữ nguyên 7 vai trò và toàn bộ phạm vi quyền hiện hành. | Hồi quy ma trận quyền tại Electron Main, IPC và giao diện. |
| `LU-D03` | Duyệt Recovery RC2 trong QA. Giữ đường khôi phục production HAK V4, khóa công khai và Product ID. HAKR1/HAKRA1 production tắt. | E2E Company Admin và Install Admin bằng khóa thử. Việc bật production cần quyết định riêng. |

## Tích hợp sau checkpoint #822

- **2.1.43** Checkpoint `b79273da27965876a57a4d9573f5bb7d37e8effc` giữ nguyên quyền đã duyệt và tích hợp bản sửa TC-18 cùng RC2 Company Admin. Bộ kiểm thử cục bộ đạt 1.774/1.774. Windows VHD và E2E RC2 với FSC đã có bằng chứng riêng. [CI kiểm định SHA tích hợp](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47232633003) · [Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47128689894/job/144332081269) · [E2E Company Admin](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/8ecac852024c8926e777ccad9e6a947d42ba45cd)

- **Ứng viên tích hợp hiện tại** `fea96c51ef4ac749d9a7899d05f718b8386c6e30` trong PR nháp #237, giữ version 2.1.43. Đã bổ sung giao dịch Setup và xử lý lỗi ghi Install Admin QA. Bước cổng phiên bản, consolidation và kiểm mã kế thừa đạt. Fixture journal trên Windows đạt trên nhánh installer, với cùng mã helper trong ứng viên. Chờ đối chiếu full CI, Windows GUI và ca ngắt tiến trình trên bộ cài tích hợp. [CI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47233788486) · [GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47233793517) · [Fixture journal](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47233560262/job/144706635924) · [Windows stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47233913711)

## Tạm dừng bàn giao ngày 04/12/2026

- PR nháp #237 giữ Setup 2.1.43 tại `0ed19978a4faa6fa550dfa83675750fa526e081d`. SHA này bổ sung cách băm payload bằng .NET để chạy được trong Windows PowerShell do Setup mở. [PR #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237)
- Đã xác minh trên các checkpoint ghi ở trên việc từ chối Setup khi stable ghi SQLite, giữ chương trình cũ nếu dừng trong staging, phục hồi journal trên Windows, TC-18 qua VHD, RC2 QA và các pha ENOSPC. Kết quả theo từng SHA và môi trường kiểm thử. [Windows stress trước bản sửa hàm băm](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47233913711)
- Các lượt trên SHA mới đang chạy lúc bàn giao. [Full CI và gate phiên bản](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234204072) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234208746) · [Windows stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234300009) · [TC-18 Windows VHD](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234386239)
- Còn mở việc chốt rollback khi ngắt giữa cắt chuyển trên đúng EXE, nâng cấp đã kích hoạt từ stable 2.1.38, TC-56 trên máy thử và xác nhận KCS cuối. Quyền ban hành cần phê duyệt riêng.

## Nối lại kiểm định Setup 2.1.43

- Windows Stress dựng từ `0ed19978` xác nhận APP đang ghi SQLite thì Setup từ chối với mã 32, APP mở sau Setup cũng thoát mã 32, ổ đầy được chặn với mã 112. Khi dừng trong staging, bản cũ và SQLite giữ nguyên. Khi dừng giữa cắt chuyển, lần mở Setup kế tiếp tự phục hồi EXE và SQLite. Phép đo cũ có thể đối chiếu danh sách rỗng cho shortcut và thông tin gỡ cài nên cần đo lại hai mục đó. Ca mở APP lần hai còn lỗi trên bản dựng này. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234300009)
- CI cùng mã nguồn đạt cổng phiên bản và 6 job, lỗi cài im lặng Windows với mã 1117. Setup GUI đạt trên bản dựng QA. Hai bộ cài thuộc các job riêng. [CI kiểm định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234204072) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47234208746)
- PR #237 cập nhật `c54ea381fcd75574047aa41f68d57cca53cd281a`. Bản này đưa khóa một phiên APP lên trước khi đọc hồ sơ, tách nguồn nâng cấp stable 2.1.38 và prerelease 2.1.41, thêm ca HAK V4 Company Admin trên bộ cài QA. [CI ứng viên](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271248259)
- TC-50 yêu cầu khôi phục Install Admin trên production. Luồng HAK V4 đặt lại Company Admin thuộc TC-49. RC2 Install Admin đã chạy trong QA và production vẫn tắt theo LU-D03. Cần đối chiếu quy trình khôi phục Install Admin production hợp lệ trước khi đóng TC-50.
- TC-56 tiếp tục chờ đối chiếu mã HAK4 hiện trên máy thử đã được xác nhận còn hoạt động. Cần kiểm phản hồi production trên đúng phiên.
- Windows Stress đạt 16/16 trên EXE dựng từ `1b6a623`, bao gồm ca mở APP lần hai. Đã quan sát 24 lần ghi SQLite thành công, 9 lần trùng lúc Setup chạy và bị từ chối mã 32. Kết quả cần lặp trên đúng EXE cuối. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47270941199/job/144833099500)
- LC-33 đạt trong phạm vi FSC RC2 QA sau kiểm độc lập hai job Windows trên `3bd30d5`. Ma trận hiện có 188 PASS, 10 PARTIAL và 7 N/A. LC-26 giữ PARTIAL vì nhánh batch P2 chưa duyệt và chưa có quyết định loại nhánh này khỏi phạm vi nghiệm thu. [FSC Windows Chrome và Edge](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/actions/runs/47271331261)

## Ứng viên tích hợp kiểm lại mã 1117

- Windows Runner tái hiện lỗi khi `TEMP` dùng đường dẫn Windows dạng ngắn. Sau khi chuẩn hóa cùng cách ở Setup và journal, cài mới im lặng thoát 0 và kiểm tra thấy EXE đã cài. Đã đưa bản sửa và hồi quy alias vào PR #237. [Windows tái kiểm](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271655354)
- Ứng viên `c69258f35193d8f9442566300d80814fb5769616` chạy full CI chế độ verify và Setup GUI. Cổng Windows kiểm cài, mở màn cấp phép và gỡ trên đúng EXE policy production. Luồng nghiệp vụ và nâng cấp tự động tiếp tục trên bản QA với khóa thử. [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271987055) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271996077)

## Đối chiếu quy trình ban hành

- KCS phát hiện phép kiểm Setup QA trước đây có thể ghi đạt khi còn EXE nhưng Setup trả mã lỗi. PR #237 hiện yêu cầu thoát 0 ở cài mới, cài bản trước, cài đè và gỡ. Ứng viên `080178bfa11055c1f35bd2f42d2f6d96845a5a33` đã chạy kiểm định lại. [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47272510762)
- Lệnh ban hành yêu cầu SHA trên main, ID lượt kiểm định thành công và SHA-256 của đúng EXE đã được duyệt. Workflow tải lại artifact đã kiểm và đối chiếu SHA-256 trước khi tạo Release. BUILD_INFO ghi ID lượt dựng và ID artifact.
- Lương `c69258f` và FSC `52c713c` đã chạy trực tiếp hai phạm vi RC2, từ chối phát lại và kiểm lỗi ghi journal bằng khóa thử. Chrome và Edge Windows đều đạt trên đúng head FSC QA. [Bằng chứng FSC](https://github.com/saoluucvhak-pixel/HAK_APP_FSC/pull/125#issuecomment-7402122365)
- SHA hiện tại `0ab16310d462b27a77922ce8a3a31251ef3d5db9` ràng buộc lượt dựng được duyệt phải đến từ `main` của repository gốc. KCS rà soát độc lập cổng ban hành và kiểm tra 8 ca preflight. Setup GUI trên SHA này đã đạt. [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47272718000) · [Setup GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47272726930)

## Kiểm tra bổ sung từ KCS

- RC-34 đạt lại trên ứng viên `9292578bd6c4c7500cf7593aea770652f7199255` sau khi thêm xác nhận mật khẩu vào giao diện và IPC Install Admin RC2 QA. Kiểm thử giữ credential và hồ sơ Recovery khi xác nhận sai. Full CI đang chạy lại. [Bản sửa](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/9292578bd6c4c7500cf7593aea770652f7199255) · [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47274061995)
- TC-69 đạt 21/21 trên Windows với script cổng và dữ liệu API giả lập. Tất cả nhánh từ chối dừng trước tạo Release. Không tạo tag hoặc Release thật. [Windows QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47273995422/job/144843189638)
- TC-54, LC-23 và RC-44 giữ mở phần Company Admin. HAK V4 hiện đưa hồ sơ đã hết hạn về kích hoạt và từ chối đặt lại trong phiên đã hết hạn. Luồng QA Install Admin đặt lại được mà nghiệp vụ công ty vẫn khóa. Chờ quyết định về hành vi Company Admin khi hết hạn. [Ma trận](./HAK_ACCEPTANCE_MATRIX.md)

## Bằng chứng Windows bổ sung

- CI kiểm định trên `c69258f` đạt 7/7 và cổng phiên bản. Đã tải artifact 15813110615 và băm độc lập ZIP `6531848aea26160b240a1b42d5f64e9d644073efbedf77457055000e6176d495` và EXE `c24f231f55957d3bf6b5042e825599c01396c08e1f6cd5500a21769d7e7c8ffc`. EXE này thuộc checkpoint trước RC-34. [CI verify](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271987055) · [Artifact](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47271987055/artifacts/15813110615)
- Core Windows trên bộ cài chẩn đoán từ `0ab1631` đạt 16/16. Khi ngắt giữa cắt chuyển, phép thử xóa hai shortcut và đổi metadata gỡ cài rồi quan sát Setup tự phục hồi cả hai đường dẫn, registry, EXE cũ và SQLite. [Windows Stress](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47274375413/job/144844447419)
- Repair trên EXE QA từ `9292578` giữ installationId, giấy phép DPAPI và hạn dùng của hồ sơ đã kích hoạt. Ứng dụng mở lại trực tiếp sau Repair. Còn ca nâng cấp production đã cấp phép. [TC-08 QA](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47274288321/job/144844177802)

## Cập nhật điều phối 04/12/2026 — candidate cuối và kết quả

- **Candidate:** `9268504fddc0cd0c522ad7e326f1f184592b6764` (nhánh `qa/luong-2.1.43-acceptance`). CI #844, run `47287173715`, 7/7 job đạt, job ban hành bỏ qua. Artifact `15818983031`, EXE SHA-256 `6e4308e4062c9924e05001e17d553f5f615ab14469c63d49baef170bc7e4289f`.
- **LU-D07 (nhóm B):** thêm chế độ khôi phục khi giấy phép hết hạn (`main.js`, `main/license/runtime.js`, `ui/license.*`, `app-src/26-dang-nhap-nguoi-dung.js`). Không đăng nhập, không ghi nghiệp vụ, không gia hạn, không đổi đồng hồ. E2E `license-reset-expired.cjs` chạy trong CI; `o04-company-rc2-expired.cjs` chạy với HTML RC2 của FSC tại `a2410113` (run 47290454194).
- **Windows trên đúng EXE (nhóm A):** run 47290453888 đạt 16/16 core và 5/5 gui. Không dùng bản dựng chẩn đoán.
- **Chưa đóng:** TC-56/TC-66/LU-24/RC-59 (chờ phản hồi HAKA4 production), TC-50 (đề nghị DEFERRED), LC-26 (batch DEFERRED theo LU-D08), LC-40 (Chrome/Edge đạt bởi FSC, phần đối chiếu EXE cuối chờ), RC-60.
- **Số liệu:** 190 PASS, 8 PARTIAL, 7 N/A, tổng 205. Số liệu 188 và 184 cũ không còn hiệu lực.
- **Phân loại bằng chứng:** QA = khóa thử và runner cô lập; production-mode = EXE phát hành với khóa HAK công khai nhưng dữ liệu giả lập; production thật = chỉ khi có phản hồi HAKA4 thật (chưa có).

- **Cổng phiên bản (cập nhật tiếp):** CI #845 (`workflow_dispatch`, `release_mode=verify`) trên `9268504` đạt, bước kiểm tra phiên bản `success`, job ban hành bỏ qua. Artifact `15821037497`, EXE SHA-256 `2918fec13631f3fd265f9ca8d5a47eda6374c95256d780772018d4e4d3cb35fd`. TC-08 Repair có kích hoạt đạt trên cùng SHA (run 47291500961). Bản dựng chốt để ban hành vẫn phải dựng lại trên `main` và được chủ sở hữu duyệt SHA, run ID, artifact và checksum.

- **KCS độc lập (04/12, agent riêng, chưa phải KCS con người):** xác nhận cổng phiên bản #845, TC-30, TC-64, TC-08 và số đếm ma trận. Không xác nhận TC-54/LC-23/RC-44: chế độ direct còn truy cập khi hết hạn (F1), `store-save` thiếu kiểm giấy phép (F2), test ghi dùng baseSig sai. Đã sửa trong `f66ac33`; ba tiêu chí về PARTIAL (187 PASS / 11 PARTIAL / 7 N/A) đến khi CI và bằng chứng mới được lặp lại. Các EXE #844/#845 và yêu cầu HAK4 cũ không còn là mốc; sẽ ghim lại EXE của `f66ac33`.

- **Candidate cuối `f66ac3346006ffa074e94e6de30e671e3a3f9bac`:** CI #846 7/7 job đạt; CI #847 (`verify`) đạt gồm cổng phiên bản, artifact `15823072846`, EXE SHA-256 `7146b1fdbf0b637efd1fc0a52a9afb42cd73030f104ef21763521859e906bdb9`. Windows suite (run 47299603345), TC-08 Repair (47299603371) và RC2 E2E gồm ca hết hạn (47299603416) đạt trên đúng SHA. Ma trận 190 PASS / 8 PARTIAL / 7 N/A. Còn chờ: TC-56/TC-66/LU-24/RC-59 (phản hồi HAKA4 production), TC-50 và batch LC-26 (DEFERRED chờ duyệt), LC-40, RC-60, KCS lặp lại trên EXE `7146b1fd…`.

- **KCS độc lập lượt 2 (agent, chưa phải KCS con người) trên `f66ac33`:** xác nhận F1/F2 đã đóng, các log CI/Windows/RC2 và số đếm 190/8/7. Chỉnh câu chữ khôi phục dữ liệu (chỉ xác minh bằng đọc mã). Phát hiện 1b mức thấp: `store-list`/`store-read` trong `inRecovery()` đọc bản sao lưu trước đăng nhập khi kho hỏng và giấy phép hết hạn; ghi nhận là rủi ro còn lại, chờ quyết định có sửa (đổi SHA, phải lặp lại yêu cầu HAK4) hay chấp nhận.

- **TC-56 (04/12, 09:11 UTC):** phản hồi HAKA4 production thật (HAKSEAL1, phiên `bP6-1DFsXQKE`) được runner giải mã và kích hoạt thành công trên EXE `7146b1fd…` ([run 47299603349](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47299603349)). Bước so sánh dữ liệu cuối báo khác ở `auditlog`/`nguoidung` do đăng nhập ghi nhật ký và thời điểm đăng nhập; cần phép so sánh chính xác hơn. Phản hồi đã dùng một lần nên TC-66/LU-24/RC-59 cần một phản hồi mới trên EXE cuối (sau sửa KCS 1b).

- **Candidate cuối `b3ee256e56d6c35c3ed5e04157bbbbf1984f62b8` (04/12 09:45 UTC):** CI #848 7/7; CI #849 (`verify`) đạt gồm cổng phiên bản; artifact `15827068080`; EXE SHA-256 `d72a9dedbb020378458160115039b61956f18595c5134962133c93ceb318161a`. Trên đúng EXE: Windows suite [47309145554](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145554), TC-08 Repair [47309145561](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145561), RC2 E2E gồm ca hết hạn [47309145506](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145506) đều đạt. KCS 1b đã sửa; Recovery hết hạn chạy trên bản đóng gói Windows.
- **TC-50 và batch LC-26:** ghi `DEFERRED` theo ngoại lệ chủ sở hữu đã duyệt (LU-D03, LU-D07, LU-D08; Issue #234 comment 7403524905 và 7403705777). Phạm vi: HAKR1/HAKRA1 production OFF; production hiện hành và RC2 QA đã kiểm. Không tính là PASS.
- **[ĐÃ THAY THẾ bởi mục "Production upgrade" bên dưới] Production upgrade (đang chạy):** [run 47309145482](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145482), phiên `lX-QF_1_2QCp`, chờ tối đa 150 phút từ 09:45 UTC. Đường nâng cấp: stable 2.1.38 → 2.1.41 → kích hoạt thật → candidate (stable 2.1.38 không có HAK4). Bộ so sánh allowlist: chỉ cho `dangNhapLuc`, nhật ký mới thuộc {Đăng nhập, Đăng xuất, COMPANY_SYNC_BY_LICENSE}, `congty` chỉ đổi khi đồng bộ giấy phép; vẫn kiểm hash credential, vai trò, tài khoản khác, mọi bảng nghiệp vụ. TC-66, LU-24, RC-59, RC-60, LC-40 giữ PARTIAL đến khi run này xong.

- **KCS độc lập lượt 3 (agent, trên `b3ee256`):** xác nhận cổng phiên bản, ba run Windows/RC2 đúng EXE `d72a9ded…` (21 PASS, 0 FAIL), Recovery chạy trên bản đóng gói Windows, và comparator production chặt. Đã hạ TC-64 về PARTIAL (thiếu ca ngắt giữa giao dịch SQLite). Ghi nhận: (1) 1b chỉ đóng phần nội dung và danh sách sao lưu, siêu dữ liệu còn lộ; (2) kênh nhận HAKSEAL1 chưa lọc tác giả bình luận nên kẻ lạ có thể đăng bản mã giả làm run mất phản hồi thật (DoS, không lộ khóa; kích hoạt giả bị chặn bởi chữ ký production); sẽ vá sau khi run 47309145482 kết thúc để không làm lệch phiên đang chờ.

- **Production upgrade (04/12 09:43–09:53 UTC, [run 47309145482](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47309145482)):** 22/23 bước PASS trên EXE `d72a9ded…161a`: kích hoạt HAKA4 production thật, nâng cấp từ bản đã kích hoạt, so sánh allowlist đạt, giấy phép giữ nguyên byte, SQLite integrity ok. Bước thứ 23 (đọc tệp sao lưu) FAIL vì test phân tích bản sao lưu SQLite như JSON, nên Repair và rollback khi đã kích hoạt production không chạy. Không coi job FAIL là PASS toàn bộ; TC-66, LU-24 đóng theo các bước đã đạt, RC-59 giữ PARTIAL. Ma trận: 194 PASS / 2 DEFERRED / 2 PARTIAL (TC-64, RC-59) / 7 N/A.

## Tiến độ ứng viên 313a66f

| Cổng | Trạng thái hiện hành |
|---|---|
| G0–G2 | Kế thừa hồ sơ baseline, quyền nghiệp vụ và QA. TC-50 và LC-26 ghi DEFERRED theo ngoại lệ chủ sở hữu. |
| G3 | Checkpoint `ea2e0e8` đã qua chuỗi production cài đặt, nâng cấp, Repair và rollback. Còn kiểm Recovery hợp lệ, dữ liệu kỳ chốt/chứng từ đã có và đối chiếu đúng ứng viên mới. |
| G4 | CI chế độ verify và GUI đang kiểm đúng SHA `313a66fe064660f9df7457617ecab00e835f6bb5`. [CI #852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [CI #853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791) · [Setup GUI #40](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675) |
| G5 | Chờ KCS độc lập trên đúng ứng viên và kết luận nghiệm thu của chủ sở hữu. |

- Hai bản sửa thu hẹp dữ liệu trước xác thực. Khi giấy phép hết hạn, giao diện Recovery chỉ nhận bootstrap trống cần thiết. Với hồ sơ yêu cầu tài khoản, dữ liệu duyệt tạm ẩn tới khi xác thực. [Bản sửa bootstrap](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/5982b5a8b609355b89882cce67ead7b6cd2d8b38) · [Bản sửa đọc trước xác thực](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/313a66fe064660f9df7457617ecab00e835f6bb5)
- Chi tiết CI, màu nghiệm thu và phạm vi các lượt production kế thừa nằm trong [báo cáo tuân thủ](./HAK_CONFORMANCE_REPORT.md) và [ma trận](./HAK_ACCEPTANCE_MATRIX.md).
- Stable, tag và ban hành giữ nguyên trạng thái điều phối GitHub. PR #237 là bản nháp. [PR #237](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/237) · [Biên bản bàn giao](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7409431037)

### KCS cập nhật 04/12/2026 — ứng viên 313a66f

Setup GUI #40 **FAIL**, case cập nhật app tại `tests/e2e/setup-gui.ps1:100` (title `Kích hoạt` không khớp HAK); journal và build QA đạt. CI #852/#853 còn Electron E2E. G4 chưa đạt; G3/G5 chưa chốt. Không chuyển bằng chứng checkpoint ea2e0e8 sang SHA mới. Xem [TEST_RESULTS](./TEST_RESULTS.md) và [job GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036675/job/145003685116). Giữ nguyên ngoại lệ đã duyệt, không merge/tag/publish.


### KCS hiện hành — candidate `ae46332`
- Đếm trực tiếp 205 dòng ma trận: 194 PASS, 2 PARTIAL (TC-56, RC-59), 2 DEFERRED (TC-50, LC-26), 7 N/A. Đây là checkpoint, không phải nghiệm thu SHA cuối.
- CI #852/#853 trên `313a66f`: cả 7 nhóm kiểm định thành công, publish skipped. [852](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322026530) · [853](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47322036791).
- GUI #42 trên `ae46332` SUCCESS; CI #855 còn hai nhóm Electron đang chạy. [GUI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259) · [CI](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261).
- Các số liệu checkpoint trước trong tài liệu là lịch sử, không dùng thay trạng thái hiện hành. TC-64 PASS tại checkpoint đã kiểm; không chuyển bằng chứng EXE sang SHA mới. TC-56/RC-59 còn thiếu reset production thành công; HAKR1/HAKRA1 production OFF. G4/G5 chưa đóng; không merge/tag/publish.


### Harness production tiếp quản 04/12/2026 — pin `ae46332` (bằng chứng TC-56/RC-59: run 47335029505)

- Harness `claude/lucid-johnson-cbg4sg` còn pin candidate cũ `ea2e0e8`; đã pin lại `ae463321`, CI #855 (run `47324629261`), artifact `15837563155`, EXE SHA256 `b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282`. Commit harness `1244879`, `413febd`, `e3a2f6d`, `a19d2a2`.
- Fixture mới `tests/fixtures/production-baseline.js`: mọi bảng áp dụng có dữ liệu; kỳ 08/2026 (chốt, mở chốt có lý do, chốt lại) và 09/2026 tạo bằng luồng chốt kỳ nghiệp vụ. Tiền cơm: `tiencom` là bảng Suất cơm đang dùng, tách khỏi công CC; tiền cơm = (công CC + suất riêng + suất bổ sung) × đơn giá HT; dòng trùng ngày CC chưa đánh dấu Suất bổ sung bị báo và không tính.
- Preflight Windows (không cần chủ sở hữu) run `47332611041`: 36 kiểm tra PASS, dữ liệu giữ nguyên qua 2.1.38 → 2.1.41 → candidate chưa kích hoạt. RC2 recovery `47332226051`, TC-08 Repair `47332226079`, Windows upgrade gates `47332226102` PASS trên pin mới.
- Lượt production đầy đủ đầu tiên `47333006346` bị hủy: bình luận HAKSEAL1 bị chân trang tự động của công cụ đăng bình luận làm regex khớp-toàn-bộ từ chối (sửa ở `88c9f7e`, chỉ chấp nhận đúng chân trang đó). Lượt chạy lại [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) trên `88c9f7e` kết thúc **success: 106 PASS, 0 FAIL** với ba phản hồi production niêm phong (kích hoạt; Recovery trước nâng cấp; Recovery sau nâng cấp). TC-56 và RC-59 chuyển **PASS**; ma trận 196 PASS, 0 PARTIAL, 2 DEFERRED, 7 N/A. Chờ KCS độc lập xác nhận; G5 chưa đóng, không merge/tag/publish.
- Ghi chú KCS: CI #855 chạy theo sự kiện pull request nên bản dựng dùng merge-ref (`b8a594ea…`, nay không còn truy lại được). Chênh lệch giữa `qa/luong-2.1.43-acceptance` và nhánh hồ sơ chỉ nằm trong `docs/`, nên mã nguồn giống `ae46332`; EXE vẫn là bản đã kiểm hash độc lập.

## Tiến độ tiếp quản PR #240 — EXE #882 (06/12/2026)

| Cổng | Trạng thái | Căn cứ |
|---|---|---|
| **G0–G2** | **ĐẠT** (có 2 ngoại lệ đã duyệt) | Giữ nguyên TC-50, LC-26 (`DEFERRED`) và 7 N/A; databaseId (`legacy-root`/UUID), installationId độc lập, Year Archive (15/15 unit + 13/13 E2E) đã đối chiếu đầy đủ. |
| **G3** | **ĐẠT** | Run production [47598553768](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47598553768) trên EXE #882 (`c0d21cc9…4a54e`): **106 PASS / 0 FAIL** (2.1.38 → 2.1.41 → #882, kích hoạt production, Recovery trước/sau nâng cấp, Repair, rollback, tái cài, giữ kỳ chốt 08/09/2026 và chứng từ). |
| **G4** | **ĐẠT** | CI #882 ([47520892999](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520892999)), CI #881 ([47520889263](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520889263)), CI #883 ([47603075408](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47603075408)), GUI #51 ([47520895260](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47520895260)), TC-68 SIGKILL thật 47/47 ([47516405529](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47516405529)), kiểm thử cục bộ trên `44baf4d` đạt **1.800/1.800** (`0` fail, `0` skip). |
| **G5** | **KCS_PASS — Chờ O07/O08** | Đã lập [KCS_RELEASE_FINAL_REPORT_2.1.43.md](./KCS_RELEASE_FINAL_REPORT_2.1.43.md). Chờ phê duyệt hợp nhất PR #240 và kích hoạt lệnh ban hành thủ công trên `main`. |

## Hậu kiểm Production `2.1.43` (#885) & Bản vá PR #241 (#898) — 06/12/2026

- **Production `2.1.43` (EXE `#885`, `main` `26334c6`, CI `47608855892`, artifact `15971505962`, SHA-256 `1283771b…f1b`):** Kiểm định Windows có `HAKA4` + `.haksetup` (`qa=false`) đạt **79 PASS / 0 FAIL / 2 nhóm BLOCKED** (`32` assertion Recovery `HAKA4`), `TC-68` Full Restore qua SQLite thật đạt; **`TC-47` FAIL** (chưa chặn đầy đủ đọc/ghi/job nền khi hết hạn giữa phiên). Không lấy `196/205` hay `106` ca của `#882` thay cho `#885`.
- **Ứng viên PR `#241` (EXE `#898`, `44476ae`, CI `47633380150`, artifact `15981508412`, SHA-256 `22c8860d…829`):** CI `47633380150` đạt `7/7` (`publish-release` skipped), `QA mid-session expiry` (`47633376083`, `47633380126`) đạt; kiểm định Windows có `HAKA4` + `.haksetup` (`qa=false`) trên đúng EXE `#898` đạt **79/79 PASS** (`direct`, `chain`, Repair, Rollback `2.1.41`, Reinstall, Uninstall/Reinstall, `TC-68` Full Restore) **+ 40/40 PASS** Recovery `TC-56`/`RC-59` trước & sau nâng cấp (`0 FAIL`, `0 BLOCKED`). *(`#897` `6bafd3b`, `d61f33bc…` giữ là bằng chứng riêng.)*
- **PR tồn đọng & KCS độc lập:** `#233`, `#236`, `#237`, `#238`, `#239` đã cũ/bị thay thế. `core/`/`engine.js`/`hr.js` 0 diff (`25 LU` nguyên vẹn); giữ `TC-50`, `LC-26` `DEFERRED`, `7 N/A`, `LU-D17A/B`. **KCS_PASS — sẵn sàng trình Chủ sở hữu quyết định `O07/O08`.**


## Bổ sung 2.1.44 — gói nghiệm thu Windows QA độc lập và phân loại phụ thuộc (PR #242)
- **Gói `HAK_LUONG_WINDOWS_QA.zip`** (START_QA.cmd, RUN_QA.ps1, VERIFY_INSTALLER.ps1, COLLECT_EVIDENCE.ps1, QA_CHECKLIST.html, README_QA_VI.md, dữ liệu giả lập, `expected/EXPECTED_RESULTS.json`, `MANIFEST.sha256.txt`, Playwright đóng gói sẵn, harness production @302d78cf với kênh cục bộ): dựng bởi workflow `qa-windows-package.yml`; chạy sạch trên Windows runner theo đường chủ sở hữu (Windows PowerShell 5.1, không cần Node/Git/Token). Cách ly: dừng nếu thấy dữ liệu/ứng dụng HAK có sẵn; không tắt Defender/SmartScreen/UAC.
- **Phân loại phụ thuộc theo từng tiêu chí:** `docs/QA_GAP_BY_CRITERION_2144.md`. Ma trận hiện có **205** tiêu chí (+ quyết định LU-D01…D08); không có bảng 210 dòng — không tự thêm. Điều kiện chặn còn lại là **phản hồi cấp phép production do chủ sở hữu ký**, không phải “thiếu máy”.
- Trạng thái 205 tiêu chí **không đổi**; nhóm C và PASS production của TC-47/LU-D07(TC-54, LC-23, RC-44)/TC-68 vẫn **BLOCKED_ENV** cho tới khi chạy trên EXE công khai 2.1.44 (`46419cd4…8b8d`).

## Bổ sung rà soát bảo mật Web App và dependency — 12/12/2026

- Báo cáo [SECURITY_REVIEW_2026-12-12.md](./SECURITY_REVIEW_2026-12-12.md) ghi nhận cấu hình source Apps Script là `ANYONE_ANONYMOUS` + `USER_DEPLOYING`, các RPC đọc/ghi, xử lý lỗi và upload. Chưa xác định deployment nào đang chạy. **Chờ chủ sở hữu chọn archive deployment cũ sau khi xác minh không còn người dùng, hoặc giữ dịch vụ và duyệt kế hoạch harden trước deployment mới.** Không sửa handler, quyền hay deployment trước quyết định.
- Nhánh `fix/bao-mat-webapp-luong-2026-12-12` nâng Electron `45.3.2` lên `45.7.0`, giữ `electron-builder@26.18.0` và cập nhật dependency bắc cầu có cảnh báo. Bản build NSIS đã chạy thành công; bộ cài không ký số trong môi trường kiểm tra. Kết quả test/lint/audit cuối cùng ghi trong báo cáo sau vòng xác minh.
- Kiểm kê 34 remote branch khác `main`, bao gồm nhóm evidence audit, QA Windows/TC-18, các PR #238/#239 đã đóng và cặp branch trùng tree. Không cherry-pick/xóa branch. Đề xuất cấu trúc repo chỉ ở mức tài liệu; không xóa/di chuyển thư mục, giữ `ci/quality-python/`, archive `docs/releases/`, `LU-D01..D08`, `TC-50`/`LC-26` `DEFERRED`.
- Ma trận 205 mục không đổi; dependency audit không tự đóng tiêu chí nghiệp vụ nào. Chưa merge, tag/release hoặc deploy Apps Script.

## Quyết định Web App Apps Script cũ — 14/12/2026

- Chủ sở hữu chọn phương án **A** trong [SECURITY_REVIEW_2026-12-12.md](./SECURITY_REVIEW_2026-12-12.md): không còn dùng web app lương cũ trên Google.
- Mã nguồn Apps Script (`*.gs`, `index.html`, `appsscript.json`) chuyển từ gốc repo vào `legacy/apps-script-web-cu/`; `webapp.access` đổi sang `MYSELF`; các handler `gui*` không còn trả stack trace về client (ghi `console.error`). Kiểm tra: `npm run test:gs` (job `consolidation`).
- Repo không chứa deployment ID/URL nên việc archive deployment đang chạy do chủ sở hữu thực hiện trong Apps Script (**Deploy → Manage deployments → Archive**), theo hướng dẫn tại `legacy/apps-script-web-cu/README.md`.
- Ma trận 205 tiêu chí không đổi; không đụng app Electron, công thức lương hay bộ cài.
