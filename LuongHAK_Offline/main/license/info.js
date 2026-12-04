"use strict";
// Thông tin giấy phép đang dùng cho giao diện (chỉ đọc): hạn dùng, mã máy, thông tin công ty do HAK cấp.
const company = require("./company");

function info({ service, machine, displayName, now }) {
  const s = service.status();
  if (!s.ok) return { ok: false, reason: s.reason || "" };
  const parsed = company.parse(s.config);
  const t = now ? now() : Math.floor(Date.now() / 1000);
  const daysLeft = Math.max(0, Math.ceil((s.expiresAt - t) / 86400));
  const warningThreshold = daysLeft <= 1 ? 1 : daysLeft <= 3 ? 3 : daysLeft <= 7 ? 7 : daysLeft <= 15 ? 15 : daysLeft <= 30 ? 30 : 0;
  return {
    ok: true, name: displayName, product: service.product, machine: machine(),
    issuedAt: s.issuedAt, expiresAt: s.expiresAt, daysLeft, warningThreshold,
    company: parsed.ok ? parsed.profile : null,
    locked: parsed.ok ? company.lockedFields(parsed.profile) : []
  };
}
module.exports = { info };
