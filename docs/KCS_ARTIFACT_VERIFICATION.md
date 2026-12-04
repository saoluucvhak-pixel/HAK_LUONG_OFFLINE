# KCS — Xác minh bộ cài và chuỗi bằng chứng (Agent 01)
Ngày 04/12/2026. Kiểm tra độc lập: tải lại artifact, tự tính hash, không dùng số của báo cáo khác.

## Phân biệt các loại SHA
| Loại | Giá trị |
|---|---|
| SHA mã nguồn candidate (`qa/luong-2.1.43-acceptance`) | `ae463321ba535057ec2f6e85d51cb263e53e5b88` |
| SHA harness production (`claude/lucid-johnson-cbg4sg`) | `88c9f7ec7b34fe476b40edf09da786b0c38df8f2` |
| SHA commit hồ sơ trước đợt KCS này | `42bd9f7c539548aa37e6dd578def54508bc9e4e7` |
| SHA256 EXE `TinhLuongHAK-V10.4-Setup-2.1.43.exe` | `b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282` |
| SHA256 ZIP artifact `15837563155` | `60cbd9c7a4657b26b89b63a02f26f0e232f5e46d64d08fe3378742a181f877d6` |

## Kết quả tính hash độc lập
- Tải `actions/artifacts/15837563155/zip` (142.409.798 byte): SHA256 ZIP tính lại `60cbd9c7a4657b26b89b63a02f26f0e232f5e46d64d08fe3378742a181f877d6` — **khớp** digest GitHub và giá trị đã khóa.
- Giải nén `TinhLuongHAK-V10.4-Setup-2.1.43.exe` (142.409.800 byte): SHA256 EXE tính lại `b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282` — **khớp** giá trị đã khóa. Lặp lại hai lần ở hai thời điểm, kết quả như nhau.
- Artifact `15841524248` (kết quả production): digest `3e62d342…e62d32`, gắn với run `47335029505`, `head_sha` `88c9f7ec…`.

## Chuỗi run cùng candidate
| Mục | Giá trị | Kết quả |
|---|---|---|
| CI #855 | [47324629261](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629261), `pull_request`, `.github/workflows/luong-hak-v10-4-setup.yml`, `head_sha` = candidate | success; 7 job bắt buộc success, `publish-release` skipped (chưa được phép phát hành) |
| GUI #42 | [47324629259](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47324629259), `luong-hak-setup-gui-probe.yml`, `head_sha` = candidate | success |
| Unit/Integration/Regression | job `145012505119` và `145020258344` | 1778 test, 1778 pass, 0 fail, 0 skipped, 0 todo |
| Production | [47335029505](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47335029505), `push`, `head_sha` = `88c9f7ec…` | success; `results.json` 106 assertion, 106 pass, 0 fail |

## Điểm KCS phải ghi nhận
1. CI #855 chạy theo sự kiện `pull_request`, nên bước checkout dựng từ **merge-ref** của PR #237 (`b8a594ea…`), không phải đúng commit `ae463321`. Merge-ref này là ref tạm, GitHub không còn truy lại. Chênh lệch giữa nhánh candidate và nhánh hồ sơ (base của PR) chỉ nằm trong `docs/` (kiểm bằng `git diff --name-only qa…feat/ux01-v33-acceptance`, không có tệp ngoài `docs/`), nên mã nguồn trong EXE tương đương `ae463321`. Hash EXE được khóa theo artifact, không theo ref.
2. Bản dựng phát hành: job `Build bộ cài Windows` dựng gói chính thức vào `dist/` (policy `qa:false`, public key `aS9Vy_CfraLPjzI_TEcJWjDoccAnhxdN_E54iPQOE_E`, đúng bằng `main` và kiểm `license-policy.cjs --check`); bản QA dựng riêng vào `dist-qa` và không tải lên. Artifact tải lên là `dist/*Setup*.exe`.
3. **Bằng chứng hành vi chống QA key:** EXE chấp nhận phản hồi HAKA4 production do chủ sở hữu ký (kích hoạt và hai lần Recovery trong run 47335029505). Bản đóng QA không thể xác minh chữ ký production.
4. `BUILD_INFO` chỉ tồn tại sau dựng trên `main` (`docs/releases/BUILD_INFO_2.1.43_CANDIDATE.json` là hồ sơ candidate). KCS không giải nén được NSIS trên môi trường này (không có 7-Zip), nên không đọc BUILD_INFO bên trong EXE; version, appId (`vn.hak.luong`), productName lấy từ `package.json` tại candidate (`2.1.43`).
5. Bộ cài dùng trong production run là đúng EXE trên: workflow `qa-production-upgrade.yml` kiểm `exeSha256` trong `.github/qa/production-upgrade.json` (`b5c74966ad162ee23b392b71a336a7fbe6762d0265a3c3ef38bb8ae52d5ab282`) và dừng nếu lệch; log run ghi `CANDIDATE_SHA256=b5c74966…`.

**Kết luận Agent 01: đạt.** Không có sai lệch hash; một lưu ý (merge-ref) đã ghi.
