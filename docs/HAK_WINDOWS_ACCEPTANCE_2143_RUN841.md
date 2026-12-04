# Windows Acceptance — Setup 2.1.43, đúng EXE của CI #841

- **Candidate:** `9292578bd6c4c7500cf7593aea770652f7199255` (nhánh `qa/luong-2.1.43-acceptance`, PR #237)
- **Build:** CI #841, run `47274061995`, artifact `15813517992` (`HAK-LUONG-V10.4-Windows-Setup-841`), version gate PASS.
- **EXE SHA-256:** `f30ce9675bf10ed5e0d17859d65bf1a98e5ae67651c6e0b1ba2fefe630c650de`
  (workflow từ chối chạy nếu run, SHA, artifact hoặc SHA-256 không khớp; log ghi `Pinned candidate SHA256=F30CE967…` không có bước build từ nguồn).
- **Bản stable đối chiếu:** 2.1.38, SHA-256 `7a7617410d51d164e43ab1ca4f9f5890c986df0035f757ecdf21b7d6abd4404c`.
- **Run kiểm thử:** [47282208338](https://github.com/saoluucvhak-pixel/HAK_LUONG_OFFLINE/actions/runs/47282208338) trên `windows-latest`, commit workflow `aaa32d2` (nhánh `claude/lucid-johnson-cbg4sg`). Job `verify (core)` và `verify (gui)` đều SUCCESS.
- Run 47274375413 trước đó chạy trên bản dựng chẩn đoán từ nguồn `0ab1631`, **không** dùng làm bằng chứng của bộ cài cuối.

## Kết quả (QA trên runner cô lập, dữ liệu giả lập; không phải production thật)

| Mục chỉ đạo | Ca | Kết quả |
|---|---|---|
| 1. APP ghi SQLite, Setup phải từ chối | TC-64-Stable-app-writing-while-Setup-starts | PASS |
| 2. Setup chạy, APP từ chối | TC-64-Installed-candidate-start-during-Setup (exit 32) | PASS |
| 2. Sau khi nhả khóa Setup, APP mở được | TC-64-Candidate-starts-after-Setup-fence-released | PASS |
| 3. Hai Setup đồng thời | TC-64-Second-Setup-refused | PASS |
| 4. Hai APP đồng thời | TC-64-Installed-candidate-refuses-duplicate-launch | PASS |
| 5. WAL chưa commit | TC-66 core/gui: SQLite và 12.392 byte WAL giữ nguyên trước kích hoạt | PASS (phạm vi nâng cấp; không có ca ngắt giữa giao dịch ghi) |
| 6. Hủy wizard | TC-30-Cancel-GUI-before-install | PASS |
| 7. Đầy ổ đĩa | Setup-refuses-a-full-installation-volume (exit 112, bản cũ và SQLite còn) | PASS |
| 8. Ngắt giữa staging | Forced-stop-during-extraction-no-data-change | PASS |
| 9, 10, 11, 12, 16. Ngắt giữa cutover, tự phục hồi chương trình, shortcut, metadata gỡ cài, khởi động lại | Forced-stop-after-cutover-recovers-program-and-metadata | PASS (chương trình chạy được, SQLite, shortcut, metadata uninstall) |
| 13. Repair | Repair-same-version-reinstall-application-file (khôi phục app.asar) | PASS (EXE chính chưa có ca xóa riêng) |
| 14. Gỡ và cài lại | TC-30-Uninstall-and-reinstall (core) + TC-30-GUI-uninstall-and-reinstall (gui) | PASS |
| TC-66/LU-24 phần cơ học | Nâng cấp stable 2.1.38 → 2.1.43, silent và GUI | PASS cho SQLite/WAL; chưa gồm kích hoạt production |
| Rollback | Rollback-binary-to-verified-stable-installer | PASS (không phải rollback tự động khi đang giải nén) |

## Chưa được chứng minh bởi run này
- Mục 15: chỉ kiểm SQLite; **license.hak và credential** chưa được đối chiếu băm trước/sau trong suite này.
- Ngắt giữa một giao dịch ghi SQLite đang mở (WAL chưa commit thực sự).
- Xóa riêng EXE chính rồi tự phục hồi.
- Toàn bộ nhóm C (nâng cấp có kích hoạt production, đối chiếu nhân sự/lương/thuế/BHXH): cần phản hồi HAK4 production hợp lệ.
