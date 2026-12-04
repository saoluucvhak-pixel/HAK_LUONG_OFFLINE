# KCS FINAL ACCEPTANCE REPORT — HAK_LUONG_OFFLINE V10.4, Setup 2.1.43
Ngày 04/12/2026. **Kết luận: `KCS_PASS — READY_FOR_OWNER_RELEASE_APPROVAL`.** Đây là kết luận nghiệm thu kỹ thuật, **không phải** quyền phát hành. Chưa merge, chưa tag, chưa publish; cần chủ sở hữu phê duyệt (mục 15).

## 1. Ứng dụng và phiên bản
HAK Lương Offline V10.4 (Tính Lương HAK), Setup `2.1.43`, Product ID `com.hakgroup.luongoffline`, App ID `vn.hak.luong`, kiến trúc Electron/SQLite, HAK V4, public key production không đổi (`aS9Vy_…E_E`, `qa:false`, giống `main`).

## 2. Candidate và chuỗi bằng chứng
| Mục | Giá trị |
|---|---|
| SHA mã nguồn candidate | `ae463321ba535057ec2f6e85d51cb263e53e5b88` (`qa/luong-2.1.43-acceptance`) |
| CI #855 | [https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261) — 7 nhóm success, `publish-release` skipped |
| GUI #42 | [https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259) — success |
| Artifact bộ cài | `15837563155` (`HAK-LUONG-V10.4-Windows-Setup-855`) |
| Production run | [https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505) — 106 PASS, 0 FAIL |
| SHA harness | `88c9f7ec7b34fe476b40edf09da786b0c38df8f2` |
| Artifact kết quả production | `15841524248` |
| SHA commit hồ sơ trước KCS | `42bd9f7c539548aa37e6dd578def54508bc9e4e7` |
Bốn loại SHA (mã nguồn, harness, hồ sơ, hash tệp) không bị đánh đồng.

## 3. SHA256 tính độc lập
EXE `b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282` · ZIP `60cbd9c7a4657b26b89b63a02f26f0e232f5e46d64d08fe3378742a181f877d6` — tải lại artifact và tính lại, **khớp** giá trị đã khóa (`KCS_ARTIFACT_VERIFICATION.md`). Lưu ý: CI #855 dựng từ merge-ref của PR; mã nguồn tương đương `ae463321` (chênh chỉ ở `docs/`).

## 4. Gate G0–G5
| Gate | Kết quả | Căn cứ |
|---|---|---|
| G0, G1 | Đạt (giữ nguyên) | hồ sơ V3.3, tuân thủ G1 |
| G2 | Đạt có ngoại lệ đã duyệt | TC-50, LC-26 |
| G3 | **Đạt** | production 47335029505: kích hoạt, Recovery trước/sau nâng cấp, Repair, rollback, cài lại |
| G4 | **Đạt** | CI #855, GUI #42, upgrade gates 47332226102, TC-08 47332226079, SHA256 độc lập |
| G5 | **KCS_PASS — chờ chủ sở hữu phê duyệt phát hành** | báo cáo này |

## 5. Ma trận 205 tiêu chí
Đếm trực tiếp: **196 PASS · 0 PARTIAL · 0 FAIL · 2 DEFERRED (TC-50, LC-26) · 7 N/A**; TC 72, LC 48, LU 25, RC 60; không trùng, không thiếu (`KCS_ACCEPTANCE_MATRIX_REPORT.md`). Đã sửa RC-60 (trích run failure).

## 6. Production 106 assertion
106/106 pass, đối chiếu từng nhóm (`KCS_PRODUCTION_RECOVERY_REPORT.md`).

## 7. TC-56 và RC-59
Đạt. Kích hoạt production 2.1.41; Recovery hợp lệ bằng ba phản hồi production niêm phong riêng (kích hoạt, trước nâng cấp, sau nâng cấp lên candidate); sáu ca từ chối, phát lại bị từ chối, mật khẩu cũ/mới, tài khoản khác, giấy phép nguyên byte, snapshot chỉ đổi trường xác thực của admin và đúng một nhật ký `AUTH_RESET_BY_LICENSE`.

## 8. Bảo toàn dữ liệu
Baseline có nội dung ở mọi bảng áp dụng; kỳ chốt 08 (có lịch sử mở chốt) và 09/2026, Suất cơm, công CC, thưởng, tạm ứng, hồ sơ nhân sự giữ nguyên byte qua 2.1.38 → 2.1.41 → candidate → Repair → rollback → cài lại; `integrity_check` ok. Tiền cơm: công CC và chứng từ Suất cơm là hai nguồn riêng, tổng đúng công thức (unit `meal-cc-vs-tiencom-multi`). TC-64: bổ sung `U-DUR-07` (kill -9 trước COMMIT).

## 9. Bảo mật
Không phát hiện P0/P1 chưa xử lý; không rò HAKA4/`.haksetup`/khóa; HAKR1/HAKRA1 production OFF (`KCS_SECURITY_EXCEPTION_REPORT.md`).

## 10. Ngoại lệ
TC-50 (Recovery Install Admin production phụ thuộc HAKR1/HAKRA1) và LC-26 (cấp hàng loạt P2) — phê duyệt Issue #234 comment 7403705777 và 7403524905, phạm vi không mở rộng.

## 11. Giới hạn kiểm thử
1. Giấy phép hết hạn không kiểm trên bản production; dựa vào e2e QA LU-D07 trên candidate (CI #855).
2. Ca hủy giữa chừng/lỗi ghi trong Recovery chỉ kiểm ở QA, không ở production.
3. Recovery chỉ kiểm cùng công ty (MST) với kích hoạt trên production; khác MST kiểm bằng unit.
4. Dữ liệu giả lập, máy Windows runner cô lập; chưa kiểm trên máy khách hàng.
5. Không đọc được BUILD_INFO bên trong EXE (không có 7-Zip); BUILD_INFO chỉ có chính thức sau dựng trên `main`.
6. CI #855 dựng từ merge-ref PR (xem mục 3).
7. **Tính độc lập:** KCS này do Agent KCS tái kiểm từ nguồn; cùng dòng Agent đã viết harness và hồ sơ production. Nếu chủ sở hữu yêu cầu KCS người/bên thứ ba, đó là bước bổ sung.

## 12. Lỗi phát hiện và đã xử lý
- Harness còn pin candidate cũ `ea2e0e8` → pin lại `ae463321`.
- Runner từ chối gói HAKSEAL1 do chân trang tự động → sửa `88c9f7e` (run chạy lại đạt).
- Manifest còn `313a66f`, `null` artifact/hash, `pending` → đồng bộ (`KCS_DOCUMENT_CONSISTENCY_REPORT.md`).
- RC-60 trích run failure → thay bằng run hiện hành.
- Fixture production rỗng ở nhiều bảng → fixture đầy đủ, kỳ chốt tạo bằng luồng nghiệp vụ.

## 13. Blocker kỹ thuật còn lại
Không. Việc còn lại chỉ là phê duyệt chủ sở hữu và dựng bản phát hành trên `main` (mục 15). Mục dọn dẹp không chặn: các trường kiến trúc `null` trong Manifest (xem báo cáo đồng bộ), liên kết run cho 10 dòng PASS chỉ ghi tên test.

## 14. Kết luận KCS
`KCS_PASS — READY_FOR_OWNER_RELEASE_APPROVAL`.

## 15. Điều kiện và trình tự phát hành (chỉ sau phê duyệt của chủ sở hữu)
1. Kiểm khả năng merge: `main ← qa/luong-2.1.43-acceptance` (60 commit, 0 xung đột) và `main ← feat/ux01-v33-acceptance` (71 commit, 0 xung đột), thử bằng `git merge --no-commit`. PR #237 (base `feat/ux01-v33-acceptance`, draft) và #236, #233 (draft) chưa merge.
2. Merge hồ sơ + candidate vào `main` theo thứ tự đã duyệt, không force-push; đặt `docs/releases/v2.1.43.md` (đã có) trước khi chạy cổng phát hành.
3. Chạy CI trên `main` (`release_mode` phát hành): dựng EXE mới, tạo `BUILD_INFO`, `SHA256SUMS`. **EXE dựng trên `main` có SHA256 khác candidate** → phải tính hash lại, chạy lại GUI/installer, upgrade gates và production harness với pin mới; không kế thừa máy móc bằng chứng của `b5c74966…`.
4. Tag `v2.1.43` (Pre-release trước, không nhãn Latest) sau khi cổng phát hành đạt; chủ sở hữu duyệt SHA, run, artifact, checksum.
5. Rollback: giữ stable `v2.1.38` (Latest) và `v2.1.41`; sao lưu thư mục dữ liệu trước khi cài; cài lại bản trước đè lên (đã kiểm rollback 2.1.43 → 2.1.41 giữ giấy phép và dữ liệu); gỡ nhãn/tag Pre-release nếu cần. Chi tiết `HUONG_DAN_NANG_CAP_VA_ROLLBACK_2_1_43.md`.
