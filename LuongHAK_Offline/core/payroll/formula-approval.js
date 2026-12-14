// ===== DUYỆT & PHIÊN BẢN CÔNG THỨC TIỀN LƯƠNG (Master V5 giai đoạn 2) =====
// Máy trạng thái: Nháp → Chờ duyệt → Đã duyệt → Hiệu lực → Ngừng. Kiểm tra ở TẦNG GHI DỮ LIỆU (core/repository.js gọi check()),
// giao diện chỉ gọi lại cùng hàm này để bật/tắt nút — không có đường ghi nào đi vòng được.
//   • Chỉ bản "Nháp" được sửa nội dung. Đã gửi duyệt/duyệt/hiệu lực: muốn đổi → sao chép thành phiên bản mới (copyAsDraft).
//   • Gửi duyệt/trả về/hủy nháp: quyền dm.edit. Duyệt, kích hoạt, ngừng: quyền formula.approve.
//   • Người duyệt khác người lập (trừ Admin). Kích hoạt kiểm tra: biểu thức hợp lệ, không trùng bản "Hiệu lực" cùng mã/công ty/ngày hiệu lực.
//   • Mỗi bước ghi người + thời điểm. Không xóa được bản đã gửi duyệt (giữ lịch sử).
(function (root) {
  "use strict";
  var isNode = typeof module !== "undefined" && module.exports;
  var FML = isNode ? require("./formula-engine.js") : root.HAKCore.formula;
  var REG = isNode ? require("./formula-registry.js") : root.HAKCore.formulaRegistry;

  var S = { NHAP: "Nháp", CHO: "Chờ duyệt", DUYET: "Đã duyệt", HL: "Hiệu lực", NGUNG: "Ngừng" };
  var TABLE = "dm_congthuc";
  // Nội dung làm thay đổi cách tính → chỉ sửa được khi còn Nháp
  var CONTENT = ["Mã công thức", "Loại", "Công ty", "Biểu thức", "Tham số", "Đơn vị tính", "Mức tiền", "Hệ số", "Đối tượng áp dụng", "Hiệu lực từ", "Phiên bản"];
  var STAMP = ["Người lập", "Ngày lập", "Người duyệt", "Thời điểm duyệt", "Người kích hoạt", "Thời điểm kích hoạt", "Người ngừng", "Thời điểm ngừng"];
  var NEXT = {}; // từ → { đến: quyền cần }
  NEXT[S.NHAP] = {}; NEXT[S.NHAP][S.CHO] = "dm.edit"; NEXT[S.NHAP][S.NGUNG] = "dm.edit";
  NEXT[S.CHO] = {}; NEXT[S.CHO][S.NHAP] = "dm.edit"; NEXT[S.CHO][S.DUYET] = "formula.approve"; NEXT[S.CHO][S.NGUNG] = "formula.approve";
  NEXT[S.DUYET] = {}; NEXT[S.DUYET][S.HL] = "formula.approve"; NEXT[S.DUYET][S.NGUNG] = "formula.approve"; NEXT[S.DUYET][S.NHAP] = "formula.approve";
  NEXT[S.HL] = {}; NEXT[S.HL][S.NGUNG] = "formula.approve";
  NEXT[S.NGUNG] = {};

  function st(r) { return r && r["Trạng thái"] ? String(r["Trạng thái"]) : S.NHAP; }
  function same(a, b) { return String(a == null ? "" : a).trim() === String(b == null ? "" : b).trim(); }
  function nowOf(env) { return env.now || new Date().toISOString(); }
  function userOf(env) { return env.user || ""; }
  function deny(code, msg) { return { ok: false, code: code, msg: msg }; }

  function exprProblem(rec) {
    var e = String(rec["Biểu thức"] || "").trim();
    if (!e) return "Biểu thức để trống";
    var v = FML.validate(e);
    if (!v.ok) return v.errors.map(function (x) { return x.message; }).join("; ");
    return scopeProblem(String(rec["Loại"] || ""), e);
  }
  function conflictWith(db, rec) {
    var key = REG.normCompany(rec["Công ty"]);
    return (db[TABLE] || []).filter(function (r) {
      return r !== rec && st(r) === S.HL && same(r["Mã công thức"], rec["Mã công thức"]) && same(r["Loại"], rec["Loại"]) &&
        REG.normCompany(r["Công ty"]) === key && same(r["Hiệu lực từ"], rec["Hiệu lực từ"]);
    });
  }
  var LINK = "Mã tăng ca cha"; // V10.2: khóa cha = "Mã tăng ca" của DM_TANGCA (khóa ổn định; DM_TANGCA nhiều dòng cùng mã = các phiên bản hiệu lực của mã đó)
  // V10.3: mô hình cha–con dùng chung. Mỗi LOẠI công thức có bảng cha, cột mã cha, cột liên kết riêng, và quy tắc "khóa công thức" mà ENGINE dùng để tra.
  //   OVERTIME : khóa = "Loại công thức" || Mã tăng ca (engine còn có công thức mặc định TC1–TC6)
  //   ALLOWANCE/SUPPORT : khóa = "Loại công thức" của dòng cha (để trống = cách tính lịch sử của engine, KHÔNG có công thức con)
  var PARENT = {
    OVERTIME: { table: "dm_tangca", code: "Mã tăng ca", link: "Mã tăng ca cha", noun: "mã tăng ca", fallbackToCode: true },
    ALLOWANCE: { table: "dm_phucap", code: "Mã phụ cấp", link: "Mã phụ cấp cha", noun: "mã phụ cấp", fallbackToCode: false },
    SUPPORT: { table: "dm_hotro", code: "Mã hỗ trợ", link: "Mã hỗ trợ cha", noun: "mã hỗ trợ", fallbackToCode: false }
  };
  var LINKS = Object.keys(PARENT).map(function (k) { return PARENT[k].link; });
  function keyOfParent(type, row) {
    var P = PARENT[type]; if (!P || !row) return "";
    var k = String(row["Loại công thức"] == null ? "" : row["Loại công thức"]).trim();
    return k || (P.fallbackToCode ? String(row[P.code] == null ? "" : row[P.code]).trim() : "");
  }
  // Biến mà ENGINE thực sự cấp cho từng loại khi tính (engine.js khối Phụ cấp / Hỗ trợ). Biến khác dù có trong thư viện sẽ lỗi lúc tính → chặn từ khi duyệt.
  var SCOPE = {
    ALLOWANCE: ["MUC_PHU_CAP", "CONG_CHUAN", "CONG_HUONG_PHU_CAP", "NGUONG_PHU_CAP", "CONG_TINH_LUONG", "CONG_LE", "CONG_PHEP", "CONG_TC"],
    SUPPORT: ["MUC_HO_TRO", "CONG_CHUAN", "CONG_THUC_TE", "SO_NGAY_COM", "SO_NGAY_DUOC_HUONG"]
  };
  function scopeProblem(type, expr) {
    var sc = SCOPE[type]; if (!sc) return "";
    var used = FML.variablesIn ? FML.variablesIn(expr) : [];
    var bad = used.filter(function (v) { return sc.indexOf(v) < 0; });
    return bad.length ? "Biến " + bad.join(", ") + " chưa được engine cấp cho công thức " + (type === "ALLOWANCE" ? "phụ cấp" : "hỗ trợ") + " (chỉ dùng: " + sc.join(", ") + ")" : "";
  }
  function dnum(s) { return REG.dateNum(s); }
  /** Hai khoảng [tu, den] (rỗng = không giới hạn) có giao nhau không. */
  function rangesOverlap(a, b) {
    var at = dnum(a["Hiệu lực từ"]), ad = dnum(a["Hiệu lực đến"]), bt = dnum(b["Hiệu lực từ"]), bd = dnum(b["Hiệu lực đến"]);
    var aT = at == null ? -1 : at, bT = bt == null ? -1 : bt, aD = ad == null ? 99999999 : ad, bD = bd == null ? 99999999 : bd;
    return aT <= bD && bT <= aD;
  }
  /** Các bản "Hiệu lực" khác cùng mã/loại/phạm vi công ty có khoảng hiệu lực CHỒNG lên bản rec (không chỉ trùng ngày bắt đầu). */
  function overlapWith(db, rec) {
    var key = REG.normCompany(rec["Công ty"]);
    return (db[TABLE] || []).filter(function (r) {
      return r !== rec && st(r) === S.HL && same(r["Mã công thức"], rec["Mã công thức"]) && same(r["Loại"], rec["Loại"]) &&
        REG.normCompany(r["Công ty"]) === key && rangesOverlap(r, rec);
    });
  }
  function prevDay(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - 86400000);
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }
  /**
   * Kế hoạch thay thế khi kích hoạt bản rec: các bản "Hiệu lực" đang chồng được ĐÓNG NGÀY (Hiệu lực đến = ngày trước Hiệu lực từ của rec).
   * Chỉ đóng được bản bắt đầu TRƯỚC rec; bản bắt đầu cùng/sau rec → không tự đóng (blocked) để không làm mất hiệu lực lịch sử.
   * @returns { close:[{row, den}], blocked:[row] }
   */
  function activationPlan(db, rec) {
    var out = { close: [], blocked: [] }, tu = dnum(rec["Hiệu lực từ"]);
    overlapWith(db, rec).forEach(function (r) {
      var rt = dnum(r["Hiệu lực từ"]);
      if (tu != null && (rt == null || rt < tu)) out.close.push({ row: r, den: prevDay(rec["Hiệu lực từ"]) }); else out.blocked.push(r);
    });
    return out;
  }
  /** Mã cha có tồn tại trong bảng cha của LOẠI công thức và khớp khóa công thức của dòng cha không. "" = hợp lệ. */
  function linkProblem(db, rec) {
    var type = String(rec["Loại"] || ""), P = PARENT[type];
    // liên kết đặt nhầm cột của loại khác
    for (var i = 0; i < LINKS.length; i++) if ((!P || LINKS[i] !== P.link) && String(rec[LINKS[i]] == null ? "" : rec[LINKS[i]]).trim()) return "Cột '" + LINKS[i] + "' không dùng cho công thức loại " + (type || "(trống)");
    if (!P) return "";
    var p = String(rec[P.link] == null ? "" : rec[P.link]).trim();
    if (!p) return "";
    var rows = (db[P.table] || []).filter(function (r) { return same(r[P.code], p); });
    if (!rows.length) return "Mã cha '" + p + "' không có trong danh mục (" + P.table + ")";
    var ok = rows.some(function (r) { var k = keyOfParent(type, r); return k && same(k, rec["Mã công thức"]); });
    return ok ? "" : "Mã công thức '" + (rec["Mã công thức"] || "") + "' không phải công thức của " + P.noun + " '" + p + "' (" + P.noun + " này dùng khóa công thức '" + (keyOfParent(type, rows[0]) || "(để trống — cách tính lịch sử)") + "')";
  }
  function nextVersion(db, code, type) {
    var mx = 0; (db[TABLE] || []).forEach(function (r) { if (same(r["Mã công thức"], code) && same(r["Loại"], type)) mx = Math.max(mx, +r["Phiên bản"] || 1); });
    return mx + 1;
  }

  /**
   * @param op "insert" | "update" | "remove";  before: dòng hiện có (null khi insert); after: dòng sau thay đổi (null khi remove)
   * @param env { can(perm), user, now, db }
   * @returns { ok:true, patch } (patch = các trường hệ thống cần ghi thêm) | { ok:false, code, msg }
   */
  function check(op, before, after, env) {
    var db = env.db || {}, patch = {};
    if (op === "insert") {
      var s0 = st(after);
      if (s0 !== S.NHAP) {
        if (!env.can("formula.approve")) return deny("formula-state", "Công thức mới phải lưu ở trạng thái 'Nháp' rồi gửi duyệt (bạn không có quyền duyệt/kích hoạt công thức).");
        if (s0 === S.HL || s0 === S.DUYET) { var pr0 = exprProblem(after); if (pr0) return deny("formula-expr", "Biểu thức không hợp lệ: " + pr0); }
        patch["Người duyệt"] = userOf(env); patch["Thời điểm duyệt"] = nowOf(env);
      }
      var lp0 = linkProblem(db, after); if (lp0) return deny("formula-link", lp0);
      patch["Người lập"] = after["Người lập"] || userOf(env); patch["Ngày lập"] = after["Ngày lập"] || nowOf(env);
      if (!after["Phiên bản"]) patch["Phiên bản"] = nextVersion(db, after["Mã công thức"], after["Loại"]);
      return { ok: true, patch: patch };
    }
    var from = st(before);
    if (op === "remove") {
      // Chưa từng áp dụng vào lương (Nháp / Chờ duyệt / Đã duyệt) thì được xóa; Hiệu lực / Ngừng đã (hoặc có thể đã) tính lương → giữ lịch sử.
      if (from === S.HL || from === S.NGUNG) return deny("formula-keep", "Không xóa công thức đang hiệu lực hoặc đã ngừng (đã từng áp dụng) — chuyển sang 'Ngừng' để giữ lịch sử phiên bản. Chỉ xóa được bản Nháp / Chờ duyệt / Đã duyệt chưa áp dụng.");
      return { ok: true, patch: patch };
    }
    var to = st(after), changed = CONTENT.filter(function (c) { return !same(before[c], after[c]); });
    if (STAMP.some(function (c) { return !same(before[c], after[c]); }) && !env.internal) return deny("formula-stamp", "Không sửa trực tiếp các cột người lập/người duyệt/thời điểm — hệ thống tự ghi.");
    var linkChanged = LINKS.some(function (c) { return !same(before[c], after[c]); });
    if (linkChanged) {
      // liên kết cha: Nháp sửa tự do (có kiểm khớp); các trạng thái khác chỉ được GÁN khi đang trống (liên kết bổ sung/migration), không đổi cha đã gán
      var hadLink = LINKS.some(function (c) { return String(before[c] == null ? "" : before[c]).trim() !== ""; });
      if (from !== S.NHAP && hadLink && !env.internal && !env.can("system.admin")) return deny("formula-link", "Công thức đã gửi duyệt trở đi không được đổi mã cha — hãy sao chép thành phiên bản mới.");
      var lp1 = linkProblem(db, after); if (lp1) return deny("formula-link", lp1);
    }
    if (from === to) {
      if (!changed.length) return { ok: true, patch: patch };
      if (from === S.NHAP) return { ok: true, patch: patch };
      if (from === S.HL && changed.length === 1 && changed[0] === "Hiệu lực đến") {
        if (!env.can("formula.approve")) return deny("perm", "Chỉ người có quyền duyệt công thức mới đặt ngày hết hiệu lực.");
        return { ok: true, patch: patch };
      }
      return deny("formula-frozen", "Công thức ở trạng thái '" + from + "' không được sửa nội dung (" + changed.join(", ") + "). Hãy 'Sao chép thành phiên bản mới' rồi duyệt lại.");
    }
    if (!NEXT[from] || !NEXT[from][to]) return deny("formula-flow", "Không chuyển trực tiếp '" + from + "' → '" + to + "'. Quy trình: Nháp → Chờ duyệt → Đã duyệt → Hiệu lực.");
    if (changed.length) return deny("formula-frozen", "Khi đổi trạng thái không đồng thời sửa nội dung (" + changed.join(", ") + ").");
    var perm = NEXT[from][to];
    if (!env.can(perm)) return deny("perm", perm === "formula.approve" ? "Bạn không có quyền duyệt/kích hoạt/ngừng công thức tiền lương." : "Bạn không có quyền sửa danh mục.");
    if (to === S.CHO || to === S.DUYET || to === S.HL) { var pr = exprProblem(before); if (pr) return deny("formula-expr", "Không thể chuyển '" + to + "': biểu thức không hợp lệ — " + pr); }
    if (to === S.DUYET && same(before["Người lập"], userOf(env)) && before["Người lập"] && !env.can("system.admin"))
      return deny("formula-maker", "Người duyệt phải khác người lập công thức (" + before["Người lập"] + ").");
    if (to === S.HL) {
      var cf = conflictWith(db, before);
      if (cf.length) return deny("formula-conflict", "Đã có bản 'Hiệu lực' cùng mã, cùng công ty, cùng ngày hiệu lực từ (phiên bản " + (cf[0]["Phiên bản"] || 1) + ") — ngừng bản đó hoặc đặt ngày hiệu lực khác.");
      var ov = overlapWith(db, before);
      if (ov.length) return deny("formula-overlap", "Khoảng hiệu lực chồng lên bản 'Hiệu lực' phiên bản " + (ov[0]["Phiên bản"] || 1) + " (" + (ov[0]["Hiệu lực từ"] || "…") + " → " + (ov[0]["Hiệu lực đến"] || "không giới hạn") + "). Đặt 'Hiệu lực đến' cho bản cũ (ngày trước ngày hiệu lực từ của bản mới) hoặc đổi ngày hiệu lực.");
    }
    if (to === S.DUYET) { patch["Người duyệt"] = userOf(env); patch["Thời điểm duyệt"] = nowOf(env); }
    if (to === S.HL) { patch["Người kích hoạt"] = userOf(env); patch["Thời điểm kích hoạt"] = nowOf(env); }
    if (to === S.NGUNG) { patch["Người ngừng"] = userOf(env); patch["Thời điểm ngừng"] = nowOf(env); }
    if (to === S.NHAP) { patch["Người duyệt"] = ""; patch["Thời điểm duyệt"] = ""; }
    return { ok: true, patch: patch };
  }

  /** Các thao tác trạng thái người dùng được phép làm trên 1 dòng — để giao diện hiện nút (quyền thật vẫn do check() quyết định). */
  function actionsFor(rec, env) {
    var from = st(rec), out = [];
    Object.keys(NEXT[from] || {}).forEach(function (to) {
      if (!env.can(NEXT[from][to])) return;
      if (to === S.DUYET && same(rec["Người lập"], userOf(env)) && rec["Người lập"] && !env.can("system.admin")) return;
      out.push(to);
    });
    return out;
  }

  /**
   * v2.1.56: công thức động ALLOWANCE chỉ nhận MUC_PHU_CAP = "Số tiền" của mã phụ cấp cha (engine không truyền Lương thỏa thuận hay "Tỷ lệ").
   * Mã cha trỏ "Loại công thức" tới công thức này mà bỏ trống "Số tiền" (hoặc chỉ khai "Tỷ lệ") → MUC_PHU_CAP = 0 khi tính.
   * Trả danh sách câu cảnh báo (rỗng = không có gì cần báo). Chỉ đọc, không đổi cách engine tính.
   */
  function blankAmount(v) {
    var s = String(v == null ? "" : v).trim(); if (!s) return true;
    var n = +s.replace(/[%\s.]/g, "").replace(",", "."); return isFinite(n) && n === 0;
  }
  function allowanceParentWarnings(db, rec) {
    if (!rec || String(rec["Loại"] || "").trim() !== "ALLOWANCE") return [];
    var key = String(rec["Mã công thức"] || "").trim(); if (!key) return [];
    var P = PARENT.ALLOWANCE, usesMuc = FML.variablesIn ? FML.variablesIn(String(rec["Biểu thức"] || "")).indexOf("MUC_PHU_CAP") >= 0 : true;
    var seen = {}, out = [];
    ((db && db[P.table]) || []).forEach(function (r) {
      if (!same(keyOfParent("ALLOWANCE", r), key)) return;
      var ma = String(r[P.code] || "").trim(), tu = String(r["Hiệu lực từ"] || "").trim(), id = ma + "|" + tu;
      if (!ma || seen[id]) return; seen[id] = 1;
      var noTien = blankAmount(r["Số tiền"]), coTyLe = !blankAmount(r["Tỷ lệ"]);
      var nhan = "Mã phụ cấp '" + ma + "'" + (tu ? " (hiệu lực từ " + tu + ")" : "");
      if (noTien && coTyLe) out.push(nhan + " chỉ khai 'Tỷ lệ' (" + String(r["Tỷ lệ"]).trim() + ") mà bỏ trống 'Số tiền': công thức ALLOWANCE '" + key + "' chỉ nhận MUC_PHU_CAP = Số tiền, không nhận Lương thỏa thuận hay Tỷ lệ — engine sẽ tính với MUC_PHU_CAP = 0. Nhập 'Số tiền' hoặc đổi 'Loại công thức' về CO_DINH.");
      else if (noTien && usesMuc) out.push(nhan + " bỏ trống 'Số tiền' nhưng công thức ALLOWANCE '" + key + "' dùng MUC_PHU_CAP — engine sẽ tính với MUC_PHU_CAP = 0.");
      else if (coTyLe) out.push(nhan + " có 'Tỷ lệ' (" + String(r["Tỷ lệ"]).trim() + ") — công thức ALLOWANCE '" + key + "' không dùng Tỷ lệ (chỉ phụ cấp CO_DINH mới dùng), giá trị này bị bỏ qua.");
    });
    return out;
  }

  /** Giá trị cho dòng "Sao chép thành phiên bản mới": cùng nội dung, trạng thái Nháp, phiên bản kế tiếp, xóa dấu duyệt. */
  function copyAsDraft(rec, env) {
    var v = {}; Object.keys(rec).forEach(function (k) { if (k !== "_id") v[k] = rec[k]; });
    STAMP.forEach(function (k) { v[k] = ""; });
    v["Trạng thái"] = S.NHAP; v["Phiên bản"] = nextVersion(env.db || {}, rec["Mã công thức"], rec["Loại"]);
    v["Hiệu lực đến"] = ""; v["Lý do thay đổi"] = "";
    return v;
  }

  var api = { STATES: S, TABLE: TABLE, check: check, actionsFor: actionsFor, copyAsDraft: copyAsDraft, conflictWith: conflictWith, nextVersion: nextVersion,
    LINK: LINK, LINKS: LINKS, PARENT: PARENT, SCOPE: SCOPE, keyOfParent: keyOfParent, scopeProblem: scopeProblem, overlapWith: overlapWith, activationPlan: activationPlan, linkProblem: linkProblem, rangesOverlap: rangesOverlap, prevDay: prevDay, allowanceParentWarnings: allowanceParentWarnings };
  if (isNode) module.exports = api; else { root.HAKCore = root.HAKCore || {}; root.HAKCore.formulaApproval = api; }
})(typeof window !== "undefined" ? window : this);
