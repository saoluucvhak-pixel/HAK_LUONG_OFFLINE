# Rà soát bảo mật, nhánh tồn đọng và cấu trúc repo — 12/12/2026

> Phạm vi: hai prompt rà soát Web App Google Apps Script, chuỗi phụ thuộc npm/Electron, nhánh Git còn lưu và đề xuất cấu trúc repo. Đây là báo cáo trên mã nguồn và lịch sử Git, không phải bằng chứng rằng một deployment Apps Script đang hoạt động hay đã bị khai thác. Không sửa Apps Script trong lượt này; không đổi công thức lương, định danh sản phẩm, khóa HAK V4, file khóa SHA-256 hay tiêu chí nghiệm thu.

## Tóm tắt điều hành

- **Apps Script cần quyết định chủ sở hữu trước khi thay đổi.** `appsscript.json` đặt `access: ANYONE_ANONYMOUS`, `executeAs: USER_DEPLOYING`; `Webapp.gs` cung cấp nhiều hàm đọc/ghi qua `google.script.run`. Nếu cấu hình này đang được dùng bởi deployment có thật, người ẩn danh có thể gọi các RPC phía máy chủ chạy bằng quyền của người triển khai. Chưa thể xác nhận deployment nào đang hoạt động chỉ từ repo.
- **Dependency:** cập nhật Electron `45.3.2` → `45.7.0`, giữ `electron-builder@26.18.0`; ghim các dependency bắc cầu có vấn đề bằng `overrides`. Không áp dụng phương án `--force` làm hạ major electron-builder. `npm audit` sau cập nhật ghi nhận 0 lỗ hổng. Kiểm tra cài đặt sạch, test và build Windows được chạy riêng; xem kết quả nghiệm thu ở cuối báo cáo.
- **Nhánh:** kiểm kê 34 remote branch khác `main` tại `origin/main` `23a0cdbb797a42083554e0c37d6441081593f584`. Một số nhánh chứa kiểm thử/bằng chứng chưa nằm trong main; có hai nhánh cùng tree; PR #238 và #239 đóng, có thay đổi vào các file bị cấm sửa. Không cherry-pick hay xóa nhánh tự động.
- **Cấu trúc repo:** không đề nghị di chuyển/xóa thư mục trong PR này. Giữ `ci/quality-python/` vì workflow gọi tới; giữ archive tài liệu `docs/releases/`; bảo toàn các thư mục tích hợp/tham chiếu và các nội dung đang chờ quyết định. Nên bắt đầu bằng sơ đồ repo và phân loại chủ sở hữu, chỉ di chuyển sau khi truy vết đủ đường dẫn/workflow và được duyệt.
- **Nghiệm thu:** không thay đổi ma trận 205 tiêu chí hoặc số trạng thái; `TC-50`/`LC-26` tiếp tục `DEFERRED`, `LU-D01..D08` giữ nguyên. Dependency audit không chứng minh nghiệp vụ lương mới và không làm thay đổi trạng thái của tiêu chí nào.

## 1. Apps Script Web App — phát hiện và lựa chọn cần duyệt

### Bằng chứng trong repo

- `appsscript.json`: `webapp.access = ANYONE_ANONYMOUS`, `webapp.executeAs = USER_DEPLOYING`.
- `Webapp.gs`: `doGet()` phục vụ giao diện và gọi `setXFrameOptionsMode(ALLOWALL)`. Các hàm `gui*` là điểm gọi máy chủ từ giao diện; có endpoint đọc nhân sự, chấm công, báo cáo/bảng lương; endpoint thêm/sửa/xóa dữ liệu, chốt, nhập file và đặt cấu hình ID tệp.
- `Webapp.gs` không có kiểm tra danh tính/role ở đầu các RPC; không thấy dùng `Session.getActiveUser()` hay cơ chế xác thực phía máy chủ trong các file Apps Script được rà soát. Việc ẩn nút trên HTML không thể thay thế phân quyền ở máy chủ.
- Tám handler trả `e.stack` kèm lỗi cho client. Năm nhánh nhận upload truyền `base64`, `tenFile`, `mimeType` vào hàm xử lý; `Nhaplieu.gs` giải mã thẳng Base64 để tạo Blob. Chưa thấy giới hạn kích thước và allowlist MIME/đuôi tệp thống nhất tại ranh giới handler. Việc chấp nhận tệp cuối cùng còn tùy bộ phân tích CSV/Excel, nhưng không thay cho giới hạn payload trước giải mã/chuyển đổi.
- Không tìm thấy bằng chứng trong repo về deployment ID, phiên bản deployment đang phục vụ, danh sách URL đang được dùng, hoặc cài đặt quyền thực tế của deployment. Cấu hình trong repo không chứng minh deployment đã được cập nhật theo cấu hình đó.

### Rủi ro

Nếu deployment đang hoạt động đúng với cấu hình công khai trên, đây là **rủi ro nghiêm trọng cần xử lý trước khi tiếp tục cung cấp dữ liệu bảng lương**: người không đăng nhập có thể thử gọi RPC trực tiếp; những RPC được phép chạy dưới tài khoản người triển khai có thể đọc/ghi Sheet hoặc dùng các quyền Drive đã cấp. Hậu quả có thể gồm lộ dữ liệu nhân sự/lương, thay đổi dữ liệu và tiêu hao hạn mức Apps Script/Drive. `ALLOWALL` còn cho phép nhúng trang vào frame bất kỳ, làm tăng nguy cơ clickjacking. Trả stack có thể lộ tên hàm/cấu trúc triển khai. Upload không có trần payload ở đầu vào làm tăng nguy cơ quá tải/quota.

Mức rủi ro thực tế phụ thuộc deployment đang được phục vụ, quyền trên tệp đích, các kiểm tra bên trong hàm nghiệp vụ và người/nhóm đang sử dụng. Chưa có bằng chứng khai thác; cũng chưa có cơ sở để kết luận deployment không còn hoạt động.

### Câu hỏi chủ sở hữu — cần chọn một phương án

**A. Archive deployment cũ, nếu xác nhận không còn cần dùng.** Vào Apps Script **Deploy → Manage deployments**, xác định deployment Web app, URL/ID, phiên bản, người triển khai, access và execute-as. Xác minh chủ sở hữu/đơn vị dùng URL này (bookmark, tài liệu, Sheet, quy trình nội bộ). Nếu đã thay thế và không còn người phụ thuộc, lưu lại ID/phiên bản và archive deployment cũ; sau đó chủ sở hữu kiểm tra URL cũ không còn phục vụ ứng dụng. Ưu tiên archive có thể khôi phục theo quy trình của Google thay vì xóa mù quáng; xóa nhầm deployment có thể làm mất truy cập hoặc khó khôi phục URL vận hành.

**B. Tiếp tục dùng và harden trước khi phát hành deployment mới.** Không chỉ đổi dropdown access: cần thiết kế xác thực/ủy quyền phía máy chủ cho từng RPC, fail closed khi không xác định được người dùng, role allowlist; giới hạn và kiểm tra payload upload, MIME/đuôi, kích thước và tên tệp; bỏ stack khỏi phản hồi; kiểm tra nguồn nhúng/đóng khung; thêm logging tối thiểu, chống lạm dụng/quota và ca kiểm thử truy cập trực tiếp cho tất cả RPC. Xác định mô hình tài khoản dựa trên ràng buộc tổ chức trước khi chọn `USER_ACCESSING` hay phạm vi người dùng. Kiểm thử deployment mới với fixture/dữ liệu giả trước khi chuyển URL. Không thay deployment hiện hữu cho tới khi có kết quả hồi quy và chủ sở hữu duyệt cutover.

**Vui lòng xác nhận: A — archive deployment cũ sau khi kiểm tra không còn người dùng, hay B — giữ dịch vụ và harden?** Cho biết deployment ID/URL có thể chia sẻ nội bộ (không gửi khóa bí mật) và ai còn dùng nếu cần phân tích ảnh hưởng. Cho tới khi có quyết định, không sửa `Webapp.gs`, `appsscript.json`, quyền hoặc deployment.

Tài liệu Apps Script chính thức về deployment: <https://developers.google.com/apps-script/concepts/deployments> (xem phần quản lý deployments trong editor).

### Quyết định (14/12/2026)

Chủ sở hữu chọn **A**: không còn dùng web app cũ. Mã chuyển vào `legacy/apps-script-web-cu/` với `access: MYSELF`, bỏ stack trace khỏi phản hồi. Chủ sở hữu tự archive deployment đang chạy trong Apps Script.

## 2. Chuỗi npm/Electron

- `LuongHAK_Offline/package.json`: Electron `45.7.0`; `electron-builder` giữ `26.18.0`; thêm overrides cho `@electron/asar`, `@electron/universal`, `cross-spawn`, `glob`, `minimatch`, `rimraf`, `tar`. `package-lock.json` được đồng bộ bằng npm; không thay thư viện runtime của ứng dụng ngoài Electron.
- Các phiên bản khóa sau `npm ci`: Electron `45.7.0`, electron-builder `26.18.0`, `@electron/asar 4.3.4`, `@electron/universal 3.0.6`, `cross-spawn 7.1.2`, `glob 14.0.9`, `minimatch 11.0.12`, `rimraf 6.1.4`, `tar 8.1.7`.
- Workflow dùng Node 22. Metadata `engines` của dependency đã khóa yêu cầu Node 22 trở lên cho các gói mới nhất (một số gói cần `>=22.12.0`); xác minh riêng bằng Node 22.23.5 để khớp major CI, không chỉ dựa vào Node 24 cục bộ.
- `scripts/build-windows.cjs` ghim SHA-256 template NSIS và dừng nếu template electron-builder đổi. Đã chạy `npm run dist -- --output-dir=...` để tạo bộ cài Windows x64; build log cho biết electron-builder `26.18.0`, Electron `45.7.0`, tạo NSIS installer. Log ghi không cấu hình chứng thư ký mã, nên bộ cài tạo trong môi trường này không được ký số; đây là kiểm thử build, không phải phát hành.
- Phương án `npm audit fix --force --dry-run` bị loại: nó đề xuất hạ electron-builder từ 26.18.0 xuống 25.x và vẫn còn cảnh báo. Không thay major builder để đổi lấy audit xanh.

## 3. Đối chiếu 34 remote branch khác main

Đếm `unique/equiv` là kết quả `git cherry -v origin/main <branch>`: `unique` là commit có patch chưa thấy tương đương trong main; `equiv` là patch-id tương đương đã có nơi khác. `paths` là số đường dẫn khác theo `git diff --name-only origin/main...<branch>`, không đồng nghĩa với số file thay đổi còn thiếu (nhánh cũ có thể chỉ khác do tiến hóa sau merge). Trạng thái PR chỉ ghi khi tìm thấy PR cùng head trong danh sách GitHub hiện có; không tìm thấy tên head không chứng minh branch đã được xử lý.

| Remote branch | Unique / equiv | Paths | PR / nhận định hành động |
|---|---:|---:|---|
| `audit/luong-2.1.43-exe885` | 10 / 0 | 14 | Bằng chứng, workflow audit và kiểm thử riêng; giữ để đối chiếu TC-47/production, không nhập thẳng các tài liệu lịch sử. |
| `audit/luong-2143-expiry-qa` | 2 / 0 | 2 | Harness QA hết hạn riêng; kiểm nội dung trước khi gộp vào test hiện hành. |
| `audit/luong-2143-tc68-fixture` | 3 / 0 | 11 | TC-68, fixture và tài liệu audit; đối chiếu test/ma trận, chưa cherry-pick. |
| `backup-unpushed-167` | 23 / 0 | 28 | Trùng tree với `claude/adoring-mccarthy-5j9o2i` (`dc26f20…`); chứa test/QA và thay đổi runtime. Giữ ít nhất một bản cho tới khi chủ sở hữu chọn bản lưu/đối chiếu. |
| `chatgpt/luong-restore-phase-guards` | 21 / 0 | 7 | PR #239 đóng; chạm `main/restore.js` (file cấm sửa) và luồng Setup/restore. Không áp dụng; giữ branch làm bằng chứng cho đến quyết định lưu trữ. |
| `claude/acceptance-882-179652717715360` | 28 / 0 | 16 | Hồ sơ/harness nghiệm thu; tìm theo head không thấy PR. Đối chiếu phần test chưa vào main và nguồn bằng chứng trước khi quyết định lưu trữ. |
| `claude/adoring-mccarthy-5j9o2i` | 23 / 0 | 28 | Tree trùng `backup-unpushed-167`; cùng nhóm rủi ro/phạm vi, không cần nhập hai lần. |
| `claude/lucid-johnson-cbg4sg` | 33 / 0 | 30 | PR #229–#232 merged, #233 closed; branch chứa nhiều snapshot cũ và phần dư. Không suy ra xóa an toàn chỉ từ PR đã merge; so tree/workflow trước khi prune. |
| `claude/qa-acceptance-882-identity` | 29 / 0 | 17 | Hồ sơ/kiểm tra identity; chưa thấy PR cùng head. Giữ để đối chiếu evidence và mức trùng với audit branch. |
| `feat/ux01-v33-acceptance` | 7 / 0 | 10 | Nhánh nghiệm thu V3.3 lịch sử; giữ vì gắn với hồ sơ/ngữ cảnh cũ, không gộp vào trạng thái hiện hành. |
| `fix/ci-flakes-2.1.43` | 3 / 0 | 7 | Các sửa test/CI; rà soát từng patch vì CI đã tiến hóa từ 2.1.43. |
| `fix/luong-2143-restore-and-expiry` | 7 / 0 | 7 | PR #238 đóng; gồm `main/restore.js`, bị cấm sửa. Không áp dụng; so riêng phần khác nếu cần sau khi chủ sở hữu cho phép. |
| `handoff/acceptance-execution-v1-20261201` | 18 / 0 | 26 | Nhánh bàn giao cũ, phần lớn hồ sơ/test; đối chiếu với ma trận hiện hành trước khi lưu trữ. |
| `handoff/data-ownership-v1-20261201` | 19 / 0 | 27 | Nhánh bàn giao/phân quyền dữ liệu; kiểm tra các nội dung quyết định LU trước khi gộp/loại. |
| `handoff/luong-v33-acceptance-20261201` | 17 / 0 | 17 | Hồ sơ nghiệm thu V3.3 lịch sử; giữ làm bằng chứng. |
| `handoff/o04-recovery-20261202` | 20 / 0 | 28 | O04/recovery; chỉ đối chiếu, không đổi trạng thái recovery production đã được duyệt. |
| `handoff/v33-consolidated-20261202` | 25 / 0 | 30 | Nhánh tổng hợp hồ sơ; so sánh test/evidence trước khi quyết định lưu trữ. |
| `qa/installer-silent-2143` | 5 / 2 | 5 | Có patch mới và patch tương đương; rà soát các ca silent setup với harness hiện hành. |
| `qa/luong-2.1.43-acceptance` | 0 / 0 | 0 | PR #237 đóng; không có patch/path riêng so với main theo phép đo này. Ứng viên giữ/lưu trữ sau khi kiểm tra workflow còn tham chiếu branch. |
| `qa/luong-2143-release-gate-behavior` | 1 / 0 | 2 | Patch gate riêng; so với script ban hành hiện hành trước khi quyết định. |
| `qa/luong-2143-singleton` | 0 / 1 | 2 | Patch tương đương đã có trong lịch sử Git; khác tree do tiến hóa sau đó, không thấy mã riêng cần cherry-pick. |
| `qa/luong-installer-transaction` | 1 / 6 | 10 | Chủ yếu patch tương đương, một commit mới; đối chiếu test transaction/rollback với main. |
| `qa/luong-o04-rc2` | 0 / 2 | 5 | Hai patch tương đương; giữ nguồn QA, không dùng làm bằng chứng production. |
| `qa/luong-rc2-company-p0` | 0 / 2 | 14 | Hai patch tương đương; rà soát tree/fixtures nếu còn được workflow dùng. |
| `qa/luong-rc38-journal` | 0 / 1 | 2 | Patch tương đương; kiểm tra harness còn cần thiết trước khi archive. |
| `qa/luong-release-approval-gate` | 0 / 2 | 1 | PR #236 đóng; hai patch tương đương với main. Có thể là ứng viên archive sau khi kiểm tra URL/workflow và chủ sở hữu duyệt. |
| `qa/luong-setup-lock-fix` | 0 / 2 | 2 | Patch tương đương; chưa cần cherry-pick. |
| `qa/luong-tc18-directory` | 2 / 2 | 11 | TC-18/VHD, gồm thay đổi `app-src/`; đối chiếu với ma trận và build hiện hành nếu có kế hoạch nhập. Không nhập trong PR này. |
| `qa/setup-2143-activated-repair` | 1 / 0 | 2 | Harness Repair riêng; xác minh với job QA hiện hành trước khi quyết định. |
| `qa/windows-external-active` | 8 / 0 | 7 | Windows QA cho dữ liệu ngoài; so với `qa/luong-tc18-directory`/main để tránh hai harness kiểm cùng phạm vi khác nhau. |
| `qa/windows-setup-2143-diagnostic` | 10 / 0 | 9 | Harness chẩn đoán Windows 2.1.43; giữ evidence, không dùng thay bằng chứng trên EXE mới. |
| `qa/windows-setup-813` | 27 / 0 | 8 | Nhiều test/fixture Windows setup; rà soát giá trị hồi quy và trùng với `qa-windows-package`/workflow hiện tại trước khi archive. |

**Giới hạn:** patch-id tương đương không thay thế review ngữ nghĩa, trạng thái PR không phản ánh mọi branch reference, và triple-dot paths không biểu diễn đầy đủ cây branch cũ. Không có nhánh nào bị xóa/đổi tên/cherry-pick trong lượt này. Trước khi archive nhánh, kiểm tra `.github/workflows`, scripts, URLs/artifact provenance, test evidence, PR references và người đang phụ trách.

## 4. Đề xuất cấu trúc repo (chưa di chuyển/xóa)

| Khu vực | Hiện trạng / đề xuất |
|---|---|
| `LuongHAK_Offline/` | Ứng dụng Electron chính, dependency/build/test nằm tại đây. Giữ đường dẫn vì workflow, installer và hướng dẫn đang dựa vào. |
| Các file Apps Script ở root (`*.gs`, `Webapp.gs`, `appsscript.json`, `index.html`) | Web App/Google Sheets hiện hữu. Chưa chuyển thư mục hoặc đổi cấu trúc trước quyết định archive/harden; tránh làm đứt clasp/deployment thủ công và đường dẫn trong hướng dẫn. |
| `.github/`, `ci/quality-python/`, `scripts/` | Hạ tầng CI/bảo đảm chất lượng đang được workflow gọi. Không xóa hoặc đổi tên dựa trên việc không đi vào bộ cài. |
| `docs/`, đặc biệt `docs/releases/` | Tài liệu quyết định/nghiệm thu và lịch sử phát hành. Giữ archive nguyên trạng; tài liệu mới cần liên kết từ `docs/HAK_PROGRESS.md`, không ghi đè hồ sơ lịch sử. |
| `HAK_SMART_FILTER/`, `HAK_ACCOUNTING_REPORT_STANDARD/`, `HAK_AI_SKILLS/`, `design-system/`, `shared-modules.lock.json` | Có vai trò tham chiếu/tích hợp và một số khóa dùng chung. Không gộp/xóa theo suy luận “không vào bộ cài”; tuân theo `docs/DONG_BO_MODULE_DUNG_CHUNG.md` và quyết định chủ sở hữu. |
| `legacy/`, `experimental/` | Có script riêng và ý nghĩa lịch sử; chưa chứng minh không còn người dùng. Không dọn/xóa. |

Đề xuất theo thứ tự rủi ro thấp: (1) thêm liên kết báo cáo này và lập bản đồ root theo “runtime / CI / shared / archive / Apps Script”; (2) chỉ sau đó xác định thư mục nào cần **đổi tên** (không xóa) bằng tìm tham chiếu toàn repo/workflow; (3) mỗi lần di chuyển dùng commit riêng, sửa consumer, chạy workflow/test liên quan; (4) giữ các ngoại lệ/deferred và lịch sử. PR này chỉ làm bước tài liệu, không tái cấu trúc thư mục.

## 5. Nghiệm thu và kết quả xác minh

- Acceptance matrix giữ 205 mục, trạng thái `TC-50`/`LC-26` `DEFERRED`, bảy `N/A`; các quyết định `LU-D01..D08` không đổi. Báo cáo này bổ sung bằng chứng dependency/build và ghi nhận rủi ro Apps Script, không tuyên bố nghiệm thu nghiệp vụ mới.
- Xác minh sạch sau thay đổi bằng Node `v22.23.5` / npm `10.9.9`: `npm ci` cài 371 gói, audit 372 gói, 0 vulnerabilities; `npm test` **1839/1839 PASS, 0 fail/skip** (không giảm so với baseline đã ghi nhận 1839); `npm run lint` đạt; `npm audit --audit-level=low` 0 vulnerabilities.
- `npm run build:app -- --check` xác nhận `app.js` khớp 31 file trong `app-src/`; `npm run build:app -- --verify` đạt. Không sửa file `app-src/`, nên không cần build sinh file.
- Build Windows NSIS x64 bằng `npm run dist -- --output-dir=...` đã đạt trên Node 22.23.5, Electron 45.7.0, electron-builder 26.18.0; template installer SHA-pinned hợp lệ. Đây là build thử, unsigned (không có chứng thư cấu hình); artifact tạm đã được dọn, không phát hành.
- `git diff --check` được chạy ở bước hoàn tất trước commit. Không triển khai Apps Script, không tạo release/tag, không ký/phát hành bộ cài, không merge.
