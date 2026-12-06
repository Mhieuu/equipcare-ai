# Quy trình xử lý sự cố máy nén khí nén

## 1. Thông số vận hành chuẩn

| Thông số | Giá trị định mức | Ngưỡng cảnh báo | Ngưỡng dừng máy |
|---|---|---|---|
| Áp suất xả | 8 bar | > 8,5 bar | > 9,5 bar |
| Nhiệt độ xả | 95 độ C | > 105 độ C | > 110 độ C |
| Dòng điện | 42 A | > 48 A | > 52 A |
| Độ rung | 4,5 mm/s | > 7,1 mm/s | > 11,2 mm/s |
| Nhiệt độ dầu bộ ly tâm | 70 độ C | > 80 độ C | > 90 độ C |
| Chênh lệch áp lọc khí đầu vào | 0,2 bar | > 0,5 bar | > 0,8 bar |

## 2. Nguyên tắc vận hành máy nén xoay

Máy nén xoay là thiết bị áp suất cao, có nguy cơ nổ do nhiệt. Quy tắc bắt buộc:

1. Không bao giờ dừng máy nén đột ngột khi đang chạy ở tải cao — phải giảm tải từng bậc rồi mới dừng.
2. Không mở van xả áp suất khi hệ thống còn tải.
3. Không vệ sinh, tháo lắp bộ ly tâm khi máy còn áp suất dư.
4. Luôn gắn thẻ LOTO trước khi thao tác cắt bỏ nguồn khí nén.
5. Tuyệt đối không dùng khí nén để thổi vệ sinh bộ ly tâm — cát mài mòn nhanh phớt và van.

## 3. Quy trình chẩn đoán theo thứ tự

1. **Đọc mã lỗi** trên bộ điều khiển, ghi lại đúng mã lỗi.
2. **Kiểm tra nguồn cấp**: điện áp, dòng điện, cầu chính, đèn báo nguồn.
3. **Kiểm tra hệ thống làm mát**: quạt làm mát, trao đổi nhiệt, mức dầu.
4. **Kiểm tra hệ thống khí**: lọc đầu vào, van điều chỉnh, van an toàn, thùng chứa.
5. **Kiểm tra cơ cấu nén**: bộ ly tâm, van nén, piston.
6. **Đo lại thông số vận hành** sau khi xử lý, so sánh với bảng ở mục 1.

## 4. Xử lý sự cố

### 4.1. Máy nén tự dừng

- **Đọc lỗi trước khi khởi động lại**. Tuyệt đối không bấm reset nhiều lần liên tiếp.
- **Lỗi quá nhiệt (E03)**:
  - Kiểm tra quạt làm mát có quay không, có bị kẹt vật lạ không.
  - Kiểm tra trao đổi nhiệt bị bám bụi, vệ sinh bằng khí nén sạch.
  - Kiểm tra mức dầu trong bộ ly tâm, bổ sung nếu thiếu.
  - Kiểm tra van giảm nhiệt có hoạt động đúng không.
- **Lỗi quá áp (E01)**:
  - Kiểm tra van an toàn có bị kẹt không, van phải đóng khi áp đạt 8 bar.
  - Kiểm tra van điều chỉnh áp, vòng bi đã mòn chưa.
  - Kiểm tra thùng chứa khí có đang bị đầy không.
- **Lỗi quá dòng (E02)**:
  - Cơ cấu nén đã mòn, thay van nén và piston nếu đạt cận biên.
  - Kiểm tra van nén có bị kẹt, mất lò xo.
  - Tải nén quá thiết kế do quy trình sản xuất thay đổi.
- **Lỗi cảm biến (E05)**: kiểm tra đường dây cảm biến áp suất, cảm biến nhiệt độ, đầu nối.

### 4.2. Áp suất xả thấp hơn quy định

- **Nguyên nhân**: rò rỉ đường ống, van một chiều kẹt, van điều khiển mất cân bằng, lọc khí đầu vào bị nghẽn, mất năng lượng do ma sát.
- **Xử lý**:
  - Dò rò bằng xà phòng bọt tại các khớp nối, quan sát bọt sủi.
  - Kiểm tra van một chiều và van điều khiển có kẹt không.
  - Kiểm tra lọc khí đầu vào, thay khi chênh lệch áp > 0,5 bar.
  - Kiểm tra mức dầu bộ ly tâm — thiếu dầu làm tăng ma sát và giảm áp xả.
- **Kiểm tra sau xử lý**: chạy 30 phút ở tải định mức, ghi lại áp suất xả và dòng điện.

### 4.3. Nhiệt độ xả tăng liên tục

- **Nguyên nhân**: tích tụ bụi trên tản nhiệt (nguyên nhân phổ biến nhất), thiếu dầu bôi trục, van giảm nhiệt hỏng, quạt làm mát giảm hiệu suất.
- **Xử lý**:
  - Vệ sinh tản nhiệt, đây là bước phải làm đầu tiên.
  - Kiểm tra mức dầu trong bộ ly tâm, kiểm tra chất lượng dầu (đen, có nước hoặc kim loại mài).
  - Kiểm tra van giảm nhiệt có hoạt động đúng không, đường ống nước làm mát có bị tắc không.
- **Tiêu chí dừng máy**: nhiệt độ xả trên 110 độ C phải dừng máy, tránh hỏng van nén.

### 4.4. Máy nén rung lắc bất thường

- **Xử lý**:
  - Kiểm tra độ chặt bulong neo chân đế.
  - Kiểm tra bộ ly tâm có mất cân bằng, mòn không đồng đều không.
  - Kiểm tra chiều quay đúng, lệch trục.
  - Đo độ rung so sánh với ngưỡng 7,1 mm/s.

### 4.5. Rò rỉ khí nén

- **Xử lý**:
  - Dùng khí nén sạch, không dùng xà phòng ở vùng có nhiệt độ cao.
  - Kiểm tra gioăng, phớt, van an toàn.
  - Nếu rò tại van nén, phải thay van, siết theo mô-men quy định.
  - Ghi nhận vào báo cáo sự cố, phân loại theo mức độ rò.

### 4.6. Máy nén không khởi động được

- **Kiểm tra**:
  - Cầu chính đã đóng chưa, có nguồn điện vào tủ không.
  - Bộ điều khiển có báo lỗi dầu cũ, bộ đếm giờ bảo trì đã đến hạn không.
  - Điện áp tại tủ, yêu cầu 380V ± 5%.
  - Còng tay bảo trì (lưới lọc khí đầu vào) có đang kêu không.

## 5. Bảo trì định kỳ

### 5.1. Hàng tháng

- Vệ sinh tản nhiệt.
- Kiểm tra mức dầu bộ ly tâm.
- Ghi chỉ số vận hành: áp suất xả, nhiệt độ xả, dòng điện, số giờ chạy.
- Kiểm tra độ chặt bulong neo chân đế.

### 5.2. Hàng quý

- Thay lọc khí đầu vào.
- Kiểm tra van giảm nhiệt.
- Đo rung tại gối đỡ.
- Kiểm tra hoạt động van an toàn bằng cách tăng áp có kiểm soát.
- Bôi trơn các chỗ tiếp giáp theo khuyến cáo nhà sản xuất.

### 5.3. Hàng năm

- Thay dầu bôi trục và thay lọc dầu.
- Kiểm tra toàn bộ đường ống, các van và phớt.
- Hiệu chuẩn cảm biến áp suất xả và nhiệt độ xả.
- Kiểm tra bộ ly tâm, đo mòn rõ ràng.
- Thay thùng chứa khí nếu áp suất vỏ thùng không còn đạt chuẩn.
