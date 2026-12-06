# Hậu kiểm độc lập LƯƠNG 2.1.43 — EXE phát hành / #885

**Trạng thái: CHƯA ĐỦ ĐIỀU KIỆN NGHIỆM THU CUỐI — phát hiện 1 lỗi sản phẩm (chặn đọc giữa phiên TC-47/LU-D07, đã mở Draft PR #241) và còn thiếu phiên cấp phép QA trên đúng EXE phát hành `v2.1.43` (`1283771b...1f1b`).** Không phát hiện sai lệch provenance.

## Bằng chứng đo trực tiếp

- Main `26334c67440dbb33a9523eb9b8b0ef6c8c464471`, Windows `47608855892` (#885), artifact `15971505962`. EXE tải từ Release và EXE trích riêng từ ZIP artifact đều **142.413.029 byte**, so từng byte giống nhau. SHA-256 cả hai: `1283771b90b1ec8065b7f3c3849f3c2d70c9152fef4c761863b320fe1f361f1b`. SHA-256 ZIP: `66630e5f21dc480e654088f67d861170b14797ea96c31be9179ef93a1352df3f`.
- Tải riêng BUILD_INFO.json và SHA256SUMS.txt. Đối chiếu tên EXE, digest, commit, run, artifact: **PASS**.
- [Windows #885](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145956819450) dùng đúng EXE công khai cho cài NSIS im lặng, mở màn kích hoạt, từ chối khóa thử, gỡ executable. Bộ kiểm đầy đủ 36/36 và 35/35 dùng dist-qa; không kế thừa sang production.
- [Lượt Windows hậu kiểm](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612284561) dùng đúng EXE công khai, không build hoặc phát hành lại. Job `145964428842` **PASS**: New NSIS, mở màn kích hoạt, từ chối khóa thử, Uninstall. Không thay cho 106 assertion.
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
| TC-01 | 3 công ty, mở tuần tự | PASS | U (`multi-company.test.js`, `A→B→C→A` + `databaseId` UUID/`legacy-root` + `47608855892` #838), W (`47613043655` 10/10 UI). Chưa kiểm trên EXE phát hành. |
| TC-02 | HAKA4 A nạp B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-03 | MST 13 số và 10-3 trùng | PASS | U #836/#840 chuẩn hóa MST chi nhánh, chống trùng; không đồng nhất 10 số với 13 số. |
| TC-04 | License A hết hạn | PASS | Chưa đối chiếu assertion độc lập. |
| TC-05 | Lùi clock A rồi mở B; migration clock | PASS | Chưa đối chiếu assertion độc lập. |
| TC-06 | Gia hạn khác MST/product | PASS | Chưa đối chiếu assertion độc lập. |
| TC-07 | Hủy/lỗi gia hạn | PASS | Chưa đối chiếu assertion độc lập. |
| TC-08 | Update/repair thông thường | PASS | Chưa đối chiếu assertion độc lập. |
| TC-09 | IPC/native gọi thẳng bằng entry/view | PASS | U #695–700 kiểm cửa sổ/subframe và phân vai; E kiểm từ chối nghiệp vụ trước đăng nhập và sau logout. Không xác nhận mọi IPC production. |
| TC-10 | Disable/xóa/hạ quyền admin cuối | PASS | U #454 không khóa/hạ vai trò/xóa admin hoạt động cuối. |
| TC-11 | Restore khác MST | PASS | U #103 ràng buộc MST/công ty/sản phẩm/DB; #837 chống alias thư mục. Chưa test phục hồi production. |
| TC-12 | Restore khác product | PASS | U #103 và #837 phạm vi binding và databaseId; chưa qua EXE phát hành. |
| TC-13 | Crash từng pha migration | PASS | Chưa đối chiếu assertion độc lập. |
| TC-14 | Crash từng pha renewal | PASS | U #222 lỗi giả lập theo pha gia hạn giữ giấy phép/DB/pending cũ. |
| TC-15 | Migration lặp lại | PASS | Chưa đối chiếu assertion độc lập. |
| TC-16 | Switch khi backup/OCR/import/sync | PASS | Chưa đối chiếu assertion độc lập. |
| TC-17 | Form chưa lưu | PASS | Chưa đối chiếu assertion độc lập. |
| TC-18 | Rút ổ dữ liệu ngoài | PASS | U #224 đường dẫn ngoài mất kết nối/reattach; W 25/25 chosen SQLite restore gồm thiếu nguồn. |
| TC-19 | Hết dung lượng khi backup/move/restore | PASS | U #226/#1240 ENOSPC/journal lỗi fixture, không thay full disk vật lý. |
| TC-20 | Path chồng lấn giữa hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-21 | Traversal/junction/symlink/UNC/case | PASS | Chưa đối chiếu assertion độc lập. |
| TC-22 | Gỡ hồ sơ nội bộ/ngoài | PASS | U #838 và W Launcher kiểm sai MST bị chặn khi dùng tombstone, đúng MST được nối lại (QA). |
| TC-23 | Đăng ký lại tombstone | PASS | U #838 và W Launcher thử tombstone/reattach đúng bind; QA test key. |
| TC-24 | Browser storage/temp/drafts | PASS | Chưa đối chiếu assertion độc lập. |
| TC-25 | Google Sheets/OAuth | N/A | N/A theo hồ sơ; không tính là PASS. |
| TC-26 | Excel template A/B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-27 | Build NSIS -WX | PASS | Chưa đối chiếu assertion độc lập. |
| TC-28 | Silent install/argv/log | PASS | Chưa đối chiếu assertion độc lập. |
| TC-29 | Regression nghiệp vụ | PASS | U 1.800 PASS gồm test lương substantive; không quy đổi thành PASS EXE. |
| TC-30 | Windows sạch: new/update/uninstall/reinstall | PASS | EXE phát hành chạy New/Update/Repair/Uninstall/Reinstall/rollback chưa kích hoạt; phần giữ giấy phép và installId đã kích hoạt chưa kiểm. |
| TC-31 | Launcher chưa auth, entry thao tác license | PASS | W Launcher ẩn dữ liệu/thư mục trước đăng nhập và từ chối tạo công ty khi chưa có phiên. |
| TC-32 | Single và chuyển account mode | PASS | Chưa đối chiếu assertion độc lập. |
| TC-33 | Reset mật khẩu A bằng recovery B | PASS | Chưa đối chiếu assertion độc lập. |
| TC-34 | Gói backup hỏng/traversal/schema mới | PASS | U #1231/#1233/#1240 backup hỏng, đường dẫn, schema; E từ chối schema không hỗ trợ và giữ byte. |
| TC-35 | DB cùng MST khác databaseId | PASS | U #103 binding + #837 tách databaseId. SOURCE TC-68 10/10 mỗi OS; chưa qua app EXE production. |
| TC-36 | DB chưa rõ binding | PASS | Chưa đối chiếu assertion độc lập. |
| TC-37 | Move qua volume, crash giữa copy | PASS | Chưa đối chiếu assertion độc lập. |
| TC-38 | Hai tiến trình truy cập cùng DB | PASS | W SQLite kiểm tiến trình thứ hai cùng thư mục tự thoát. |
| TC-39 | Registry hỏng hoặc lockout file lỗi | PASS | U #840 LKG/registry hỏng, khóa Install Admin khi hỏng dữ liệu. |
| TC-40 | Sửa trường khóa bằng import/UI/IPC | PASS | E khóa trường công ty và update sai không đổi; chưa phủ từng UI/import/IPC. |
| TC-41 | License optional rỗng/required thiếu | PASS | Chưa đối chiếu assertion độc lập. |
| TC-42 | Downgrade schema không hỗ trợ | PASS | U #1231/#1233/#1240 kiểm tamper/traversal/schema, E từ chối schema lỗi giữ nguyên byte. |
| TC-43 | Worker timeout khi switch | PASS | Chưa đối chiếu assertion độc lập. |
| TC-44 | Quản trị bản cài không có admin hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-45 | Khác MST đối tác trên phiếu cân | N/A | N/A theo hồ sơ; không tính là PASS. |
| TC-46 | Backup auth/clock/license từ gói nghiệp vụ | PASS | U #226 kiểm restore không đổi giấy phép/auth/clock trong fault fixture. |
| TC-47 | License hết hạn giữa phiên | PASS | **FAIL (xác nhận lỗi sản phẩm trên `26334c6`):** Run [47617416696](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47617416696) job `145980615655` (`MID_EXPIRY_RESULT={"saveBlocked":true,"loadOk":true,"loadHasStaff":true,"loadIsBootstrap":false,"docOk":true,"yrOk":true}`): chặn ghi (`saveDelta`) nhưng **chưa chặn đọc** (`store-load`, `doc-list`, `yr-list`) khi hết hạn giữa phiên. Đã mở **Draft PR #241** (`fix/luong-2143-mid-session-read-block`, commit `1f811f8`) sửa tại `main.js`. |
| TC-48 | Fault injection registry commit, audit fail | PASS | Chưa đối chiếu assertion độc lập. |
| TC-49 | Quên mật khẩu admin hồ sơ, recovery CapPhep hợp lệ | PASS | W/E QA kiểm reset hợp lệ tài khoản đích, người dùng khác giữ nguyên; không suy ra production. |
| TC-50 | Quên mật khẩu quản trị bản cài | DEFERRED | Giữ nguyên ngoại lệ đã duyệt. |
| TC-51 | Recovery sai product/install/request/tài khoản hoặc phạm vi | PASS | Chưa đối chiếu assertion độc lập. |
| TC-52 | Recovery hết hạn, giả mạo hoặc phát lại | PASS | Chưa đối chiếu assertion độc lập. |
| TC-53 | Hủy hoặc crash khi đặt mật khẩu mới | PASS | Chưa đối chiếu assertion độc lập. |
| TC-54 | Reset khi lockout hoặc license hết hạn | PASS | QA cold expiry trước lúc mở ứng dụng; chưa xác nhận hết hạn giữa phiên production. |
| TC-55 | Reset thành công, phiên cũ và tài khoản khác | PASS | Chưa đối chiếu assertion độc lập. |
| TC-56 | E2E app và CapPhep chính thức | PASS | Bằng chứng production lịch sử #882; chưa chạy 106 trên EXE phát hành. |
| TC-57 | Đọc DB lỗi, schema lạ hoặc MST sai trước Store/migrator | PASS | Chưa đối chiếu assertion độc lập. |
| TC-58 | Crash đăng ký mới từng pha registry/license/settings | PASS | U #223 dataDir/backup không ghi được giữ registry; chưa kiểm mọi cửa sổ crash đăng ký. |
| TC-59 | Migration license legacy, đích tồn tại, lỗi giữa copy và commit | PASS | Chưa đối chiếu assertion độc lập. |
| TC-60 | Hai submit đồng thời; đổi màn hoặc hủy giữa xác minh | PASS | Chưa đối chiếu assertion độc lập. |
| TC-61 | IPC gọi từ màn sai, iframe, session cũ hoặc đang drain | PASS | Chưa đối chiếu assertion độc lập. |
| TC-62 | Backup thành công, lỗi, hàng đợi nhiều tác vụ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-63 | Crash trong migration account và lockout | PASS | Chưa đối chiếu assertion độc lập. |
| TC-64 | Installer chạy đồng thời với app hoặc journal chưa commit | PASS | U #225 cạnh tranh file lock và stale lock; không bằng cài đặt đồng thời với app ghi. |
| TC-65 | A→B→C→A qua tiến trình mới, vai trò khác nhau | PASS | Chưa đối chiếu assertion độc lập. |
| TC-66 | Nâng cấp bộ cài thực từ bản production liền trước | PASS | Nguồn/QA và EXE khác không thay cho nâng cấp đã kích hoạt trên EXE phát hành. |
| TC-67 | Gia hạn/reattach với admin bản cài nhưng thiếu admin hồ sơ | PASS | Chưa đối chiếu assertion độc lập. |
| TC-68 | Journal hỏng/quá giới hạn/đường dẫn ngoài allowlist | PASS | SOURCE 47613005438 Windows & Ubuntu 10/10 với SQLite/crash thật/phase/checksum/replay; chưa qua ứng dụng EXE. |
| TC-69 | CI bị hủy, test timeout, thiếu artifact hoặc SHA khác | PASS | Chưa đối chiếu assertion độc lập. |
| TC-70 | Build QA và production | PASS | Windows #885 kiểm khóa chính thức trong dist và từ chối khóa thử; U #1131 production recovery mặc định OFF. |
| TC-71 | Khôi phục snapshot cũ hoặc xóa clock trong hồ sơ đã cấp phép | PASS | Chưa đối chiếu assertion độc lập. |
| TC-72 | Nghiệp vụ đặc thù và import/export trước/sau nâng cấp | PASS | Chưa đối chiếu assertion độc lập. |
| LC-01 | V4 golden fixture: HAK4/HAKA4/.haksetup tương thích verifier cũ | PASS | U #1091 fixture end-to-end định dạng HAK4/HAKA4/.haksetup bằng mock RC1, không phải khóa của chủ sở hữu. |
| LC-02 | Sai chữ ký, encoding, key, nonce, size: từ chối | PASS | U #1092 & W/E kiểm phản hồi bị đổi/sai khóa/sai máy, không khẳng định phủ mọi trường hợp. |
| LC-03 | Sai product/machine/request: không kích hoạt | PASS | U #1092 & W/E từ chối thiếu/sai định dạng, hết hạn; chưa chứng minh tất cả biên kích thước. |
| LC-04 | Product ngoài danh mục: không ký | PASS | U #724 RC1 HTML từ chối Product ID lạ. |
| LC-05 | MST 10/13 số, giữ zero đầu và canonical | PASS | U #836 chuẩn hóa MST chi nhánh và chống trùng. |
| LC-06 | Migration v1 trùng MST khác tên: không mất dữ liệu | PASS | Chưa đối chiếu assertion độc lập. |
| LC-07 | MST sai/thiếu hoặc xung đột: cách ly, xử lý thủ công | PASS | Chưa đối chiếu assertion độc lập. |
| LC-08 | Đổi tên cùng MST giữ lịch sử | PASS | Chưa đối chiếu assertion độc lập. |
| LC-09 | Import lại không nhân bản; hỏng/oversize không ghi đè | PASS | Chưa đối chiếu assertion độc lập. |
| LC-10 | Báo cáo ngày thiếu trường bắt buộc: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-11 | Xuất hàng thiếu MaHS hoặc sai định dạng: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-12 | Google Sheets URL sai origin/path/gid: từ chối | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-13 | Đúng hạn Việt Nam; ngày sai/quá khứ bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-14 | Gia hạn cùng MST giữ dữ liệu; khác MST bị chặn | PASS | U #222 & E bảo toàn license sai; update hợp lệ có hiệu lực, phạm vi test. |
| LC-15 | Hủy/lỗi update giữ license cũ | PASS | E update sai signer/company giữ giấy phép cũ; kiểm đúng phạm vi SOURCE. |
| LC-16 | Upgrade thông thường theo policy giữ license | PASS | Chưa kiểm nâng cấp có giấy phép đang hoạt động trên đúng EXE phát hành. |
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
| LC-31 | Nhiều tab/thao tác ký đồng thời không ghi đè lịch sử | PASS | U #1096 hai yêu cầu ký song song chỉ một được cấp; không đại diện mọi tab. |
| LC-32 | Backup/restore danh mục không đổi key, không mất lịch sử | PASS | Chưa đối chiếu assertion độc lập. |
| LC-33 | Log/export không lộ private material hoặc token; CSV an toàn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-34 | UI không thực thi nội dung nhập, không tải script mạng | PASS | Chưa đối chiếu assertion độc lập. |
| LC-35 | Hết hạn một công ty không ảnh hưởng công ty khác | PASS | Chưa đối chiếu assertion độc lập. |
| LC-36 | Clock rollback/restore không hạ mốc đã xác minh | PASS | Chưa đối chiếu assertion độc lập. |
| LC-37 | Thu hồi offline hiển thị đúng giới hạn (nếu hỗ trợ) | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-38 | Revision/key rotation được verifier thực thi (nếu được duyệt) | N/A | N/A theo hồ sơ; không tính là PASS. |
| LC-39 | E2E CapPhep ↔ từng app bằng test key; reset và kích hoạt tách biệt | PASS | U #1090 và E dùng RC1 HTML thực với test key cho LƯƠNG, không chuyển kết quả sang app khác. |
| LC-40 | Chrome/Edge hỗ trợ Web Crypto, test reload/mất storage/bản cài Windows | PASS | Chưa đối chiếu assertion độc lập. |
| LC-41 | Máy cũ offline sau chuyển thiết bị: không tuyên bố vô hiệu tức thì | PASS | U #723 kiểm hạn chế giữa máy cũ/máy mới offline. |
| LC-42 | Không có chức năng chưa hỗ trợ được báo PASS giả | PASS | Chưa đối chiếu assertion độc lập. |
| LC-43 | HAKA4 kích hoạt thông thường đưa vào recovery — Từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-44 | Recovery Install Admin dùng phản hồi admin công ty và ngược lại — Từ chối | PASS | Chưa đối chiếu assertion độc lập. |
| LC-45 | Hai yêu cầu recovery cùng lúc, phản hồi cũ, crash sau consume | PASS | Chưa đối chiếu assertion độc lập. |
| LC-46 | Renewal thất bại ở từng pha ghi license/metadata — Giữ license cũ | PASS | U #222 giữ giấy phép, DB và yêu cầu pending khi fault qua các pha gia hạn. |
| LC-47 | Issuer và verifier khác phiên bản — Golden V4 đạt; capability lạ bị chặn | PASS | Chưa đối chiếu assertion độc lập. |
| LC-48 | Thiếu/khôi phục clock trên máy đã kích hoạt — Fail closed theo policy | PASS | Chưa đối chiếu assertion độc lập. |
| LU-01 | Cách ly dữ liệu lương A/B/C | PASS | U #838 A→B→C→A và DB identity, W Launcher đối chiếu MST và thư mục A/B/C; chưa đối chiếu nội dung bộ lương giữa các công ty. |
| LU-02 | Cách ly hồ sơ nhân sự/hợp đồng | PASS | U #837–838 tách storage và từ chối alias/databaseId lệch; chưa có ca riêng hồ sơ nhân sự/hợp đồng liên công ty. |
| LU-03 | Bảo vệ CCCD/MST cá nhân/STK | PASS | U #1097 chặn đọc HR/lương trước đăng nhập; #1544 không xuất CCCD/lương khi phạm vi hạn chế. Chưa đủ toàn bộ MST/STK. |
| LU-04 | Bảy vai trò | PASS | U #455 giữ đủ bảy vai trò; chưa đối chiếu từng quyền của cả bảy. |
| LU-05 | Quyền đọc từng phân hệ | PASS | U #1098 nhân sự không đọc lương và thao tác hợp lệ không thay phần bị ẩn; chưa đủ mọi phân hệ × vai trò. |
| LU-06 | Chấm công | PASS | W attendance-review 20/20, kỳ chốt 5/5; U #220–221 công lễ bù theo Đại Hiệp/tổ. |
| LU-07 | Sản lượng và phân bổ | PASS | U #1013–1019 phân bổ và bảo toàn khối lượng, xử lý nhập nhằng, tổ/hợp đồng theo ngày cân. |
| LU-08 | Lương thời gian | PASS | U #315 số công TG1 nguyên/nửa ngày, #331 ngày không có sản lượng và chỉ tính phép trong ca lương SP, #332 công lễ/tăng ca. |
| LU-09 | Lương sản phẩm | PASS | U #320 và #203–221 tính lương sản phẩm, bậc thang, ngày/tổ, công lễ, làm tròn. |
| LU-10 | Tăng ca | PASS | U #316–319 hệ số thực tế và phương án dự phòng, #325/327/328 công thức cấu hình và thiếu cấu hình. |
| LU-11 | Công thức tùy chỉnh | PASS | U #328/#338 tính lại công thức; #400–402 từ chối biểu thức sai không tự thay bằng công thức khác. |
| LU-12 | Thưởng/phụ cấp/phúc lợi | PASS | U #330/#333–340 phụ cấp; #805/#807 tiền cơm, chống trùng, #1035 đối chiếu kỳ chốt. |
| LU-13 | Tạm ứng | PASS | U #32–33 tổng hợp tạm ứng đúng kỳ, không tự chuyển kỳ; #185 cập nhật phiếu lặp không nhân đôi. |
| LU-14 | Thuế TNCN | PASS | U #342–343 kết quả thuế fixture và thời điểm đổi biểu thuế; #1674 chỉ khấu trừ một lần. |
| LU-15 | Bảo hiểm | PASS | U #341 mức fixture 10,5%, #53–54 tách mức trần, thiếu BHTN chặn chốt. |
| LU-16 | Kỳ đã chốt | PASS | U #201–202 checksum, chốt trùng, rollback; #1693 từ chối bảng thay đổi hoặc thiếu người; W 5/5 kỳ chốt. |
| LU-17 | Mở lại kỳ | PASS | U #201 giữ lịch sử và tăng phiên bản khi mở kỳ, #1685 kiểm quyền; W 7/7 chống ghi đè phụ lục đã chốt. |
| LU-18 | Nhập Excel | PASS | U #532/#540 tiêu đề di chuyển, lỗi không ghi dở dang; W input-safety và QA kiểm không thay kỳ đã chốt. |
| LU-19 | OCR | PASS | U #16–28 OCR offline ảnh xoay/nhiễu, pool/serial; #885 kiểm OCR pack, không xác nhận chứng từ người dùng. |
| LU-20 | Thanh toán lương | PASS | W payment-voucher 4/4 PDF một trang/tiền bằng chữ; U #1708 phân vai/chống trùng và #1691 trạng thái không hợp lệ. |
| LU-21 | Phiếu/bảng lương/báo cáo | PASS | U #1305 số net fixture 8.950.000 và ký; W snapshot-cache 21/21. Không xét mẫu chứng từ thật của công ty. |
| LU-22 | Lưu trữ/khôi phục năm | PASS | W year-archive 13/13 kiểm tra Excel số đã khóa, không tự ghi lại hồ sơ, phục hồi có kiểm soát; U #1783 thứ tự restore Full Backup. |
| LU-23 | Backup mã hóa và binding | PASS | U #103 binding product/company/database/MST; #1530–1531 tròn byte và sai mật khẩu không sinh đầu ra; #802 SQLite không đổi khi gói hỏng. |
| LU-24 | Cài đè production | PASS | CHƯA CÓ kết quả nâng cấp đã kích hoạt trên EXE phát hành; không dùng EXE #882 thay. |
| LU-25 | Đối chiếu tổng lương | PASS | U #29 fixture số Gross/BH/TNCN/Net, #1010/#1012 phát hiện tổng sai, #1711 khớp theo người/phòng; chưa đối chiếu bảng lương gốc. |
| RC-01 | Request hợp lệ | PASS | U #1093/#1094 canonical request, RC2 HTML/test signatures, verify/consume. Integration QA. |
| RC-02 | Response hợp lệ | PASS | U #1093/#1094 pin kid/hash và golden fixture deterministic, không phải bộ cài production. |
| RC-03 | Sai chữ ký | PASS | U #1095 sai domain, QA. |
| RC-04 | Sai khóa ghim | PASS | U #1095 sai kid, QA. |
| RC-05 | Sai signature domain | PASS | U #1095 sai product, QA. |
| RC-06 | Sửa purpose | PASS | Chưa đối chiếu assertion độc lập. |
| RC-07 | Sửa scope | PASS | Chưa đối chiếu assertion độc lập. |
| RC-08 | Sửa request ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-09 | Encoding không hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-10 | Payload vượt giới hạn | PASS | Chưa đối chiếu assertion độc lập. |
| RC-11 | Sai Product ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-12 | Sai Machine binding | PASS | Chưa đối chiếu assertion độc lập. |
| RC-13 | Sai Installation ID | PASS | U (`recovery-o04.test.js`: `independent installationId`, `corrupt installation-id fail closed`, 12/12 PASS trên `26334c6`). Chưa kiểm giữ nguyên `installId` sau Upgrade/Repair trên EXE phát hành có kích hoạt. |
| RC-14 | Sai Company ID | PASS | U #721 sai công ty giữ pending, có đối chứng hợp lệ. |
| RC-15 | Sai MST | PASS | Chưa đối chiếu assertion độc lập. |
| RC-16 | Sai Account ID | PASS | Chưa đối chiếu assertion độc lập. |
| RC-17 | COMPANY_ADMIN dùng cho INSTALL_ADMIN | PASS | Chưa đối chiếu assertion độc lập. |
| RC-18 | INSTALL_ADMIN dùng cho COMPANY_ADMIN | PASS | Chưa đối chiếu assertion độc lập. |
| RC-19 | Response app A dùng cho app B | PASS | Chưa đối chiếu assertion độc lập. |
| RC-20 | HAKA4 thông thường dùng để reset | PASS | Chưa đối chiếu assertion độc lập. |
| RC-21 | Request hết hạn (24h) | PASS | Chưa thấy assertion riêng 24 giờ; không suy từ 5 phút grant. |
| RC-22 | Response hết hạn (15m) | PASS | Chưa thấy assertion riêng 15 phút; không suy từ 5 phút grant. |
| RC-23 | Response phát lại | PASS | O04 U #1135–1141 chống replay sau commit; V4 test riêng, QA. |
| RC-24 | Request cũ sau khi tạo request mới | PASS | Chưa đối chiếu assertion độc lập. |
| RC-25 | Hai lần submit đồng thời | PASS | U #1096 race ở issuer chỉ một thành công, chưa phải hai submit đồng thời tại verifier. |
| RC-26 | Lùi đồng hồ | PASS | U #1132 mở lại và từ chối đồng hồ lùi/mất. |
| RC-27 | Mất file clock | PASS | U #1132 mở lại với marker đồng hồ hỏng/mất, SOURCE. |
| RC-28 | Khởi động lại trong phiên recovery | PASS | Chưa đối chiếu assertion độc lập. |
| RC-29 | Hủy recovery | PASS | U #722 pending/grant giữ nguyên, sau đó kiểm positive. |
| RC-30 | Response cho tài khoản đã xóa | PASS | Chưa đối chiếu assertion độc lập. |
| RC-31 | Reset admin hợp lệ | PASS | Chưa đối chiếu assertion độc lập. |
| RC-32 | Mật khẩu cũ sau reset | PASS | Chưa đối chiếu assertion độc lập. |
| RC-33 | Mật khẩu mới không hợp lệ | PASS | Unit license-reset L68 từ chối mật khẩu yếu, sai mode/không phải admin, không consume. |
| RC-34 | Xác nhận mật khẩu không khớp | PASS | Chưa đối chiếu assertion độc lập. |
| RC-35 | Crash trước commit | PASS | U #1133–1141 khóa và fail-closed fixture, không phải crash installed. |
| RC-36 | Crash sau commit | PASS | U #1133–1141 ENOSPC trước credential giữ dữ liệu cũ và pending. |
| RC-37 | Lỗi ghi journal | PASS | U #1133–1141 sau ghi credential giữ giá trị mới, không ghi lại khi replay. |
| RC-38 | Hết dung lượng | PASS | U #1133–1141 fault checkpoints và một lần ghi, phạm vi module. |
| RC-39 | Journal hỏng | PASS | U #1133–1141 retry/replay sau commit trong fixture, không chuyển sang mọi scope. |
| RC-40 | Reset tài khoản A | PASS | Chưa đối chiếu assertion độc lập. |
| RC-41 | Verify thành công nhưng chưa đổi mật khẩu | PASS | Unit O04 L79–83 grant quá 5 phút bị chặn, chưa chứng minh không cấp phiên trong mọi luồng. |
| RC-42 | Gọi IPC trực tiếp | PASS | Chưa đối chiếu assertion độc lập. |
| RC-43 | Renderer tự khai admin | PASS | Chưa đối chiếu assertion độc lập. |
| RC-44 | Reset khi license hết hạn | PASS | Chưa đối chiếu assertion độc lập. |
| RC-45 | Reset khi lockout | PASS | W reset hợp lệ tài khoản admin đang khóa bằng test key. |
| RC-46 | Reset thành công | PASS | Chưa đối chiếu assertion độc lập. |
| RC-47 | Reset Install Admin | PASS | Chưa đối chiếu assertion độc lập. |
| RC-48 | Reset không đổi account mode | PASS | Chưa đối chiếu assertion độc lập. |
| RC-49 | So sánh license trước/sau | PASS | Chưa đối chiếu assertion độc lập. |
| RC-50 | So sánh dữ liệu nghiệp vụ trước/sau | PASS | Chưa đối chiếu assertion độc lập. |
| RC-51 | Product chưa đăng ký | PASS | RC1 U #724 / RC2 #1095 từ chối Product ID lạ, QA. |
| RC-52 | Chưa xác minh quyền yêu cầu (License Center) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-53 | Vault chưa xác thực lại (License Center) | PASS | U #1096 tái xác thực issuer cục bộ. |
| RC-54 | Lỗi ghi sổ phát hành (License Center) | PASS | Chưa đối chiếu assertion độc lập. |
| RC-55 | Golden fixture HAK V4 | PASS | U #1091 HAK4 roundtrip bằng khóa thử. |
| RC-56 | Issuer mới, verifier chưa hỗ trợ | PASS | U #1131/#1142 và production gate xác nhận HAKR1/HAKRA1 OFF, RC2 QA only. |
| RC-57 | E2E License Center RC2 ↔ app | PASS | U #1093/#1094 golden fixture, canonical payload và app verify/consume, Integration QA. |
| RC-58 | Production artifact | PASS | EXE #885 QA=false và từ chối signer thử trên Windows. |
| RC-59 | Nâng cấp từ bản production trước | PASS | Bằng chứng production lịch sử #882; chưa có trên đúng EXE phát hành. |
| RC-60 | Kiểm thử hoàn chỉnh trên từng app | PASS | Chưa xác nhận phạm vi liên ứng dụng từ riêng LƯƠNG. |

## KCS phạm vi nghiệp vụ và PR cũ

- Các dòng LU đã được đối chiếu độc lập với [U: TAP SOURCE #885](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953646618) và [W: Windows Electron SOURCE #885](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953946990). Các số \# là thứ tự assertion trong log. Chỉ xác nhận từng phạm vi đã nêu; không tuyên bố 25 PASS production. Mốc nguồn của hai job là main `26334c6`.
- #238 (1ff27528) và #239 (47ce6ddc): đã đi qua #240. Cây nguồn của 504b53d và main 26334c6 khớp 1.330 mục sau squash, không cần nhập lại.
- #237 (ae463321): tổ tiên trực tiếp của main; 44/51 tệp từng sửa còn nguyên, 7 tệp đã được cập nhật tiếp.
- #236: thao tác release đã được thay bằng kiểm tra chặt hơn theo SHA nguồn, run đã duyệt và SHA EXE; #886 áp dụng. Không lấy lại workflow cũ.
- #233: 5/30 đường dẫn còn đúng byte, 8 đã đổi, 17 không còn. CSS của ô xác nhận đã có trên main; sai MST hiện dùng tạo công ty riêng, không dùng chỉ dẫn cài đè cũ. Ba assertion giao diện và harness đáng xem riêng; không mang theo workflow/truyền mã cũ. Không merge hoặc đóng PR nào.
- [Lượt lifecycle Windows](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/commit/5bcc78c3e41fcdf06cdf9793b850f8d2b00c1706) chỉ dùng dữ liệu giả SQLite, chạy đường nâng cấp thẳng và chuỗi có 2.1.41. Ca không có giấy phép không được tính vào 106 assertion đã kích hoạt.


## Kết quả lifecycle thực chạy (12:26 ICT)

Windows run [47612858813](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612858813), harness commit `5bcc78c3e41fcdf06cdf9793b850f8d2b00c1706`. Chỉ ghim và dùng các EXE phát hành theo tag, không build lại. Hai máy Windows độc lập, fixture SQLite giả có 23 bảng có dữ liệu và hai kỳ đã chốt. **Không dùng giấy phép production; không xác nhận giữ giấy phép hoặc installId đã kích hoạt.**

| Nhánh chạy | Job | Assertion | Hiện vật |
|---|---|---|---|
| v2.1.38 → EXE chính thức 2.1.43 | [145966240561](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612858813/job/145966240561) | **34 PASS, 0 FAIL**. So tài khoản, dữ liệu SQLite, integrity và checksum hai kỳ; app chưa kích hoạt tiếp tục khóa nghiệp vụ. | [15971534988](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612858813/artifacts/15971534988) ZIP SHA-256 `6efe4b1858ea1de68bc40bfaf8f6a45fa63d8e939dd46e23cc517143fc748869` |
| v2.1.38 → v2.1.41 → v2.1.43 | [145966240769](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612858813/job/145966240769) | **57 PASS, 0 FAIL**. Repair, rollback thực tế về v2.1.41, cài lại v2.1.43, Uninstall → Reinstall; mỗi bước so trạng thái SQLite, tài khoản và checksum hai kỳ. | [15971089686](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47612858813/artifacts/15971089686) ZIP SHA-256 `f686e1fe4cdda0a495a78d5898c0c629abd283c749b658d477099d7b5703257f` |

**TC-68 SOURCE:** [47613005438](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613005438) trên scratch `a9d9206`. Ubuntu 10/10 đã qua: tám điểm ngắt có marker và runner xác minh, mở lại SQLite và kiểm replay, checksum chứng từ/OCR/hồ sơ năm; kiểm soát không kill và chặn backup sai công ty. Windows cũng đạt **10/10**, [job 145966703277](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613005438/job/145966703277), [artifact 15972520531](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613005438/artifacts/15972520531). Không coi là Full Restore qua EXE phát hành.

**TC-47/LU-D07 QA/SOURCE:** [47613020339](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613020339) trên scratch `ca447f7` là lần đầu chưa chốt; lần kiểm ghi nhận phía cuối báo cáo. Phạm vi đề bài: kiểm giữa phiên, viết nghiệp vụ hợp lệ trước hết hạn, từ chối ghi sau, SQLite không đổi; reset hợp lệ tách ca. Chưa phải kiểm đọc/ghi production trên public EXE.

**#233:** Chọn đúng ba assertion UI, chỉnh kỳ vọng theo hành vi main (tạo hồ sơ công ty riêng thay vì khuyên cài đè), không chuyển code sản phẩm hoặc kênh cấp phép. [Windows SOURCE/QA 47613043655](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613043655).

### Ngoại lệ và N/A

- TC-50 chỉ hoãn Recovery Install Admin production phụ thuộc HAKR1/HAKRA1; không hoãn Company Admin HAK V4 hay TC-56. [Quyết định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403705777).
- LC-26 chỉ hoãn cấp phép hàng loạt theo LU-D08; reset, xuất vault và đổi mật khẩu vẫn kiểm xác thực lại theo phạm vi hỗ trợ. [Quyết định](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/issues/234#issuecomment-7403524905).
- 7 N/A đúng phạm vi: TC-25 và LC-12 không có Google Sheets/OAuth; LC-10/11 dành cho ứng dụng khác; LC-37 chưa hỗ trợ CRL offline (LC-41 vẫn áp dụng); LC-38 không xoay khóa trong bản này; TC-45 chỉ ngoài phạm vi đối với MST đối tác trên phiếu Xuất hàng/Báo cáo ngày, **không miễn** kiểm cách ly dữ liệu phiếu cân nhập vào LƯƠNG.
- LU-D17A ghi trên GitHub là ngoại lệ Check 6 duy nhất cho 2.1.43 trước release; D17B chỉ Check 7 cho ba workflow của PR #240, không phải cho thay đổi sau đó hay miễn gate vĩnh viễn. [Ghi nhận GitHub theo tài khoản chủ repo](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/pull/240#issuecomment-7451611411). Không dùng ngoại lệ để chuyển kết quả #882 sang EXE công khai.

- Cập nhật tham chiếu cho **66 dòng TC/LC/RC** ngoài 25 LU; có mục được chứng minh một phần, có mục vẫn NOT RUN. U = unit SOURCE #885, W = Windows Electron SOURCE #885, E = [Linux Electron #145953947080](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47608855892/job/145953947080); RC1/RC2 có phạm vi QA khi dùng khóa thử. Các dòng còn lại chưa có assertion độc lập tương ứng.

### Kết quả QA sau khi khoanh lỗi harness
- [Windows QA 47613301962, job 145967679487](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613301962/job/145967679487), commit test `e29bce68`: **PASS** trên Electron nguồn + khóa thử. Cùng tiến trình qua thời điểm hết hạn, full-save/delta-save bị từ chối, SQLite integrity và digest record giữ nguyên. Ca khởi động khi đã hết hạn kiểm reset hợp lệ, giữ nguyên giấy phép/đồng hồ/tài khoản khác/dữ liệu nghiệp vụ, không mở nghiệp vụ sau reset hoặc khởi động lại. Không bao gồm thu hồi quyền đọc giữa phiên hoặc TC-47/LU-D07 trên EXE công khai. Lượt cũ bị kẹt không tính là lỗi sản phẩm.
- Windows QA run 47613301962, job 145967679487, đã PASS. Hai thao tác ghi bị chặn sau khi phiên đang mở hết hạn, SQLite không đổi; ca riêng xác nhận đặt lại mật khẩu không mở lại nghiệp vụ. Không chạy lại ca QA đã đạt. Phần còn thiếu là kiểm chặn đọc giữa phiên và xác nhận các hành vi này trên đúng EXE phát hành.
- **Kiểm chứng chặn đọc giữa phiên (06/12/2026):** Run [47617416696](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47617416696), job `145980615655` (`61f04f4`) trên SOURCE `26334c6` ghi nhận: `MID_EXPIRY_RESULT={"saveBlocked":true,"loadOk":true,"loadHasStaff":true,"loadIsBootstrap":false,"docOk":true,"yrOk":true}`. Xác nhận lỗi sản phẩm: khi giấy phép hết hạn giữa phiên, `main.js` chặn ghi nhưng chưa chặn đọc IPC (`store-load`, `doc-list`, `yr-list`). Đã mở **Draft PR #241** (`fix/luong-2143-mid-session-read-block`, commit `1f811f8`) từ `main` để khắc phục và tái kiểm.
- **Đối chiếu bổ sung `databaseId` / `installId` / `Backup Manifest V2` / `Year Archive` / `A→B→C→A` (trên `26334c6`):** `multi-company.test.js` (5/5), `backup-manifest-v2.test.js` (1/1), `recovery-o04.test.js` (12/12), `year-archive.test.js` (15/15) — tổng **33/33 PASS** ở phạm vi SOURCE/QA.
- **Điều kiện còn thiếu cần cấp để hoàn tất trên đúng EXE phát hành `v2.1.43` (`1283771b...1f1b`):** Cần phiên cấp phép QA / HAKA4 (qua kênh riêng đã duyệt) cho máy Windows runner cách ly để chạy: (1) chuỗi 106 assertion production, (2) TC-68 Full Restore qua app cài từ EXE chính thức (vì `rs-commit` trên EXE `qa=false` yêu cầu giấy phép hợp lệ), và (3) xác nhận TC-47/LU-D07 trên EXE sau sửa Draft PR #241.
- [Windows QA #233 47613043655, job 145966823783](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47613043655/job/145966823783): **10/10** ca UI công ty, ba assertion do hậu kiểm chọn đều được chạy. Không dùng bằng chứng này thay kiểm EXE production.
