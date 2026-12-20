# Bản sao ghim của công cụ cấp phép HAK

`HAK-CapPhep.html` là bản sao NGUYÊN VĂN (không sửa) của công cụ cấp phép gốc `desktop-app/licensing/HAK-CapPhep-MoiApp.html` trong repo HAK_BAOCAONGAY
(bản "mọi app" có danh mục app được cấp phép, gồm `com.hakgroup.luongoffline`). Nguồn và SHA-256 ghi ở `capphep-nguon.json`: `1f5c6f34b7179a26f6c9b06aee999ec84f1b3cdc3db624ce445275cab34e209b`.
Lịch sử: `installer-v2.6.0-16.1` (HAK_BAOCAONGAY) → `HAK-CapPhep_28012026` → `MoiApp` → `MoiApp_1` (SHA-256 `c6137861…f94713`) → bản gốc trong HAK_BAOCAONGAY (20/12/2026).
Chỉ dùng cho kiểm thử `tests/e2e/license-admin-html.cjs` và `license-admin-html-company.cjs` (khóa người cấp THỬ do chính bài kiểm thử tạo trong trình duyệt, không dùng khóa HAK thật).
`tests/unit/capphep-nguon.test.js` kiểm bản sao trùng mã băm đã ghim và danh mục có app lương. Khi bản gốc đổi: chép lại nguyên tệp, cập nhật SHA-256 ở `capphep-nguon.json` và trong `license-admin-html.cjs`.
