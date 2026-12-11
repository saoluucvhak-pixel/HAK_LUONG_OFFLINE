// Áp dụng một mutation (delta) lên bản sao của tài liệu để MAIN kiểm quyền/chính sách trước khi ghi (tách khỏi main.js để kiểm thử được).
// Quy tắc: các thao tác trong `mutation.mutations` áp LŨY TIẾN theo thứ tự — thao tác sau đọc kết quả của thao tác trước trên cùng một bảng.
"use strict";

function applyMutationToDoc(doc, mutation) {
  const src = (doc && doc.doc && typeof doc.doc === "object" && !doc.schemaVersion) ? doc.doc : (doc || {});
  const next = Object.assign({}, src);
  if (src.schemaVersion && !next.schemaVersion) next.schemaVersion = src.schemaVersion;
  mutation = mutation && typeof mutation === "object" ? mutation : {};
  function matchTarget(row, keys) {
    if (!row || !keys) return false;
    if (typeof keys === "string" || typeof keys === "number") {
      return row._id === keys || row["Mã NV"] === keys || row.id === keys;
    }
    return Object.keys(keys).every((k) => String(row[k]) === String(keys[k]));
  }
  function applySingle(m) {
    if (!m || !m.table) return;
    const tbl = m.table;
    const currentList = Array.isArray(next[tbl]) ? next[tbl] : (Array.isArray(src[tbl]) ? src[tbl] : []); // lũy tiến: đọc kết quả thao tác trước
    if (m.action === "saveRows" || m.action === "replace") {
      next[tbl] = Array.isArray(m.delta) ? m.delta : [];
    } else if (m.action === "insert") {
      const toAdd = Array.isArray(m.delta) ? m.delta : [m.delta];
      next[tbl] = currentList.concat(toAdd);
    } else if (m.action === "update") {
      next[tbl] = currentList.map((r) => matchTarget(r, m.keys) ? Object.assign({}, r, m.delta) : r);
    } else if (m.action === "delete" || m.action === "remove") {
      next[tbl] = currentList.filter((r) => !matchTarget(r, m.keys));
    }
  }
  if (Array.isArray(mutation.mutations)) {
    mutation.mutations.forEach(applySingle);
  } else if (mutation.tables && typeof mutation.tables === "object") {
    Object.keys(mutation.tables).forEach((tbl) => {
      next[tbl] = Array.isArray(mutation.tables[tbl]) ? mutation.tables[tbl] : [];
    });
    if (mutation.top && typeof mutation.top === "object") Object.assign(next, mutation.top);
    if (Array.isArray(mutation.dropTables)) mutation.dropTables.forEach((tbl) => delete next[tbl]);
  } else if (mutation.table) {
    applySingle(mutation);
  }
  // schemaVersion tính SAU khi đã áp dụng toàn bộ mutation (kể cả dropTables): nâng 4→5 chỉ khi _inputReviews thật sự có trong kết quả;
  // thiếu _inputReviews (kể cả bị dropTables xóa) thì giữ/trả về 4.
  if (mutation.schemaVersion) {
    const targetVersion = Math.max(next.schemaVersion || 0, mutation.schemaVersion);
    if (targetVersion < 5 || next._inputReviews !== undefined) next.schemaVersion = targetVersion;
  }
  if (next.schemaVersion >= 5 && next._inputReviews === undefined) {
    next.schemaVersion = (src.schemaVersion && src.schemaVersion < 5) ? src.schemaVersion : 4;
  }
  return next;
}

/** Danh sách bảng mà mutation (mọi dạng) làm thay đổi; null nếu payload không chỉ định bảng nào (dùng chung cho saveDelta). */
function changedTablesOf(mutation) {
  const m = mutation && typeof mutation === "object" ? mutation : {};
  const out = [];
  const add = (t) => { if (t && !out.includes(t)) out.push(t); };
  if (Array.isArray(m.mutations)) { m.mutations.forEach((x) => x && add(x.table)); return out; }
  if (m.tables && typeof m.tables === "object") {
    Object.keys(m.tables).forEach(add);
    if (Array.isArray(m.dropTables)) m.dropTables.forEach(add);
    return out;
  }
  if (m.table) { add(m.table); return out; }
  return null;
}

/** Mutation có đụng tới bảng `nguoidung` không (mọi dạng payload, kể cả top / dropTables)? */
function touchesNguoidung(mutation) {
  if (!mutation || typeof mutation !== "object") return false;
  if (Array.isArray(mutation.mutations)) return mutation.mutations.some((m) => m && m.table === "nguoidung");
  if (mutation.tables && typeof mutation.tables === "object") {
    if (Object.prototype.hasOwnProperty.call(mutation.tables, "nguoidung")) return true;
    if (mutation.top && typeof mutation.top === "object" && Object.prototype.hasOwnProperty.call(mutation.top, "nguoidung")) return true;
    return Array.isArray(mutation.dropTables) && mutation.dropTables.includes("nguoidung");
  }
  return mutation.table === "nguoidung";
}

/**
 * Trung hoà `dropTables` và `top` (chỉ có hiệu lực cùng `tables`) đối với tập bảng được bảo vệ:
 * tên được bảo vệ bị loại khỏi dropTables; khóa được bảo vệ trong top được khôi phục đúng giá trị `valueOf(tbl)` (undefined → xóa khóa).
 */
function neutralizeTopAndDrop(mutation, protectedNames, valueOf) {
  const set = new Set(protectedNames);
  let out = mutation;
  if (Array.isArray(out.dropTables) && out.dropTables.some((t) => set.has(t))) {
    out = Object.assign({}, out, { dropTables: out.dropTables.filter((t) => !set.has(t)) });
  }
  if (out.top && typeof out.top === "object") {
    const keys = Object.keys(out.top).filter((k) => set.has(k));
    if (keys.length) {
      const top = Object.assign({}, out.top);
      for (const k of keys) { const v = valueOf(k); if (v === undefined) delete top[k]; else top[k] = v; }
      out = Object.assign({}, out, { top });
    }
  }
  return out;
}

/**
 * Sau khi gộp lại tài khoản bị ẩn (mergePreservingHidden), ghi danh sách `nguoidung` đã gộp vào MỌI dạng payload để kho lưu đúng bản đã kiểm:
 * `tables.nguoidung`, `top.nguoidung`, `dropTables` (bị loại bỏ), `table:"nguoidung"` (một thao tác), hoặc `mutations[]` (thêm một thao tác replace ở cuối).
 * Không đụng payload không liên quan tới nguoidung.
 */
function withMergedNguoidung(mutation, mergedList) {
  if (!touchesNguoidung(mutation)) return mutation;
  const valueOf = () => (Array.isArray(mergedList) ? mergedList : undefined);
  if (Array.isArray(mutation.mutations)) {
    if (!Array.isArray(mergedList)) return mutation;
    return Object.assign({}, mutation, { mutations: mutation.mutations.concat([{ table: "nguoidung", action: "replace", delta: mergedList }]) });
  }
  if (mutation.tables && typeof mutation.tables === "object") {
    let out = neutralizeTopAndDrop(mutation, ["nguoidung"], valueOf);
    if (Object.prototype.hasOwnProperty.call(out.tables, "nguoidung")) {
      out = Array.isArray(mergedList)
        ? Object.assign({}, out, { tables: Object.assign({}, out.tables, { nguoidung: mergedList }) })
        : Object.assign({}, out, { tables: Object.fromEntries(Object.entries(out.tables).filter(([k]) => k !== "nguoidung")) });
    }
    return out;
  }
  if (!Array.isArray(mergedList)) return mutation;
  const out = Object.assign({}, mutation, { action: "replace", delta: mergedList });
  delete out.keys;
  return out;
}

/** Bảng nào trong danh sách `names` mà payload (mọi dạng) có đụng tới. */
function touchedTables(mutation, names) {
  if (!mutation || typeof mutation !== "object" || !Array.isArray(names)) return [];
  const set = new Set(names);
  if (Array.isArray(mutation.mutations)) {
    return [...new Set(mutation.mutations.filter((m) => m && set.has(m.table)).map((m) => m.table))];
  }
  if (mutation.tables && typeof mutation.tables === "object") return Object.keys(mutation.tables).filter((t) => set.has(t));
  return mutation.table && set.has(mutation.table) ? [mutation.table] : [];
}

/**
 * Tổng quát hoá withMergedNguoidung: với mọi bảng trong `names` (baomat nếu phiên không phải admin/khôi phục, và các bảng bị ẩn theo quyền)
 * mà payload có đụng tới, ghi lại đúng bản đã bảo toàn để storage.saveDelta không ghi đè bản trên đĩa. Đồng thời:
 *  - loại mọi tên được bảo vệ (names + "nguoidung") khỏi `dropTables`;
 *  - khôi phục các khóa được bảo vệ trong `top` về đúng giá trị đã bảo toàn (không có thì xóa khóa).
 * Nguồn "bản đã bảo toàn": `baseDoc` (dữ liệu trên đĩa) nếu được truyền (bảng ẩn/baomat KHÔNG BAO GIỜ lấy từ payload), ngược lại `mergedDoc`;
 * riêng `nguoidung` luôn lấy từ `mergedDoc` (danh sách đã gộp). Bảng được bảo vệ không tồn tại trên đĩa: thao tác trên nó bị loại khỏi payload.
 */
function syncMergedDeltaMutation(mutation, mergedDoc, names, baseDoc) {
  if (!mutation || typeof mutation !== "object" || !mergedDoc || typeof mergedDoc !== "object") return mutation;
  const protectedNames = Array.from(new Set((Array.isArray(names) ? names : []).concat(["nguoidung"])));
  const truth = (tbl) => {
    const doc = (tbl !== "nguoidung" && baseDoc && typeof baseDoc === "object") ? baseDoc : mergedDoc;
    return Array.isArray(doc[tbl]) ? doc[tbl] : (doc[tbl] === undefined ? undefined : doc[tbl]);
  };
  let out = mutation;
  if (out.tables && typeof out.tables === "object") out = neutralizeTopAndDrop(out, protectedNames, truth);
  for (const tbl of touchedTables(out, (Array.isArray(names) ? names : []))) {
    const list = truth(tbl);
    if (Array.isArray(out.mutations)) {
      out = Array.isArray(list)
        ? Object.assign({}, out, { mutations: out.mutations.concat([{ table: tbl, action: "replace", delta: list }]) })
        : Object.assign({}, out, { mutations: out.mutations.filter((m) => !(m && m.table === tbl)) });
    } else if (out.tables && typeof out.tables === "object") {
      out = Array.isArray(list)
        ? Object.assign({}, out, { tables: Object.assign({}, out.tables, { [tbl]: list }) })
        : Object.assign({}, out, { tables: Object.fromEntries(Object.entries(out.tables).filter(([k]) => k !== tbl)) });
    } else if (Array.isArray(list)) {
      out = Object.assign({}, out, { action: "replace", delta: list });
      delete out.keys;
    } else {
      out = Object.assign({}, out); delete out.table; delete out.action; delete out.delta; delete out.keys; // bảng ẩn không có trên đĩa: huỷ thao tác
    }
  }
  return out;
}

module.exports = { applyMutationToDoc, changedTablesOf, withMergedNguoidung, touchesNguoidung, touchedTables, neutralizeTopAndDrop, syncMergedDeltaMutation };
