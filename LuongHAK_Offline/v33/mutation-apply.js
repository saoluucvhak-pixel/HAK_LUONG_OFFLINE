// Áp dụng một mutation (delta) lên bản sao của tài liệu để MAIN kiểm quyền/chính sách trước khi ghi (tách khỏi main.js để kiểm thử được).
// Quy tắc: các thao tác trong `mutation.mutations` áp LŨY TIẾN theo thứ tự — thao tác sau đọc kết quả của thao tác trước trên cùng một bảng.
"use strict";

function applyMutationToDoc(doc, mutation) {
  const src = (doc && doc.doc && typeof doc.doc === "object" && !doc.schemaVersion) ? doc.doc : (doc || {});
  const next = Object.assign({}, src);
  if (src.schemaVersion && !next.schemaVersion) next.schemaVersion = src.schemaVersion;
  if (mutation && mutation.schemaVersion) {
    const targetVersion = Math.max(next.schemaVersion || 0, mutation.schemaVersion);
    if (targetVersion < 5 || next._inputReviews !== undefined || mutation.table === "_inputReviews" || (mutation.tables && mutation.tables._inputReviews)) {
      next.schemaVersion = targetVersion;
    }
  }
  if (next.schemaVersion >= 5 && next._inputReviews === undefined) {
    next.schemaVersion = (src && src.schemaVersion && src.schemaVersion < 5) ? src.schemaVersion : 4;
  }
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
  return next;
}

/** Mutation có đụng tới bảng `nguoidung` không (mọi dạng payload)? */
function touchesNguoidung(mutation) {
  if (!mutation || typeof mutation !== "object") return false;
  if (Array.isArray(mutation.mutations)) return mutation.mutations.some((m) => m && m.table === "nguoidung");
  if (mutation.tables && typeof mutation.tables === "object") return Object.prototype.hasOwnProperty.call(mutation.tables, "nguoidung");
  return mutation.table === "nguoidung";
}

/**
 * Sau khi gộp lại tài khoản bị ẩn (mergePreservingHidden), ghi danh sách `nguoidung` đã gộp vào MỌI dạng payload để kho lưu đúng bản đã kiểm:
 * `tables.nguoidung`, `table:"nguoidung"` (một thao tác), hoặc `mutations[]` (thêm một thao tác replace ở cuối). Không đụng payload không liên quan tới nguoidung.
 */
function withMergedNguoidung(mutation, mergedList) {
  if (!Array.isArray(mergedList) || !touchesNguoidung(mutation)) return mutation;
  if (Array.isArray(mutation.mutations)) {
    return Object.assign({}, mutation, { mutations: mutation.mutations.concat([{ table: "nguoidung", action: "replace", delta: mergedList }]) });
  }
  if (mutation.tables && typeof mutation.tables === "object") {
    return Object.assign({}, mutation, { tables: Object.assign({}, mutation.tables, { nguoidung: mergedList }) });
  }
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
 * Tổng quát hoá withMergedNguoidung: với mọi bảng trong `names` (nguoidung, baomat nếu phiên không phải admin/khôi phục, và các bảng bị ẩn theo quyền)
 * mà payload có đụng tới, ghi lại đúng bản đã bảo toàn trên `mergedDoc` (sau mergePreservingHidden) để storage.saveDelta không ghi đè bản trên đĩa.
 * Bảng không có trong mergedDoc (kho chưa có) thì giữ nguyên payload — policy ghi sẽ chặn nếu cần.
 */
function syncMergedDeltaMutation(mutation, mergedDoc, names) {
  if (!mergedDoc || typeof mergedDoc !== "object") return mutation;
  let out = mutation;
  for (const tbl of touchedTables(mutation, names)) {
    const list = mergedDoc[tbl];
    if (!Array.isArray(list)) continue;
    if (Array.isArray(out.mutations)) {
      out = Object.assign({}, out, { mutations: out.mutations.concat([{ table: tbl, action: "replace", delta: list }]) });
    } else if (out.tables && typeof out.tables === "object") {
      out = Object.assign({}, out, { tables: Object.assign({}, out.tables, { [tbl]: list }) });
    } else {
      out = Object.assign({}, out, { action: "replace", delta: list });
      delete out.keys;
    }
  }
  return out;
}

module.exports = { applyMutationToDoc, withMergedNguoidung, touchesNguoidung, touchedTables, syncMergedDeltaMutation };
