# KCS — Đồng bộ Manifest và hồ sơ (Agent 04)
Kiểm tra tại commit `42bd9f7`, sửa trong lượt này.

## Phát hiện (Manifest) và xử lý
| Trường | Trước | Sau |
|---|---|---|
| `status` | `GUI_42_AND_CI_855_PASS_PRODUCTION_RECOVERY_PENDING` | `CI_855_GUI_42_PRODUCTION_106_PASS_KCS_PASS_READY_FOR_OWNER_RELEASE_APPROVAL` |
| `repository.headSha` | `313a66f…` | `ae463321ba535057ec2f6e85d51cb263e53e5b88` (+ `headShaNote` phân biệt SHA mã nguồn/harness/hồ sơ) |
| `build.candidate.sha` | `313a66f…` | `ae463321ba535057ec2f6e85d51cb263e53e5b88` |
| `build.candidate.ci` | run 313a66f, `versionGate: pending` | CI #855, GUI #42, nêu `builtFrom` merge-ref |
| `build.candidate.artifactId` / `exeSha256` / `zipSha256` | null | `15837563155` / `b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282` / `60cbd9c7a4657b26b89b63a02f26f0e232f5e46d64d08fe3378742a181f877d6` + `independentHashVerification` |
| `evidence.currentVerification` | `313a66f`, `PENDING` | candidate, CI/GUI/production, `PASS` |
| `progress.blockers` | gồm "Verify … on successor 313a66f" | còn lại: phê duyệt chủ sở hữu (G5) và BUILD_INFO/SHA256SUMS dựng trên main |
| `gateStatus` G3/G4/G5 | scope open / SHA verified / PENDING | G3 PASS (run 47335029505), G4 PASS, G5 `KCS_PASS_READY_FOR_OWNER_RELEASE_APPROVAL` |
| `currentKcsCheckpoint.matrix` | 194/2/2/7 | 196/0/2/7 |
Thêm khối `kcs` (kết luận, báo cáo, ma trận, ghi chú độc lập). JSON hợp lệ.

## Các giá trị `null` hoặc "unverified" còn lại
`identity.userData`, `identity.databaseIdStrategy`, `storage.registry`, `storage.audit`, `license.issuerPublicFingerprint`, `license.clockPolicy`, `license.expiryPolicy`, `auth.installAdmin`, `auth.stepUp`, `migration.journal/rollback`, `storage.cacheTempDrafts[2]`, `storage.canonicalPathPolicy`, `storage.lockPolicy`, `auth.lockout`: đây là trường mô tả kiến trúc khai báo từ giai đoạn G0, **không phải trạng thái nghiệm thu**. KCS không tự điền vì không có căn cứ mới; hành vi tương ứng được các tiêu chí TC/LU/RC trong ma trận kiểm. Ghi nhận là mục dọn dẹp không chặn phát hành.

## Tài liệu
- `HAK_ACCEPTANCE_MATRIX.md`: 205 dòng, 196/0/2/7, thêm bảng hiệu lực bằng chứng, sửa RC-60.
- `HAK_CONFORMANCE_REPORT.md`, `HAK_PROGRESS.md`, `TEST_RESULTS.md`: các dòng 188/190/194 PASS còn lại là **lịch sử** theo tiêu đề từng mục; mục hiện hành đã nêu 196/0. Thêm `KCS_*` và `KCS_FINAL_ACCEPTANCE_REPORT.md`.
- `CHANGELOG.md` (Unreleased) và `docs/releases/v2.1.43.md` (bắt buộc cho cổng phát hành mục 6) đã bổ sung.
- Không còn hai tài liệu hiện hành mâu thuẫn về trạng thái TC-56/RC-59 (tìm `PARTIAL` và `TC-56`: các nhắc còn lại đều thuộc mục lịch sử).

**Kết luận Agent 04: đạt** sau chỉnh sửa; một mục dọn dẹp không chặn nêu trên.
