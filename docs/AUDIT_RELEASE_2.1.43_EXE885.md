# Hậu kiểm độc lập LƯƠNG 2.1.43 — EXE phát hành / #885

**Trạng thái: đang hậu kiểm, chưa xác nhận 106 assertion production.** Không phát hiện sai lệch provenance; chưa kết luận lỗi ứng dụng từ khoảng trống kiểm thử.

## Bằng chứng đo trực tiếp

- Main `26334c67440dbb33a9523eb9b8b0ef6c8c464471`, Windows `47608855892` (#885), artifact `15971505962`. EXE tải từ Release và EXE trích riêng từ ZIP artifact đều **142.413.029 byte**, so từng byte giống nhau. SHA-256 cả hai: `1283771b90b1ec8065b7f3c3849f3c2d70c9152fef4c761863b320fe1f361f1b`. SHA-256 ZIP: `66630e5f21dc480e654088f67d861170b14797ea96c31be9179ef93a1352df3f`.
- Tải riêng BUILD_INFO.json và SHA256SUMS.txt. Đối chiếu tên EXE, digest, commit, run, artifact: **PASS**.
- [Windows #885](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145956819450) dùng đúng EXE công khai cho cài NSIS im lặng, mở màn kích hoạt, từ chối khóa thử, gỡ executable. Bộ kiểm đầy đủ 36/36 và 35/35 dùng dist-qa; không kế thừa sang production.
- [Lượt Windows hậu kiểm](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612284561) dùng đúng EXE công khai, không build hoặc phát hành lại. Đây là smoke không kích hoạt, không thay cho 106 assertion.
- [Unit/source #885](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953646618), [Windows Electron/source](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953946990), [IPC source](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953947080). Mã ca unit trong sổ bên dưới là thứ tự assertion trong log, không phải ID tiêu chí.

## Cổng chưa đạt bằng chứng

1. Harness 106 phải ghim v2.1.38 bằng tag, không dùng Latest; khoanh New, Update, Repair, Uninstall/Reinstall, rollback theo từng fixture và giữ dữ liệu, tài khoản, giấy phép, installId. Chỉ chạy ca cần kích hoạt trên Windows cách ly với fixture/cấp phép hợp lệ qua kênh được duyệt.
2. TC-68: kiểm điểm kill Windows được quan sát từ runner độc lập; exit khác 0 không đủ. Từng pha phải chứng minh replay/rollback thật qua app và SQLite, đối chiếu checksum từng chứng từ/OCR/hồ sơ năm, số liệu nghiệp vụ và cách ly công ty.
3. TC-47/LU-D07: phiên thực sự hoạt động trước hết hạn; xác nhận không đọc/ghi nghiệp vụ sau hết hạn qua IPC và SQLite không đổi sau thao tác bị chặn; kiểm luồng đặt lại mật khẩu hợp lệ riêng.
4. TC-50 và LC-26 giữ nguyên ngoại lệ; HAKR1/HAKRA1 production OFF. Không thay bộ cài đã phát hành.

## Sổ đối chiếu 205 tiêu chí

Cột lịch sử chép từ ma trận tại main (196 PASS, 7 N/A, 2 DEFERRED), **không phải kết luận hậu kiểm**. Mỗi dòng không có assertion kiểm được ghi rõ là chưa đối chiếu; không dùng một test gắn nhãn LU-01..25 để xác nhận tất cả LU.

| ID | Tiêu chí | Lịch sử | KCS độc lập đợt này |
|---|---|---|---|
| TC-01 | 3 công ty, mở tuần tự | PASS | Chưa đối chiếu assertion độc lập. |
| TC-02 | HAKA4 A nạp B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-03 | MST 13 số và 10-3 trùng | PASS | Chưa đối chiếu assertion độc lập. |
| TC-04 | License A hết hạn | PASS | Chưa đối chiếu assertion độc lập. |
| TC-05 | Lùi clock A rồi mở B; migration clock | PASS | Chưa đối chiếu assertion độc lập. |
| TC-06 | Gia hạn khác MST/product | PASS | Chưa đối chiếu assertion độc lập. |
| TC-07 | Hủy/lỗi gia hạn | PASS | Chưa đối chiếu assertion độc lập. |
| TC-08 | Update/repair thông thường | PASS | Chưa đối chiếu assertion độc lập. |
| TC-09 | IPC/native gọi thẳng bằng entry/view | PASS | Chưa đối chiếu assertion độc lập. |
| TC-10 | Disable/xóa/hạ quyền admin cuối | PASS | Chưa đối chiếu assertion độc lập. |
| TC-11 | Restore khác MST | PASS | Chưa đối chiếu assertion độc lập. |
| TC-12 | Restore khác product | PASS | Chưa đối chiếu assertion độc lập. |
| TC-13 | Crash từng pha migration | PASS | Chưa đối chiếu assertion độc lập. |
| TC-14 | Crash từng pha renewal | PASS | Chưa đối chiếu assertion độc lập. |
| TC-15 | Migration lặp lại | PASS | Chưa đối chiếu assertion độc lập. |
| TC-16 | Switch khi backup/OCR/import/sync | PASS | Chưa đối chiếu assertion độc lập. |
| TC-17 | Form chưa lưu | PASS | Chưa đối chiếu assertion độc lập. |
| TC-18 | Rút ổ dữ liệu ngoài | PASS | Chưa đối chiếu assertion độc lập. |
| TC-19 | Hết dung lượng khi backup/move/restore | PASS | Chưa đối chiếu assertion độc lập. |
| TC-20 | Path chồng lấn giữa hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-21 | Traversal/junction/symlink/UNC/case | PASS | Chưa đối chiếu assertion độc lập. |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | PASS | Chưa đối chiếu assertion độc lập. |
| TC-23 | Đăng ký lại tombstone | PASS | Chưa đối chiếu assertion độc lập. |
| TC-24 | Browser storage/temp/drafts | PASS | Chưa đối chiếu assertion độc lập. |
| TC-25 | Google Sheets/OAuth | N/A | N/A theo hồ sơ; không tính là PASS. |
| TC-26 | Excel template A/B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-27 | Build NSIS -WX | PASS | Chưa đối chiếu assertion độc lập. |
| TC-28 | Silent install/argv/log | PASS | Chưa đối chiếu assertion độc lập. |
| TC-29 | Regression nghiệp vụ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | PASS | Chưa đối chiếu assertion độc lập. |
| TC-31 | Launcher chưa auth, entry thao tác license | PASS | Chưa đối chiếu assertion độc lập. |
| TC-32 | Single và chuyển account mode | PASS | Chưa đối chiếu assertion độc lập. |
| TC-33 | Reset mật khẩu A bằng recovery B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-34 | Gói backup hỏng/traversal/schema mới | PASS | Chưa đối chiếu assertion độc lập. |
| TC-35 | DB cùng MST khác databaseId | PASS | Chưa đối chiếu assertion độc lập. |
| TC-36 | DB chưa rõ binding | PASS | Chưa đối chiếu assertion độc lập. |
| TC-37 | Move qua volume, crash giữa copy | PASS | Chưa đối chiếu assertion độc lập. |
| TC-38 | Hai tiến trình truy cập cùng DB | PASS | Chưa đối chiếu assertion độc lập. |
| TC-39 | Registry hỏng hoặc lockout file lỗi | PASS | Chưa đối chiếu assertion độc lập. |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | PASS | Chưa đối chiếu assertion độc lập. |
| TC-41 | License optional rỗng/required thiếu | PASS | Chưa đối chiếu assertion độc lập. |
| TC-42 | Downgrade schema không hỗ trợ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-43 | Worker timeout khi switch | PASS | Chưa đối chiếu assertion độc lập. |
| TC-44 | Quản trị bản cài không có admin hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-45 | Khác MST đối tác trên phiếu cân | N/A | N/A theo hồ sơ; không tính là PASS. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-47 | License hết hạn giữa phiên | PASS | Không đủ: nguồn khởi chạy sau khi giấy phép đã hết hạn; chưa có SQLite bất biến trên phiên đang hoạt động. |
| TC-48 | Fault injection registry commit, audit fail | PASS | Chưa đối chiếu assertion độc lập. |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-50 | Quên mật khẩu quản trị bản cài | DEFERRED | Giữ nguyên ngoại lệ đã duyệt. |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | PASS | Chưa đối chiếu assertion độc lập. |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | PASS | Chưa đối chiếu assertion độc lập. |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | PASS | Chưa đối chiếu assertion độc lập. |
| TC-54 | Reset khi lockout hoặc license hết hạn | PASS | Chưa đối chiếu assertion độc lập. |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | PASS | Chưa đối chiếu assertion độc lập. |
| TC-56 | E2E app và CapPhep chính thức | PASS | Bằng chứng production lịch sử #882; chưa chạy 106 trên EXE phát hành. |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | PASS | Chưa đối chiếu assertion độc lập. |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | PASS | Chưa đối chiếu assertion độc lập. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | PASS | Chưa đối chiếu assertion độc lập. |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | PASS | Chưa đối chiếu assertion độc lập. |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | PASS | Chưa đối chiếu assertion độc lập. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-63 | Crash trong migration account và lockout | PASS | Chưa đối chiếu assertion độc lập. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | PASS | Chưa đối chiếu assertion độc lập. |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PASS | Chưa đối chiếu assertion độc lập. |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | PASS | Nguồn/QA và EXE khác không thay cho nâng cấp đã kích hoạt trên EXE phát hành. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | PASS | Không đủ: harness trực tiếp dùng JSON, điều kiện exit Windows quá rộng; chưa kiểm từng pha qua app + SQLite. |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | PASS | Chưa đối chiếu assertion độc lập. |
| TC-70 | Build QA và production | PASS | Chưa đối chiếu assertion độc lập. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | PASS | Chưa đối chiếu assertion độc lập. |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | PASS | Chưa đối chiếu assertion độc lập. |
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | PASS | Chưa đối chiếu assertion độc lập. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-03 | Sai product/machine/request: không kích hoạt | PASS | Chưa đối chiếu assertion độc lập. |
| LC-04 | Product ngoài danh mục: không ký | PASS | Chưa đối chiếu assertion độc lập. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | PASS | Chưa đối chiếu assertion độc lập. |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | PASS | Chưa đối chiếu assertion độc lập. |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | PASS | Chưa đối chiếu assertion độc lập. |
| LC-08 | Đổi tên cùng MST giữ lịch sử | PASS | Chưa đối chiếu assertion độc lập. |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | PASS | Chưa đối chiếu assertion độc lập. |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-15 | Hủy/lỗi update giữ license cũ | PASS | Chưa đối chiếu assertion độc lập. |
| LC-16 | Upgrade thông thường theo policy giữ license | PASS | Chưa đối chiếu assertion độc lập. |
| LC-17 | Cấp lại từng hồ sơ; lỗi một không chặn hồ sơ khác | PASS | Chưa đối chiếu assertion độc lập. |
| LC-18 | Reset admin công ty thành công, không đổi license | PASS | Chưa đối chiếu assertion độc lập. |
| LC-19 | Reset admin bản cài không mở dữ liệu công ty | PASS | Chưa đối chiếu assertion độc lập. |
| LC-20 | Reset sai scope/MST/account/product/binding/request: từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-21 | Recovery hết hạn, giả mạo, phát lại: từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-22 | Crash/hủy reset: trạng thái nhất quán | PASS | Chưa đối chiếu assertion độc lập. |
| LC-23 | Reset khi lockout/hết hạn: không bypass license | PASS | Chưa đối chiếu assertion độc lập. |
| LC-24 | Reset thu hồi session đích, giữ tài khoản khác | PASS | Chưa đối chiếu assertion độc lập. |
| LC-25 | Tự khóa, khóa tay, reload: cần xác thực lại (CapPhep) | PASS | Chưa đối chiếu assertion độc lập. |
| LC-26 | Re-auth cho reset/export vault/đổi password/batch (CapPhep) | DEFERRED | Giữ nguyên ngoại lệ đã duyệt. |
| LC-27 | Đổi mật khẩu vault giữ fingerprint, pass cũ không mở vault mới | PASS | Chưa đối chiếu assertion độc lập. |
| LC-28 | Restore .hakkey cũ hợp lệ; sai pass/key/file lỗi bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-29 | Không sinh key mới âm thầm khi mất browser storage | PASS | Chưa đối chiếu assertion độc lập. |
| LC-30 | Sổ phát hành có journal; lỗi ghi sổ không báo thành công | PASS | Chưa đối chiếu assertion độc lập. |
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | PASS | Chưa đối chiếu assertion độc lập. |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | PASS | Chưa đối chiếu assertion độc lập. |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | PASS | Chưa đối chiếu assertion độc lập. |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | PASS | Chưa đối chiếu assertion độc lập. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | PASS | Chưa đối chiếu assertion độc lập. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | PASS | Chưa đối chiếu assertion độc lập. |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | PASS | Chưa đối chiếu assertion độc lập. |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | PASS | Chưa đối chiếu assertion độc lập. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | PASS | Chưa đối chiếu assertion độc lập. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume | PASS | Chưa đối chiếu assertion độc lập. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ | PASS | Chưa đối chiếu assertion độc lập. |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 đạt; capability lạ bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy | PASS | Chưa đối chiếu assertion độc lập. |
| LU-01 | Cách ly dữ liệu lương A/B/C | PASS | Chưa đối chiếu assertion độc lập. |
| LU-02 | Cách ly hồ sơ nhân sự/hợp đồng | PASS | Chưa đối chiếu assertion độc lập. |
| LU-03 | Bảo vệ CCCD/MST cá nhân/STK | PASS | Chưa đối chiếu assertion độc lập. |
| LU-04 | Bảy vai trò | PASS | Chưa đối chiếu assertion độc lập. |
| LU-05 | Quyền đọc từng phân hệ | PASS | Chưa đối chiếu assertion độc lập. |
| LU-06 | Chấm công | PASS | SOURCE #885: attendance-review 20/20; công lễ bù theo Đại Hiệp/tổ, unit 220–221. |
| LU-07 | Sản lượng và phân bổ | PASS | Chưa đối chiếu assertion độc lập. |
| LU-08 | Lương thời gian | PASS | SOURCE #885: ca có lương sản phẩm, thời gian chỉ tính phép, unit 331; phạm vi hẹp. |
| LU-09 | Lương sản phẩm | PASS | SOURCE #885: lương sản phẩm và ngưỡng bậc thang, unit 203–219 và 331. |
| LU-10 | Tăng ca | PASS | Chưa đối chiếu assertion độc lập. |
| LU-11 | Công thức tùy chỉnh | PASS | Chưa đối chiếu assertion độc lập. |
| LU-12 | Thưởng/phụ cấp/phúc lợi | PASS | SOURCE #885: tiền cơm MEAL-01/03 và điều kiện kỳ chốt, unit 805/807/1035; không đại diện cả nhóm. |
| LU-13 | Tạm ứng | PASS | Chưa đối chiếu assertion độc lập. |
| LU-14 | Thuế TNCN | PASS | SOURCE #885: các chế độ thuế, unit 342–343; không đại diện toàn bộ biểu mẫu/đối chiếu. |
| LU-15 | Bảo hiểm | PASS | SOURCE #885: BH 10,5%, unit 341; không đại diện mọi trường hợp. |
| LU-16 | Kỳ đã chốt | PASS | SOURCE #885: unit 201–202 kiểm snapshot/rollback; Windows 5/5 xem công kỳ chốt. |
| LU-17 | Mở lại kỳ | PASS | SOURCE #885: unit 201–202 kiểm snapshot/rollback; Windows 7/7 bảo vệ phụ lục kỳ chốt. |
| LU-18 | Nhập Excel | PASS | Chưa đối chiếu assertion độc lập. |
| LU-19 | OCR | PASS | Chưa đối chiếu assertion độc lập. |
| LU-20 | Thanh toán lương | PASS | Chưa đối chiếu assertion độc lập. |
| LU-21 | Phiếu/bảng lương/báo cáo | PASS | Chưa đối chiếu assertion độc lập. |
| LU-22 | Lưu trữ/khôi phục năm | PASS | SOURCE #885: Windows year-archive 13/13 (phục hồi có kiểm soát và kỳ chốt bất biến). |
| LU-23 | Backup mã hóa và binding | PASS | Chưa đối chiếu assertion độc lập. |
| LU-24 | Cài đè production | PASS | Chưa kiểm hoạt hóa trên EXE phát hành. Bằng chứng #882 không chuyển phạm vi. |
| LU-25 | Đối chiếu tổng lương | PASS | Test mang tên LU-01..25 không đối chiếu đủ giá trị gross/BH/TNCN/net; cần mapping expected riêng. |
| RC-01 | Request hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-02 | Response hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-03 | Sai chữ ký | PASS | Chưa đối chiếu assertion độc lập. |
| RC-04 | Sai khóa ghim | PASS | Chưa đối chiếu assertion độc lập. |
| RC-05 | Sai signature domain | PASS | Chưa đối chiếu assertion độc lập. |
| RC-06 | Sửa purpose | PASS | Chưa đối chiếu assertion độc lập. |
| RC-07 | Sửa scope | PASS | Chưa đối chiếu assertion độc lập. |
| RC-08 | Sửa request ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-09 | Encoding không hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-10 | Payload vượt giới hạn | PASS | Chưa đối chiếu assertion độc lập. |
| RC-11 | Sai Product ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-12 | Sai Machine binding | PASS | Chưa đối chiếu assertion độc lập. |
| RC-13 | Sai Installation ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-14 | Sai Company ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-15 | Sai MST | PASS | Chưa đối chiếu assertion độc lập. |
| RC-16 | Sai Account ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | PASS | Chưa đối chiếu assertion độc lập. |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | PASS | Chưa đối chiếu assertion độc lập. |
| RC-19 | Response app A dùng cho app B | PASS | Chưa đối chiếu assertion độc lập. |
| RC-20 | HAKA4 thông thường dùng để reset | PASS | Chưa đối chiếu assertion độc lập. |
| RC-21 | Request hết hạn (24h) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-22 | Response hết hạn (15m) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-23 | Response phát lại | PASS | Chưa đối chiếu assertion độc lập. |
| RC-24 | Request cũ sau khi tạo request mới | PASS | Chưa đối chiếu assertion độc lập. |
| RC-25 | Hai lần submit đồng thời | PASS | Chưa đối chiếu assertion độc lập. |
| RC-26 | Lùi đồng hồ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-27 | Mất file clock | PASS | Chưa đối chiếu assertion độc lập. |
| RC-28 | Khởi động lại trong phiên recovery | PASS | Chưa đối chiếu assertion độc lập. |
| RC-29 | Hủy recovery | PASS | Chưa đối chiếu assertion độc lập. |
| RC-30 | Response cho tài khoản đã xóa | PASS | Chưa đối chiếu assertion độc lập. |
| RC-31 | Reset admin hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-32 | Mật khẩu cũ sau reset | PASS | Chưa đối chiếu assertion độc lập. |
| RC-33 | Mật khẩu mới không hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-34 | Xác nhận mật khẩu không khớp | PASS | Chưa đối chiếu assertion độc lập. |
| RC-35 | Crash trước commit | PASS | Chưa đối chiếu assertion độc lập. |
| RC-36 | Crash sau commit | PASS | Chưa đối chiếu assertion độc lập. |
| RC-37 | Lỗi ghi journal | PASS | Chưa đối chiếu assertion độc lập. |
| RC-38 | Hết dung lượng | PASS | Chưa đối chiếu assertion độc lập. |
| RC-39 | Journal hỏng | PASS | Chưa đối chiếu assertion độc lập. |
| RC-40 | Reset tài khoản A | PASS | Chưa đối chiếu assertion độc lập. |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | PASS | Chưa đối chiếu assertion độc lập. |
| RC-42 | Gọi IPC trực tiếp | PASS | Chưa đối chiếu assertion độc lập. |
| RC-43 | Renderer tự khai admin | PASS | Chưa đối chiếu assertion độc lập. |
| RC-44 | Reset khi license hết hạn | PASS | Chưa đối chiếu assertion độc lập. |
| RC-45 | Reset khi lockout | PASS | Chưa đối chiếu assertion độc lập. |
| RC-46 | Reset thành công | PASS | Chưa đối chiếu assertion độc lập. |
| RC-47 | Reset Install Admin | PASS | Chưa đối chiếu assertion độc lập. |
| RC-48 | Reset không đổi account mode | PASS | Chưa đối chiếu assertion độc lập. |
| RC-49 | So sánh license trước/sau | PASS | Chưa đối chiếu assertion độc lập. |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | PASS | Chưa đối chiếu assertion độc lập. |
| RC-51 | Product chưa đăng ký | PASS | Chưa đối chiếu assertion độc lập. |
| RC-52 | Chưa xác minh quyền yêu cầu (License Center) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-53 | Vault chưa xác thực lại (License Center) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-54 | Lỗi ghi sổ phát hành (License Center) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-55 | Golden fixture HAK V4 | PASS | Chưa đối chiếu assertion độc lập. |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-57 | E2E License Center RC2 ↔ app | PASS | Chưa đối chiếu assertion độc lập. |
| RC-58 | Production artifact | PASS | Chưa đối chiếu assertion độc lập. |
| RC-59 | Nâng cấp từ bản production trước | PASS | Bằng chứng production lịch sử #882; chưa có trên đúng EXE phát hành. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | PASS | Chưa đối chiếu assertion độc lập. |
