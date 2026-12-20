# Cấp phép offline HAK v4 — Tinh Luong HAK

Bàn giao cho HAK. Giao thức tham chiếu: `HAK_BAOCAONGAY` tag `installer-v2.6.0-16.1`
(`desktop-app/licensing/LicenseProtocol.cs`, `Program.cs`, `HAK-CapPhep.html`). App này dùng **Electron (Node/JavaScript) trên Windows**,
nên giao thức được viết lại bằng thư viện mật mã chuẩn của Node (`node:crypto`), không thêm thư viện ngoài.

## Định danh app (gửi HAK thêm vào HTML quản trị dùng chung)

| Mục | Giá trị |
|---|---|
| Tên hiển thị (`build.productName` trong `LuongHAK_Offline/package.json`) | `Tinh Luong HAK` |
| Mã app | `com.hakgroup.luongoffline` |
| Phiên bản mang chức năng | v2.1.39 |

Cặp cần thêm vào `productNames` của HTML dùng chung: **`com.hakgroup.luongoffline` → `Tinh Luong HAK`**.
(Bản HTML ở tag tham chiếu chưa có bảng `productNames`; nó chỉ nhận ra `com.hakgroup.baocaongay` để hiện ô công ty, còn mã app khác
tự được cấp với cấu hình `{}` và hiện nguyên mã app ở dòng tóm tắt. Vì vậy **không cần sửa HTML để app này chạy được**;
việc thêm cặp tên chỉ để hiển thị đẹp hơn. Repo này **không sửa** HTML dùng chung.)

Cấu hình cấp kèm: app chỉ cần kích hoạt nên nhận tải trọng `{}` sau khi xác minh và giải mã. Không cần thêm trường nào vào HTML dùng chung.

## Luồng người dùng

1. **Setup (NSIS, cài có giao diện):** `build/installer.nsh` ghi dấu "cần phê duyệt" rồi chạy `Tinh Luong HAK.exe --hak-enroll-install`.
   Cửa sổ kích hoạt hiện tên app, mã máy, mã yêu cầu `HAK4.…` và nút **Sao chép mã yêu cầu**. Người cài gửi mã cho HAK, dán `HAKA4.…` và chọn file `.haksetup`.
   Thoát mã 0 = đã duyệt. Hủy hoặc lỗi → Setup báo, vẫn cài xong nhưng **app không mở** cho tới khi duyệt (dấu "cần phê duyệt" còn).
   Cài lại (kể cả đè lên bản cũ) luôn sinh yêu cầu mới, dù giấy phép cũ còn hạn. Cài im lặng (`/S`, triển khai/CI) bỏ qua bước này; app vẫn tự chặn khi chưa có giấy phép.
2. **Mở app (mọi lối: shortcut, exe, `electron .`, `Chay_LuongHAK.bat`):** `main.js` gọi `main/license/runtime.js` trước khi khởi tạo kho dữ liệu,
   đăng ký IPC hay tạo cửa sổ làm việc. Chưa có giấy phép hợp lệ → chỉ mở cửa sổ kích hoạt; đóng cửa sổ = thoát.
3. **Mỗi lần chạy** kiểm tra lại toàn bộ (cùng hàm với lúc kích hoạt): chữ ký file, mã app, **mã máy hiện tại**, hạn dùng, yêu cầu khớp, giải mã X25519/AES-GCM.
   Chép giấy phép sang máy khác, sửa file lưu, hết hạn, đổi khóa người cấp đều bị chặn.

Các bước nằm trong `main.js` (`app.whenReady`): tự kiểm SQLite/OCR của bản đóng gói chạy **trước** cổng (không mở dữ liệu, không có giao diện).

## Giao thức (khớp bản tham chiếu)

- Phiên yêu cầu: `nonce` 16 byte (`crypto.randomBytes`) + cặp X25519 mới (`crypto.generateKeyPairSync`).
  Mã yêu cầu = `HAK4.` + Base64URL (không đệm) của JSON UTF-8 `{"product","machine","nonce","key"}` theo đúng thứ tự trường.
- Mã máy: `SHA-256("hak-device-v1\n" + MachineGuid + "\n" + seri)[0..16]`, base64url. Windows: `HKLM\SOFTWARE\Microsoft\Cryptography\MachineGuid` (64-bit) +
  seri bo mạch → UUID máy → seri đĩa 0 (PowerShell `Get-CimInstance`). Linux/macOS (chỉ phát triển/kiểm thử): `/etc/machine-id`, `IOPlatformUUID`.
- Cần **cả hai**: mã `HAKA4.<chữ ký Ed25519 64 byte>` trên UTF-8 `"hak-unlock-v4\n" + mã HAK4. đầy đủ`, và file `.haksetup`
  `{format:"haksetup-ed25519-v4", body, signature}` với chữ ký trên UTF-8 `"hak-setup-v4\n" + body` (body là chuỗi Base64URL gốc, không giải mã lại).
- `body` = JSON `{request, issuedAt, expiresAt, ephemeral, iv, ciphertext}`; `request` phải đúng bằng mã yêu cầu còn chờ; `issuedAt ≤ now < expiresAt`.
- Giải mã: X25519(khóa riêng phiên, `ephemeral`) → HKDF-SHA256 (salt = UTF-8 mã `HAK4.` đầy đủ, info = `hak-company-v4`, 32 byte) →
  AES-256-GCM (iv 12 byte, AAD = UTF-8 mã `HAK4.` đầy đủ, thẻ 16 byte ở cuối `ciphertext`). Base64URL được kiểm nghiêm ngặt như bản tham chiếu.
- Khóa công khai HAK nhúng ở `main/license/policy.json` (`x` của `HAK-PublicKey.jwk`); SHA-256 32 byte giải mã = `d30874bf…07b34a`,
  được kiểm trong mã (`main/license/policy.js`) và CI. Bản phát hành **không** chấp nhận khóa nào khác.

## Thông tin công ty nằm trong giấy phép

Thông tin công ty do HAK cấp trong giấy phép (tải trọng cấu hình của `.haksetup`, đã ký và mã hóa), không nhập tay trong app. Đổi thông tin ⇒ HAK sửa trong HTML quản trị rồi **cấp lại mã `HAKA4` và file `.haksetup`**.

Tải trọng là các trường công ty mà HTML cấp phép dùng chung gửi cho **mọi app** (bản `HAK-CapPhep-MoiApp_1`): `TenCty`, `DiaChi`, `MST`, `SDT`, `NhaMay` và các trường riêng của Báo cáo ngày (`DiaChiThuMua`, `MaHS`, link Google Sheets…). HTML đòi đủ tên, địa chỉ, **MST đúng định dạng** (10 số hoặc 10 số-3 số chi nhánh; HTML chuẩn hóa), SĐT, nhà máy trước khi cấp. App chỉ dùng các trường trùng với hồ sơ công ty của app và bỏ qua phần còn lại. App cũng đọc `MaCty` và `NguoiDaiDien` nếu HAK thêm vào HTML sau này.

| Trường trong giấy phép (HTML) | Trường hồ sơ công ty trong app | Khi giấy phép có giá trị |
|---|---|---|
| `TenCty` | Tên công ty | **Lấy theo giấy phép, khóa sửa** |
| `DiaChi` | Địa chỉ | Lấy theo giấy phép, khóa |
| `MST` | Mã số thuế | Lấy theo giấy phép, khóa; dùng đối chiếu khi cập nhật và khi phục hồi mật khẩu |
| `SDT` | Số điện thoại | Lấy theo giấy phép, khóa |
| `NguoiDaiDien` (nếu có) | Người đại diện pháp luật | Lấy theo giấy phép, khóa; nếu giấy phép không có thì **sửa tay, lưu tay** |
| `MaCty` (nếu có) hoặc suy ra từ MST (`C` + 10 số MST) | Mã công ty | Gắn vào dữ liệu: chỉ điền khi hồ sơ chưa có mã, không đè mã đang dùng |
| `NhaMay`, `DiaChiThuMua`, `MaHS`, link Google Sheets… | (không có trong app) | Bỏ qua |
| (không thuộc giấy phép) | Các mục khác của hồ sơ công ty (ví dụ Quy chế tính lương) | Sửa tay, lưu tay như bình thường |

Bắt buộc `TenCty` và `MST`; `MaCty` tùy chọn (HTML không có ô này); độ dài tối đa 200/300/40/40/200, không ký tự điều khiển. Giấy phép đã cấp với `{}` (chưa có công ty) vẫn chạy: nhập tay như trước và nhắc xin HAK cấp lại.

Cách app dùng (`main/license/company.js`):
- **Thiết lập ban đầu:** hồ sơ công ty tạo từ giấy phép, không còn ô nhập tên/mã.
- **Mỗi lần mở app** và **sau khi cập nhật giấy phép:** đồng bộ vào hồ sơ công ty: **chỉ đè các trường trùng mà giấy phép có giá trị** (tên, địa chỉ, MST, SĐT, người đại diện nếu có); trường giấy phép để trống hoặc không có và các mục khác (ví dụ Quy chế tính lương) giữ nguyên, người dùng sửa tay và lưu tay. Ghi nhật ký `COMPANY_SYNC_BY_LICENSE`.
- **Mã công ty** gắn vào từng dòng dữ liệu (`core/company-id.js`), nên chỉ được điền khi hồ sơ chưa có mã; nếu giấy phép đổi mã khác mã đang dùng, app giữ mã dữ liệu và báo lệch trong Hồ sơ công ty.
- **Giao diện:** Công ty & Sao lưu → *Hồ sơ công ty* chia hai mục: **Sửa thông tin pháp lý** (mục trùng giấy phép đánh dấu `(*)`, chỉ xem và ẩn khỏi ô sửa; nút *Đề nghị cập nhật từ giấy phép…* mở hộp tạo mã yêu cầu HAK4 để HAK cấp lại mã phản hồi và file) và **Sửa thông tin khác** (mục không thuộc giấy phép, sửa tay và lưu bằng *Lưu hồ sơ công ty*); *Giấy phép* hiện ứng dụng, mã máy, hạn dùng (cảnh báo khi còn ≤ 30 ngày), thông tin công ty và nút **Cập nhật giấy phép…**.
- **Cập nhật giấy phép trong app** (quyền `system.admin`, kênh `hak-license-update:*`): yêu cầu `HAK4.` mới → HAK cấp → nạp `HAKA4` + `.haksetup`. Giấy phép cũ giữ nguyên cho tới khi bản mới hợp lệ (chữ ký, đúng app và máy, còn hạn, thông tin công ty đúng định dạng).
- Sửa tay file dữ liệu để đổi thông tin công ty sẽ bị giấy phép đè lại ở lần mở app tiếp theo.

### Setup: Cài mới hay Cập nhật, và đối chiếu mã số thuế

Setup (cài có giao diện) có thêm trang **chọn cách cài** (`build/installer.nsh`, sau bước chọn thư mục); mặc định là *Cập nhật* nếu thư mục cài đã có app, ngược lại *Cài mới*. Lựa chọn ghi vào dấu `install-pending` ("new" | "update").

| Tình huống | Hành vi |
|---|---|
| **Cài mới** | Nếu dữ liệu cũ **cùng MST** hoặc chưa có dữ liệu: nhận bình thường. Nếu MST giấy phép **khác** dữ liệu cũ: màn kích hoạt **cảnh báo** và đòi đánh dấu ô xác nhận rồi mới lưu giấy phép (bấm lại không xác nhận vẫn chặn). Xác nhận xong, thông tin công ty trong app = đúng giấy phép (dấu `mst-confirmed` cho phép đồng bộ đè **một lần** cho đúng MST đó; nhật ký `COMPANY_SYNC_BY_LICENSE` ghi MST cũ → mới). Dữ liệu lương cũ không bị xóa. |
| **Cập nhật / thay đổi** (và mở thẳng app, cài im lặng khi chưa có dấu Setup) | Đối chiếu **mã số thuế** trong giấy phép với hồ sơ công ty của dữ liệu hiện có; khác ⇒ từ chối, giấy phép không được lưu ("Mã số thuế trong giấy phép (…) khác mã số thuế của dữ liệu hiện có (…)"). Máy chưa có dữ liệu hoặc dữ liệu chưa có MST thì không có gì để đối chiếu và được nhận. |
| **Cập nhật giấy phép trong app** (Giấy phép → Cập nhật giấy phép…) | Luôn đối chiếu MST như *Cập nhật*. |
| **Quên mật khẩu quản trị** | File phục hồi **bắt buộc** có thông tin công ty kèm MST và MST phải khớp dữ liệu; thiếu hoặc khác ⇒ từ chối mà **không tiêu hao quyền** (yêu cầu chờ giữ nguyên). Dữ liệu chưa có MST: cho phép và nhật ký ghi "MST dữ liệu trống nên chưa đối chiếu được". Khớp thì nhật ký `AUTH_RESET_BY_LICENSE` ghi "MST khớp dữ liệu". |

**Cảnh báo ngoài lúc kích hoạt:** mỗi lần mở app, nếu MST giấy phép khác MST hồ sơ công ty trong dữ liệu (ví dụ vừa khôi phục bản sao của công ty khác) thì app **không tự đè** thông tin công ty; *Hồ sơ công ty* hiện cảnh báo lệch MST kèm hướng dẫn cài lại bằng Cài mới nếu muốn chuyển công ty. Khi MST vừa đổi theo giấy phép (đã xác nhận), *Hồ sơ công ty* hiện "MST đã đổi từ X sang Y" trong 30 ngày.

So khớp MST bỏ dấu cách/chấm/gạch, không phân biệt hoa thường; MST 13 số (chi nhánh, ví dụ `0123456789-001`) so theo 10 số đầu của doanh nghiệp. Đọc MST của dữ liệu: qua kho đang mở khi app chạy; trước khi app khởi động (Setup, kích hoạt) đọc chỉ-đọc `data.sqlite` hoặc `data.json` (`main/license/data-probe.js`, không ghi, không tạo file).

### HTML quản trị dùng chung

App này dùng nguyên **HTML hiện hành của HAK** (bản gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong HAK_BAOCAONGAY, bản sao ghim nguyên văn ở `tests/fixtures/hak-capphep/`, nguồn và SHA-256 trong `capphep-nguon.json`); **không cần sửa HTML** và repo này không sửa HTML dùng chung. Đã liên thông bằng `tests/e2e/license-admin-html*.cjs`. Hai điểm HAK nên biết:
1. HTML không có ô *Mã công ty*: app tự suy ra `C` + 10 số MST (ổn định giữa các lần cấp lại). Muốn mã thân thiện (ví dụ `HAKQN`) thì thêm ô `MaCty` và `NguoiDaiDien` vào `companyFields` của HTML; app tự nhận.
2. Cặp mã app → tên hiển thị `com.hakgroup.luongoffline` → `Tinh Luong HAK` (HTML hiện chưa có bảng tên, không bắt buộc).

## Quên mật khẩu quản trị (khôi phục bằng phản hồi của HAK)

Dành cho trường hợp bật đăng nhập (nhiều tài khoản từ bản cũ, hoặc một tài khoản) mà quên mật khẩu Admin và không còn mã khôi phục.

1. Màn đăng nhập có nút **Quên mật khẩu quản trị (HAK phục hồi)…** (chỉ hiện khi đang dùng đăng nhập; chế độ một người dùng trực tiếp không có màn này).
2. Mỗi lần bấm hiện một mã yêu cầu `HAK4.` **mới** (nonce và khóa X25519 mới, lưu riêng ở `reset-pending.hakreq`, không lẫn với yêu cầu kích hoạt). Người dùng gửi mã cho HAK.
3. HAK cấp `HAKA4.…` và file `.haksetup` **như bình thường bằng HTML dùng chung, không phải sửa HTML**.
4. Người dùng nhập `HAKA4`, chọn file, gõ tên Admin cần đặt lại và mật khẩu mới. Tiến trình chính xác minh bằng đúng bộ kiểm tra cấp phép (chữ ký HAK, yêu cầu còn chờ, đúng app và máy, còn hạn, giải mã), rồi đặt mật khẩu mới:
   tài khoản và dữ liệu giữ nguyên, tài khoản bị khóa được mở, bỏ cờ "phải đổi mật khẩu", nhật ký ghi `AUTH_RESET_BY_LICENSE` (người thực hiện `#license`, không ghi mật khẩu).
5. Quyền đặt lại dùng **một lần**: yêu cầu chờ bị xóa ngay khi xác minh xong; phản hồi cũ không dùng lại được. Đầu vào sai (tên không phải Admin, mật khẩu yếu/không khớp) bị từ chối **trước** khi dùng quyền; phản hồi sai không xóa yêu cầu chờ. Sai 5 lần khóa 30 giây; mã yêu cầu quá 3 ngày phải tạo mới.
6. Kênh riêng, không qua kênh lưu dữ liệu chung: `hakReset.request/apply` (preload) → `hak-reset:request/apply` (`ipcMain.handle`) → `main/license/reset.js`. Renderer không gửi được dữ liệu người dùng; main tự đọc, sửa và ghi.
   Chỉ nhận từ trang `index.html` của app. Chế độ một tài khoản chỉ đặt lại được tài khoản chủ.

Mã app dùng cho yêu cầu này vẫn là `com.hakgroup.luongoffline` (HAK thấy cùng mã app và mã máy; HAK nên xác minh danh tính người yêu cầu trước khi cấp, vì phản hồi này đặt lại quyền Admin).

## Lưu trữ

`%LOCALAPPDATA%\HAK\LuongOffline\license.haklic` (ngoài thư mục dữ liệu lương nên khôi phục/xóa dữ liệu không mang theo hay làm mất giấy phép),
được bảo vệ bằng Electron `safeStorage` (DPAPI, gắn với người dùng Windows hiện tại). Nếu hệ điều hành không có kho bảo vệ thì **từ chối lưu** (không hạ xuống dạng rõ).
Yêu cầu đang chờ duyệt lưu ở `pending.hakreq` (bảo vệ như trên, giữ 14 ngày để người dùng mở lại app trong lúc chờ HAK trả lời). Khóa riêng X25519 chỉ ở máy này, renderer không đọc được.
Trong Setup, `install-pending` là dấu "cần phê duyệt".

## Khóa thử và bản QA (không bao giờ lên bản phát hành)

- Mã nguồn luôn giữ `policy.json` = bản phát hành. CI kiểm bằng `node scripts/license-policy.cjs --check` ở job `check` và trước khi dựng bản QA, rồi lại sau khi dựng.
- Chạy từ mã nguồn (app **chưa** đóng gói): `HAK_LICENSE_TEST_PUBKEY` đặt khóa người cấp thử; `HAK_LICENSE_PROTECTOR=plain` dùng kho không mã hóa; `HAK_LICENSE_DIR` đổi thư mục lưu;
  `HAK_LICENSE_MACHINE_OVERRIDE` (kèm khóa thử) mô phỏng máy khác. **Bản đóng gói bỏ qua toàn bộ các biến này** (có kiểm thử `license-packaged.cjs`).
- `scripts/license-test-provision.cjs` cấp giấy phép thử cho chính máy kiểm thử để các bộ E2E cũ chạy được.
- Bản **QA** của CI (`license-policy.cjs --qa`) mang khóa thử sinh mới mỗi lần, dựng ra `dist-qa/` chỉ để chạy bộ kiểm cài đặt đầy đủ; không tải lên, không phát hành.
  Bản phát hành (`dist/`) dựng trước, được kiểm bằng `license-packaged.cjs` và băm SHA-256 trước/sau như trước đây.

## Kiểm thử

| Lệnh (trong `LuongHAK_Offline/`) | Nội dung |
|---|---|
| `node --test tests/unit/license-protocol.test.js tests/unit/license-service.test.js` | Giao thức, mã máy, chính sách khóa, từ chối (khóa lạ, sửa file/phản hồi, yêu cầu cũ, máy khác, mã app khác, hết hạn), dịch vụ lưu/kiểm lại, dấu cài lại |
| `xvfb-run -a node tests/e2e/license.cjs` (Windows: không cần xvfb) | Electron thật: mở trực tiếp khi chưa kích hoạt, sao chép mã, kích hoạt qua giao diện, mở lại, đổi máy, sửa file giấy phép, Setup `--hak-enroll-install`, hết hạn |
| `xvfb-run -a node tests/e2e/license-admin-html.cjs` | Liên thông với `HAK-CapPhep.html` thật (bản sao nguyên văn ở `tests/fixtures/hak-capphep/`) trên Chromium, bằng khóa thử tạo ngay trong HTML |
| `xvfb-run -a node tests/e2e/license-company.cjs`, `node --test tests/unit/license-company.test.js tests/unit/license-data-probe.test.js` | Công ty trong giấy phép: thiết lập, đồng bộ mỗi lần mở, khóa sửa, giữ mã công ty, cập nhật giấy phép trong app, giấy phép cũ `{}`; Setup Cài mới/Cập nhật, đối chiếu mã số thuế và cảnh báo MST khác dữ liệu; chống chỉnh lùi đồng hồ |
| `xvfb-run -a node tests/e2e/license-admin-html-company.cjs` | Liên thông HTML hiện hành: đòi đủ thông tin và MST, cấp công ty, app kích hoạt và suy ra mã công ty, cập nhật khi đổi địa chỉ, từ chối MST khác; đường Báo cáo ngày không đổi |
| `xvfb-run -a node tests/e2e/license-reset.cjs`, `node --test tests/unit/license-reset.test.js` | Quên mật khẩu quản trị: yêu cầu mới mỗi lần, từ chối phản hồi sai, đặt lại, mở khóa, nhật ký, dùng một lần |
| `node tests/e2e/license-packaged.cjs --exe <app đã đóng gói>` | Bản phát hành: chặn khi chưa kích hoạt, `policy.json` trong asar là bản phát hành, bỏ qua mọi biến thử |
| `node tests/e2e/installed-setup.cjs --setup <Setup QA>` (CI, `HAK_QA_ISSUER_PEM`) | Cài thật NSIS, kích hoạt qua giao diện bằng DPAPI thật, lưu/đóng/mở, nâng cấp đè, gỡ |

Các E2E cũ chạy với `eval "$(node scripts/license-test-provision.cjs)"` (CI tự làm bước này).

## Chống chỉnh đồng hồ và hiệu năng

- Mỗi lần chạy thành công app ghi dấu thời gian (bảo vệ như giấy phép). Đồng hồ lùi quá **1 ngày** so với dấu này thì bị chặn ("Đồng hồ hệ thống đang lùi"); chỉnh lại giờ đúng hoặc nạp giấy phép mới (xóa dấu). Dấu không vượt hạn dùng nên đặt nhầm sang ngày xa rồi sửa lại không bị khóa oan.
- Mã máy trên Windows (`reg.exe` + PowerShell) chỉ tính **một lần mỗi lần mở app** (trước đây mỗi lệnh kiểm tra gọi lại).

## Giới hạn đã biết

- App Electron không ký số; `policy.json` và mã nằm trong `app.asar` (không được ký/mã hóa). Người có quyền sửa file cài đặt có thể vá mã kiểm tra.
  Cấp phép offline ở đây ngăn dùng nhầm, sao chép giữa máy và quá hạn; không phải DRM chống người có quyền quản trị máy.
- Chưa chạy được trên máy Windows thật trong phiên phát triển này: xem phần "Cần HAK xác nhận" trong `docs/releases/v2.1.39.md`.
