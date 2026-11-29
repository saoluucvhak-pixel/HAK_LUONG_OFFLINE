"use strict";
// Thông tin giấy phép đang dùng cho giao diện (chỉ đọc): hạn dùng, mã máy, thông tin công ty do HAK cấp.
const company = require("./company");

function info({ service, machine, displayName, now }) {
  const s = service.status();
  if (!s.ok) return { ok: false, reason: s.reason || "" };
  const parsed = company.parse(s.config);
  const t = now ? now() : Math.floor(Date.now() / 1000);
  return {
    ok: true, name: displayName, product: service.product, machine: machine(),
    issuedAt: s.issuedAt, expiresAt: s.expiresAt, daysLeft: Math.max(0, Math.ceil((s.expiresAt - t) / 86400)),
    company: parsed.ok ? parsed.profile : null,
    locked: parsed.ok ? company.lockedFields(parsed.profile) : []
  };
}
module.exports = { info };
