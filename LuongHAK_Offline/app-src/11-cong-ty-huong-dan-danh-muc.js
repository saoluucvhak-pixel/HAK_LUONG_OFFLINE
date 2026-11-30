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
      if (!r || !r.ok) { alert((r && r.error) || "Không tạo được mã yêu cầu"); return; }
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
            close(); alert("Đã cập nhật giấy phép" + (res.changed && res.changed.length ? ". Đã đồng bộ hồ sơ công ty: " + res.changed.join(", ") : "") + (res.codeKept ? ". Mã công ty trong giấy phép khác mã đang gắn vào dữ liệu nên app giữ mã dữ liệu." : "") + "."); window.location.reload();
          });
        })];
      });
    });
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
      REPO: REPO, commit: commit, txn: txn, save: save, render: render, audit: audit, toast: toast, alert: function (m) { alert(m); }, fmtTime: fmtTime,
      dateField: dateField, dateIso: dateIso, sfUi: sfUi, saveXlsx: saveXlsx, kqKy: kqKy, closedPeriods: function () { return db.kyluong.map(function (k) { return k.ky; }); }, pct: E.pct,
      backup: function (tag) { if (store && store.backup) store.backup(tag); }, dirtyBump: function () { dbRev++; st.kqStale = true; }
    }, type));
  }

