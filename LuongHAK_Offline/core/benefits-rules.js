(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const V = node ? require("./validate.js") : root.HAKCore.validate;
  // hr.js nạp trước file này trong index.html (root.HRM); ở tiến trình chính đọc bằng require. Gọi muộn để không phụ thuộc thứ tự nạp.
  const hrm = () => node ? require("../hr.js") : root.HRM;
  // Cùng định dạng với core/workflow-approval.js (validApprovalTime): chuỗi ISO UTC có mili giây, đúng một ngày giờ có thật.
  const validTime = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
  const latest = (rows, date) => rows.filter(row => row.from <= date && (!row.until || row.until >= date))
    .reduce((found, row) => !found || row.from > found.from ? row : found, null);
  // Phiên bản "đang chi phối" tại một ngày = bản có hiệu lực từ MỚI NHẤT không muộn hơn ngày đó. Nếu bản đó đã hết hạn thì
  // KHÔNG có định mức từ ngày hết hạn; không tự quay lại bản cũ hơn. Chỉ khi người dùng tạo phiên bản hiệu lực mới thì mới có lại.
  const governing = (rows, date) => rows.filter(row => row.from <= date)
    .reduce((found, row) => !found || row.from > found.from ? row : found, null);
  const covers = (row, date) => !!row && row.from <= date && (!row.until || row.until >= date);

  /** Phiên bản của tiêu chuẩn `code` tại `date`: { status: "ok" | "expired" | "none", rule } (expired: rule là bản đã hết hạn). */
  function standardAt(db, code, date) {
    const rule = governing((db.benefitStandards || []).filter(row => row.code === code), date);
    return { status: !rule ? "none" : covers(rule, date) ? "ok" : "expired", rule };
  }
  /** Thông báo cho người dùng khi tiêu chuẩn không có hiệu lực tại ngày bắt đầu áp dụng; rỗng nếu hợp lệ. */
  function standardProblem(db, code, date) {
    const found = standardAt(db, code, date);
    if (found.status === "none") return "Tiêu chuẩn " + code + " chưa có phiên bản hiệu lực từ ngày " + date + ".";
    if (found.status === "expired") return "Tiêu chuẩn " + code + " đã hết hạn ngày " + found.rule.until + ", không gắn được từ ngày " + date + ". Tạo phiên bản hiệu lực mới cho tiêu chuẩn này trước.";
    return "";
  }

  /** Ô công "1", "0.5", "1QC", 1 → số công (cùng cách đọc với tachCong ở engine.js). */
  function cellWork(value) {
    if (value === "" || value == null) return 0;
    if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : 0;
    const m = String(value).trim().match(/^(\d+(?:[.,]\d+)?)/);
    return m ? parseFloat(m[1].replace(",", ".")) || 0 : 0;
  }
  /** Công làm việc bình thường (hình thức BT) theo từng ngày trong kỳ: Map "YYYY-MM-DD" → số công. Lễ, phép, tăng ca, cơm không tính. */
  function workByDay(db, employee, period) {
    const out = new Map();
    (db.chamcong || []).forEach(row => {
      if (!row || row["Mã NV"] !== employee || V.rowPeriod("chamcong", row) !== period) return;
      if (String(row["Hình thức công"] || "BT").trim().toUpperCase() !== "BT") return;
      for (let day = 1; day <= 31; day++) {
        const key = String(day).padStart(2, "0"), work = cellWork(row[key]);
        if (work > 0) out.set(period + "-" + key, (out.get(period + "-" + key) || 0) + work);
      }
    });
    return out;
  }
  /** Tiêu chuẩn tính theo công (bồi dưỡng độc hại): mỗi mặt hàng ghi số lượng cho 1 công. Bản cũ không có basis là số lượng/tháng. */
  const perWork = rule => !!rule && rule.basis === "cong";
  /** Chủ sở hữu chốt 12/12/2026: "tròn công mới cấp". Ngày đủ 1 công BT tính 1 phần định mức; ngày chưa đủ 1 công (nửa công) không tính. */
  const fullDay = worked => worked >= 1 - 1e-9 ? 1 : 0;

  /**
   * Định mức sữa của nhân viên trong tháng hưởng.
   * - Tiêu chuẩn theo tháng (bản cũ): số lượng/tháng × số ngày có hợp đồng và tiêu chuẩn hiệu lực ÷ số ngày của tháng.
   * - Tiêu chuẩn theo công (basis "cong"): số lượng/công × số ngày tròn 1 công BT (ngày nửa công không được cấp).
   *   Ngày có công vẫn được tính khi hợp đồng đã quá "Ngày hết hạn" mà người lao động vẫn làm; dừng ở "Ngày chấm dứt".
   * Cộng tất cả rồi làm tròn xuống một lần.
   */
  function entitlement(db, employee, period) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Error("Tháng hưởng không hợp lệ.");
    const [year, month] = period.split("-").map(Number);
    const monthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const accumulated = new Map();
    const assignments = (db.benefitAssignments || []).filter(row => row.employee === employee);
    const rows = (db.hopdong || []).filter(row => row["Mã NV"] === employee);
    const contracts = rows.map(row => ({
      id: row["Số HĐLĐ"], from: V.normDate(row["Ngày vào làm"]),
      until: [V.normDate(row["Ngày chấm dứt"]), V.normDate(row["Ngày hết hạn"])].filter(Boolean).sort()[0]
    })).filter(row => row.from);
    const working = rows.map(row => ({ id: row["Số HĐLĐ"], from: V.normDate(row["Ngày vào làm"]), until: V.normDate(row["Ngày chấm dứt"]) || undefined }))
      .filter(row => row.from);
    const work = workByDay(db, employee, period);
    const ruleAt = (contract, date) => {
      if (!contract) return null;
      const assignment = governing(assignments.filter(row => row.contract === contract.id), date);
      if (!covers(assignment, date)) return null;
      const found = standardAt(db, assignment.code, date);
      return found.status === "ok" ? found.rule : null;
    };
    for (let day = 1; day <= monthDays; day++) {
      const date = period + "-" + String(day).padStart(2, "0"), worked = work.get(date) || 0;
      let rule = ruleAt(latest(contracts, date), date);
      if (!rule && worked > 0) { const late = ruleAt(latest(working, date), date); if (perWork(late)) rule = late; }
      if (!rule) continue;
      rule.items.forEach(item => {
        const prior = accumulated.get(item.code) || { code: item.code, name: item.name, unit: item.unit, monthly: 0, daily: 0 };
        if (perWork(rule)) prior.daily += item.quantity * fullDay(worked); else prior.monthly += item.quantity;
        accumulated.set(item.code, prior);
      });
    }
    return Array.from(accumulated.values(), ({ monthly, daily, ...item }) =>
      ({ ...item, allowance: Math.floor(monthly / monthDays + daily + 1e-9) }));
  }

  const GROUPS = ["Quần áo", "Áo mưa", "Giày", "Mũ"];
  /** Loại phiếu: "milk" (sữa phúc lợi, mặc định cho dữ liệu cũ) hoặc "ppe" (bảo hộ lao động). */
  const docType = doc => doc && doc.type === "ppe" ? "ppe" : "milk";
  const sizeOf = line => String((line && line.size) || "").trim();
  /** Số đã thu hồi (một phần hoặc đổi cỡ) theo phiếu gốc: Map [ref, employee, item, size] → số lượng. */
  function recalledByRef(db, ignoreId) {
    const totals = new Map();
    (db.benefitAdjustments || []).forEach(adj => {
      if (adj.id === ignoreId) return;
      (adj.lines || []).forEach(line => {
        const key = JSON.stringify([adj.ref, line.employee, line.item, sizeOf(line)]);
        totals.set(key, (totals.get(key) || 0) + line.quantity);
      });
    });
    return totals;
  }

  /** Số thực cấp sữa theo (nhân viên, mặt hàng) trong tháng hưởng: phiếu đã xác nhận trừ phần thu hồi một phần. */
  function issued(db, period, ignoreId) {
    const totals = new Map(), docs = new Map((db.benefitIssues || []).map(doc => [doc.id, doc]));
    docs.forEach(doc => {
      if (docType(doc) !== "milk" || doc.period !== period || doc.id === ignoreId || doc.status !== "issued") return;
      doc.lines.forEach(line => {
        const key = JSON.stringify([line.employee, line.item]);
        totals.set(key, (totals.get(key) || 0) + line.quantity);
      });
    });
    (db.benefitAdjustments || []).forEach(adj => {
      const doc = docs.get(adj.ref);
      // Bỏ qua điều chỉnh của chính phiếu đang loại trừ (ignoreId) như vòng phiếu ở trên, để số đã cấp không bị trừ thành âm.
      if (!doc || docType(doc) !== "milk" || doc.period !== period || doc.id === ignoreId || doc.status !== "issued") return;
      (adj.lines || []).forEach(line => {
        const key = JSON.stringify([line.employee, line.item]);
        totals.set(key, (totals.get(key) || 0) - line.quantity);
      });
    });
    return totals;
  }

  /**
   * Báo cáo phúc lợi tháng theo (nhân viên, mặt hàng): định mức còn hiệu lực + số ĐÃ CẤP theo phiếu đã xác nhận (status "issued";
   * phiếu nháp và phiếu đã thu hồi không cộng). Mặt hàng đã từng cấp trong tháng nhưng nay không còn định mức hiệu lực (tiêu chuẩn
   * bị thay thế/hết hạn) vẫn có dòng với số đã cấp và ghi chú NO_STANDARD_NOTE — số liệu đã cấp không bị mất.
   * Mỗi dòng: { employee, name, code, itemName, unit, allowance, given, remaining, over, docs: [mã phiếu], note }.
   */
  const NO_STANDARD_NOTE = "Không còn định mức hiệu lực";
  function monthlyReport(db, period) {
    const given = issued(db, period), docs = new Map();
    (db.benefitIssues || []).forEach(doc => {
      if (docType(doc) !== "milk" || doc.period !== period || doc.status !== "issued") return;
      (doc.lines || []).forEach(line => {
        const key = JSON.stringify([line.employee, line.item]);
        const list = docs.get(key) || []; if (!list.includes(doc.id)) list.push(doc.id); docs.set(key, list);
      });
    });
    const catalog = new Map();
    (db.benefitStandards || []).slice().sort((a, b) => String(a.from).localeCompare(String(b.from))).forEach(rule =>
      (rule.items || []).forEach(item => catalog.set(item.code, { name: item.name, unit: item.unit })));
    const people = new Map();
    (db.nhanvien || []).forEach(row => people.set(row["Mã NV"], row["Họ và tên"] || ""));
    given.forEach((_, key) => { const employee = JSON.parse(key)[0]; if (!people.has(employee)) people.set(employee, ""); });
    const rows = [];
    people.forEach((name, employee) => {
      const seen = new Set();
      entitlement(db, employee, period).forEach(item => {
        const key = JSON.stringify([employee, item.code]), taken = given.get(key) || 0; seen.add(item.code);
        rows.push({ employee, name, code: item.code, itemName: item.name, unit: item.unit, allowance: item.allowance, given: taken,
          remaining: Math.max(0, item.allowance - taken), over: Math.max(0, taken - item.allowance), docs: docs.get(key) || [], note: "" });
      });
      given.forEach((taken, key) => {
        const [owner, code] = JSON.parse(key); if (owner !== employee || seen.has(code)) return;
        const info = catalog.get(code) || { name: code, unit: "" };
        rows.push({ employee, name, code, itemName: info.name, unit: info.unit, allowance: 0, given: taken, remaining: 0, over: 0, docs: docs.get(key) || [], note: NO_STANDARD_NOTE });
      });
    });
    return rows;
  }

  function reviewMilk(db, doc) {
    const issues = [], entries = [], cache = new Map(), seen = new Set();
    if (!doc || !V.normDate(doc.date) || V.normDate(doc.date) !== doc.date || doc.date.slice(0, 7) !== doc.period ||
        !String(doc.id || "").trim() || !Array.isArray(doc.lines) || !doc.lines.length) {
      return { issues: ["Cần mã phiếu, ngày cấp, dòng nhận và tháng hưởng trùng tháng cấp."], entries };
    }
    const totals = issued(db, doc.period, doc.id);
    doc.lines.forEach((line, index) => {
      if (!line || !line.employee || !line.item) { issues.push("Dòng " + (index + 1) + ": thiếu mã nhân viên hoặc mặt hàng."); return; }
      const { employee, item, quantity } = line;
      const key = JSON.stringify([employee, item]), label = "Dòng " + (index + 1) + " — " + employee + " / " + item;
      if (seen.has(key)) { issues.push(label + ": trùng nhân viên và mặt hàng trong phiếu."); return; }
      seen.add(key);
      if (!Number.isSafeInteger(quantity) || quantity <= 0) { issues.push(label + ": số lượng phải là số nguyên dương."); return; }
      if (!cache.has(employee)) cache.set(employee, entitlement(db, employee, doc.period));
      const eligible = cache.get(employee).find(entry => entry.code === item);
      if (!eligible) { issues.push(label + ": chưa có tiêu chuẩn phúc lợi áp dụng trong tháng."); return; }
      const before = eligible.allowance - (totals.get(key) || 0), after = before - quantity;
      entries.push({ employee, item, quantity, allowance: eligible.allowance, before, after });
      if (after < 0) issues.push(label + ": vượt định mức " + (-after) + " " + eligible.unit + ".");
    });
    return { issues, entries, warnings: [] };
  }

  // ---------- Định mức bảo hộ lao động theo chức danh và chu kỳ (v2.1.52) ----------
  // Mỗi vật tư có thể mang norms = [{ title: mã chức vụ, quantity: số được cấp, months: chu kỳ (tháng), from: hiệu lực từ }].
  // Định mức áp dụng là bản có "hiệu lực từ" mới nhất không muộn hơn ngày cấp của đúng chức danh. Chu kỳ tính lùi từ ngày cấp:
  // cấp ngày 10/11/2026, chu kỳ 12 tháng → cộng các lần cấp đã xác nhận từ 11/11/2025 đến 10/11/2026. Vượt thì CẢNH BÁO, không chặn.
  const ymd = (y, m, d) => y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  function addMonths(date, n) {
    const [y, m, d] = date.split("-").map(Number), first = new Date(Date.UTC(y, m - 1 + n, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return ymd(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(d, last));
  }
  const nextDay = date => new Date(Date.parse(date + "T00:00:00Z") + 86400000).toISOString().slice(0, 10);
  const cycleStart = (date, months) => nextDay(addMonths(date, -months));
  const showDate = date => date.split("-").reverse().join("/");
  const ppeNormAt = (item, title, date) => governing(((item && item.norms) || []).filter(norm => norm.title === title), date);
  /** Mã chức vụ của nhân viên tại ngày (chi tiết hợp đồng / phụ lục, nếu không có thì quá trình công tác), như hồ sơ nhân sự. */
  function titleOf(db, employee, date, ix) {
    const H = hrm();
    if (!H || typeof H.hienHanh !== "function") return "";
    try { return String(H.hienHanh(db, employee, date, ix).cv || "").trim(); } catch (e) { return ""; }
  }
  /**
   * Ngày giao dịch của một điều chỉnh: ngày ghi trên phiếu điều chỉnh; hồ sơ cũ không có thì lấy ngày của thời điểm thao tác quy về giờ
   * Việt Nam — cùng cách tính với benefits-ledger.adjustmentDate (không nạp được ledger ở đây vì ledger phụ thuộc file này).
   */
  function adjustmentDate(adj) {
    if (adj && adj.date) return adj.date;
    const time = Date.parse(adj && adj.at);
    return Number.isFinite(time) ? new Date(time + 7 * 60 * 60 * 1000).toISOString().slice(0, 10) : "";
  }
  /** Số thực cấp một vật tư cho một nhân viên trong [from, to]: phiếu bảo hộ đã xác nhận, trừ thu hồi; đổi cỡ trả lại đúng số đã thu nên tổng không đổi. */
  function ppeIssuedBetween(db, employee, item, from, to, ignoreId) {
    const docs = new Map();
    (db.benefitIssues || []).forEach(doc => {
      if (docType(doc) === "ppe" && doc.status === "issued" && doc.id !== ignoreId && doc.date >= from && doc.date <= to) docs.set(doc.id, doc);
    });
    let total = 0;
    const add = (lines, sign) => (lines || []).forEach(line => { if (line && line.employee === employee && line.item === item) total += sign * (Number(line.quantity) || 0); });
    docs.forEach(doc => add(doc.lines, 1));
    // Chỉ trừ thu hồi / đổi cỡ đã xảy ra đến ngày `to`: báo cáo tại ngày quá khứ không bị lượt thu hồi về sau làm sai số đã cấp.
    (db.benefitAdjustments || []).forEach(adj => {
      if (!docs.has(adj.ref) || !(adjustmentDate(adj) <= to)) return;
      add(adj.lines, -1); if (adj.kind === "resize") add(adj.to, 1);
    });
    return total;
  }
  /** Cảnh báo định mức bảo hộ cho một phiếu: [chuỗi]. Chỉ xét vật tư đã khai báo định mức; không chặn lưu hay xác nhận. */
  function ppeNormWarnings(db, doc) {
    if (!doc || docType(doc) !== "ppe" || !V.normDate(doc.date) || !Array.isArray(doc.lines)) return [];
    const items = new Map((db.benefitPpeItems || []).map(item => [item.code, item])), wanted = new Map(), out = [];
    doc.lines.forEach(line => {
      if (!line || !line.employee || !line.item || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) return;
      const key = JSON.stringify([line.employee, line.item]); wanted.set(key, (wanted.get(key) || 0) + line.quantity);
    });
    wanted.forEach((quantity, key) => {
      const [employee, code] = JSON.parse(key), item = items.get(code);
      if (!item || !Array.isArray(item.norms) || !item.norms.length) return;
      const label = employee + " / " + code, title = titleOf(db, employee, doc.date);
      if (!title) { out.push(label + ": chưa xác định được chức vụ tại ngày cấp nên chưa kiểm được định mức bảo hộ."); return; }
      const norm = ppeNormAt(item, title, doc.date);
      if (!norm) { out.push(label + ": chức vụ " + title + " chưa có định mức cho vật tư này."); return; }
      const from = cycleStart(doc.date, norm.months), before = ppeIssuedBetween(db, employee, code, from, doc.date, doc.id);
      if (before + quantity > norm.quantity) {
        out.push(label + ": vượt định mức chức vụ " + title + " (" + norm.quantity + " " + item.unit + "/" + norm.months + " tháng) — đã cấp " + before +
          " từ " + showDate(from) + ", phiếu này cấp " + quantity + ", vượt " + (before + quantity - norm.quantity) + " " + item.unit + ".");
      }
    });
    return out;
  }

  /**
   * Báo cáo định mức bảo hộ tại một ngày: mỗi nhân viên đang có hợp đồng hiệu lực × mỗi vật tư mà chức vụ của họ có định mức.
   * Đã cấp = thực cấp trong chu kỳ tính lùi từ ngày báo cáo; Còn được cấp = định mức − đã cấp (không âm); Vượt = phần cấp quá định mức.
   * Nhân viên chưa xác định được chức vụ được liệt kê riêng ở `unknown` để người dùng bổ sung hồ sơ.
   */
  function ppeNormReport(db, date) {
    const columns = ["Mã NV", "Họ và tên", "Chức vụ", "Mã vật tư", "Tên vật tư", "ĐVT", "Định mức", "Chu kỳ (tháng)", "Tính từ ngày", "Đã cấp", "Còn được cấp", "Vượt"];
    if (!V.normDate(date) || V.normDate(date) !== date) return { date, columns, rows: [], unknown: [] };
    const H = hrm(), ix = H && typeof H.buildIndex === "function" ? H.buildIndex(db) : undefined;
    const items = (db.benefitPpeItems || []).filter(item => Array.isArray(item.norms) && item.norms.length)
      .sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const titleName = new Map((db.dm_chucvu || []).map(row => [row["Mã chức vụ"], row["Tên chức vụ"] || row["Mã chức vụ"]]));
    const rows = [], unknown = [];
    if (!items.length) return { date, columns, rows, unknown };
    const people = (db.nhanvien || []).filter(nv => nv && nv["Mã NV"]).slice().sort((a, b) => String(a["Mã NV"]).localeCompare(String(b["Mã NV"])));
    people.forEach(nv => {
      const employee = nv["Mã NV"];
      if (H && typeof H.activeHD === "function" && !H.activeHD(db, employee, date, date, ix)) return;
      const title = titleOf(db, employee, date, ix);
      if (!title) { unknown.push({ "Mã NV": employee, "Họ và tên": nv["Họ và tên"] || "" }); return; }
      items.forEach(item => {
        const norm = ppeNormAt(item, title, date);
        if (!norm) return;
        const from = cycleStart(date, norm.months), issued = ppeIssuedBetween(db, employee, item.code, from, date);
        rows.push({ "Mã NV": employee, "Họ và tên": nv["Họ và tên"] || "", "Chức vụ": titleName.get(title) || title, "Mã vật tư": item.code,
          "Tên vật tư": item.name || "", "ĐVT": item.unit || "", "Định mức": norm.quantity, "Chu kỳ (tháng)": norm.months, "Tính từ ngày": showDate(from),
          "Đã cấp": issued, "Còn được cấp": Math.max(0, norm.quantity - issued), "Vượt": Math.max(0, issued - norm.quantity), _title: title });
      });
    });
    return { date, columns, rows, unknown };
  }

  /** Rà phiếu bảo hộ lao động: nhân viên có thật, vật tư còn sử dụng, đúng cỡ, số lượng nguyên dương, không trùng dòng. */
  function reviewPpe(db, doc) {
    const issues = [], entries = [], seen = new Set();
    if (!doc || !V.normDate(doc.date) || V.normDate(doc.date) !== doc.date || doc.date.slice(0, 7) !== doc.period ||
        !String(doc.id || "").trim() || !Array.isArray(doc.lines) || !doc.lines.length) {
      return { issues: ["Cần mã phiếu, ngày cấp, dòng nhận và tháng hưởng trùng tháng cấp."], entries };
    }
    const people = new Set((db.nhanvien || []).map(row => row["Mã NV"])), items = new Map((db.benefitPpeItems || []).map(item => [item.code, item]));
    doc.lines.forEach((line, index) => {
      if (!line || !line.employee || !line.item) { issues.push("Dòng " + (index + 1) + ": thiếu mã nhân viên hoặc mã vật tư."); return; }
      const { employee, item, quantity } = line, size = sizeOf(line), label = "Dòng " + (index + 1) + " — " + employee + " / " + item + (size ? " / cỡ " + size : "");
      const key = JSON.stringify([employee, item, size]);
      if (seen.has(key)) { issues.push(label + ": trùng nhân viên, vật tư và kích cỡ trong phiếu."); return; }
      seen.add(key);
      if (!people.has(employee)) issues.push(label + ": không có nhân viên này.");
      const catalog = items.get(item), sizes = catalog ? catalog.sizes || [] : [];
      if (!catalog) issues.push(label + ": vật tư chưa có trong danh mục bảo hộ lao động.");
      else {
        if (catalog.active === false) issues.push(label + ": vật tư đã ngừng sử dụng, không cấp mới.");
        if (sizes.length && !size) issues.push(label + ": vật tư này cần chọn kích cỡ.");
        else if (sizes.length && !sizes.includes(size)) issues.push(label + ": sai kích cỡ (hợp lệ: " + sizes.join(", ") + ").");
        else if (!sizes.length && size) issues.push(label + ": vật tư này không có kích cỡ.");
      }
      if (!Number.isSafeInteger(quantity) || quantity <= 0) { issues.push(label + ": số lượng phải là số nguyên dương."); return; }
      entries.push({ employee, item, size, quantity });
    });
    return { issues, entries, warnings: issues.length ? [] : ppeNormWarnings(db, doc) };
  }
  const reviewIssue = (db, doc) => docType(doc) === "ppe" ? reviewPpe(db, doc) : reviewMilk(db, doc);

  /** Kiểm tra một dòng danh mục vật tư bảo hộ; rỗng nếu hợp lệ. */
  function ppeItemProblem(item) {
    const text = value => typeof value === "string" && value.trim();
    if (!item || !text(item.code) || !text(item.name) || !text(item.group) || !text(item.unit)) return "Vật tư cần mã, tên, nhóm hàng và đơn vị tính.";
    if (typeof item.active !== "boolean") return "Cần ghi rõ trạng thái sử dụng của vật tư " + item.code + ".";
    if (item.spec != null && typeof item.spec !== "string") return "Quy cách vật tư " + item.code + " không hợp lệ.";
    if (!Array.isArray(item.sizes) || item.sizes.some(size => !text(size)) || new Set(item.sizes.map(size => size.trim())).size !== item.sizes.length) return "Danh sách kích cỡ của " + item.code + " không hợp lệ hoặc trùng.";
    if (item.norms !== undefined) {
      if (!Array.isArray(item.norms)) return "Định mức bảo hộ của " + item.code + " không hợp lệ.";
      const seen = new Set();
      for (const norm of item.norms) {
        if (!norm || !text(norm.title) || !text(norm.from) || V.normDate(norm.from) !== norm.from) return "Định mức của " + item.code + " cần chức vụ và ngày hiệu lực.";
        if (!Number.isSafeInteger(norm.quantity) || norm.quantity < 0) return "Định mức của " + item.code + ": số lượng phải là số nguyên không âm.";
        if (!Number.isSafeInteger(norm.months) || norm.months < 1 || norm.months > 120) return "Định mức của " + item.code + ": chu kỳ phải từ 1 đến 120 tháng.";
        const key = JSON.stringify([norm.title, norm.from]);
        if (seen.has(key)) return "Định mức của " + item.code + " trùng chức vụ " + norm.title + " và ngày hiệu lực " + norm.from + ".";
        seen.add(key);
      }
    }
    return "";
  }

  /** Số còn có thể thu hồi theo từng dòng của phiếu đã xác nhận: [{ employee, item, size, issued, recalled, remaining }]. */
  function recallable(db, voucherId, ignoreAdjustment) {
    const doc = (db.benefitIssues || []).find(row => row.id === voucherId), taken = recalledByRef(db, ignoreAdjustment), totals = new Map();
    if (!doc || doc.status !== "issued") return [];
    doc.lines.forEach(line => {
      const key = JSON.stringify([line.employee, line.item, sizeOf(line)]), entry = totals.get(key) || { employee: line.employee, item: line.item, size: sizeOf(line), issued: 0 };
      entry.issued += line.quantity; totals.set(key, entry);
    });
    return Array.from(totals.entries(), ([key, entry]) => {
      const recalled = taken.get(JSON.stringify([voucherId, entry.employee, entry.item, entry.size])) || 0;
      return { ...entry, recalled, remaining: entry.issued - recalled };
    });
  }

  /** Thu hồi một phần / đổi cỡ: tham chiếu phiếu gốc đã xác nhận, ghi lý do + người thao tác + thời điểm, không vượt số còn lại. */
  function adjustmentProblem(db, adj) {
    const text = value => typeof value === "string" && value.trim();
    const doc = (db.benefitIssues || []).find(row => row.id === (adj && adj.ref));
    if (!adj || !text(adj.id)) return "Điều chỉnh cần mã.";
    if (!doc) return "Không tìm thấy phiếu gốc " + (adj.ref || "") + ".";
    if (doc.status !== "issued") return "Chỉ thu hồi hoặc điều chỉnh phiếu đã xác nhận.";
    if (!["recall", "resize"].includes(adj.kind)) return "Loại điều chỉnh không hợp lệ.";
    if (!text(adj.reason)) return "Cần ghi lý do thu hồi hoặc điều chỉnh.";
    if (!text(adj.by) || !validTime(adj.at)) return "Thiếu người thao tác hoặc thời điểm điều chỉnh.";
    if (adj.date != null && (!V.normDate(adj.date) || V.normDate(adj.date) !== adj.date || adj.date < doc.date)) return "Ngày giao dịch không hợp lệ hoặc trước ngày cấp gốc.";
    if (!Array.isArray(adj.lines) || !adj.lines.length) return "Cần ít nhất một dòng thu hồi.";
    const remaining = new Map(recallable(db, doc.id, adj.id).map(entry => [JSON.stringify([entry.employee, entry.item, entry.size]), entry]));
    const used = new Map();
    for (const line of adj.lines) {
      if (!line || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) return "Số lượng thu hồi phải là số nguyên dương.";
      const key = JSON.stringify([line.employee, line.item, sizeOf(line)]), entry = remaining.get(key);
      if (!entry) return "Dòng " + line.employee + " / " + line.item + (sizeOf(line) ? " / cỡ " + sizeOf(line) : "") + " không có trong phiếu " + doc.id + ".";
      const total = (used.get(key) || 0) + line.quantity; used.set(key, total);
      if (total > entry.remaining) return "Thu hồi vượt số lượng còn lại của " + line.employee + " / " + line.item + (sizeOf(line) ? " / cỡ " + sizeOf(line) : "") + " (còn " + entry.remaining + ").";
    }
    if (adj.kind === "resize") {
      if (docType(doc) !== "ppe") return "Chỉ đổi cỡ cho phiếu bảo hộ lao động.";
      if (!Array.isArray(adj.to) || !adj.to.length) return "Đổi cỡ cần các dòng cấp cỡ mới.";
      const catalog = new Map((db.benefitPpeItems || []).map(item => [item.code, item])), out = new Map(), inn = new Map();
      adj.lines.forEach(line => out.set(JSON.stringify([line.employee, line.item]), (out.get(JSON.stringify([line.employee, line.item])) || 0) + line.quantity));
      for (const line of adj.to) {
        const item = catalog.get(line && line.item), size = sizeOf(line);
        if (!line || !item) return "Cỡ mới: vật tư không có trong danh mục.";
        if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) return "Cỡ mới: số lượng phải là số nguyên dương.";
        if (!(item.sizes || []).includes(size)) return "Cỡ mới " + size + " của " + line.item + " không hợp lệ.";
        if (adj.lines.some(old => old.employee === line.employee && old.item === line.item && sizeOf(old) === size)) return "Cỡ mới phải khác cỡ thu hồi.";
        const key = JSON.stringify([line.employee, line.item]); inn.set(key, (inn.get(key) || 0) + line.quantity);
      }
      if (out.size !== inn.size || Array.from(out).some(([key, quantity]) => inn.get(key) !== quantity)) return "Đổi cỡ: số lượng cấp cỡ mới phải bằng số lượng thu hồi cỡ cũ của từng người.";
    } else if (adj.to !== undefined && adj.to !== null && !(Array.isArray(adj.to) && !adj.to.length)) return "Thu hồi không kèm dòng cấp mới.";
    return "";
  }

  function validateChanges(table, before, next, who, mode) {
    const rows = next[table] || [], prior = before[table] || [];
    if (!Array.isArray(rows)) return "Dữ liệu phúc lợi sai cấu trúc.";
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const text = value => typeof value === "string" && value.trim();
    const date = value => text(value) && V.normDate(value) === value;
    const grants = who.perms || [];
    if (table === "benefitPpeItems") {
      if (!grants.includes("dm.edit")) return "Bạn chưa có quyền cập nhật danh mục đồ bảo hộ lao động.";
      const codes = rows.map(row => row && row.code);
      if (new Set(codes).size !== codes.length) return "Mã vật tư bảo hộ bị trùng.";
      for (const row of rows) { const problem = ppeItemProblem(row); if (problem) return problem; }
      // Không xóa vật tư và không đổi mã: vật tư đã cấp chỉ được ngừng sử dụng để phiếu cũ vẫn tra cứu được.
      if (prior.some(old => !rows.some(row => row.code === old.code))) return "Ngừng sử dụng vật tư thay vì xóa để phiếu cũ còn tra cứu được.";
      // Định mức đã lưu giữ nguyên để tra được vì sao một lần cấp từng bị cảnh báo; muốn đổi thì thêm phiên bản hiệu lực mới.
      for (const old of prior) {
        const now = rows.find(row => row.code === old.code);
        if ((old.norms || []).some(norm => !(now.norms || []).some(candidate => same(candidate, norm)))) return "Định mức bảo hộ đã lưu không được sửa hoặc xóa; thêm phiên bản hiệu lực mới.";
      }
      return "";
    }
    if (table === "benefitAdjustments") {
      const account = String(who.user || "").toLowerCase();
      if (!prior.every(old => rows.some(row => same(row, old)))) return "Điều chỉnh đã ghi không được sửa hoặc xóa.";
      const ids = rows.map(row => row && row.id);
      if (ids.some(id => !text(id)) || new Set(ids).size !== ids.length) return "Mã điều chỉnh bị trùng hoặc thiếu.";
      for (const adj of rows) {
        if (prior.some(old => same(old, adj))) continue;
        const problem = adjustmentProblem(next, adj); if (problem) return problem;
        const doc = (next.benefitIssues || []).find(row => row.id === adj.ref);
        if (mode === "roles" ? !grants.includes("hr.approve") || doc.maker === account : !grants.includes("system.admin")) return "Cần người có quyền xác nhận phúc lợi; trong chế độ phân quyền phải khác người lập phiếu gốc.";
        if (String(adj.by).toLowerCase() !== account) return "Người thao tác phải là tài khoản đang đăng nhập.";
      }
      return "";
    }
    if (table === "benefitStandards" || table === "benefitAssignments") {
      if (!grants.includes(table === "benefitStandards" ? "dm.edit" : "hr.edit")) return "Bạn chưa có quyền cập nhật tiêu chuẩn phúc lợi.";
      if (!prior.every(row => rows.some(candidate => same(candidate, row)))) return "Tạo dòng hiệu lực mới để giữ tiêu chuẩn cũ.";
      const ids = new Set();
      for (const row of rows) {
        if (!row || !text(row.code) || !date(row.from) || (row.until && (!date(row.until) || row.until < row.from))) return "Thiếu mã hoặc ngày hiệu lực.";
        const id = JSON.stringify(table === "benefitStandards" ? [row.code, row.from] : [row.employee, row.contract, row.from]);
        if (ids.has(id)) return "Trùng ngày hiệu lực của tiêu chuẩn hoặc hợp đồng.";
        ids.add(id);
        if (table === "benefitStandards") {
          if (row.basis !== undefined && row.basis !== "cong") return "Cách tính định mức không hợp lệ.";
          // Theo công cho phép số lẻ đến 2 chữ số (ví dụ 0,5 hộp/công); theo tháng giữ số nguyên như cũ.
          const okQty = q => perWork(row) ? Number.isFinite(q) && q >= 0 && Math.abs(Math.round(q * 100) - q * 100) < 1e-9 : Number.isSafeInteger(q) && q >= 0;
          if (!Array.isArray(row.items) || !row.items.length || row.items.some(item => !item || !text(item.code) ||
              !text(item.name) || !text(item.unit) || !okQty(item.quantity)) ||
              new Set(row.items.map(item => item.code)).size !== row.items.length) return "Mặt hàng, đơn vị hoặc định mức không hợp lệ.";
        } else {
          if (!(next.hopdong || []).some(contract => contract["Mã NV"] === row.employee && contract["Số HĐLĐ"] === row.contract)) return "Không tìm thấy hợp đồng của nhân viên.";
          // Chỉ kiểm dòng mới hoặc vừa đổi: dòng cũ giữ nguyên (đã bất biến ở trên), không bị chặn ngược khi sau đó có thêm phiên bản tiêu chuẩn.
          if (!prior.some(old => same(old, row))) { const problem = standardProblem(next, row.code, row.from); if (problem) return problem; }
        }
      }
      return "";
    }

    const ids = rows.map(row => row && row.id);
    if (ids.some(id => !text(id)) || new Set(ids).size !== ids.length) return "Mã phiếu cấp phát bị trùng hoặc thiếu.";
    const account = String(who.user || "").toLowerCase();
    const oldById = new Map(prior.map(doc => [doc.id, doc]));
    if (prior.some(doc => !ids.includes(doc.id))) return "Dùng thu hồi để giữ vết phiếu cấp phát.";
    for (const doc of rows) {
      const old = oldById.get(doc.id);
      if (same(old, doc)) continue;
      if (doc.type !== undefined && !["milk", "ppe"].includes(doc.type)) return "Loại phiếu cấp phát không hợp lệ.";
      if (old && old.status === "draft" && doc.status === "draft") {
        // Sửa nháp: chỉ người lập, giữ nguyên mã phiếu, loại phiếu và người lập; nội dung phải qua đủ kiểm tra như phiếu mới.
        if (!grants.includes("hr.edit") || old.maker !== account || doc.maker !== old.maker || doc.id !== old.id || docType(doc) !== docType(old)) return "Chỉ người lập được sửa phiếu nháp của mình.";
        const check = reviewIssue(next, doc);
        if (check.issues.length) return check.issues.join("; ");
        continue;
      }
      if (!old) {
        if (!grants.includes("hr.edit") || doc.maker !== account || doc.status !== "draft") return "Chỉ Nhân sự được lập phiếu nháp bằng tài khoản của mình.";
        const check = reviewIssue(next, doc);
        if (check.issues.length) return check.issues.join("; ");
        continue;
      }
      if (old.status === "draft" && doc.status === "recalled" && grants.includes("hr.edit") && old.maker === account) {
        // Người lập được hủy chính phiếu nháp của mình (nút "Hủy phiếu nháp"), vẫn phải ghi lý do và không đổi nội dung.
        if (!text(doc.reason) || !same(doc, Object.assign({}, old, { status: "recalled", recalledBy: account, reason: doc.reason }))) return "Thu hồi phiếu cần lý do.";
        continue;
      }
      if (mode === "roles" ? !grants.includes("hr.approve") || old.maker === account : !grants.includes("system.admin")) {
        return "Cần người có quyền xác nhận phúc lợi; trong chế độ phân quyền phải khác người lập.";
      }
      if (old.status === "draft" && doc.status === "issued") {
        if (!same(doc, Object.assign({}, old, { status: "issued", reviewer: account, confirmedAt: doc.confirmedAt }))) return "Nội dung phiếu cấp phát đã thay đổi.";
        const check = reviewIssue(next, doc);
        if (!validTime(doc.confirmedAt)) return "Thời điểm cấp phát không hợp lệ.";
        if (check.issues.length) return check.issues.join("; ");
      } else if (["draft", "issued"].includes(old.status) && doc.status === "recalled") {
        if (!text(doc.reason) || !same(doc, Object.assign({}, old, { status: "recalled", recalledBy: account, reason: doc.reason }))) return "Thu hồi phiếu cần lý do.";
      } else return "Không được sửa nội dung phiếu đã ghi.";
    }
    return "";
  }

  const api = { entitlement, issued, reviewIssue, validateChanges, standardAt, standardProblem, monthlyReport, NO_STANDARD_NOTE,
    GROUPS, docType, sizeOf, ppeItemProblem, recallable, adjustmentProblem, validTime, latest, governing, covers, workByDay, perWork, fullDay,
    ppeNormAt, ppeNormWarnings, ppeIssuedBetween, cycleStart, titleOf, ppeNormReport };
  if (node) module.exports = api; else root.HAKCore.benefitsRules = api;
})(typeof window !== "undefined" ? window : this);
