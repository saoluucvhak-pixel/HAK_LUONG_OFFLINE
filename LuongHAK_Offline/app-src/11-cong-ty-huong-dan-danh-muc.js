  // ---------- Hồ sơ công ty ----------
  var CONGTY_F = [{ k: "Tên công ty", req: 1 }, { k: "Địa chỉ" }, { k: "Mã số thuế" }, { k: "Số điện thoại" }, { k: "Người đại diện pháp luật" }];
  function congTy() { return (db.congty && db.congty[0]) || {}; }
  /** Thông tin giấy phép HAK (chỉ đọc) do tiến trình chính cấp; null nếu không có (ví dụ chạy trong trình duyệt). */
  function licenseInfo() { try { return window.hakLicenseInfo ? window.hakLicenseInfo.get() : null; } catch (e) { return null; } }
  function licenseCompany() { var i = licenseInfo(); return i && i.ok && i.company ? i.company : null; }
  /** Lưu các trường người dùng sửa tay vào hồ sơ công ty (giữ trường ngoài form, ví dụ Quy chế tính lương). */
  function saveCongTy(get) { if (!need("system.admin")) return; db.congty = [Object.assign({}, congTy(), get())]; save(); render(); toast("Đã lưu"); }
  /** MST của hồ sơ công ty vừa bị đổi theo giấy phép HAK trong 30 ngày qua (từ nhật ký COMPANY_SYNC_BY_LICENSE) → { from, to, at } | null. */
  function mstChangeNotice() {
    var log = db.auditlog || [], cutoff = Date.now() - 30 * 86400000;
    for (var i = log.length - 1; i >= 0; i--) {
      var a = log[i], m = a && a.thaoTac === "COMPANY_SYNC_BY_LICENSE" ? /MST (.+?) → (.+?)\)/.exec(a.chiTiet || "") : null;
      if (m) return new Date(a.luc).getTime() >= cutoff && m[1] !== "trống" ? { from: m[1], to: m[2], at: a.luc } : null;
    }
    return null;
  }
  /** So MST: bỏ dấu cách/chấm/gạch, 10 số đầu nếu có hậu tố chi nhánh. true/false; null nếu một bên trống. */
  function mstSame(a, b) {
    var x = String(a || "").toUpperCase().replace(/[^0-9A-Z]/g, ""), y = String(b || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (!x || !y) return null;
    return x === y || (/^\d{10,}$/.test(x) && /^\d{10,}$/.test(y) && x.slice(0, 10) === y.slice(0, 10));
  }
  function cardCongTy() {
    var c = h("div", { class: "card", "data-company-card": "1" }), lic = licenseCompany(), info = licenseInfo(), cur = congTy(), mstNote = mstChangeNotice();
    c.appendChild(h("h3", { text: "🏢 Hồ sơ công ty" }));
    if (mstNote) c.appendChild(h("div", { class: "warn", "data-mst-warning": "1", text: "⚠ Cảnh báo: mã số thuế của hồ sơ công ty đã đổi từ " + mstNote.from + " sang " + mstNote.to + " theo giấy phép HAK (" + fmtTime(mstNote.at) + "). Hãy kiểm tra dữ liệu có đúng công ty này không; xem chi tiết ở Kiểm tra & nhật ký (COMPANY_SYNC_BY_LICENSE)." }));
    if (lic && mstSame(lic["Mã số thuế"], cur["Mã số thuế"]) === false) c.appendChild(h("div", { class: "warn", "data-mst-mismatch": "1", text: "⚠ Cảnh báo: mã số thuế trong giấy phép (" + lic["Mã số thuế"] + ") khác mã số thuế của dữ liệu hiện có (" + cur["Mã số thuế"] + "). App KHÔNG tự đổi thông tin công ty. Hãy kiểm tra dữ liệu có đúng công ty này không. Muốn chuyển sang công ty theo giấy phép: cài lại bằng Setup, chọn Cài mới." }));
    if (!lic) {
      // Giấy phép chưa có thông tin công ty (giấy phép cũ): nhập tay như trước; xin HAK cấp lại để các mục pháp lý tự điền theo giấy phép
      c.appendChild(h("div", { class: "hint", text: "Tên công ty hiện trên thanh bên trái và trên phiếu lương." + (info && info.ok ? " Giấy phép HAK hiện chưa có thông tin công ty: bấm Đề nghị cập nhật từ giấy phép để HAK cấp lại, các mục pháp lý sẽ tự điền theo giấy phép." : "") }));
      var g0 = h("div", { class: "fgrid" }), get0 = fieldInputs(g0, CONGTY_F, cur);
      c.appendChild(g0);
      c.appendChild(h("div", { class: "bar" }, [btn("💾 Lưu hồ sơ công ty", "pri", function () { saveCongTy(get0); })].concat(info && info.ok ? [btn("Đề nghị cập nhật từ giấy phép…", "", openLicenseUpdate)] : [])));
      return c;
    }
    // Hai mục: (1) thông tin pháp lý: dấu (*) = trùng giấy phép HAK, không sửa tay, đề nghị cập nhật từ giấy phép; (2) thông tin khác: sửa tay, lưu tay.
    var locked = info && info.locked ? info.locked : [];
    c.appendChild(h("div", { class: "hint", text: "Mục có dấu (*) trùng với giấy phép HAK nên lấy theo giấy phép và không sửa tay." }));
    c.appendChild(h("h4", { text: "Sửa thông tin pháp lý", style: "margin:14px 0 4px" }));
    c.appendChild(h("div", { class: "hint", text: "Muốn đổi: bấm Đề nghị cập nhật từ giấy phép, gửi mã yêu cầu cho HAK để cấp lại mã phản hồi và file .haksetup, rồi nạp vào." }));
    var legal = h("div", { class: "fgrid", "data-legal": "1" });
    [{ k: "Mã công ty" }].concat(CONGTY_F.filter(function (f) { return locked.indexOf(f.k) >= 0; })).forEach(function (f) {
      legal.appendChild(h("div", { class: "fld", "data-k": f.k, "data-locked": "1" }, [h("label", { text: f.k + " (*)" }), h("div", { "data-license-value": f.k, text: cur[f.k] == null || cur[f.k] === "" ? "—" : String(cur[f.k]) })]));
    });
    c.appendChild(legal);
    if (cur["Mã công ty"] && lic["Mã công ty"] && cur["Mã công ty"] !== lic["Mã công ty"]) c.appendChild(h("div", { class: "warn", text: "Mã công ty trong giấy phép (" + lic["Mã công ty"] + ") khác mã đang gắn vào dữ liệu (" + cur["Mã công ty"] + "). App giữ mã dữ liệu để không làm lệch dữ liệu cũ; các thông tin khác theo giấy phép." }));
    c.appendChild(h("div", { class: "bar" }, [btn("Đề nghị cập nhật từ giấy phép…", "pri", openLicenseUpdate)]));
    var editable = CONGTY_F.filter(function (f) { return locked.indexOf(f.k) < 0; });
    if (!editable.length) return c;
    c.appendChild(h("h4", { text: "Sửa thông tin khác", style: "margin:18px 0 4px" }));
    c.appendChild(h("div", { class: "hint", text: "Các mục này không thuộc giấy phép: sửa tay và lưu như bình thường." }));
    var g2 = h("div", { class: "fgrid", "data-editable": "1" }), get2 = fieldInputs(g2, editable, cur);
    c.appendChild(g2);
    c.appendChild(h("div", { class: "bar" }, [btn("💾 Lưu hồ sơ công ty", "pri", function () { saveCongTy(get2); })]));
    return c;
  }
  /** Thẻ Giấy phép: hạn dùng, mã máy, thông tin công ty do HAK cấp; cập nhật giấy phép khi HAK đổi thông tin công ty hoặc gia hạn. */
  function cardGiayPhep() {
    var c = h("div", { class: "card", "data-license-card": "1" }), info = licenseInfo();
    c.appendChild(h("h3", { text: "🔑 Giấy phép HAK" }));
    if (!info || !info.ok) { c.appendChild(h("div", { class: "hint", text: "Không đọc được thông tin giấy phép trên bản chạy này." })); return c; }
    var row = function (k, v) { return h("div", { class: "fld" }, [h("label", { text: k }), h("div", { text: v })]); };
    var g = h("div", { class: "fgrid" });
    g.appendChild(row("Ứng dụng", info.name + " (" + info.product + ")"));
    g.appendChild(row("Mã máy", info.machine));
    g.appendChild(row("Hạn dùng", new Date(info.expiresAt * 1000).toLocaleDateString("vi-VN") + " — còn " + info.daysLeft + " ngày"));
    g.appendChild(row("Thông tin công ty (*)", info.company ? info.company["Tên công ty"] + " · " + info.company["Mã công ty"] : "Giấy phép chưa có thông tin công ty — xin HAK cấp lại"));
    c.appendChild(g);
    if (info.daysLeft <= 30) c.appendChild(h("div", { class: "warn", "data-license-warn": "1", text: "Giấy phép sắp hết hạn (còn " + info.daysLeft + " ngày). Hãy xin HAK cấp lại trước khi hết hạn để app không bị khóa." }));
    c.appendChild(h("div", { class: "hint", text: "Khi HAK đổi thông tin công ty hoặc gia hạn, bấm Cập nhật giấy phép, gửi mã yêu cầu cho HAK rồi nạp mã phản hồi HAKA4 và file .haksetup mới." }));
    c.appendChild(h("div", { class: "bar" }, [btn("Cập nhật giấy phép…", "pri", openLicenseUpdate)]));
    return c;
  }
  function openLicenseUpdate() {
    if (!need("system.admin")) return;
    window.hakLicenseInfo.requestUpdate().then(function (r) {
      if (!r || !r.ok) { uiNotice((r && r.error) || "Không tạo được mã yêu cầu"); return; }
      var body = h("div"), file = { data: "" };
      var wire = h("textarea", { class: "i", readonly: "readonly", rows: "4", "data-license-request": "1", style: "width:100%;font-family:Consolas,monospace;font-size:12px" });
      wire.value = r.wire;
      var resp = h("input", { class: "i", style: "width:100%", "data-license-response": "1" });
      var pick = h("input", { type: "file", accept: ".haksetup", "data-license-file": "1" });
      var msg = h("div", { class: "warn", style: "display:none", role: "alert" });
      pick.addEventListener("change", function () {
        file.data = ""; var f = pick.files[0]; if (!f) return;
        if (f.size > 32768) { msg.textContent = "File vượt quá 32 KB — chọn đúng file .haksetup do HAK cấp"; msg.style.display = ""; return; }
        var fr = new FileReader(); fr.onload = function () { file.data = String(fr.result).split(",")[1] || ""; }; fr.readAsDataURL(f);
      });
      body.appendChild(h("div", { class: "hint", text: "Gửi mã yêu cầu này cho HAK. Mã chỉ dùng một lần; tạo mã mới thì phản hồi cũ không còn dùng được. Giấy phép hiện tại giữ nguyên cho tới khi bản mới hợp lệ." }));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã yêu cầu gửi HAK" }), wire]));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã phản hồi HAKA4 do HAK cấp" }), resp]));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "File cấp phép .haksetup" }), pick]));
      body.appendChild(msg);
      modal("Cập nhật giấy phép HAK", body, function (close) {
        return [btn("Hủy", "", close), btn("Cập nhật giấy phép", "pri", function () {
          msg.style.display = "none";
          if (!file.data) { msg.textContent = "Chọn file .haksetup do HAK cấp"; msg.style.display = ""; return; }
          window.hakLicenseInfo.applyUpdate(resp.value.replace(/\s+/g, ""), file.data).then(function (res) {
            if (!res || !res.ok) { msg.textContent = (res && res.error) || "Không cập nhật được giấy phép"; msg.style.display = ""; return; }
            close(); uiNoticeReload("Đã cập nhật giấy phép" + (res.changed && res.changed.length ? ". Đã đồng bộ hồ sơ công ty: " + res.changed.join(", ") : "") + (res.codeKept ? ". Mã công ty trong giấy phép khác mã đang gắn vào dữ liệu nên app giữ mã dữ liệu." : "") + ".");
          });
        })];
      });
    });
  }

  // ---------- Đa công ty: Install Admin, Launcher, Tạo/Gia hạn/Gỡ/Đăng ký lại công ty ----------
  function ensureInstallAdmin(onOk) {
    if (!window.hakCompany || !window.hakCompany.installAdminStatus) { onOk(); return; }
    var stAdm = window.hakCompany.installAdminStatus();
    if (stAdm && stAdm.corrupt) { uiNotice("⛔ " + (stAdm.error || "File quản trị bản cài bị hỏng")); return; }
    var ses = window.hakCompany.installAdminSession ? window.hakCompany.installAdminSession() : { active: false };
    if (ses && ses.active) { onOk(); return; }

    var isSetup = !(stAdm && stAdm.configured);
    var body = h("div");
    var uInp = h("input", { class: "i", style: "width:100%", autocomplete: "username", "data-ia-user": "1" });
    var pInp = h("input", { class: "i", type: "password", style: "width:100%", autocomplete: isSetup ? "new-password" : "current-password", "data-ia-pass": "1" });
    var p2Inp = isSetup ? h("input", { class: "i", type: "password", style: "width:100%", autocomplete: "new-password", "data-ia-pass2": "1" }) : null;
    var msg = h("div", { class: "warn", style: "display:none;margin-top:8px" });
    body.appendChild(h("div", { class: "hint", text: isSetup ? "Thiết lập tài khoản Quản trị bản cài (Install Admin) độc lập với tài khoản từng công ty. Tên ≥ 3 ký tự, mật khẩu ≥ 8 ký tự." : "Nhập tài khoản Quản trị bản cài (Install Admin) để thực hiện thao tác quản lý công ty." }));
    body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Tên đăng nhập Install Admin" }), uInp]));
    body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mật khẩu" }), pInp]));
    if (p2Inp) body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Nhập lại mật khẩu" }), p2Inp]));
    body.appendChild(msg);
    if (!isSetup && window.hakRecoveryO04) {
      var recWrap = h("div", { style: "margin-top:8px;display:none" });
      body.appendChild(recWrap);
      window.hakRecoveryO04.status().then(function (stO04) {
        if (!stO04 || !stO04.enabled) return;
        recWrap.style.display = "";
        recWrap.appendChild(btn("Quên mật khẩu Install Admin (O04 HAKR1)", "ghost", function () {
          window.hakRecoveryO04.request("INSTALL_ADMIN", "").then(function (rq) {
            if (!rq || !rq.ok) { msg.textContent = "⚠ " + ((rq && rq.error) || "Không tạo được yêu cầu HAKR1"); msg.style.display = ""; return; }
            var ob = h("div");
            var reqTa = h("textarea", { class: "i", rows: 3, readonly: "readonly", style: "width:100%;font-family:monospace", text: rq.request });
            var tokInp = h("textarea", { class: "i", rows: 3, style: "width:100%;font-family:monospace", placeholder: "Dán phản hồi HAKRA1..." });
            var pwInp = h("input", { id: "o04-install-password", class: "i", type: "password", autocomplete: "new-password", style: "width:100%", placeholder: "Mật khẩu mới (≥ 8 ký tự)" });
            var confirmInp = h("input", { id: "o04-install-confirmation", class: "i", type: "password", autocomplete: "new-password", style: "width:100%" });
            var errEl = h("div", { class: "warn", style: "display:none;margin-top:8px" });
            ob.appendChild(h("div", { class: "fld" }, [h("label", { text: "Mã yêu cầu HAKR1 (hiệu lực 24h)" }), reqTa]));
            ob.appendChild(h("div", { class: "fld", style: "margin-top:8px" }, [h("label", { text: "Phản hồi HAKRA1 từ HAK" }), tokInp]));
            ob.appendChild(h("div", { class: "fld", style: "margin-top:8px" }, [h("label", { for: "o04-install-password", text: "Mật khẩu Install Admin mới" }), pwInp]));
            ob.appendChild(h("div", { class: "fld", style: "margin-top:8px" }, [h("label", { for: "o04-install-confirmation", text: "Nhập lại mật khẩu mới" }), confirmInp]));
            ob.appendChild(errEl);
            modal("Phục hồi Install Admin (O04)", ob, function (closeO04) {
              return [btn("Hủy", "", closeO04), btn("Đặt lại mật khẩu", "pri", function () {
                errEl.style.display = "none";
                if (pwInp.value !== confirmInp.value) {
                  errEl.textContent = "⚠ Hai lần nhập mật khẩu không khớp";
                  errEl.style.display = "";
                  return;
                }
                window.hakRecoveryO04.resetInstallAdmin(tokInp.value, uInp.value || (stAdm && stAdm.username) || "", pwInp.value, confirmInp.value).then(function (rr) {
                  if (!rr || !rr.ok) { errEl.textContent = "⚠ " + ((rr && rr.error) || "Phục hồi O04 thất bại"); errEl.style.display = ""; return; }
                  closeO04();
                  toast(rr.cleanupPending
                    ? "Đã đổi mật khẩu Install Admin. Nhật ký QA còn bước dọn tệp cần kiểm tra."
                    : "Đã đặt lại mật khẩu Install Admin qua O04");
                });
              })];
            });
          });
        }));
      });
    }
    modal(isSetup ? "Thiết lập Quản trị bản cài" : "Xác thực Quản trị bản cài", body, function (close) {
      var busy = false;
      var okBtn = btn(isSetup ? "Thiết lập & Tiếp tục" : "Xác nhận", "pri", function () {
        if (busy) return;
        msg.style.display = "none";
        if (isSetup && pInp.value !== p2Inp.value) { msg.textContent = "⚠ Hai lần nhập mật khẩu không khớp"; msg.style.display = ""; return; }
        busy = true; okBtn.disabled = true;
        var fn = isSetup ? window.hakCompany.setupInstallAdmin(uInp.value, pInp.value) : window.hakCompany.loginInstallAdmin(uInp.value, pInp.value);
        fn.then(function (r) {
          if (!r || !r.ok) { msg.textContent = "⚠ " + ((r && r.error) || "Xác thực không thành công"); msg.style.display = ""; busy = false; okBtn.disabled = false; return; }
          close();
          onOk();
        }, function (e) { msg.textContent = "⚠ " + (e && e.message || e); msg.style.display = ""; busy = false; okBtn.disabled = false; });
      });
      return [btn("Hủy", "", close), okBtn];
    });
    setTimeout(function () { uInp.focus(); }, 0);
  }

  function switchCompanySafe(targetId) {
    if (!window.hakCompany) return;
    var go = function () {
      st.kq = null;
      var p = null;
      if (targetId && window.hakCompany.open) p = window.hakCompany.open(targetId);
      else if (window.hakCompany.switchToLauncher) p = window.hakCompany.switchToLauncher();
      else if (targetId) p = window.hakCompany.switch(targetId, { relaunch: true });
      if (p && typeof p.then === "function") {
        p.then(function (r) {
          if (r && r.ok === false) uiNotice(r.error || "Không chuyển được màn hình công ty / Launcher.");
        }, function (err) {
          uiNotice("Lỗi chuyển công ty / Launcher: " + String(err && err.message || err));
        });
      }
    };
    if (!dirty) { go(); return; }
    var body = h("div", {}, [h("p", { text: "Bạn có dữ liệu chưa lưu. Chọn cách xử lý trước khi chuyển công ty:" })]);
    modal("Dữ liệu chưa lưu", body, function (close) {
      return [
        btn("Hủy", "", close),
        btn("Bỏ thay đổi & Chuyển", "", function () { dirty = false; close(); go(); }),
        btn("Lưu & Chuyển", "pri", function () {
          if (!saveNow()) { uiNotice("Không lưu được dữ liệu: " + lastSaveError); return; }
          close(); go();
        })
      ];
    });
  }

  function openCreateCompanyModal(onDone) {
    if (!window.hakCompany) return;
    ensureInstallAdmin(function () {
      window.hakCompany.requestCreateLicense(true).then(function (reqRes) {
        if (!reqRes || !reqRes.ok) { uiNotice((reqRes && reqRes.error) || "Không tạo được mã yêu cầu cấp phép"); return; }
        var body = h("div");
        var wire = h("textarea", { class: "i", readonly: "readonly", rows: "3", style: "width:100%;font-family:Consolas,monospace;font-size:12px", text: reqRes.wire || "" });
        wire.value = reqRes.wire || "";
        var respInp = h("input", { class: "i", style: "width:100%", placeholder: "Dán mã phản hồi HAKA4…", "data-co-resp": "1" });
        var filePick = h("input", { type: "file", accept: ".haksetup", "data-co-file": "1" });
        var fileState = { data: "", name: "" };
        filePick.addEventListener("change", function () {
          fileState.data = ""; fileState.name = "";
          var f = filePick.files[0]; if (!f) return;
          if (f.size > 32768) { uiNotice("File vượt quá 32 KB — chọn đúng file .haksetup do HAK cấp"); filePick.value = ""; return; }
          var fr = new FileReader();
          fr.onload = function () { fileState.data = String(fr.result || "").split(",")[1] || ""; fileState.name = f.name; };
          fr.readAsDataURL(f);
        });
        var dataDirState = { dir: "" }, backupDirState = { dir: "" };
        var dataDirTxt = h("span", { class: "hint", text: "Mặc định (thư mục riêng của công ty)" });
        var backupDirTxt = h("span", { class: "hint", text: "Mặc định (backups của công ty)" });
        var modeSel = h("select", { class: "i", style: "width:100%" }, [
          h("option", { value: "account", text: "Sử dụng tài khoản đăng nhập (khuyên dùng)" }),
          h("option", { value: "direct", text: "Một người sử dụng" })
        ]);
        var switchChk = h("input", { type: "checkbox" }); switchChk.checked = true;
        var msg = h("div", { class: "warn", style: "display:none;margin-top:8px" });
        body.appendChild(h("div", { class: "hint", text: "Gửi mã yêu cầu bên dưới cho HAK để cấp giấy phép cho công ty mới. Tên công ty và Mã số thuế sẽ tự động lấy từ file .haksetup." }));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [
          h("label", { text: "Mã yêu cầu gửi HAK" }), wire,
          h("div", { class: "bar", style: "margin-top:6px;gap:6px" }, [
            btn("Sao chép mã yêu cầu", "", function () { wire.select(); try { document.execCommand("copy"); toast("Đã sao chép mã yêu cầu"); } catch (e) {} }),
            btn("Tạo mã mới", "ghost", function () {
              window.hakCompany.requestCreateLicense(true).then(function (nr) {
                if (nr && nr.ok) { wire.value = nr.wire || ""; toast("Đã tạo mã yêu cầu mới"); }
              });
            })
          ])
        ]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã phản hồi HAKA4 do HAK cấp *" }), respInp]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "File giấy phép .haksetup *" }), filePick]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [
          h("label", { text: "Thư mục lưu dữ liệu (tùy chọn)" }),
          h("div", { class: "bar", style: "margin:0;gap:8px" }, [
            btn("Chọn thư mục…", "ghost", function () { window.hakCompany.pickDir("Chọn thư mục lưu dữ liệu").then(function (r) { if (r && r.ok) { dataDirState.dir = r.dir; dataDirTxt.textContent = r.dir; } }); }),
            dataDirTxt
          ])
        ]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [
          h("label", { text: "Thư mục sao lưu (tùy chọn)" }),
          h("div", { class: "bar", style: "margin:0;gap:8px" }, [
            btn("Chọn thư mục…", "ghost", function () { window.hakCompany.pickDir("Chọn thư mục sao lưu").then(function (r) { if (r && r.ok) { backupDirState.dir = r.dir; backupDirTxt.textContent = r.dir; } }); }),
            backupDirTxt
          ])
        ]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Chế độ sử dụng" }), modeSel]));
        body.appendChild(h("label", { style: "display:flex;align-items:center;gap:6px;margin-top:8px;cursor:pointer" }, [switchChk, h("span", { text: "Mở công ty mới ngay sau khi tạo" })]));
        body.appendChild(msg);
        modal("Tạo công ty mới bằng giấy phép HAK", body, function (close) {
          var busy = false;
          var okBtn = btn("Tạo công ty từ giấy phép", "pri", function () {
            if (busy) return;
            msg.style.display = "none";
            if (!respInp.value.trim()) { msg.textContent = "⚠ Nhập mã phản hồi HAKA4 do HAK cấp"; msg.style.display = ""; return; }
            if (!fileState.data) { msg.textContent = "⚠ Chọn file .haksetup do HAK cấp"; msg.style.display = ""; return; }
            busy = true; okBtn.disabled = true;
            window.hakCompany.createByLicense(respInp.value, fileState.data, { dataDir: dataDirState.dir, backupDir: backupDirState.dir, accessMode: modeSel.value }).then(function (res) {
              if (!res || !res.ok) {
                msg.textContent = "⚠ " + ((res && res.error) || "Không tạo được công ty");
                msg.style.display = "";
                busy = false; okBtn.disabled = false;
                return;
              }
              if (switchChk.checked && res.company && res.company.id) {
                close();
                window.hakCompany.open(res.company.id).then(function (sw) {
                  if (!sw || !sw.ok) { uiNotice((sw && sw.error) || "Đã tạo công ty nhưng chưa mở được"); if (onDone) onDone(res.company); else render(); }
                });
                return;
              }
              close();
              toast("Đã tạo công ty: " + res.company.name);
              if (onDone) onDone(res.company); else render();
            }, function (e) {
              msg.textContent = "⚠ " + (e && e.message || e);
              msg.style.display = "";
              busy = false; okBtn.disabled = false;
            });
          });
          return [btn("Hủy", "", close), okBtn];
        });
        setTimeout(function () { respInp.focus(); }, 0);
      });
    });
  }

  function openRenewCompanyModal(co, onDone) {
    if (!window.hakCompany || !window.hakCompany.requestRenew) return;
    window.hakCompany.requestRenew(co.id, true).then(function (reqRes) {
      if (!reqRes || !reqRes.ok) { uiNotice((reqRes && reqRes.error) || "Không tạo được mã yêu cầu gia hạn"); return; }
      var body = h("div");
      var wire = h("textarea", { class: "i", readonly: "readonly", rows: "3", style: "width:100%;font-family:Consolas,monospace;font-size:12px", text: reqRes.wire || "" });
      wire.value = reqRes.wire || "";
      var respInp = h("input", { class: "i", style: "width:100%", placeholder: "Dán mã phản hồi HAKA4…" });
      var filePick = h("input", { type: "file", accept: ".haksetup" });
      var fileState = { data: "" };
      filePick.addEventListener("change", function () {
        fileState.data = ""; var f = filePick.files[0]; if (!f) return;
        var fr = new FileReader(); fr.onload = function () { fileState.data = String(fr.result || "").split(",")[1] || ""; }; fr.readAsDataURL(f);
      });
      var msg = h("div", { class: "warn", style: "display:none;margin-top:8px" });
      body.appendChild(h("div", { class: "hint", text: "Gia hạn giấy phép cho: " + co.name + " (MST: " + (co.mst || "—") + ")." }));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã yêu cầu gia hạn" }), wire, h("div", { class: "bar", style: "margin-top:6px" }, [btn("Sao chép mã", "", function () { wire.select(); try { document.execCommand("copy"); toast("Đã sao chép"); } catch (e) {} })])]));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã phản hồi HAKA4 *" }), respInp]));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "File .haksetup gia hạn *" }), filePick]));
      body.appendChild(msg);
      modal("Gia hạn giấy phép — " + co.name, body, function (close) {
        var okBtn = btn("Xác nhận gia hạn", "pri", function () {
          msg.style.display = "none";
          if (!respInp.value.trim() || !fileState.data) { msg.textContent = "⚠ Nhập mã HAKA4 và chọn file .haksetup"; msg.style.display = ""; return; }
          window.hakCompany.applyRenew(co.id, respInp.value, fileState.data).then(function (res) {
            if (!res || !res.ok) { msg.textContent = "⚠ " + ((res && res.error) || "Không gia hạn được"); msg.style.display = ""; return; }
            close();
            toast("Đã gia hạn giấy phép cho " + co.name);
            if (onDone) onDone(); else render();
          });
        });
        return [btn("Hủy", "", close), okBtn];
      });
    });
  }

  function openAttachExistingModal(onDone) {
    if (!window.hakCompany || !window.hakCompany.attachExisting) return;
    ensureInstallAdmin(function () {
      window.hakCompany.requestCreateLicense(true).then(function (reqRes) {
        if (!reqRes || !reqRes.ok) { uiNotice((reqRes && reqRes.error) || "Không tạo được mã yêu cầu"); return; }
        var body = h("div"), dirState = { dir: "" }, dirLabel = h("span", { class: "hint", text: "(chưa chọn thư mục)" });
        var wire = h("textarea", { class: "i", readonly: "readonly", rows: "3", style: "width:100%;font-family:Consolas,monospace;font-size:12px", text: reqRes.wire || "" });
        wire.value = reqRes.wire || "";
        var respInp = h("input", { class: "i", style: "width:100%", placeholder: "Dán mã phản hồi HAKA4…" });
        var filePick = h("input", { type: "file", accept: ".haksetup" });
        var fileState = { data: "" };
        filePick.addEventListener("change", function () { fileState.data = ""; var f = filePick.files[0]; if (!f) return; var fr = new FileReader(); fr.onload = function () { fileState.data = String(fr.result || "").split(",")[1] || ""; }; fr.readAsDataURL(f); });
        var msg = h("div", { class: "warn", style: "display:none;margin-top:8px" });
        body.appendChild(h("div", { class: "hint", text: "Chọn thư mục đang chứa data.sqlite hoặc data.json của công ty và nạp giấy phép .haksetup tương ứng để gắn vào danh sách công ty." }));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Thư mục dữ liệu có sẵn *" }), h("div", { class: "bar", style: "margin:0;gap:8px" }, [btn("Chọn thư mục…", "", function () { window.hakCompany.pickDir("Chọn thư mục dữ liệu có sẵn").then(function (r) { if (r && r.ok) { dirState.dir = r.dir; dirLabel.textContent = r.dir; } }); }), dirLabel])]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã yêu cầu gửi HAK" }), wire]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Mã phản hồi HAKA4 *" }), respInp]));
        body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "File .haksetup *" }), filePick]));
        body.appendChild(msg);
        modal("Mở dữ liệu có sẵn", body, function (close) {
          return [btn("Hủy", "", close), btn("Gắn vào danh sách", "pri", function () {
            msg.style.display = "none";
            if (!dirState.dir || !respInp.value.trim() || !fileState.data) { msg.textContent = "⚠ Chọn thư mục, nhập HAKA4 và chọn file .haksetup"; msg.style.display = ""; return; }
            window.hakCompany.attachExisting(dirState.dir, respInp.value, fileState.data).then(function (r) {
              if (!r || !r.ok) { msg.textContent = "⚠ " + ((r && r.error) || "Không gắn được dữ liệu"); msg.style.display = ""; return; }
              close(); toast("Đã thêm " + r.company.name); if (onDone) onDone(); else render();
            });
          })];
        });
      });
    });
  }

  function openTombstoneModal(co, onDone) {
    ensureInstallAdmin(function () {
      var body = h("div");
      var mstInp = h("input", { class: "i", style: "width:100%", placeholder: "Nhập đúng MST: " + (co.mst || "") });
      var reasonInp = h("input", { class: "i", style: "width:100%", value: "Ngừng sử dụng" });
      var msg = h("div", { class: "warn", style: "display:none;margin-top:8px" });
      body.appendChild(h("div", { class: "hint", text: "Gỡ công ty \"" + co.name + "\" khỏi danh sách đang hoạt động. Cơ sở dữ liệu, sao lưu, chứng từ và giấy phép trên đĩa KHÔNG bị xóa." }));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Xác nhận Mã số thuế (" + (co.mst || "—") + ") *" }), mstInp]));
      body.appendChild(h("div", { class: "fld", style: "margin:8px 0" }, [h("label", { text: "Lý do" }), reasonInp]));
      body.appendChild(msg);
      modal("Gỡ công ty khỏi danh sách", body, function (close) {
        return [btn("Hủy", "", close), btn("Xác nhận gỡ", "red", function () {
          msg.style.display = "none";
          window.hakCompany.tombstone(co.id, reasonInp.value, mstInp.value).then(function (r) {
            if (!r || !r.ok) { msg.textContent = "⚠ " + ((r && r.error) || "Không gỡ được công ty"); msg.style.display = ""; return; }
            close(); toast("Đã ngừng sử dụng công ty " + co.name); if (onDone) onDone(); else render();
          });
        })];
      });
    });
  }

  var _launcherData = null;
  function loadLauncherData(force) {
    if (!window.hakCompany || !window.hakCompany.launcherList) return;
    if (_launcherData && !force) return;
    _launcherData = { loading: true };
    window.hakCompany.launcherList().then(function (res) {
      _launcherData = res || { ok: false, error: "Không đọc được danh sách công ty" };
      render();
    });
  }

  var _launcherQuery = "";
  function tabLauncher() {
    loadLauncherData(false);
    var wrap = h("div", { style: "max-width:1080px;margin:24px auto;padding:0 16px", "data-launcher": "1" });
    var topCard = h("div", { class: "card" });
    var reload = function () { _launcherData = null; loadLauncherData(true); render(); };
    topCard.appendChild(h("div", { style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px" }, [
      h("div", {}, [
        h("h3", { text: "🏢 Tính Lương HAK — Chọn công ty làm việc", style: "margin:0" }),
        h("div", { class: "hint", text: "Chọn công ty để mở trực tiếp, hoặc thêm công ty mới bằng giấy phép HAK." })
      ]),
      h("div", { class: "bar", style: "margin:0;gap:8px;flex-wrap:wrap" }, [
        btn("+ Thêm công ty", "pri", function () { openCreateCompanyModal(reload); }),
        btn("📂 Mở dữ liệu có sẵn", "", function () { openAttachExistingModal(reload); }),
        btn("Tìm lại thư mục", "", function () { openAttachExistingModal(reload); }),
        btn("↻ Làm mới", "ghost", reload),
        btn("Thoát", "ghost", function () { if (window.hakCompany.quitApp) window.hakCompany.quitApp(); })
      ])
    ]));
    var searchInp = h("input", { type: "search", "data-launcher-search": "1", value: _launcherQuery, placeholder: "Tìm công ty theo tên hoặc MST…", style: "margin-top:10px;max-width:360px", on: { input: function (e) {
      _launcherQuery = String(e.target.value || "");
      var pos = e.target.selectionStart;
      render();
      var el = document.querySelector("[data-launcher-search='1']");
      if (el) { el.focus(); try { if (typeof pos === "number") el.setSelectionRange(pos, pos); } catch (ex) { /* ignore */ } }
    } } });
    topCard.appendChild(searchInp);
    wrap.appendChild(topCard);

    if (!_launcherData || _launcherData.loading) {
      wrap.appendChild(h("div", { class: "card" }, [h("div", { class: "hint", text: "Đang tải danh sách công ty…" })]));
      return wrap;
    }
    if (!_launcherData.ok) {
      wrap.appendChild(h("div", { class: "card" }, [h("div", { class: "warn", text: "⚠ " + (_launcherData.error || "Lỗi nạp danh sách công ty") })]));
      return wrap;
    }

    var q = _launcherQuery.trim().toLowerCase();
    var matchCo = function (c) {
      if (!q) return true;
      return String(c.name || "").toLowerCase().indexOf(q) >= 0 || String(c.mst || "").toLowerCase().indexOf(q) >= 0;
    };
    var all = (_launcherData.companies || []).filter(matchCo);
    var active = all.filter(function (c) { return c.status !== "tombstoned"; });
    var paused = all.filter(function (c) { return c.status === "tombstoned"; });
    var fmtExp = function (sec) { if (!sec) return "—"; var d = new Date(sec * 1000); return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear(); };
    var fmtIso = function (iso) { if (!iso) return "Chưa mở"; var d = new Date(iso); return isNaN(d.getTime()) ? "—" : ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear(); };
    var modeText = function (m) { return m === "direct" ? "Một người sử dụng" : m === "account" || m === "legacy" ? "Tài khoản đăng nhập" : "Chưa thiết lập"; };

    var c2 = h("div", { class: "card" });
    c2.appendChild(h("h3", { text: "Công ty đang hoạt động (" + active.length + ")" }));
    if (!active.length) {
      c2.appendChild(h("div", { class: "hint", text: q ? "Không tìm thấy công ty phù hợp với từ khóa." : "Chưa có công ty nào đang hoạt động. Bấm \"+ Thêm công ty\" để tạo công ty mới bằng giấy phép HAK." }));
    } else {
      var tbl = h("table", { class: "t", style: "font-size:12.5px" }), tb = h("tbody");
      tbl.appendChild(h("thead", {}, [h("tr", {}, ["Tên công ty", "MST", "Hạn dùng", "Giấy phép", "Chế độ", "Dữ liệu", "Thao tác"].map(function (x) { return h("th", { text: x }); }))]));
      active.forEach(function (co) {
        var lic = co.license || {};
        var licStatus = lic.ok ? (lic.threshold > 0 ? "Sắp hết (" + lic.daysLeft + "d)" : "Còn hạn") : (lic.message || "Hết hạn / Chưa kích hoạt");
        var licCls = lic.ok ? (lic.threshold > 0 ? "warn" : "ok") : "warn";
        var expLabel = lic.ok ? (fmtExp(lic.expiresAt) + " (" + lic.daysLeft + " ngày)") : (fmtExp(lic.expiresAt));
        var nameEl = h("td", { class: "t", style: "max-width:250px;white-space:normal" }, [
          h("b", { text: co.name }),
          co.isLastActive ? h("span", { class: "ok", style: "margin-left:6px;font-size:11px;padding:2px 6px", text: "Gần nhất" }) : null,
          co.lastOpenedAt ? h("div", { class: "hint", style: "font-size:11px;margin-top:2px", text: "Mở gần nhất: " + fmtIso(co.lastOpenedAt) }) : null
        ]);
        var bar = h("div", { class: "bar", style: "margin:0;gap:6px;flex-wrap:wrap" }, [
          co.dirMissing ? null : btn("Mở công ty", "pri", function () { window.hakCompany.open(co.id).then(function (r) { if (r && !r.ok) uiNotice(r.error || "Không mở được công ty"); }); }),
          co.dirMissing && co.externalData ? btn("Kiểm tra lại ổ dữ liệu", "", reload) : null,
          co.dirMissing && !co.externalData ? btn("Tìm lại thư mục", "", function () { openAttachExistingModal(reload); }) : null,
          btn("Gia hạn", "", function () { openRenewCompanyModal(co, reload); }),
          btn("Gỡ", "ghost", function () { openTombstoneModal(co, reload); })
        ]);
        tb.appendChild(h("tr", { "data-launcher-co": co.id, style: co.isLastActive ? "background:rgba(37,99,235,0.06)" : "" }, [
          nameEl,
          h("td", { class: "t", text: co.mst || "—" }),
          h("td", { class: "t", text: expLabel }),
          h("td", { class: "t", style: "max-width:170px;white-space:normal" }, [h("span", { class: licCls, style: "padding:2px 6px;display:inline-block", text: licStatus })]),
          h("td", { class: "t", text: modeText(co.accessMode) }),
          h("td", { class: "t" }, [h("span", { class: co.dirMissing ? "warn" : "ok", style: "padding:2px 6px;display:inline-block", text: co.dirMissing ? (co.externalData ? "Kiểm tra ổ dữ liệu của công ty" : "Thiếu thư mục") : (co.previousLocation ? "Thư mục hồ sơ cũ" : "Sẵn sàng") })]),
          h("td", { class: "t" }, [bar])
        ]));
      });
      tbl.appendChild(tb);
      c2.appendChild(h("div", { class: "tw" }, [tbl]));
    }
    wrap.appendChild(c2);

    if (paused.length) {
      var c3 = h("div", { class: "card" });
      c3.appendChild(h("h3", { text: "Công ty đã ngừng sử dụng (" + paused.length + ")" }));
      var tbl3 = h("table", { class: "t" }), tb3 = h("tbody");
      tbl3.appendChild(h("thead", {}, [h("tr", {}, ["Tên công ty", "MST", "Lý do", "Thao tác"].map(function (x) { return h("th", { text: x }); }))]));
      paused.forEach(function (co) {
        tb3.appendChild(h("tr", {}, [
          h("td", { class: "t", text: co.name }),
          h("td", { class: "t", text: co.mst || "—" }),
          h("td", { class: "t", text: co.tombstoneReason || "Ngừng sử dụng" }),
          h("td", { class: "t" }, [btn("Đăng ký lại", "", function () {
            ensureInstallAdmin(function () {
              window.hakCompany.reattach(co.id).then(function (r) {
                if (!r || !r.ok) uiNotice((r && r.error) || "Không đăng ký lại được");
                else { toast("Đã khôi phục công ty " + co.name); reload(); }
              });
            });
          })])
        ]));
      });
      tbl3.appendChild(tb3);
      c3.appendChild(h("div", { class: "tw" }, [tbl3]));
      wrap.appendChild(c3);
    }
    return wrap;
  }

  function companySwitcherBox() {
    if (!window.hakCompany) return null;
    var all = window.hakCompany.list() || [];
    var active = all.filter(function (c) { return c.status !== "tombstoned"; });
    var cur = window.hakCompany.current() || {};
    var curId = cur.companyId || "";
    var box = h("div", { class: "fld", style: "margin:0 0 12px;padding:10px;border:1px solid var(--bd,#d8e0ea);border-radius:8px;background:var(--bg2,#f8fafc)", "data-company-switcher": "1" });
    box.appendChild(h("label", { text: "Công ty làm việc", style: "font-weight:600;margin-bottom:6px;display:block" }));
    var row = h("div", { style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap" });
    var sel = h("select", { class: "i", style: "flex:1;min-width:180px", "data-company-select": "1" });
    if (cur.isLegacySingleCompany && !active.some(function (c) { return c.id === curId; })) {
      var curLabel = (congTy()["Tên công ty"] || "Công ty mặc định") + (congTy()["Mã số thuế"] ? " (" + congTy()["Mã số thuế"] + ")" : "");
      sel.appendChild(h("option", { value: curId || "default-legacy", text: curLabel }));
    }
    active.forEach(function (c) {
      var opt = h("option", { value: c.id, text: c.name + (c.mst ? " (" + c.mst + ")" : "") });
      if (c.id === curId) opt.selected = true;
      sel.appendChild(opt);
    });
    if (!sel.options.length) sel.appendChild(h("option", { value: "", text: congTy()["Tên công ty"] || "(Chưa tạo công ty)" }));
    sel.addEventListener("change", function () {
      var nextId = sel.value;
      if (!nextId || nextId === curId) return;
      switchCompanySafe(nextId);
    });
    row.appendChild(sel);
    row.appendChild(btn("+ Tạo công ty", "", function () { openCreateCompanyModal(); }));
    box.appendChild(row);
    return box;
  }
  function tabChuyenCongTy() {
    var wrap = h("div");
    if (!window.hakCompany) {
      wrap.appendChild(h("div", { class: "card" }, [h("h3", { text: "🏢 Chuyển công ty" }), h("div", { class: "hint", text: "Chức năng quản lý nhiều công ty chỉ khả dụng trên bản cài đặt máy tính (.exe)." })]));
      return wrap;
    }
    var cur = window.hakCompany.current() || {};
    var all = window.hakCompany.list() || [];
    var active = all.filter(function (c) { return c.status !== "tombstoned"; });
    var paused = all.filter(function (c) { return c.status === "tombstoned"; });
    var c1 = h("div", { class: "card", "data-company-manager": "1" });
    c1.appendChild(h("h3", { text: "🏢 Công ty đang mở" }));
    c1.appendChild(h("div", { class: "ok", html: "<b>" + esc(congTy()["Tên công ty"] || cur.name || "Công ty mặc định") + "</b>" + ((congTy()["Mã số thuế"] || cur.mst) ? " · MST: <code>" + esc(congTy()["Mã số thuế"] || cur.mst) + "</code>" : "") + "<br>Thư mục dữ liệu: <code>" + esc(cur.profileDir || "") + "</code>" }));
    c1.appendChild(h("div", { class: "bar", style: "margin-top:10px;gap:8px" }, [
      btn("Về màn hình Launcher (chọn công ty khác)", "pri", function () { switchCompanySafe(""); }),
      btn("+ Tạo công ty mới", "", function () { openCreateCompanyModal(); })
    ]));
    wrap.appendChild(c1);

    var c2 = h("div", { class: "card" });
    c2.appendChild(h("h3", { text: "Danh sách công ty (" + active.length + " đang hoạt động)" }));
    if (!active.length) {
      c2.appendChild(h("div", { class: "hint", text: "Hiện đang dùng dữ liệu đơn công ty. Bấm \"+ Tạo công ty mới\" ở trên để thêm công ty thứ 2 (dữ liệu công ty hiện tại vẫn được giữ nguyên)." }));
    } else {
      var tbl = h("table", { class: "t" }), tb = h("tbody");
      tbl.appendChild(h("thead", {}, [h("tr", {}, ["Tên công ty", "Mã số thuế", "Trạng thái", "Thao tác"].map(function (x) { return h("th", { text: x }); }))]));
      active.forEach(function (co) {
        var isCur = co.id === cur.companyId;
        var acts = h("td", { class: "t" });
        var bar = h("div", { class: "bar", style: "margin:0;gap:6px" });
        if (!isCur) {
          bar.appendChild(btn("Chuyển sang công ty này", "pri", function () { switchCompanySafe(co.id); }));
          bar.appendChild(btn("Gỡ", "ghost", function () { openTombstoneModal(co); }));
        } else {
          bar.appendChild(h("span", { class: "ok", style: "padding:4px 8px", text: "Đang mở" }));
        }
        acts.appendChild(bar);
        tb.appendChild(h("tr", {}, [h("td", { class: "t", text: co.name }), h("td", { class: "t", text: co.mst || "—" }), h("td", { class: "t", text: isCur ? "Đang mở" : "Hoạt động" }), acts]));
      });
      tbl.appendChild(tb);
      c2.appendChild(h("div", { class: "tw" }, [tbl]));
    }
    wrap.appendChild(c2);

    if (paused.length) {
      var c3 = h("div", { class: "card" });
      c3.appendChild(h("h3", { text: "Công ty đã ngừng sử dụng (" + paused.length + ")" }));
      var tbl3 = h("table", { class: "t" }), tb3 = h("tbody");
      tbl3.appendChild(h("thead", {}, [h("tr", {}, ["Tên công ty", "Mã số thuế", "Thao tác"].map(function (x) { return h("th", { text: x }); }))]));
      paused.forEach(function (co) {
        var bar3 = h("div", { class: "bar", style: "margin:0" });
        bar3.appendChild(btn("Đăng ký lại", "", function () {
          ensureInstallAdmin(function () {
            window.hakCompany.reattach(co.id).then(function (r) {
              if (!r || !r.ok) uiNotice((r && r.error) || "Không khôi phục được");
              else { toast("Đã khôi phục công ty " + co.name); render(); }
            });
          });
        }));
        tb3.appendChild(h("tr", {}, [h("td", { class: "t", text: co.name }), h("td", { class: "t", text: co.mst || "—" }), h("td", { class: "t" }, [bar3])]));
      });
      tbl3.appendChild(tb3);
      c3.appendChild(h("div", { class: "tw" }, [tbl3]));
      wrap.appendChild(c3);
    }
    return wrap;
  }

  function cardAudit() {
    var c = h("div", { class: "card" }), list = (db.auditlog || []).slice().reverse();
    c.appendChild(h("h3", { text: "🕘 Nhật ký thao tác" }));
    c.appendChild(h("div", { class: "hint", text: list.length + " thao tác được ghi (chốt / mở chốt, nhập Excel, khôi phục, sửa hồ sơ & danh mục — kèm trước/sau, đánh dấu HỒI TỐ khi chạm kỳ đã chốt)." }));
    if (!list.length) return c;
    var rows = list.map(function (a) { return { "Thời điểm": fmtTime(a.luc), "Người thực hiện": a.nguoi || "(bản cũ — không ghi)", "Thao tác": a.thaoTac, "Chi tiết": a.chiTiet }; });
    c.appendChild(h("div", { class: "bar" }, [btn("⬇ Xuất Excel nhật ký", "", function () { saveXlsx("NhatKyThaoTac.xlsx", [{ name: "NhatKy", cols: Object.keys(rows[0]), rows: rows }]); })]));
    c.appendChild(h("div", { class: "tw", style: "max-height:320px" }, [simpleTable(rows.slice(0, 300))]));
    return c;
  }

  // ---------- Hướng dẫn, quy trình, dự thảo quy chế (ui/guide.js) ----------
  // @screen tabHuongDan

  // ---------- Danh mục ----------
  // @screen tabDanhMuc
  /** V10.2/V10.3: Danh mục Tăng ca · Phụ cấp · Hỗ trợ dạng Master–Detail dùng chung (ui/formula-master.js). Phụ thuộc đưa vào qua một đối tượng — module không đụng DOM/db ngoài luồng repository. */
  var FM_TABLE = { dm_tangca: "OVERTIME", dm_phucap: "ALLOWANCE", dm_hotro: "SUPPORT" }, FMUI = {};
  function fmUi(type) {
    return FMUI[type] || (FMUI[type] = window.HAKUI.formulaMaster.create({
      h: h, btn: btn, esc: esc, fmt: fmt, $: $, st: st, db: function () { return db; }, can: can, user: function () { return session ? session.tenDangNhap : currentUser(); },
      REPO: REPO, commit: commit, retroAsk: retroAsk, txn: txn, save: save, render: render, audit: audit, toast: toast, alert: function (m) { uiNotice(m); }, ask: uiConfirm, fmtTime: fmtTime,
      dateField: dateField, dateIso: dateIso, sfUi: sfUi, saveXlsx: saveXlsx, kqKy: kqKy, closedPeriods: function () { return db.kyluong.map(function (k) { return k.ky; }); }, pct: E.pct,
      backup: function (tag) { if (store && store.backup) store.backup(tag); }, dirtyBump: function () { dbRev++; st.kqStale = true; }
    }, type));
  }

