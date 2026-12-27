// ===== UI / GUIDE — Hướng dẫn sử dụng trong app, Quy trình tính lương, Dự thảo Quy chế tính lương =====
// Nội dung Quy chế được SINH TỪ DANH MỤC ĐANG DÙNG (mã lương, phụ cấp, tăng ca, BH, thuế…) và mô tả ĐÚNG công thức của engine.js
// (docs/PAYROLL_FORMULAS.md) — không tự đặt ra quy định mới. Điểm cần công ty quyết định được liệt kê riêng ([Q-xx]).
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HAKGuide = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  // Đọc số theo đúng quy tắc engine.js: n() như engine.num (tỷ lệ, hệ số, số ngày), nm() như engine.money (số tiền).
  // Trước đây n() đổi mọi dấu phẩy thành dấu chấm nên "1.500.000" và "1,500,000" thành 1,5 và quy chế in "2 đ".
  function n(v) {
    if (v === "" || v == null) return 0;
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v).trim().replace(/\s/g, "");
    var dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
    if (dots && commas) { var dec = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ","; s = dec === "." ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", "."); }
    else if (dots > 1) s = s.replace(/\./g, "");
    else if (commas > 1) s = s.replace(/,/g, "");
    else s = s.replace(",", ".");
    var x = parseFloat(s); return isNaN(x) ? 0 : x;
  }
  function nm(v) {
    if (v === "" || v == null) return 0;
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v).trim().replace(/\s|đ|VNĐ|VND/gi, ""), neg = /^-/.test(s); if (neg) s = s.slice(1);
    var x;
    if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) x = parseFloat(s.replace(/\./g, "").replace(",", "."));
    else if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) x = parseFloat(s.replace(/,/g, ""));
    else x = n(s);
    x = isNaN(x) ? 0 : x; return neg ? -x : x;
  }
  function money(v) { var x = Math.round(nm(v)); return x.toLocaleString("vi-VN"); }
  function pct(v) { var x = n(v); if (x > 1) x = x / 100; return (Math.round(x * 10000) / 100).toLocaleString("vi-VN") + "%"; }
  function dmy(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? m[3] + "/" + m[2] + "/" + m[1] : (s || ""); }
  function table(cols, rows) {
    if (!rows.length) return "<p class='g-empty'><i>(Danh mục chưa có dữ liệu — vào Danh mục để khai báo.)</i></p>";
    return "<table class='g-tb'><thead><tr>" + cols.map(function (c) { return "<th>" + esc(c[0]) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + cols.map(function (c) { return "<td>" + (c[2] ? c[1](r) : esc(c[1](r))) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  /** Dòng danh mục còn hiệu lực ở kỳ (năm, tháng) — cùng quy tắc với engine.js hieuLuc. */
  function active(E, list, key, nam, thang) { var m = E.hieuLuc(list || [], key, nam, thang); return Object.keys(m).sort().map(function (k) { return m[k]; }); }

  /** Giải thích "Cách tính" của mã lương → công chuẩn (đúng engine.congChuan). */
  function congChuanText(cachTinh) {
    var s = String(cachTinh || "").toLowerCase();
    if (/thực tế/.test(s)) return "Công chuẩn = số công thực tế đi làm trong tháng";
    if (/nhân với sản lượng/.test(s)) return "Tính theo sản lượng (tấn) × đơn giá khoán";
    if (/^số ngày của tháng\s*$/.test(s)) return "Công chuẩn = số ngày của tháng (28–31)";
    var m = /-\s*(\d+)\s*$/.exec(s);
    if (m) return "Công chuẩn = số ngày của tháng − số Chủ nhật − " + m[1];
    return "Công chuẩn = số ngày của tháng − số ngày Chủ nhật";
  }
  function luongText(r) {
    var ma = String(r["Mã lương"] || ""), ht = String(r["Mã hình thức lương"] || ""), sl = /SP/i.test(ht) ? "Tiền sản lượng = tấn × " + money(r["Số tiền khoán"]) + " đ/tấn; bù SL theo phương pháp chính thức của kỳ. " : "";
    if (ma === "CĐ") return sl + "Lương thời gian cố định = Lương thỏa thuận (không nhân số công).";
    if (ma === "SP") return sl + "Quy chế 2026: lương thời gian = Lương thỏa thuận/ngày × (công lễ + công phép); chọn TG_LE_TANGCA thì dùng (công lễ + công TC).";
    if (ma === "CN1" || ma === "CN2") return sl + "Lương thời gian = Lương thỏa thuận/ngày × Công tính lương thời gian; Quy chế 2026 không chặn công ở công chuẩn, riêng mã tăng ca TC5 loại công TC khỏi công thời gian.";
    return sl + "Lương thời gian = Lương thỏa thuận ÷ Công chuẩn × Công tính lương thời gian. Quy chế 2026: dùng Tổng công, riêng Mã tăng ca TC5 dùng Tổng công − TC; không chặn ở công chuẩn. Xem bảng phân biệt các loại công và cấu hình mã.";
  }
  function phuCapText(r) {
    var ct = String(r["Cách tính"] || "");
    if (!ct.trim() || /cố định/i.test(ct)) return n(r["Tỷ lệ"]) ? "Cố định = Lương thỏa thuận × " + pct(r["Tỷ lệ"]) : "Cố định " + money(r["Số tiền"]) + " đ/tháng";
    var ref = n(r["Tham chiếu"]);
    return "Đủ " + (ref ? "(công chuẩn − " + ref + ")" : "công chuẩn") + " → hưởng đủ " + money(r["Số tiền"]) + " đ; thiếu công → " + money(r["Số tiền"]) + " ÷ công chuẩn × công thực tế";
  }
  function tangCaText(r) {
    var key = String(r["Loại công thức"] || r["Mã tăng ca"] || "").trim(), hs = r["Hệ số tăng ca"];
    var expressions = {
      TC1: "MAX(0, Tổng công − lễ − trung chuyển − phép − TC − công chuẩn) × hệ số + công TC × hệ số",
      TC2: "MAX(0, Tổng công − lễ − trung chuyển − phép − TC − di chuyển − chuẩn áp dụng) × hệ số + công TC × hệ số; chuẩn áp dụng = Công chuẩn 2 nếu > 0, nếu không dùng công chuẩn",
      TC3: "(Công TC + công Chủ nhật) × hệ số",
      TC4: "Công TC × hệ số",
      TC5: "Công TC × hệ số; đơn giá = Tiền tăng ca (nếu tính cố định) ÷ công chuẩn",
      TC6: "MAX(0, Tổng công − trung chuyển − lễ − công chuẩn), không nhân hệ số"
    };
    return expressions[key] ? "Công TC quy đổi = " + expressions[key] + ". Hệ số danh mục: " + hs + ". Tiền TC = công TC quy đổi × đơn giá áp dụng (CN1/CN2 dùng lương thỏa thuận/ngày; mã khác dùng lương thỏa thuận ÷ công chuẩn, riêng TC5 như trên). Nếu có công thức cấu hình hiệu lực, công thức cấu hình được ưu tiên." : "Công thức cấu hình mã " + key + ": xem Danh mục → Công thức → Kiểm thử; chưa có công thức hợp lệ thì báo lỗi, không suy đoán.";
  }

  function payrollDays(ctx) {
    ctx = ctx || {};
    var h = "<section data-guide-payroll-days='1'><h2>Công tính lương là công nào?</h2>" +
      "<p><b>Quy chế 2026</b> — phân biệt công chấm, công chuẩn và công quy đổi. Bộ phận Cơ khí không có công thức riêng theo tên phòng ban: phải tra Mã lương và Mã tăng ca trong phụ lục hiệu lực của nhân viên.</p>";
    h += table([["Loại công", function(r){return r[0];}], ["Nguồn và cách tính", function(r){return r[1];}]], [
      ["Công BT", "Cộng các ô ngày của dòng Hình thức công = BT, đúng kỳ và mã nhân viên."],
      ["Công TC", "Cộng các ô ngày của các dòng hình thức có chữ TC. Đây là công thô, chưa nhân hệ số tăng ca."],
      ["Tổng công", "Cộng mọi hình thức công trừ CC (công cơm); có cả BT, TC, CL (lễ), PN (phép), DC (di chuyển), TRCH (trung chuyển). Không tự hiểu là số ngày có mặt."],
      ["Công chuẩn", "Mẫu số chia đơn giá. Ưu tiên Công chuẩn 2 của nhãn công tác trên dòng BT; tiếp theo Số ngày cơ sở − Số ngày giảm trừ nếu mã lương có khai. Nếu chưa khai ngày cơ sở: Quy chế 2026 dùng ngày lịch tháng − số ngày giảm trừ; cách tính có Chủ nhật thì trừ số Chủ nhật và hậu tố giảm trừ. Không phải số công thực tế đã chấm."],
      ["Công tính lương thời gian", "Quy chế 2026: mã SP chính xác dùng CL + PN; nếu Loại công thức = TG_LE_TANGCA thì CL + TC. Các mã còn lại dùng Tổng công; riêng nhân viên có Mã tăng ca = TC5 thì dùng Tổng công − TC. Không chặn ở công chuẩn."],
      ["Công tính lương trong biến tăng ca", "CONG_TINH_LUONG đưa vào công thức TC1–TC6 = Tổng công, không phải công tính lương thời gian đã loại/đổi ở bước trên."],
      ["Công TC quy đổi", "Kết quả công thức của mã tăng ca và hệ số. Công Chủ nhật chỉ cộng từ hình thức không phải TC và không phải CC; không mặc định cứ Chủ nhật là được cộng tiền như nhau."]
    ]);
    h += "<h3>Đổi công thành tiền theo mã lương</h3>" + table([["Mã lương",function(r){return r[0];}],["Công thức tiền lương thời gian",function(r){return r[1];}]], [
      ["CĐ", "Lương thời gian = Lương thỏa thuận, không nhân công. Nếu phụ lục có chia mức cũ/mới trong tháng thì dùng mức đã bình quân theo công chính."],
      ["CN1, CN2", "Lương thời gian = Lương thỏa thuận (đơn giá ngày) × Công tính lương thời gian."],
      ["SP", "Lương thời gian = Lương thỏa thuận (đơn giá ngày) × (CL + PN), hoặc (CL + TC) khi chọn TG_LE_TANGCA. Tiền sản lượng và bù sản lượng tính riêng."],
      ["TG1, TG2, TG3, TG4 và các mã khác", "Lương thời gian = ROUND(Lương thỏa thuận ÷ Công chuẩn × Công tính lương thời gian, 0). Phân nhánh theo mã chính xác, không theo tên phòng ban. Mã tùy đặt có hình thức SP vẫn nhận tiền sản lượng nhưng không tự chuyển thành nhánh thời gian của mã SP chính xác."]
    ]);
    if(ctx.E && ctx.db){var codes=active(ctx.E,ctx.db.dm_luong,"Mã lương",ctx.nam,ctx.thang);h += "<h3>Mã lương hiệu lực kỳ " + esc(ctx.thang+"/"+ctx.nam) + " — minh họa 29 công đầu vào</h3>" + table([["Mã",function(r){return r["Mã lương"]; }],["Cách tính danh mục",function(r){return r["Cách tính"]||"(trống)";}],["Công chuẩn minh họa theo mã",function(r){var x=ctx.E.congChuanTheoMa(r);return x&&x.loi ? x.loi : ctx.E.congChuan(r,ctx.thang,ctx.nam,29,true); }]],codes);}
    h += "<h3>Ví dụ cơ khí: 29 công BT và 2 công TC</h3><p>Tổng công = 31. Nếu mã lương có công chuẩn 31, đây vẫn là <b>29 công BT + 2 công TC</b>, không phải chấm 31 ngày. Với mã TG và TC4: công tính TG = 31, công TC quy đổi = 2 × hệ số. Với TC5: công tính TG = 29 và tiền TC tính riêng theo đơn giá TC5. Không tự áp TC4/TC5 cho toàn bộ cơ khí.</p>" +
      "<p>Ví dụ TG + TC5: Lương thỏa thuận 9.300.000đ, công chuẩn 31, BT 29, TC 2 → đơn giá TG 300.000đ, lương TG 8.700.000đ. Tiền TC còn phụ thuộc mức tiền và hệ số TC5 trong danh mục. Công chuẩn 31 không tự làm công BT 29 thành 31.</p>" +
      "<p><b>Chế độ cũ:</b> công tính TG khởi đầu = MIN(Tổng công, Công chuẩn), nếu kết quả bằng 0 thì lấy Tổng công; không dùng nhánh SP/TC5 riêng của Quy chế 2026. Luôn kiểm tra Quy chế tính lương của kỳ và bản đã chốt.</p>" +
      "<p><b>Đối chiếu một người:</b> mở phụ lục hiệu lực → ghi Mã lương, Mã tăng ca → cộng các dòng BT/TC/CL/PN → Tính lương → Chi tiết cách tính → xem Công chuẩn, Công tính TG, Công TC quy đổi, đơn giá và tiền. Nếu lương đổi giữa tháng với Áp dụng từ ngày: mức tính TG được bình quân theo công chính trước/sau ngày hiệu lực.</p></section>";
    return h;
  }

  // ===================== 1. Bắt đầu nhanh =====================
  function quickStart() {
    return "<h2>Bắt đầu nhanh — dùng lần đầu</h2>" +
      "<ol class='g-steps'>" +
      "<li><b>Tạo tài khoản Admin</b> (màn hình đầu tiên). Ghi lại <b>mã khôi phục</b> và cất ở nơi an toàn — đây là cách duy nhất vào lại app khi quên mật khẩu Admin.</li>" +
      "<li><b>Công ty & Sao lưu → Hồ sơ công ty</b>: nhập tên công ty, mã số thuế, địa chỉ (hiện trên phiếu lương).</li>" +
      "<li><b>Nạp danh mục chuẩn HAK</b> (cùng màn hình), rồi vào <b>Danh mục</b> kiểm tra từng bảng: Mã lương, Phụ cấp, Tăng ca, Hỗ trợ, Bảo hiểm, Thuế TNCN, Biểu thuế, Giảm trừ, Phòng ban, Chức vụ, Hình thức công. <b>Kế toán phải đối chiếu tỷ lệ BH, biểu thuế, giảm trừ với quy định hiện hành.</b></li>" +
      "<li><b>Người dùng & phân quyền</b>: Admin tạo tài khoản cho từng người, chọn vai trò, đặt mật khẩu tạm.</li>" +
      "<li><b>Nhân sự</b>: thêm nhân viên (hoặc <i>Tải file mẫu → điền → Nhập Excel</i>). Mỗi người cần: <b>hợp đồng lao động</b> + ít nhất 1 dòng <b>Lương & phụ lục HĐ</b> (mã lương, lương thỏa thuận, lương đóng BH, mã BH, phương thức thuế, phụ cấp, tăng ca), <b>tài khoản ngân hàng</b> nếu trả chuyển khoản, <b>người phụ thuộc</b> nếu có.</li>" +
      "<li>Từ tháng đầu tiên: làm theo <b>Quy trình tính lương hằng tháng</b> (tab bên cạnh).</li>" +
      "</ol>" +
      "<div class='g-note'><b>Mẹo nhập liệu:</b> mọi bảng đều có <i>📄 Tải file mẫu</i> (đúng tên cột) và <i>⬆ Nhập Excel</i> có <b>xem trước</b>; hoặc copy nhiều dòng từ Excel rồi <b>Ctrl+V</b> vào một ô. Ngày gõ 15/09/2026 hoặc 2026-09-15; tiền gõ 1.500.000 hoặc 1500000.</div>";
  }

  // ===================== 2. Quy trình tính lương hằng tháng =====================
  function process() {
    var step = function (no, title, who, body) { return "<div class='g-step'><div class='g-no'>" + no + "</div><div><h3>" + title + " <span class='g-who'>" + who + "</span></h3>" + body + "</div></div>"; };
    return "<h2>Quy trình tính lương hằng tháng</h2>" +
      "<p>Thời hạn từng bước (ngày trong tháng) do công ty quy định — ghi vào Quy chế, mục <i>Kỳ hạn trả lương</i>. Cột in nghiêng là vai trò phụ trách theo phân quyền mặc định.</p>" +
      step(1, "Cập nhật hồ sơ & biến động nhân sự", "Nhân sự", "<ul><li>Nhân viên mới: hồ sơ + hợp đồng + phụ lục lương + tài khoản ngân hàng.</li><li>Tăng lương / đổi chức vụ / đổi phòng ban: <b>thêm phụ lục mới</b> có ngày hiệu lực (không sửa phụ lục cũ đã dùng cho kỳ đã chốt).</li><li>Nghỉ việc: <i>Hồ sơ → Cho nghỉ việc</i> (ghi Ngày chấm dứt vào hợp đồng).</li><li>Người phụ thuộc mới / hết hiệu lực: tab <i>Nhân thân</i>.</li></ul>") +
      step(2, "Nhập chấm công", "Trưởng bộ phận / Kế toán lương", "<ul><li>Chọn <b>Kỳ lương</b> ở góc phải trên cùng, vào <b>Chấm công</b>. Mỗi dòng = 1 nhân viên × 1 hình thức công (BT thường, CL lễ, PN phép, TC tăng ca, CC tính cơm…).</li><li>Ô ngày: <code>1</code>, <code>0.5</code>, hoặc <code>1QC</code> (1 công + nhãn công tác QC để tính phụ cấp công tác).</li><li>Nhập Excel nhiều lần không bị trùng: dòng trùng → chọn <b>Bổ sung</b> hoặc <b>Ghi đè</b>; cùng ngày nhập 2 lần cùng số công chỉ tính 1 lần.</li></ul>") +
      step(3, "Nhập sản lượng, Ban dăm xuất hàng, thưởng/trừ, tạm ứng, suất cơm", "Kế toán lương", "<ul><li><b>Sản lượng</b>: mỗi phiếu cân gán cho người được tính; 1 phiếu chia nhiều người thì nhập nhiều dòng cùng số phiếu, tổng KL các dòng không vượt KL gốc.</li><li><b>Thưởng / Trừ</b>, <b>Tạm ứng</b>: theo Ngày hạch toán trong kỳ.</li></ul>") +
      step(4, "Kiểm tra dữ liệu trước khi tính", "Kế toán lương", "<ul><li><b>Công ty & Sao lưu → Kiểm tra dữ liệu</b> (Admin) hoặc xem cảnh báo trên màn hình Tính lương: trùng Mã NV/CCCD, chấm công trùng, ngày sai, thiếu hợp đồng/phụ lục, chuyển khoản thiếu số TK, phiếu cân chia nhiều người…</li><li>Xử lý hết mục <b>Critical/High</b>.</li></ul>") +
      step(5, "Tính lương & đối chiếu", "Kế toán lương", "<ul><li><b>Tính lương → ▶ Tính lương tháng …</b>. Đọc khung <b>Cần kiểm tra dữ liệu</b>.</li><li>Bấm vào 1 dòng để xem <b>chi tiết cách tính</b> và phiếu lương của người đó.</li><li>Đối chiếu: tổng công với bảng chấm công gốc, sản lượng với phiếu cân, <b>Báo cáo lương → Tổng hợp theo phòng ban / So sánh với kỳ trước</b> để phát hiện biến động bất thường.</li></ul>") +
      step(6, "Duyệt", "Người phê duyệt / Giám đốc", "<ul><li>Xuất Excel bảng lương (<i>Xuất Excel…</i>) hoặc in để duyệt theo quy trình của công ty.</li><li>Sai sót → quay lại bước 1–3 sửa dữ liệu, tính lại.</li></ul>") +
      step(7, "Chốt kỳ lương", "Kế toán lương", "<ul><li><b>🔒 Chốt kỳ lương</b>: app tính lại lần cuối, lưu bảng lương + dữ liệu đầu vào + danh mục, ghi người chốt. Dữ liệu phát sinh của kỳ bị <b>khóa</b>.</li><li>App chỉ báo chốt thành công khi đã ghi xuống đĩa.</li></ul>") +
      step(8, "Chi trả & kê khai", "Kế toán thanh toán", "<ul><li><b>Kỳ lương đã chốt → ⬇ Xuất trọn bộ Excel</b>: Bảng lương, BHXH, Thuế TNCN, Danh sách chuyển khoản.</li><li><b>Báo cáo lương → Phiếu chi lương / tạm ứng</b>, <b>Bảng hạch toán</b> cho kế toán tổng hợp.</li><li>In phiếu lương gửi người lao động (<i>In phiếu lương</i>).</li></ul>") +
      step(9, "Sao lưu", "Admin", "<ul><li>App tự sao lưu hằng ngày, trước mọi thao tác lớn và <b>ngay sau khi chốt kỳ</b> (bản sau chốt giữ vĩnh viễn).</li><li>Admin chọn <b>thư mục sao lưu thứ hai</b> (USB / ổ mạng / Google Drive) ở <i>Công ty &amp; Sao lưu</i> → mọi bản sao lưu tự chép sang. Hoặc cuối mỗi kỳ bấm <b>Sao lưu ra file</b> và cất sang USB/Drive. Quá 7 ngày chưa sao lưu ra ngoài máy, Trang chủ sẽ nhắc.</li></ul>") +
      "<h3>Điều chỉnh sau khi đã chốt</h3><ol><li>Chỉ <b>Admin</b> được <b>Mở chốt</b> (bắt buộc ghi lý do). Bản chốt cũ được giữ trong lịch sử.</li><li>Sửa dữ liệu kỳ đó; thay đổi lương thì <b>thêm phụ lục mới</b> (phụ lục cũ đã dùng cho kỳ chốt không sửa được).</li><li>Tính lại → chốt lại thành <b>phiên bản mới</b> → <b>↔ So sánh</b> để xem ai chênh lệch, số tiền bao nhiêu → truy lĩnh/truy thu theo quy chế.</li></ol>";
  }

  // ===================== 3. Dự thảo Quy chế tính lương =====================
  function regulation(ctx) {
    var db = ctx.db, E = ctx.E, nam = ctx.nam, thang = ctx.thang, ct = ctx.congTy || {}, ten = ct["Tên công ty"] || "[TÊN CÔNG TY]";
    var L = active(E, db.dm_luong, "Mã lương", nam, thang), PC = active(E, db.dm_phucap, "Mã phụ cấp", nam, thang), TC = active(E, db.dm_tangca, "Mã tăng ca", nam, thang);
    var HT = active(E, db.dm_hotro, "Mã hỗ trợ", nam, thang), BH = active(E, db.dm_baohiem, "Mã bảo hiểm", nam, thang), TN = active(E, db.dm_tncn, "Mã thuế TNCN", nam, thang);
    var BT = active(E, db.dm_bacthue, "Bậc", nam, thang).sort(function (a, b) { return nm(a["Thu nhập từ"]) - nm(b["Thu nhập từ"]); }), GT = active(E, db.dm_giamtru, "Mã giảm trừ", nam, thang);
    var CC = (db.dm_cc || []).filter(function (r) { return r["Hình thức công"]; });
    // Nhãn công tác đang dùng trong chấm công (VD "1QC" → QC)
    var lab = {}; (db.chamcong || []).forEach(function (r) { for (var d = 1; d <= 31; d++) { var m0 = /^\s*\d+(?:[.,]\d+)?\s*([A-Za-zĐđ][\wĐđ.]*)\s*$/.exec(String(r[("0" + d).slice(-2)] == null ? "" : r[("0" + d).slice(-2)])); if (m0) lab[m0[1].toUpperCase()] = 1; } });
    var labels = Object.keys(lab).sort();
    var ky = thang + "/" + nam, dieu = 0, D = function (t) { dieu++; return "<h4>Điều " + dieu + ". " + t + "</h4>"; };
    var h = "";
    h += "<div class='g-doc-head'><div><b>" + esc(ten.toUpperCase()) + "</b><br>Số: …/" + nam + "/QC-" + esc((ct["Mã số thuế"] || "").slice(-4) || "…") + "</div><div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br><u>Độc lập – Tự do – Hạnh phúc</u><br><i>……, ngày … tháng … năm " + nam + "</i></div></div>";
    h += "<h1>QUY CHẾ TRẢ LƯƠNG, PHỤ CẤP VÀ CÁC KHOẢN THU NHẬP</h1><p class='g-center'><i>(Ban hành kèm theo Quyết định số …/" + nam + "/QĐ ngày …/…/" + nam + " của Giám đốc " + esc(ten) + ")</i></p>";
    h += "<div class='g-warn'><b>DỰ THẢO do phần mềm lập</b> từ danh mục đang áp dụng cho kỳ <b>" + ky + "</b> và đúng công thức phần mềm đang tính. Trước khi ban hành, công ty phải: (1) rà soát với quy định pháp luật hiện hành; (2) lấy ý kiến tổ chức đại diện người lao động tại cơ sở (nếu có); (3) quyết định các điểm ghi <b>[cần quyết định]</b>; (4) công bố công khai tại nơi làm việc.</div>";

    h += "<h3>Chương I. QUY ĐỊNH CHUNG</h3>";
    h += D("Căn cứ") + "<ul><li>Bộ luật Lao động năm 2019 (các điều về tiền lương: Điều 90 – 104) và các văn bản hướng dẫn hiện hành (Nghị định 145/2020/NĐ-CP…).</li><li>Nghị định quy định mức lương tối thiểu vùng đang có hiệu lực.</li><li>Luật Bảo hiểm xã hội, Luật Bảo hiểm y tế, Luật Việc làm (bảo hiểm thất nghiệp), Luật Công đoàn và văn bản hướng dẫn.</li><li>Luật Thuế thu nhập cá nhân và các văn bản sửa đổi, hướng dẫn có hiệu lực tại kỳ trả lương.</li><li>Điều lệ, Nội quy lao động, Thỏa ước lao động tập thể (nếu có) của " + esc(ten) + ".</li></ul><p class='g-small'><i>Ghi chú: phần mềm không thay thế việc đối chiếu văn bản pháp luật; số hiệu văn bản cần kế toán/pháp chế cập nhật khi ban hành.</i></p>";
    h += D("Phạm vi và đối tượng áp dụng") + "<p>Áp dụng cho người lao động làm việc theo hợp đồng lao động tại " + esc(ten) + ". Người làm việc theo hợp đồng dịch vụ/khoán việc: áp dụng khấu trừ thuế vãng lai theo mục Thuế thu nhập cá nhân của Quy chế này.</p>";
    h += D("Nguyên tắc trả lương") + "<ul><li>Trả lương theo vị trí công việc, hình thức lương và kết quả thực hiện công việc thỏa thuận trong <b>hợp đồng lao động và phụ lục hợp đồng</b>; không thấp hơn mức lương tối thiểu vùng đối với công việc giản đơn, thời giờ làm việc bình thường.</li><li>Mức lương của từng người áp dụng theo <b>phụ lục hợp đồng có hiệu lực mới nhất tính đến cuối kỳ lương</b>. Điều chỉnh lương, chức vụ, phòng ban được lập bằng <b>phụ lục mới</b>; không sửa phụ lục đã dùng cho kỳ lương đã chốt.</li><li>Công khai, minh bạch: người lao động được nhận phiếu lương ghi rõ từng khoản.</li></ul>";

    h += "<h3>Chương II. HÌNH THỨC TRẢ LƯƠNG VÀ CÁCH TÍNH</h3>";
    h += D("Các hình thức trả lương đang áp dụng") + table([["Mã", function (r) { return r["Mã lương"]; }], ["Hình thức", function (r) { return r["Hình thức lương"]; }], ["Cách tính", function (r) { return luongText(r); }], ["Lương phụ", function (r) { return nm(r["Lương phụ"]) ? money(r["Lương phụ"]) : ""; }], ["Hiệu lực từ", function (r) { return dmy(r["Hiệu lực từ"]); }]], L);
    h += "<p>Đơn giá ngày (lương thời gian) = Lương thỏa thuận ÷ Công chuẩn. Quy chế 2026: công tính lương thời gian không bị chặn ở công chuẩn; mã TC5 loại công tăng ca khỏi công tính thời gian. Chế độ cũ giới hạn công ở công chuẩn. Xem bảng phân biệt các loại công bên dưới. Lương bơm dăm = số xe × đơn giá bơm dăm của mã lương.</p>" +
      "<p><b>Thay đổi lương giữa tháng:</b> phụ lục có hiệu lực giữa tháng được áp dụng theo lựa chọn ghi trên phụ lục: <i>Cả tháng</i> — cả tháng theo mức mới; hoặc <i>Từ ngày hiệu lực</i> — công trước ngày hiệu lực tính theo lương thỏa thuận cũ, công từ ngày hiệu lực tính theo mức mới (cùng mã lương). Bảo hiểm tính theo phụ lục đang hiệu lực.</p>";
    h += D("Thời gian làm việc và chấm công") + "<p>Công được chấm hằng ngày theo các hình thức sau (mỗi người mỗi hình thức 1 dòng/tháng; cùng ngày, cùng hình thức nhập trùng chỉ tính 1 lần):</p>" + table([["Hình thức", function (r) { return r["Hình thức công"]; }], ["Nội dung", function (r) { return r["Diễn giải"] || r["Nội dung"]; }], ["Nhóm", function (r) { return r["Nội dung"]; }]], CC) +
      "<p><b>Tổng công</b> tính lương = tổng công mọi hình thức trừ công tính cơm (CC). <b>[cần quyết định — Q-02]</b> Hiện tổng công <b>gồm cả công tăng ca</b> (theo cách tính của bảng lương gốc); công ty xác nhận có giữ quy ước này không.</p>";

    h += "<h3>Chương III. PHỤ CẤP, HỖ TRỢ, LÀM THÊM GIỜ</h3>";
    h += D("Phụ cấp") + table([["Mã", function (r) { return r["Mã phụ cấp"]; }], ["Tên", function (r) { return r["Tên phụ cấp"]; }], ["Mức / cách hưởng", function (r) { return phuCapText(r); }]], PC) +
      "<p>Bảng trên mô tả phụ cấp khi được <b>gán trong phụ lục hợp đồng</b> (hưởng theo tháng). Ngoài ra, <b>phụ cấp công tác theo ngày</b>: ngày công có nhãn (VD <code>1QC</code>) được hưởng <b>mức (Số tiền) của mã phụ cấp trùng tên nhãn × số ngày có nhãn</b>" +
      (labels.length ? " — các nhãn đang dùng trong chấm công: " + labels.map(function (x) { var r = PC.filter(function (p) { return p["Mã phụ cấp"] === x; })[0]; return "<b>" + esc(x) + "</b>" + (r ? " " + money(r["Số tiền"]) + " đ/ngày" : " (chưa có mã phụ cấp — không được tính)"); }).join(", ") : "") +
      ". <b>[cần quyết định — Q-09]</b> Hiện áp dụng cho mọi dòng chấm công có nhãn (kể cả lễ/phép).</p>";
    h += D("Hỗ trợ") + table([["Mã", function (r) { return r["Mã hỗ trợ"]; }], ["Tên", function (r) { return r["Tên hỗ trợ"]; }], ["Mức", function (r) { return money(r["Số tiền"]) + " đ"; }], ["Cách tính", function (r) { return r["Cách tính"]; }]], HT);
    h += D("Làm thêm giờ (tăng ca)") + table([["Mã", function (r) { return r["Mã tăng ca"]; }], ["Nội dung", function (r) { return r["Nội dung tăng ca"]; }], ["Cách tính", function (r) { return tangCaText(r); }]], TC) +
      "<p><b>[cần quyết định — Q-17]</b> Bộ luật Lao động quy định tiền lương làm thêm giờ <b>ít nhất 150%</b> (ngày thường), <b>200%</b> (ngày nghỉ hằng tuần), <b>300%</b> (ngày lễ, Tết, ngày nghỉ có hưởng lương) so với lương giờ/ngày bình thường. Công ty cần đối chiếu hệ số tăng ca đang khai báo (và việc công tăng ca đã được tính trong Tổng công) với mức tối thiểu này trước khi ban hành.</p>";
    h += D("Thưởng và thu nhập khác") + "<p>Thưởng, thu nhập khác được ghi theo từng quyết định/chứng từ, tính vào kỳ lương có Ngày hạch toán thuộc kỳ. Mức và điều kiện thưởng theo Quy chế thưởng riêng của công ty.</p>";

    h += "<h3>Chương IV. BẢO HIỂM, KINH PHÍ CÔNG ĐOÀN, THUẾ TNCN</h3>";
    h += D("Bảo hiểm xã hội, y tế, thất nghiệp, kinh phí công đoàn") + table([["Mã", function (r) { return r["Mã bảo hiểm"]; }], ["Nội dung", function (r) { return r["Nội dung"]; }],
      ["Công ty đóng", function (r) { return "BHXH " + pct(r["DN.BHXH"]) + " · BHYT " + pct(r["DN.BHYT"]) + " · BHTN " + pct(r["DN.BHTN"]) + " · KPCĐ " + pct(r["DN.KPCD"]); }],
      ["Người lao động đóng", function (r) { return "BHXH " + pct(r["NLD.BHXH"]) + " · BHYT " + pct(r["NLD.BHYT"]) + " · BHTN " + pct(r["NLD.BHTN"]); }]], BH) +
      "<ul><li>Tiền lương đóng bảo hiểm = <b>Lương cơ bản</b> ghi trong phụ lục; nếu không ghi thì lấy Lương thỏa thuận. <b>[cần quyết định — Q-07]</b> Với lương công nhật/sản phẩm (lương thỏa thuận là đơn giá), phải ghi Lương cơ bản để đóng BH đúng.</li>" +
      "<li><b>[cần quyết định — Q-06]</b> Mức trần BHXH/BHYT, BHTN và cách tính kinh phí công đoàn theo trần khai trong Danh mục Bảo hiểm, theo ngày hiệu lực.</li>" +
      "<li>Tháng có số công dưới <i>Ngưỡng truy thu BH</i> của mã lương: người lao động không bị trừ phần BH thường mà bị <b>truy thu phần công ty đóng</b>. Ngưỡng công do công ty quy định cho từng mã lương trong Danh mục Mã lương; để trống = không áp dụng ngưỡng (đóng đủ).</li></ul>";
    h += D("Thuế thu nhập cá nhân") + table([["Mã", function (r) { return r["Mã thuế TNCN"]; }], ["Phương thức", function (r) { return r["Nội dung"]; }], ["Mức", function (r) { return n(r["Mức thuế"]) ? pct(r["Mức thuế"]) : ""; }], ["Ghi chú", function (r) { return r["Ghi chú"]; }]], TN) +
      "<p><b>Biểu thuế lũy tiến từng phần</b> áp dụng kỳ " + ky + ":</p>" + table([["Bậc", function (r) { return r["Bậc"]; }], ["Thu nhập tính thuế/tháng", function (r) { return "từ " + money(r["Thu nhập từ"]) + (nm(r["Thu nhập đến"]) ? " đến " + money(r["Thu nhập đến"]) : " trở lên"); }], ["Thuế suất", function (r) { return pct(r["Tỷ lệ"]); }]], BT) +
      "<p><b>Giảm trừ gia cảnh</b>:</p>" + table([["Mã", function (r) { return r["Mã giảm trừ"]; }], ["Đối tượng", function (r) { return /NPT/i.test(r["Mã giảm trừ"]) ? "Mỗi người phụ thuộc" : "Bản thân người nộp thuế"; }], ["Mức/tháng", function (r) { return money(r["Số tiền"]) + " đ"; }]], GT) +
      "<ul><li>Lũy tiến: thu nhập chịu thuế = Tổng thu nhập − BH người lao động đóng − tiền cơm − tiền tăng ca miễn thuế; thu nhập tính thuế = thu nhập chịu thuế − giảm trừ bản thân − số người phụ thuộc × giảm trừ người phụ thuộc. <b>[cần quyết định — Q-03]</b> Mức miễn tiền cơm và tăng ca khai trong Danh mục Thuế TNCN, theo ngày hiệu lực; để trống thì loại trừ <b>toàn bộ</b> tiền cơm và không miễn tăng ca.</li>" +
      "<li>Người phụ thuộc: chỉ tính người đã đăng ký và còn hiệu lực trong kỳ.</li>" +
      "<li>Khấu trừ vãng lai: Tổng thu nhập × mức khấu trừ. <b>[cần quyết định — Q-10]</b> Ngưỡng khấu trừ khai trong Danh mục Thuế TNCN; để trống thì áp dụng cho mọi khoản chi.</li>" +
      "<li class='g-small'><i>Biểu thuế và mức giảm trừ trên là số liệu khai báo trong phần mềm; kế toán chịu trách nhiệm đối chiếu với văn bản pháp luật có hiệu lực tại kỳ trả lương.</i></li></ul>";

    h += "<h3>Chương V. KHẤU TRỪ, TẠM ỨNG, THỰC LĨNH, KỲ HẠN TRẢ LƯƠNG</h3>";
    h += D("Khấu trừ và tạm ứng") + "<p>Các khoản khấu trừ vào lương gồm: bảo hiểm phần người lao động, truy thu bảo hiểm (nếu có), thuế TNCN, tạm ứng trong kỳ, các khoản trừ khác có chứng từ. Việc khấu trừ để bồi thường thiệt hại thực hiện theo Bộ luật Lao động (người lao động được biết lý do; mức khấu trừ hằng tháng không vượt mức luật định).</p>";
    h += D("Thực lĩnh và làm tròn") + "<p>Thực lĩnh = Tổng thu nhập − BH người lao động − Truy thu BH − Thuế TNCN − Trừ khác − Tạm ứng, <b>làm tròn đến 1.000 đồng</b>. Nếu tổng khoản trừ lớn hơn thu nhập, thực lĩnh bằng 0 và phần chênh lệch được xử lý theo <b>[cần quyết định — Q-05]</b> (chuyển kỳ sau / thu hồi / miễn).</p>";
    h += D("Hình thức và kỳ hạn trả lương") + "<ul><li>Trả bằng chuyển khoản vào tài khoản người lao động đăng ký, hoặc tiền mặt theo thỏa thuận (ghi trong phụ lục: <i>HTTT</i>). Phí mở tài khoản và chuyển tiền lương do công ty chịu (Điều 96 Bộ luật Lao động 2019).</li><li>Kỳ trả lương: hằng tháng, chậm nhất ngày <b>[…] </b> của tháng kế tiếp <b>[cần quyết định]</b>. Tạm ứng trong tháng: ngày <b>[…]</b>, mức tối đa <b>[…]</b>.</li><li>Người lao động được nhận <b>phiếu lương</b> ghi rõ từng khoản; thắc mắc phản hồi trong <b>[…]</b> ngày kể từ ngày nhận.</li></ul>";

    h += "<h3>Chương VI. CHỐT LƯƠNG, ĐIỀU CHỈNH VÀ LƯU TRỮ</h3>";
    h += D("Chốt kỳ lương") + "<p>Bảng lương sau khi được duyệt được <b>chốt</b> trên phần mềm; dữ liệu chấm công, sản lượng, thưởng/trừ, tạm ứng của kỳ bị khóa. Bản chốt lưu kèm dữ liệu đầu vào, danh mục, người chốt, thời điểm và mã kiểm tra toàn vẹn.</p>";
    h += D("Điều chỉnh sau khi chốt") + "<ul><li>Chỉ <b>Quản trị (Admin)</b> được mở chốt, bắt buộc ghi lý do; bản chốt cũ được lưu trong lịch sử, không bị xóa.</li><li>Dữ liệu có hiệu lực hồi tố vào kỳ đã chốt chỉ Admin được nhập; phụ lục hợp đồng đã dùng cho kỳ đã chốt <b>không được sửa</b>, mọi thay đổi lập bằng phụ lục mới.</li><li>Sau khi chốt lại, chênh lệch được truy lĩnh / truy thu ở kỳ <b>[…]</b> <b>[cần quyết định]</b> và thông báo cho người lao động.</li></ul>";
    h += D("Bảo mật và lưu trữ") + "<p>Thông tin tiền lương là thông tin bảo mật; chỉ người được phân quyền mới xem. Dữ liệu được sao lưu tự động hằng ngày; bảng lương đã chốt và nhật ký thao tác được lưu trữ theo thời hạn lưu trữ chứng từ kế toán.</p>";

    h += "<h3>Chương VII. ĐIỀU KHOẢN THI HÀNH</h3>";
    h += D("Hiệu lực") + "<p>Quy chế có hiệu lực từ ngày …/…/" + nam + ". Các đơn vị, phòng ban và người lao động có trách nhiệm thực hiện. Quy chế được xem xét sửa đổi khi pháp luật hoặc điều kiện sản xuất kinh doanh thay đổi.</p>";
    h += "<div class='g-sign'><div><b>ĐẠI DIỆN TỔ CHỨC ĐẠI DIỆN NLĐ</b><br><i>(nếu có)</i></div><div><b>GIÁM ĐỐC</b><br><i>(ký, ghi rõ họ tên, đóng dấu)</i><br><br><br>" + esc(ct["Người đại diện pháp luật"] || "") + "</div></div>";
    h += "<div class='g-warn g-noprint'><b>Các điểm cần công ty quyết định trước khi ban hành</b> (phần mềm đang áp dụng như mô tả, không tự đổi công thức): Q-02 tổng công gồm tăng ca · Q-03 tiền cơm và thuế · Q-05 khoản trừ vượt thu nhập · Q-06 trần BH · Q-07 lương đóng BH với công nhật · Q-08 chia sản lượng nhiều người · Q-09 phụ cấp công tác · Q-10 khấu trừ vãng lai · Q-17 mức tăng ca tối thiểu theo luật. Chi tiết: <code>docs/BUSINESS_RULES.md</code>.</div>";
    return h;
  }

  // ===================== 4. Hướng dẫn từng màn hình =====================
  function screens() {
    var S = [
      ["Trang chủ", "Các bước bắt đầu (tick xanh khi đã làm) và nút tải file mẫu Excel trọn bộ."],
      ["Tính lương", "Chọn kỳ ở góc phải trên → <b>▶ Tính lương</b>. Khung vàng liệt kê dữ liệu cần kiểm tra. Bấm 1 dòng để xem chi tiết cách tính và phiếu lương. <i>Xem đủ cột</i> hiện mọi khoản. <i>Xuất Excel…</i> chọn Bảng lương / BHXH / Thuế / Chuyển khoản. <b>🔒 Chốt kỳ lương</b> khi đã duyệt."],
      ["Kỳ lương đã chốt", "Danh sách kỳ đã chốt: phiên bản, thời điểm, người chốt, tổng tiền, <b>Toàn vẹn</b> (Nguyên vẹn = số đã chốt chưa bị sửa). <i>Xem</i> mở bảng đã chốt; <i>Excel</i> xuất trọn bộ; <i>Mở chốt</i> (Admin); <i>↔ So sánh</i> giữa các phiên bản; <i>Đối chiếu với dữ liệu hiện tại</i>."],
      ["Báo cáo lương", "Tổng hợp theo phòng ban, tổng hợp công, phân bổ sản lượng, bảng hạch toán (TK chi phí theo phòng ban), phiếu chi lương/tạm ứng, so sánh với kỳ trước, lương 12 tháng, thu nhập năm theo NV, thuế TNCN cả năm. Kỳ chưa chốt hiện cảnh báo <i>số liệu tạm</i>."],
      ["Kỳ lương và việc cần xử lý", "Vào <b>Tính lương theo kỳ</b>. Mở các mục Nháp ở đầu màn để kiểm tra và bấm <b>Lưu để tính lương</b>. Sau khi tính, mở Kiểm tra bảng lương, xử lý lỗi chặn rồi tính lại nếu dữ liệu đã đổi. Kỳ đã chốt hiển thị phiên bản và phương pháp bù đã lưu."],
      ["Điều chuyển / đổi chức vụ", "Vào <b>Nghiệp vụ nhân sự → Lập đề nghị → Lưu nháp → Gửi duyệt</b>. Người duyệt kiểm tra ngày hiệu lực, tổ/chức vụ trước và sau. Sau khi duyệt, app ghi quá trình công tác và phụ lục lương cùng lúc. Mở hồ sơ để xem phụ lục đang hiệu lực hoặc sắp áp dụng. Đổi mức lương thực hiện ở mục Lập phụ lục lương trong hồ sơ."],
      ["Thanh toán và đối chiếu sản lượng", "Vào <b>Bảng thanh toán lương</b> để lọc và xem trước chứng từ trước khi lập. Bộ Excel kỳ đã chốt có bảng hạch toán và đối chiếu phải trả, đã chi, còn phải trả. Duyệt, hủy hoặc ghi nhận đã chi tại <b>Sổ chứng từ</b>. Tại Phân bổ sản lượng, nút xuất báo cáo đang xem giữ bộ lọc bảng đối chiếu, còn nút xuất bộ toàn kỳ lấy cả sản lượng và Ban dăm xuất hàng. Bảng đối chiếu chỉ báo người có công bằng 0 chưa ghi vắng."],
      ["Chấm công", "1 dòng = 1 NV × 1 hình thức công. Ô ngày: 1, 0.5, 1QC (nhãn công tác). Cột đỏ nhạt = Chủ nhật. Dán nhiều dòng từ Excel bằng Ctrl+V. Bảng lớn chia trang (chọn 50–500 dòng/trang ở thanh trang). Phím tắt: Enter = xuống dòng dưới cùng cột, Shift+Enter = lên, Ctrl+F = ô tìm kiếm (ô tìm kiếm nhớ riêng từng bảng — xóa chữ trong ô để xem lại đủ dòng). Kỳ đã chốt chỉ xem."],
      ["Sản lượng / Ban dăm xuất hàng", "Mỗi dòng = 1 phiếu cân của 1 người (Phiếu cân, Ngày cân, Biển số, KL tấn). Ban dăm xuất hàng: cột KL là <b>số xe</b>. 1 phiếu chia nhiều người → nhiều dòng cùng số phiếu (app cảnh báo để đối chiếu tổng)."],
      ["Thưởng / Trừ · Tạm ứng · Suất cơm", "Ghi theo ngày hạch toán; tự vào kỳ lương có ngày đó. Nên ghi Số chứng từ (số phiếu chi / quyết định): nhập lại file cùng số chứng từ thì cập nhật, không cộng 2 lần (1 phiếu chi cho nhiều người: mỗi người 1 dòng cùng số)."],
      ["Nhân sự", "Danh sách nhân viên, tìm kiếm, lọc trạng thái, <i>＋ Thêm nhân viên</i> (1 form gồm hồ sơ + hợp đồng + lương + tài khoản), nhập Excel nhiều sheet, <b>Sổ quản lý lao động</b> theo năm (đủ nội dung Điều 3 NĐ 145/2020 — nhập thêm Loại nghỉ, Lý do chấm dứt, tab Đào tạo, Tai nạn lao động để sổ đầy đủ). Bấm 1 người để mở <b>Hồ sơ</b>: <b>Sửa thông tin</b> có khung xem trước thay đổi (cá nhân / tài khoản: chọn <i>Thông tin mới</i> để giữ bản cũ làm lịch sử, hoặc <i>Sửa lỗi nhập sai</i>); <b>Lập phụ lục lương</b> lập phụ lục mới có so sánh trước → sau; <b>Lịch sử</b> xem quá trình lương + mọi thay đổi."],
      ["Hồ sơ nhân viên", "Các tab: Thông tin cá nhân, Hợp đồng lao động (chọn hợp đồng → Lương & phụ lục HĐ, phép, nghỉ ốm, khám SK, khen thưởng/kỷ luật, tài liệu), Nhân thân/người phụ thuộc, Tài khoản nhận lương, Quá trình công tác… <i>Cho nghỉ việc</i>, <i>Lịch sử</i>. Phụ lục đã dùng cho kỳ đã chốt có khóa — thay đổi bằng <i>＋ Thêm</i> phụ lục mới."],
      ["Báo cáo nhân sự", "<b>Biến động nhân sự</b> theo khoảng tháng (tăng mới, nghỉ việc, tăng / giảm lương, điều chuyển, đổi chức vụ, mức đóng BH — tự nhận biết từ hợp đồng + phụ lục), hợp đồng sắp hết hạn, tình hình nhân sự, nghỉ phép/ốm, vi phạm, sinh nhật trong tháng, sổ quản lý lao động, lịch sử nhân sự — đều xuất Excel được."],
      ["Danh mục", "Mã lương, phụ cấp, tăng ca, hỗ trợ, bảo hiểm, thuế TNCN, biểu thuế, giảm trừ, phòng ban (kèm TK chi phí), chức vụ, hình thức công. Thay đổi chính sách: <b>thêm dòng mới có Hiệu lực từ</b> thay vì sửa dòng cũ, để kỳ cũ vẫn tính đúng. Sửa dòng có hiệu lực vào kỳ đã chốt: chỉ Admin."],
      ["Tăng ca · Phụ cấp · Hỗ trợ — mô hình cha–con V10.4", "Vào <b>Danh mục</b>, chọn Tăng ca / Phụ cấp / Hỗ trợ. <b>Bảng cha</b> là danh sách mã; <b>bảng con</b> là các phiên bản công thức của mã đang chọn. Tìm theo mã/tên, lọc trạng thái và công thức, chọn <b>Kỳ xét</b> để xem phiên bản áp dụng cho tháng cần kiểm tra. Bấm dòng để xem khung bên phải; <b>Xem chi tiết</b> hoặc <b>Mở hồ sơ</b> mở Side Drawer. Khung xem nhanh chỉ đọc; sửa bằng nút có quyền tương ứng."],
      ["Tạo và sửa mã Tăng ca / Phụ cấp / Hỗ trợ", "Bấm <b>＋ Thêm</b> của nhóm → nhập mã, tên, ngày hiệu lực và các trường của nhóm → <b>Lưu thông tin</b>. Mã danh mục và mã công thức là hai thông tin liên kết, không phải một phiên bản công thức. Tăng ca: kiểm tra hệ số và loại công thức; địa điểm DQ/QC là thuộc tính chấm công, không tạo mã TC riêng chỉ vì khác địa điểm. Phụ cấp / Hỗ trợ: kiểm tra mức tiền, cách tính và đối tượng theo các trường đang hiển thị; không mặc định mọi khoản đều chia công hoặc trả trọn tháng. Muốn đổi chính sách, giữ lịch sử và tạo phiên bản có ngày hiệu lực phù hợp."],
      ["Công thức con — lưu nháp, kiểm thử và duyệt", "Trong Side Drawer, dùng <b>Thông tin · Công thức · Kiểm thử · Lịch sử</b>. Tạo phiên bản công thức, kiểm tra mã cha, biểu thức và ngày hiệu lực → <b>Lưu nháp</b>. Ở <b>Kiểm thử</b>, chọn kỳ, nhân viên, phiên bản; các biến lấy từ dữ liệu tính lương của kỳ. Chạy thử không ghi lại bảng lương; chỉ lưu ca kiểm thử khi chủ động chọn. Quy trình: <b>Nháp → Gửi duyệt → Duyệt → Kích hoạt</b>; người duyệt phải khác người lập, cần đúng quyền; kích hoạt/ngừng cần lý do. Bản đã gửi duyệt không sửa trực tiếp: sao chép thành phiên bản mới. Lưu nháp chưa làm công thức có hiệu lực."],
      ["Kiểm tra áp dụng và danh mục cũ", "Sau khi kích hoạt, chọn lại đúng <b>Kỳ xét</b>, xem <b>Công thức đang áp dụng</b>, nguồn và số phiên bản; đối chiếu kết quả tại <b>Tính lương</b> trước khi chốt. Không sửa số của kỳ đã chốt; mở chốt phải theo quyền và quy trình hiện có. <b>Liên kết công thức cũ</b> dùng để rà soát/liên kết dữ liệu có sẵn, xem kỹ trước khi xác nhận. <b>Ngừng sử dụng</b> giữ lịch sử; <b>Xóa</b> chỉ được khi điều kiện kiểm tra của app cho phép. Thiếu nút thao tác: kiểm tra quyền tài khoản và trạng thái phiên bản."],
      ["Kho hồ sơ theo năm", "<b>Công ty & Sao lưu → Kho hồ sơ theo năm</b>: chọn năm cũ đã chốt → <b>Kiểm tra trước khi chuyển</b> → xem số dòng, kỳ và dung lượng → xác nhận. Năm đã chuyển chỉ tải khi mở, chỉ xem, 50 dòng/trang; có xuất Excel và in PDF trang đang xem. <b>Đưa về vùng đang làm</b> cần quyền quản trị và lý do, vẫn giữ kỳ đã chốt. Chuyển máy dùng <b>Full Backup</b> để mang cả gói năm và chứng từ; JSON riêng lẻ không đủ. Không hạ phiên bản sau khi đã chuyển năm vào kho."],
      ["Công ty & Sao lưu (Admin)", "Hồ sơ công ty · Người dùng & phân quyền · Thư mục sao lưu thứ hai (USB / ổ mạng / Drive) · Sao lưu ra file / Khôi phục · Nạp danh mục chuẩn · Nhập Excel tổng · Các bản sao lưu tự động (kiểm tra SHA-256, khôi phục) · Kiểm tra dữ liệu (kèm nút gộp chấm công trùng) · Nhật ký thao tác."],
      ["Quy chế tính lương", "Mặc định <b>Quy chế lương HAK Group 2026</b> (HAK, CNHAK, HAKQN như nhau): trả đủ công đi làm; công chuẩn = số ngày − <i>Số ngày giảm trừ</i>; công nhân sản phẩm hưởng lương thời gian cho ngày lễ / phép; bù bình quân tổ chỉ tính tiền sản lượng; công nhật tính tăng ca × hệ số (công chuẩn = số ngày − ngày giảm trừ); phụ cấp không ghi cách tính thì chia theo công; trừ KPCĐ phần người lao động; cột Cộng BH NLĐ đóng cộng BHXH + BHYT + BHTN chi tiết, BH trừ NLĐ luôn khấu trừ phần NLĐ đóng, không phụ thuộc ngưỡng công; không đạt ngưỡng thì truy thu thêm phần công ty đã đóng khi có cả khoản NLĐ đóng và công ty đóng; truy thu có trừ vào thực lĩnh, không cộng lặp vào tổng BH phải nộp; chưa có lương cơ bản thì không tính bảo hiểm; công tăng ca mã TC5 không tính lại vào lương thời gian. Đổi ở <b>Tính lương → Quy chế tính lương</b>; kỳ đã chốt giữ nguyên số."],
      ["Đọc ảnh / PDF chấm công", "<b>Nhập liệu hàng tháng → Đọc ảnh chấm công</b>: chọn ảnh chụp hoặc PDF quét bảng chấm công / chấm cơm có kẻ ô → app đọc offline, dựng bảng sửa được (ô vàng = không chắc, ? = không đọc được, dòng đỏ = lệch tổng trên giấy) → chọn nhân viên, kỳ → <b>Đưa vào Chấm công / Suất cơm</b> qua màn hình xem trước, hoặc <b>Xuất Excel</b>. <b>Cách đọc ô</b>: Số công · Dấu x (x = 1 công, xx = 2, xxx = 3; ô ghi giờ = giờ / 8) · Số ca (1 ca = 1 công, 1+2 = 2 công, X = nghỉ). Bảng tay mỗi người 1 cột (kể cả 2 khối ngày 1–15 / 16–31): tên lấy từ tiêu đề cột. Chữ viết tay đọc kém hơn chữ in — luôn soát lại."],
      ["OCR giấy vân tay và phiếu tăng ca", "Khi không dựng được bảng công, ứng dụng thử nhận diện giấy vân tay, phiếu tăng ca hoặc danh sách tổng giờ. Khung <b>Chờ đối chiếu</b> hiển thị gợi ý và chữ OCR; sửa hoặc thêm họ tên/ngày/giờ theo ảnh gốc rồi đánh dấu từng trường. Sửa giá trị hoặc đọc lại sẽ bỏ xác nhận cũ. <b>Xuất phiếu đối chiếu JSON</b> chỉ xuất nháp, không nhập công. Không tự suy luận năm, giờ qua đêm, tổng tiền hoặc chữ ký. Chữ tay chưa đọc được phải bổ sung và duyệt thủ công."],
      ["Phân bổ khối lượng theo tổ", "Phiếu cân / Ban dăm xuất hàng ghi <b>Mã phòng ban</b> (tổ) + <b>NV vắng</b> → app chia đều cho người của tổ có mặt ngày cân (như công cụ phân bổ khối lượng). Chọn cách bù ở Tính lương: <i>theo ngày — bậc thang (Đại Hiệp)</i> hoặc <i>BÙ THEO ĐƠN GIÁ BÌNH QUÂN TỔ CỐ ĐỊNH NGÀY CÔNG THÁNG</i>: bình quân = tiền SL tổ ÷ số ngày lịch tháng ÷ số người SP có công BT > 0. Người nghỉ cả tháng không nằm trong mẫu số; người có công nhưng chưa đạt ngưỡng vẫn nằm trong mẫu số, chưa được nhận bù. Chuyển kỳ dùng công kỳ phát sinh và số ngày lịch kỳ chi trả. <b>Báo cáo lương → Phân bổ sản lượng → Xuất Excel (mẫu công cụ)</b>."],
      ["Phiếu lương · Báo cáo bảo hiểm", "<b>🧾 Phiếu lương</b> (menu Kỳ lương): lọc phòng ban, tìm nhân viên, in (mỗi phiếu 1 trang hoặc in gọn), xuất Excel — kỳ đã chốt lấy đúng bảng đã chốt. <b>Báo cáo lương → 🛡 Báo cáo bảo hiểm</b>: công ty / NLĐ đóng từng khoản, tăng / giảm so với tháng trước, theo phòng ban, chi tiết (báo cáo nội bộ, không thay mẫu nộp BHXH)."],
      ["Lịch sao lưu & nghỉ phép", "<b>Công ty & Sao lưu → Lịch sao lưu tự động</b>: định kỳ mỗi N giờ khi app mở, khi đóng app, số ngày giữ bản đầu ngày. Nghỉ phép / ốm nhập trong hồ sơ (tab của hợp đồng); lương vẫn theo Chấm công (phép có lương = dòng PN). Khi tính lương app báo <b>[Nghỉ phép/ốm]</b> nếu đơn và chấm công lệch nhau."],
      ["File đã tải", "Mọi file xuất (Excel, báo cáo, phiếu lương, Word, sao lưu ra file) lưu vào <b>Tài liệu\\Tinh Luong HAK\\File xuat</b>, không ghi đè. Tải xong app mở thư mục, chọn sẵn file; thẻ góc phải có <i>Mở file</i> / <i>Mở thư mục</i>. Nút <b>📂 File đã tải</b> ở thanh trên: xem / mở file, đổi thư mục lưu, bật tắt tự mở thư mục."],
      ["Nhập Excel", "Luôn qua <b>xem trước</b>: Thêm mới / Cập nhật / Gộp / Trùng / Xung đột / Lỗi / Sai tham chiếu / Kỳ đã chốt. Có dòng trùng → chọn <b>Bổ sung</b> (ô trống giữ số cũ) hoặc <b>Ghi đè</b>. Tải chi tiết để sửa file. App sao lưu trước khi ghi; lưu lỗi thì hủy cả lần nhập."]
    ];
    return "<h2>Hướng dẫn từng màn hình</h2>" + S.map(function (x) { return "<div class='g-scr'><h3>" + x[0] + "</h3><p>" + x[1] + "</p></div>"; }).join("");
  }

  // ===================== 5. Câu hỏi thường gặp =====================
  function faq() {
    var Q = [
      ["Nhân viên không có trong bảng lương?", "Kiểm tra: có hợp đồng còn hiệu lực trong kỳ (Ngày vào làm ≤ cuối tháng, chưa chấm dứt trước đầu tháng) và có ít nhất 1 dòng <i>Lương & phụ lục HĐ</i> hiệu lực ≤ cuối tháng. Khung cảnh báo trên màn hình Tính lương ghi rõ lý do."],
      ["Lương tháng này vẫn theo mức cũ dù đã tăng lương?", "Phụ lục mới phải có <i>Hiệu lực từ</i> ≤ ngày cuối tháng đó. Phụ lục giữa tháng: chọn ô <i>Cách áp dụng trong tháng hiệu lực</i> = <b>Từ ngày hiệu lực</b> để chia theo công trước / từ ngày hiệu lực; để trống = cả tháng theo mức mới."],
      ["Nhập lại file chấm công có bị nhân đôi công không?", "Không. Dòng cùng Kỳ + Mã NV + Hình thức công được cập nhật (Bổ sung / Ghi đè); cùng ngày nhập trùng cùng số công chỉ tính 1 lần."],
      ["Muốn sửa chấm công của tháng đã chốt?", "Nhờ Admin <i>Mở chốt</i> (ghi lý do) → sửa → tính lại → chốt lại (phiên bản mới) → <i>So sánh</i> để biết chênh lệch."],
      ["Không sửa được phụ lục lương?", "Phụ lục đã dùng cho kỳ lương đã chốt bị khóa (quy chế). Bấm <i>＋ Thêm</i> để lập phụ lục mới — app tự chép nội dung phụ lục gần nhất."],
      ["Quên mật khẩu?", "Người dùng thường: nhờ Admin đặt lại mật khẩu tạm. Admin: ở màn hình đăng nhập bấm <i>Quên mật khẩu Admin…</i> và nhập mã khôi phục."],
      ["Báo \"Không mở được file dữ liệu\"?", "App không ghi đè file. Chọn một bản sao lưu trong danh sách để khôi phục (bản có dấu ✓ Nguyên vẹn), hoặc khôi phục từ file bạn đã cất. File lỗi được giữ lại với tên data.corrupt_… Nếu bản SQLite trong máy cũng mất, khối <b>“Bản chụp SQLite tìm thấy”</b> liệt kê cả bản ở <b>thư mục SQLite đã chọn</b> (USB / ổ khác / NAS): bấm “Kiểm tra” rồi “Khôi phục từ bản này”. Thư mục đó không đọc được thì app nêu rõ đường dẫn và nguyên nhân (cắm lại USB, kiểm tra ổ mạng) rồi bấm “Quét lại”. File cũ luôn được cất với tên có “truoc-khoi-phuc”."],
      ["Đổi máy tính?", "Máy cũ: tạo <b>Full Backup</b> để có dữ liệu, chứng từ và kho hồ sơ năm. Máy mới: cài bản tương thích → đăng nhập/khởi tạo → khôi phục Full Backup. Bản JSON riêng lẻ không chứa các gói năm và chứng từ."]
    ];
    Q.push(["Lưu hồ sơ bị lỗi hoặc giao diện ngừng hoạt động thì làm gì?", "Khi không ghi được dữ liệu, form hồ sơ giữ nội dung để thử lại; chỉ báo đã lưu sau khi ghi thành công. Đổi Mã NV hoàn tác đồng thời các bảng liên quan nếu lưu lỗi. Nếu giao diện bị crash hoặc không phản hồi, bấm đóng sẽ cho chọn Giữ cửa sổ hoặc Thoát ứng dụng; thay đổi chưa lưu có thể mất khi buộc thoát, còn file đã ghi trên đĩa được giữ nguyên."]);
    Q.push(["Tải Excel xong đã được tính lương chưa?", "Chấm công, Sản lượng và hai tab Ban dăm xuất hàng: dữ liệu nhập/sửa/xóa được giữ dạng Nháp trên máy, không tự dùng tính lương. Kiểm tra kỳ đang chọn rồi bấm Lưu để tính lương. Nút này xác nhận toàn bộ kỳ của bảng/tab, không chỉ dòng đang lọc. Sửa lại thì trở về Nháp; cần lưu lại. Dữ liệu cũ được giữ là đã lưu; dòng sai ngày/kỳ hiện trong vùng Dòng lỗi để sửa/xóa và sẽ chặn tính lương. Phiếu trùng bị chặn cả khi sửa ô hoặc dán Excel. Nếu không ghi được đĩa, app giữ cửa sổ mở để bạn thử lưu lại. Khi còn Nháp, tính lương/chốt/xuất bảng lương kỳ đó bị chặn; nguồn sản lượng chuyển kỳ cũng phải lưu trước. Full Backup giữ cả trạng thái Nháp, khôi phục trên máy mới không cần nhật ký cũ."]);
    Q.push(["Ban dăm xuất hàng giao trực tiếp theo Mã NV như thế nào?", "Ban dăm xuất hàng → tab Phân bổ trực tiếp nhân viên → Giao trực tiếp cho Mã NV → nhập phiếu, ngày, số xe được giao → chọn nhân viên → Lưu phiếu (Nháp) → Lưu để tính lương. Phiếu này không chia lại cho tổ. Hai tab Theo tổ và Trực tiếp có bảng, cột nhập và mẫu Excel riêng. Không xóa Mã NV để đổi tab; dùng Xóa phiếu rồi tạo lại ở đúng tab. Không đổi cách phân bổ trong form Sửa; nếu nhập nhầm, xóa phiếu rồi tạo lại ở đúng tab. Dùng Mẫu Excel giao trực tiếp để nhập nhiều dòng; Số xe được lưu tương thích cột KL hàng (Tấn) cũ. Đơn giá và công thức bơm dăm giữ nguyên; kỳ đã chốt vẫn khóa."]);
    Q.push(["Thay bảng công / sản lượng đã nhập và chuyển sản lượng sang kỳ sau?", "Trong Chấm công hoặc Sản lượng, chọn đúng kỳ rồi dùng Sửa/Xóa ở đầu dòng, Xóa dữ liệu kỳ hoặc Thay toàn bộ kỳ từ Excel. Xem trước số xóa/thêm; file phải đúng kỳ và hợp lệ; app sao lưu trước và hoàn tác nếu ghi thất bại. Ghi đè theo khóa trong Nhập Excel cũ không phải thay toàn bộ kỳ.<br><b>Chuyển thành sản lượng tháng mới:</b> tại tháng 9, bấm Chuyển thành SL kỳ mới, chọn tháng 10. App giữ số ngày (15/09 → 15/10), giữ ngày/kỳ gốc để tra cứu, bỏ phiếu khỏi tháng 9 và đưa sang tháng 10 ở trạng thái Nháp. Người/tổ/công, đơn giá và bù đều theo tháng 10; xem trước ngày mới rồi xác nhận. Kiểm tra và Lưu để tính lương tại cả hai kỳ. Kỳ đã chốt hoặc đang có sổ chuyển chi trả phải đối soát trước.<br><b>Chỉ dời kỳ trả, giữ căn cứ tháng 9:</b> bấm Chỉ đổi kỳ chi trả SL, chọn tháng 10, xem người nhận và tiền trước thuế rồi xác nhận. Công/người/ngày cân vẫn theo tháng 9; đơn giá và bù dùng tháng 10. Tiền chuyển cộng một lần vào Thu nhập khác của tháng 10, có cột đối soát riêng. Người đã nghỉ phải chọn mã thuế chi trả. Kỳ nguồn đã chốt có tiền SL/bù hoặc kỳ trả đã chốt thì phải đối soát/mở chốt trước. Hiện chuyển toàn bộ kỳ trong cùng năm; muốn sửa căn cứ nguồn phải hủy chuyển trước khi chốt."]);
    return "<h2>Câu hỏi thường gặp</h2>" + Q.map(function (x) { return "<div class='g-scr'><h3>" + x[0] + "</h3><p>" + x[1] + "</p></div>"; }).join("");
  }

  var TABS = [["start", "Bắt đầu nhanh"], ["process", "Quy trình tính lương"], ["rules", "Quy chế tính lương (dự thảo)"], ["screens", "Hướng dẫn từng màn hình"], ["faq", "Câu hỏi thường gặp"]];
  /** Nội dung HTML của 1 phần. ctx: { db, E, nam, thang, congTy } */
  function section(key, ctx) {
    if (key === "process") return process();
    if (key === "rules") return regulation(ctx) + payrollDays(ctx);
    if (key === "screens") return screens() + payrollDays(ctx);
    if (key === "faq") return faq();
    return quickStart();
  }
  /** File Word (.doc dạng HTML — Word mở và sửa được) của Dự thảo Quy chế. */
  function regulationDoc(ctx) {
    var css = "body{font-family:'Times New Roman',serif;font-size:13pt;line-height:1.4}h1{text-align:center;font-size:15pt}h3{font-size:13pt;margin-top:14pt}h4{font-size:13pt;margin:8pt 0 4pt}" +
      "table{border-collapse:collapse;width:100%;margin:4pt 0 8pt}td,th{border:1px solid #444;padding:3pt 5pt;font-size:11pt;vertical-align:top}th{background:#eee}.g-doc-head{display:flex;justify-content:space-between;text-align:center}.g-center{text-align:center}.g-warn{border:1px solid #b08d4c;background:#fff8ec;padding:6pt}.g-sign{display:flex;justify-content:space-between;text-align:center;margin-top:24pt}.g-small{font-size:11pt}";
    return "<html><head><meta charset='utf-8'><title>Quy che tra luong</title><style>" + css + "</style></head><body>" + regulation(ctx) + payrollDays(ctx) + "</body></html>";
  }
  return { payrollDays: payrollDays, TABS: TABS, section: section, regulationDoc: regulationDoc, luongText: luongText, phuCapText: phuCapText, tangCaText: tangCaText, congChuanText: congChuanText };
});
