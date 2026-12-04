# Patch Tích hợp Adapter `com.hakgroup.luongoffline` cho License Center RC2

- **Repository đích:** `saoluucvhak-pixel/HAK_APP_FSC`
- **Commit tham chiếu:** `42a17a4637ecf07488598aa6c56b60f064d1b532`
- **File đích:** `10_LICENSE_CENTER/HAK_LICENSE_CENTER_V2.0_RC2_RECOVERY_QA.html`
- **Mục tiêu:** Bổ sung capability & adapter cho `com.hakgroup.luongoffline` (`COMPANY_ADMIN` và `INSTALL_ADMIN`) dùng chung đặc tả `hak-recovery-response-v1\n` + canonical JSON đã kiểm chứng tại `LuongHAK_Offline/tests/unit/rc2-recovery-compat.test.js`, giữ nguyên `com.hakgroup.baocaongay`, `com.hakgroup.xuathang` và HAK V4.

## 1. Hằng số & Capability Registry

```js
const LG = "com.hakgroup.luongoffline";
const RECOVERY_CAPABILITIES = {
  [BC]: { name: "Báo cáo ngày HAK", kind: "BC", scopes: ["COMPANY_ADMIN"] },
  [LG]: { name: "Tính Lương HAK", kind: "LG", scopes: ["COMPANY_ADMIN", "INSTALL_ADMIN"] },
  [XH]: { name: "Xuất hàng HAK", kind: "XH", scopes: ["COMPANY_ADMIN"] }
};
```

## 2. Phân tích yêu cầu `HAKR1` cho `com.hakgroup.luongoffline`

Trong `rc2Parse(wire)` / `parse(wire)`:
- Khi `r.product === LG`:
  - Kiểm tra `r.v === 1`, `r.type === "recovery-request"`, `r.purpose === "RESET_ADMIN_PASSWORD"`.
  - Kiểm tra `canon(r) === raw`, `r.machine`, `r.installationId`, `r.requestId`, `r.nonce` đều là Base64url chuẩn tắc (`>= 16` byte).
  - Kiểm tra `r.scope` có đúng 5 khóa `["kind", "accountId", "companyId", "databaseId", "mst"]`, trong đó `r.scope.kind` thuộc `["COMPANY_ADMIN", "INSTALL_ADMIN"]`, `r.scope.accountId` khác rỗng.
  - Nếu `r.scope.kind === "COMPANY_ADMIN"`: hiển thị `companyId`, `databaseId`, `mst` để người vận hành đối chiếu qua kênh độc lập trước khi ký.

## 3. Ký phản hồi `HAKRA1` cho `com.hakgroup.luongoffline`

Dùng chung nhánh canonical `hak-recovery-response-v1\n` (`p.kind === "BC" || p.kind === "LG"`):

```js
if (p.kind === "BC" || p.kind === "LG") {
  const spki = new Uint8Array([48, 42, 48, 5, 6, 3, 43, 101, 112, 3, 33, 0, ...rawPublic]);
  body = {
    v: 1,
    type: "recovery-response",
    kid: b64(await digest(spki)).slice(0, 11),
    responseId,
    requestHash: hash,
    product: r.product,
    purpose: r.purpose,
    machine: r.machine,
    installationId: r.installationId,
    requestId: r.requestId,
    scope: r.scope,
    issuedAt: t,
    expiresAt
  };
  domain = "hak-recovery-response-v1\n";
}
```

## 4. Xác minh tương thích

Đã kiểm thử tự động trong `LuongHAK_Offline/tests/unit/rc2-recovery-compat.test.js` (4/4 PASS):
- Golden vector cho cả `COMPANY_ADMIN` và `INSTALL_ADMIN`.
- Từ chối sai `product`, sai `domain`, sai `kid`, sai `requestHash`.
- Bảo toàn re-auth gate, ledger chống trùng & lùi đồng hồ, và khóa ký đồng thời.
