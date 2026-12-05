(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var api = window.hakLicense, file = null, busy = false;
  function show(el, on) { el.hidden = !on; }
  function setError(text) { var box = $("error"); box.textContent = text || ""; show(box, !!text); }
  function fill(s) {
    $("wire").value = s.wire || "";
    $("machine").textContent = s.machine || "";
    $("copy").disabled = $("renew").disabled = !s.wire;
  }
  function init() {
    api.state().then(function (s) {
      if (!s) return;
      $("app-name").textContent = "Kích hoạt " + s.name;
      document.title = "Kích hoạt " + s.name;
      $("app-sub").textContent = s.mode === "install" ? "Bước kích hoạt khi cài đặt · " + s.product : "Ứng dụng cần được HAK cấp phép trên máy này · " + s.product;
      if (s.fatal) { $("fatal").textContent = s.fatal; show($("fatal"), true); show($("steps"), false); return; }
      fill(s);
      show($("recovery"), !!s.recovery);
      if (s.reason === "expired") setError("Giấy phép trước đã hết hạn. Hãy xin HAK cấp phép mới bằng mã yêu cầu bên dưới.");
      else if (s.reason === "clock") setError("Đồng hồ hệ thống đang lùi so với lần chạy trước. Chỉnh lại ngày giờ của máy, hoặc xin HAK cấp lại giấy phép.");
      else if (s.reason === "reinstall") setError("Bộ cài mới cần được HAK phê duyệt lại. Hãy gửi mã yêu cầu bên dưới cho HAK.");
      else if (s.reason === "device" || s.reason === "signature" || s.reason === "request" || s.reason === "corrupt") setError("Giấy phép đã lưu không còn hợp lệ trên máy này. Hãy xin HAK cấp lại.");
    });
  }
  $("copy").addEventListener("click", function () {
    api.copy($("wire").value).then(function (ok) { $("copied").textContent = ok ? "Đã sao chép." : "Không sao chép được."; setTimeout(function () { $("copied").textContent = ""; }, 2500); });
  });
  $("renew").addEventListener("click", function () {
    api.renew().then(function (r) { if (r && r.ok) { fill(r); setError(""); $("response").value = ""; } else setError((r && r.error) || "Không tạo được mã yêu cầu mới."); });
  });
  $("file").addEventListener("change", function () {
    var f = $("file").files[0];
    file = null; $("file-name").textContent = "Chưa chọn file.";
    $("confirm").checked = false; show($("confirm-box"), false); // xác nhận chỉ áp dụng cho đúng file vừa bị cảnh báo
    if (!f) return;
    if (f.size > 32768) { setError("File vượt quá 32 KB. Hãy chọn đúng file .haksetup do HAK cấp."); return; }
    var reader = new FileReader();
    reader.onload = function () { file = String(reader.result).split(",")[1] || ""; $("file-name").textContent = f.name; setError(""); };
    reader.onerror = function () { setError("Không đọc được file đã chọn."); };
    reader.readAsDataURL(f);
  });
  $("activate").addEventListener("click", function () {
    if (busy) return;
    var code = $("response").value.replace(/\s+/g, "");
    if (!code) { setError("Dán mã phản hồi HAKA4 do HAK cấp."); return; }
    if (!file) { setError("Chọn file .haksetup do HAK cấp cho bản này."); return; }
    busy = true; $("activate").disabled = true; setError("");
    api.activate(code, file, $("confirm").checked).then(function (r) {
      if (r && r.ok) { show($("steps"), false); show($("done"), true); return; }
      show($("confirm-box"), !!(r && r.code === "mst-confirm")); // MST giấy phép khác dữ liệu cũ (Cài mới): cảnh báo + chờ xác nhận
      setError((r && r.error) || "Không kích hoạt được.");
    }).then(function () { busy = false; $("activate").disabled = false; });
  });
  $("recovery").addEventListener("click", function () { api.recovery(); });
  $("cancel").addEventListener("click", function () { api.cancel(); });
  init();
})();
