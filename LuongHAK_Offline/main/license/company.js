"use strict";
// Thông tin công ty nằm TRONG giấy phép HAK (tải trọng cấu hình của file .haksetup, đã ký và mã hóa), không nhập tay trong app.
// Muốn đổi: HAK sửa trong HTML quản trị rồi cấp lại mã HAKA4 + file .haksetup; người dùng nạp ở Công ty & Sao lưu → Giấy phép.
//
// Bắt buộc TenCty và MST (MST dùng để đối chiếu khi cập nhật giấy phép và khi phục hồi mật khẩu quản trị).
// MaCty tùy chọn: HTML cấp phép dùng chung cho mọi app không có ô này, nên khi thiếu app tự suy ra từ MST ("C" + 10 số MST) — ổn định giữa các lần cấp lại.
// Tải trọng (phẳng, cùng tên trường với Báo cáo ngày cho phần chung):
//   { "TenCty": "...", "MaCty": "HAKQN", "DiaChi": "...", "MST": "...", "SDT": "...", "NguoiDaiDien": "..." }
// Giấy phép cũ cấp với {} (chưa có thông tin công ty) vẫn dùng được: app giữ nhập tay cho tới khi HAK cấp lại.
const FIELDS = [
  { key: "TenCty", to: "Tên công ty", max: 200, required: true },
  { key: "MaCty", to: "Mã công ty", re: /^[A-Za-z0-9_-]{2,20}$/, reMsg: "Mã công ty 2–20 ký tự: chữ không dấu, số, _ hoặc -" },
  { key: "DiaChi", to: "Địa chỉ", max: 300 },
  { key: "MST", to: "Mã số thuế", max: 40, required: true },
  { key: "SDT", to: "Số điện thoại", max: 40 },
  { key: "NguoiDaiDien", to: "Người đại diện pháp luật", max: 200 }
];
const CONTROL = /[\u0000-\u001f\u007f]/;
// Trường theo giấy phép khi giấy phép có giá trị (khóa sửa trong app; cấp lại là đổi). Trường giấy phép không có giá trị (hoặc không thuộc giấy phép) sửa tay, lưu tay như bình thường. "Mã công ty" gắn vào từng dòng dữ liệu (core/company-id.js) nên chỉ điền khi hồ sơ chưa có mã, không đè mã đang dùng.
const ALWAYS = ["Tên công ty", "Địa chỉ", "Mã số thuế", "Số điện thoại", "Người đại diện pháp luật"];
const AUDIT_ACTION = "COMPANY_SYNC_BY_LICENSE";

// Mã số thuế: bỏ dấu cách/chấm/gạch, so sánh không phân biệt hoa thường; MST 13 số (chi nhánh, ví dụ 0123456789-001) so theo 10 số đầu của doanh nghiệp.
const mstKey = (v) => String(v == null ? "" : v).toUpperCase().replace(/[^0-9A-Z]/g, "");
/** true/false nếu so được; null nếu một bên trống (không đối chiếu được). */
function mstEqual(a, b) {
  const x = mstKey(a), y = mstKey(b);
  if (!x || !y) return null;
  if (x === y) return true;
  return /^\d{10,}$/.test(x) && /^\d{10,}$/.test(y) && x.slice(0, 10) === y.slice(0, 10);
}
/** Thông báo lỗi nếu MST trong giấy phép (config) khác MST của dữ liệu hiện có; "" nếu khớp, hoặc không đối chiếu được (giấy phép chưa có công ty/MST, dữ liệu chưa có MST). */
function mstConflict(config, existingMst) {
  const parsed = parse(config);
  const lic = parsed.ok && parsed.profile ? parsed.profile["Mã số thuế"] : "";
  if (!lic || !String(existingMst || "").trim()) return "";
  return mstEqual(lic, existingMst) === false
    ? "Mã số thuế trong giấy phép (" + lic + ") khác mã số thuế của dữ liệu hiện có (" + String(existingMst).trim() + "). Giấy phép này thuộc công ty khác."
    : "";
}

/** → { ok, profile } (profile = null nếu giấy phép chưa có thông tin công ty) | { ok:false, error }. Trường lạ bị bỏ qua. */
function parse(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) return { ok: true, profile: null };
  const any = FIELDS.some((f) => config[f.key] !== undefined && config[f.key] !== "");
  if (!any) return { ok: true, profile: null };
  const profile = {};
  for (const f of FIELDS) {
    const raw = config[f.key];
    if (raw === undefined || raw === null || raw === "") { if (f.required) return { ok: false, error: "Giấy phép thiếu " + ({ TenCty: "tên công ty", MaCty: "mã công ty", MST: "mã số thuế" }[f.key]) }; profile[f.to] = ""; continue; }
    if (typeof raw !== "string") return { ok: false, error: "Thông tin công ty trong giấy phép không hợp lệ (" + f.key + ")" };
    const v = raw.trim();
    if (CONTROL.test(v)) return { ok: false, error: "Thông tin công ty trong giấy phép có ký tự không hợp lệ (" + f.key + ")" };
    if (f.max && v.length > f.max) return { ok: false, error: "Thông tin công ty trong giấy phép quá dài (" + f.key + ", tối đa " + f.max + " ký tự)" };
    if (f.re && !f.re.test(v)) return { ok: false, error: f.reMsg };
    profile[f.to] = v;
  }
  if (!profile["Mã công ty"]) profile["Mã công ty"] = deriveCode(profile["Mã số thuế"]);
  return { ok: true, profile };
}
/** Mã công ty suy ra từ MST khi giấy phép không có: "C" + 10 số đầu (MST 13 số/chi nhánh cho cùng mã). Khớp /^[A-Za-z0-9_-]{2,20}$/. */
function deriveCode(mst) {
  const key = mstKey(mst), main = /^\d{10}/.exec(key);
  return ("C" + (main ? main[0] : key)).slice(0, 20);
}
const validate = (config) => { const r = parse(config); return r.ok ? "" : r.error; };

/** Tên các trường hồ sơ công ty bị khóa vì giấy phép HAK có giá trị cho trường đó (mã công ty luôn khóa: gắn vào dữ liệu). */
function lockedFields(profile) {
  return profile ? ALWAYS.filter((k) => profile[k]) : [];
}
/** Áp hồ sơ từ giấy phép vào dữ liệu (không sửa tại chỗ). Chưa có hồ sơ công ty (đang thiết lập ban đầu) thì không tạo. → { next, changed:[tên trường], codeKept } */
function apply(db, profile) {
  const cur = (db.congty || [])[0];
  if (!profile || !cur) return { next: db, changed: [], codeKept: "" };
  const merged = { ...cur }, changed = [];
  for (const k of ALWAYS) if (profile[k] && (cur[k] || "") !== profile[k]) { merged[k] = profile[k]; changed.push(k); } // chỉ trường giấy phép CÓ giá trị; trường trống để người dùng nhập tay
  let codeKept = "";
  const code = profile["Mã công ty"];
  if (code && !String(cur["Mã công ty"] || "").trim()) { merged["Mã công ty"] = code; changed.push("Mã công ty"); }
  else if (code && String(cur["Mã công ty"]).trim() !== code) codeKept = String(cur["Mã công ty"]).trim();
  if (!changed.length) return { next: db, changed, codeKept };
  const stamp = new Date().toISOString();
  const next = { ...db, congty: [merged].concat(db.congty.slice(1)) };
  next.auditlog = (db.auditlog || []).concat({ luc: stamp, nguoi: "#license", thaoTac: AUDIT_ACTION, chiTiet: "Đồng bộ hồ sơ công ty từ giấy phép HAK: " + changed.join(", ") + (changed.includes("Mã số thuế") ? " (MST " + (cur["Mã số thuế"] || "trống") + " → " + (profile["Mã số thuế"] || "trống") + ")" : "") });
  return { next, changed, codeKept };
}

/** Đồng bộ vào kho dữ liệu đang mở. deps: { service (có status()), storage, sig() }. Không bao giờ ném lỗi. */
function sync(deps) {
  try {
    const s = deps.service.status();
    if (!s.ok) return { ok: false, changed: [] };
    const parsed = parse(s.config);
    if (!parsed.ok || !parsed.profile) return { ok: true, changed: [], profile: null };
    const loaded = deps.storage.load();
    if (!loaded || !loaded.ok || !loaded.text) return { ok: true, changed: [], profile: parsed.profile };
    const doc = JSON.parse(loaded.text), cur = (doc.congty || [])[0];
    // MST giấy phép khác MST của dữ liệu hiện có: dữ liệu có thể thuộc công ty khác (ví dụ vừa khôi phục bản sao của công ty khác) → KHÔNG tự đè, chỉ báo.
    // Ngoại lệ: người dùng đã xác nhận đổi công ty khi Cài mới (deps.confirmedMst khớp MST giấy phép).
    if (cur && mstEqual(parsed.profile["Mã số thuế"], cur["Mã số thuế"]) === false && !(deps.confirmedMst && mstEqual(deps.confirmedMst, parsed.profile["Mã số thuế"]))) {
      return { ok: true, changed: [], profile: parsed.profile, mismatch: { license: parsed.profile["Mã số thuế"], data: cur["Mã số thuế"] } };
    }
    const r = apply(doc, parsed.profile);
    if (!r.changed.length) return { ok: true, changed: [], codeKept: r.codeKept, profile: parsed.profile };
    const done = deps.storage.save(JSON.stringify(r.next), r.next, null, String(deps.sig()));
    return { ok: done === true, changed: done === true ? r.changed : [], codeKept: r.codeKept, profile: parsed.profile, error: done === true ? "" : String(done) };
  } catch (e) { return { ok: false, changed: [], error: String(e && e.message || e) }; }
}

module.exports = { lockedFields, deriveCode, FIELDS, ALWAYS, AUDIT_ACTION, parse, validate, apply, sync, mstEqual, mstConflict };
