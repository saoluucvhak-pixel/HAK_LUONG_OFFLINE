
# KCS — Đóng tồn tại Pha 1 và chuẩn bị tích hợp main Pha 2
Ngày 04/12/2026. Kế thừa `KCS_FINAL_ACCEPTANCE_REPORT.md` (candidate `ae463321…`, KCS_PASS). Không lặp lại KCS; chỉ xử lý tồn tại và chuẩn bị tích hợp.

## 1. Mười dòng PASS thiếu liên kết bằng chứng
Đã bổ sung vào `HAK_ACCEPTANCE_MATRIX.md` (cột bằng chứng, "Bằng chứng KCS bổ sung") test, dòng assertion, run và job cho LC-04, LC-41, LC-47, RC-14, RC-29, RC-40, RC-41, RC-43, RC-46, RC-49. KCS đối chiếu từng dòng với mã và nhận ba nhóm:
- **Đã có bằng chứng chạy trên candidate, chỉ thiếu liên kết:** LC-47, RC-41, RC-40, RC-43, RC-46, RC-49 (unit trong CI #855 job `145012505119`; E2E `o04-company-rc2.cjs` trong run RC2 `47332226051`; production run `47335029505`).
- **Không có test trực tiếp, đã viết test mới đúng tiêu chí:** LC-04 (License Center RC1 từ chối Product ID ngoài danh mục), LC-41 (không có đường mạng trong mô-đun cấp phép; giấy phép máy A không bị vô hiệu bởi máy B), RC-14 (sai Company ID bị từ chối, pending không đổi), RC-29 (đóng modal không tiêu hao pending/grant). Các test nằm ở `tests/unit/kcs-evidence-rc-lc.test.js` trên nhánh `integration/luong-2.1.43`, 4/4 pass, chạy trong CI nhánh tích hợp.
- **Phạm vi:** test mới không đổi mã ứng dụng; chạy trên mã giống hệt candidate. Chúng được đưa vào `main` cùng nhánh tích hợp, không làm đổi trạng thái PASS.

## 2. Manifest
`HAK_IMPLEMENTATION_MANIFEST.json`: đã điền các trường `identity`, `storage`, `license`, `auth`, `migration` từ mã candidate (data roots, databaseId, registry+LKG, schema 5 / SQLite user_version 2, audit, đường dẫn chuẩn tắc, khóa, fingerprint khóa production, đồng hồ, hết hạn, Install Admin, KDF scrypt, lockout bền, step-up, journal/rollback). Còn lại không có giá trị null, unverified, gap hay pending. `recoveryInstall` ghi N/A trên production: HAKR1/HAKRA1 chỉ bật khi app chưa đóng gói và dùng khóa QA (`recovery-o04-company.js`).

## 3. Kiểm tra nội dung bộ cài (BUILD_INFO)
Giải nén NSIS bằng 7-Zip (`7zip-bin`) EXE `b5c74966…ab282` và `app.asar`:
- `package.json` version `2.1.43`; `main/license/policy.json` = `{"publicKey":"aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E","qa":false}` (giống `main`, không có QA key); không có tham chiếu `qa-issuer`.
- `main.js` có `app.setAppUserModelId("vn.hak.luong")`; `main/license/protocol.js` có `com.hakgroup.luongoffline`.
- `hak-payload.json`: 253 tệp, 0 tệp sai hash SHA-256.
- 177 tệp mã (`main`, `core`, `ui`, `v33`, tệp gốc) và `app.js` **giống hệt** nguồn `ae46332` khi bỏ khác biệt CR (bản dựng Windows dùng CRLF).
- **Không có `BUILD_INFO` bên trong EXE**: theo thiết kế, `BUILD_INFO`/`SHA256SUMS` chỉ sinh khi dựng phát hành trên `main` (cổng phát hành kiểm `BUILD_INFO = tag`). Do đó bộ cài dựng từ `main` bắt buộc phải kiểm lại; không dùng EXE candidate để phát hành.
- Hash artifact tính lại độc lập (ZIP `60cbd9c7…`, EXE `b5c74966…`): xem `KCS_ARTIFACT_VERIFICATION.md`.

## 4. Bằng chứng tính tái lập
Bản dựng CI nhánh tích hợp (run #856, artifact `15845754831`) cho EXE SHA256 `25d52f8d8db64fc154592227d5ecc9205dcac75d148d9b2c1f88311aeafe1f13` (ZIP `f2b253c0978791dd1ecc1dc29f9a37d092d363c622510848891aac815ab675b7`), **khác** EXE candidate dù mã ứng dụng giống hệt (cùng kích thước 142.409.800 byte, cùng policy production, cùng `app.asar` sau chuẩn hóa CR). Bản dựng không tái lập bit-by-bit; vì vậy mọi bộ cài mới (kể cả dựng trên `main`) phải được tính hash và kiểm lại riêng. Không đây là bản phát hành; chỉ là bằng chứng.

## 5. Phạm vi kiểm thử production theo chuẩn
Theo `HAK_GROUP_MASTER_STANDARD_V3.3` (mục E2E: dùng fixture và khóa thử, không dùng dữ liệu sản xuất) và checklist Lương/Recovery, chỉ **TC-56, TC-66 và RC-59** đòi bằng chứng bản production/nâng cấp thật; cả ba đã đạt ở run `47335029505`. Các ca hết hạn giấy phép (TC-04, TC-47, RC-44), request/response hết hạn hoặc phát lại (TC-52, RC-21/22), hủy hoặc crash khi đặt mật khẩu (TC-53), sai MST (TC-06, TC-11) được kiểm bằng fixture và khóa thử đúng chuẩn; không mở rộng kiểm thử production. Ngoại lệ TC-50, LC-26 và HAKR1/HAKRA1 production OFF giữ nguyên.

## 6. Quan hệ PR và trình tự tích hợp
| PR | Nhánh → base | Nội dung | Quyết định |
|---|---|---|---|
| #237 | `qa/luong-2.1.43-acceptance` (`ae46332`) → `feat/ux01-v33-acceptance`, draft | 42 commit mã candidate | Tích hợp; hợp nhất sạch (0 xung đột) |
| #236 | `qa/luong-release-approval-gate` (`0c79a00`) → `feat/ux01-v33-acceptance`, draft | 2 commit đổi cổng phát hành (`approved_commit`) | **Không merge**: candidate đã có cổng chặt hơn (`approved_commit` + `approved_run` + `approved_setup_sha256`); hợp nhất sinh 3 xung đột workflow và sẽ hạ cấp cổng. Đề nghị đóng sau phê duyệt |
| #233 | `claude/lucid-johnson-cbg4sg` (`88c9f7e`) → `main`, draft | 21 commit harness QA: workflow `qa-*.yml`, pin candidate, `production-upgrade.cjs`, công cụ niêm phong | **Không đưa vào main**: chứa workflow QA, pin và harness production. Chỉ đưa test thường trực (meal, baseline fixture, U-DUR-07) sang nhánh tích hợp |
| (đã đóng) #235 | `feat/v33-conformance-and-hardening` → `main` | đã merge | `main` đã có nền V3.3 |
Nhánh tích hợp **`integration/luong-2.1.43`**: `feat/ux01-v33-acceptance` (hồ sơ KCS) + `ae46332` (#237) + test thường trực. So với candidate, thay đổi ngoài `docs/` chỉ gồm 6 tệp test và fixture, không có tệp ứng dụng, workflow, khóa QA hay dữ liệu giả lập đóng gói (test không vào bộ cài; EXE chỉ chứa `core/main/ui/v33`).
- `main` không có commit nào mà nhánh tích hợp thiếu (behind = 0); thử `git merge --no-commit` vào `main`: 0 xung đột.
- Trình tự đề nghị: (1) merge nhánh tích hợp vào `main` (một lần, không squash để giữ SHA bằng chứng); (2) CI `main` chế độ `verify` dựng EXE, `BUILD_INFO`, `SHA256SUMS`; (3) KCS và production harness trên EXE mới; (4) phê duyệt rồi `publish` theo `approved_commit`/`approved_run`/`approved_setup_sha256`.

## 7. CI nhánh tích hợp (commit `5c0e7c7`)
Workflow [LUONG HAK V10.4 Windows Setup https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47340918059](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47340918059): consolidation, inherited-quality, Cú pháp·Lint·Unit/Integration/Regression, workspace-visual, E2E Electron thật, electron-e2e, Build bộ cài Windows đều **success**; `publish-release` skipped. GUI [https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47340922338](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47340922338) **success**. Unit cục bộ: 1789/1789 tại `5c0e7c7`; thêm test LC-04 ở `054ed80` (1790 test), chạy lại CI cho commit này ngay sau đó.

## 7b. CI trên commit cuối của nhánh tích hợp (`1272744`)
[Windows Setup https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345061209](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345061209) **success** (bảy nhóm kiểm định và bản dựng Windows; `publish-release` skipped) và [GUI https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345064322](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345064322) **success**. Lượt trên `054ed80` ([https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345035008](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47345035008)) cũng success. Đây là bằng chứng hiện hành cho nhánh tích hợp; các tham chiếu `5c0e7c7` ở mục 7 là lịch sử.

## 8. Trạng thái
`KCS candidate đạt` · `Chờ phê duyệt merge` · chưa merge main · chưa tag · chưa phát hành. Bước tiếp theo (cần phê duyệt chủ sở hữu): merge `integration/luong-2.1.43` vào `main`.
