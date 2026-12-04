"use strict";
// Chỉ cho kiểm thử: làm main/license/machine.fingerprint() trả mã (hợp lệ nhưng) KHÁC nhau ở mỗi lần gọi, mô phỏng truy vấn CIM chập chờn trên runner Windows.
const crypto = require("node:crypto"), M = require("../../main/license/machine");
M.fingerprint = () => crypto.randomBytes(16).toString("base64url");
