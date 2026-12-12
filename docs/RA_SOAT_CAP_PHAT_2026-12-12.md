# Rà soát cấp sữa phúc lợi và bảo hộ lao động — 12/12/2026 (v2.1.49)

Tài liệu ghi nhận. Không đổi công thức: các điểm dưới đây cần chủ sở hữu quyết định.

## Cách tính hiện tại
**Sữa phúc lợi** (`core/benefits-rules.js`, `entitlement`, `reviewMilk`, `monthlyReport`):
- Tiêu chuẩn (`benefitStandards`) gồm mặt hàng và **số lượng/tháng**, có hiệu lực từ–đến; gắn cho từng **hợp đồng** của nhân viên (`benefitAssignments`).
- Định mức tháng = làm tròn xuống của (tổng số lượng/tháng × số **ngày lịch** trong tháng có hợp đồng hiệu lực và tiêu chuẩn hiệu lực) ÷ số ngày của tháng.
  Ví dụ: 26 hộp/tháng, hợp đồng từ 02/12 → 26 × 30 ÷ 31 = 25,16 → **25 hộp**.
- Hợp đồng hết hiệu lực tại ngày sớm hơn trong "Ngày chấm dứt" và "Ngày hết hạn".
- Phiếu đã xác nhận trừ phần thu hồi = thực cấp; chặn cấp vượt định mức trong tháng hưởng (tháng hưởng = tháng cấp).

**Bảo hộ lao động** (`reviewPpe`): chỉ kiểm nhân viên có trong danh sách, vật tư còn dùng, đúng cỡ, số lượng nguyên dương, không trùng dòng. **Không có định mức, chu kỳ cấp, hay giới hạn số lượng.**

**Liên kết bảng lương:** cả hai chỉ ghi số lượng hiện vật; không có đơn giá, không vào bảng lương, không tính thuế TNCN hay BHXH.

## Điểm lệch / rủi ro (suy luận, cần xác nhận)
1. **Sữa tính theo ngày lịch của hợp đồng, không theo ngày công thực tế.** Người nghỉ ốm, thai sản, nghỉ không lương cả tháng vẫn đủ định mức. Nếu sữa là bồi dưỡng bằng hiện vật cho người làm việc trong điều kiện độc hại (Thông tư 24/2022/TT-BLĐTBXH), quy định tính theo ca làm việc thực tế.
2. **Hợp đồng hết hạn nhưng người lao động vẫn làm:** màn nhân sự (`hr.js`, `activeHD`) coi hợp đồng còn hiệu lực đến "Ngày chấm dứt", còn định mức sữa dừng ở "Ngày hết hạn". Hai nơi đang hiểu khác nhau; test `tests/unit/benefits.test.js` đang giữ cách dừng ở ngày hết hạn.
3. **Làm tròn xuống** khi vào/nghỉ giữa tháng có thể thiếu 1 đơn vị so với cách làm tròn thông thường.
4. **Bảo hộ không có định mức theo chức danh/chu kỳ** nên không cảnh báo cấp trùng hay cấp quá.
5. **Thuế / bảo hiểm:** đồ bảo hộ lao động và bồi dưỡng hiện vật độc hại thường không phải thu nhập chịu thuế TNCN, không tính đóng BHXH. Nếu "sữa phúc lợi" là phúc lợi chung (không gắn với điều kiện độc hại) thì có thể là lợi ích bằng hiện vật phải tính TNCN. Cần kế toán xác nhận trước khi nối vào bảng lương.

## Câu hỏi cho chủ sở hữu
1. Sữa là bồi dưỡng độc hại hay phúc lợi chung?
2. Định mức sữa tính theo ngày công thực tế (từ bảng chấm công) hay giữ theo ngày hợp đồng?
3. Hợp đồng quá hạn nhưng vẫn làm thì có tiếp tục cấp sữa không?
4. Có cần định mức bảo hộ theo chức danh và chu kỳ (ví dụ 2 bộ quần áo/năm) không?

## Quyết định 12/12/2026
- Sữa là bồi dưỡng độc hại; định mức ghi theo **số lượng/công**, tính theo công BT thực tế (v2.1.51). **Tròn công mới cấp**: chỉ ngày đủ 1 công BT được cấp, ngày nửa công không cấp. Câu 1–3 ở trên đã trả lời. Câu 4: có định mức bảo hộ theo chức vụ và chu kỳ, cấp vượt thì cảnh báo (v2.1.52).
