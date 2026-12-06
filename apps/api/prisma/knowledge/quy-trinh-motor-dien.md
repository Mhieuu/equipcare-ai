# Quy trình xử lý sự cố motor điện

## 1. Thông số vận hành chuẩn

| Thông số | Giá trị định mức | Ngưỡng cảnh báo | Ngưỡng dừng thiết bị |
|---|---|---|---|
| Nhiệt độ vỏ động cơ (class F) | 75 độ C | > 80 độ C | > 95 độ C |
| Điện trở cách ly | > 1 Mohm | < 0,5 Mohm | < 0,2 Mohm |
| Độ rung tại gối đỡ | 2,8 mm/s | > 4,5 mm/s | > 7,1 mm/s |
| Độ lệch tâm trục | 0,05 mm | > 0,1 mm | > 0,15 mm |
| Dòng điện | Theo đĩa động cơ | > 105% | > 115% |

## 2. Cấu trúc tổng quát

Motor điện trong hệ thống gồm 3 phần chính, mỗi phần có bộ triệu chứng riêng:

- **Phần điện**: tủ điện, cáp, aptomat, khởi động mềm hoặc biến tần, tụ bù công suất.
- **Phần cơ**: thân động cơ, chân đế, gối đỡ, khớp nối, bánh răng, dây đai.
- **Phần quay**: trục, ổ bi,phanh, quạt làm mát, tản nhiệt.

## 3. Quy trình chẩn đoán

1. **Kiểm tra lịch sử sự cố** trước: lần sửa chữa gần nhất, hiện tượng có lặp lại không.
2. **Đo dòng điện cả 3 pha** ở chế độ chạy tải định mức và ở chế độ không tải. Chênh lệch quá 10% giữa các pha chỉ ra sự cố mất pha.
3. **Đo điện trở cách ly** bằng megohmmét 500V.
4. **Đo độ rung** tại gối đỡ, so sánh với bảng ở mục 1.
5. **Kiểm tra phía tải phía sau**: bánh răng, khớp nối, dây đai, con dẫn — kẹt tải làm động cơ quá tải dù điện hoàn toàn bình thường.
6. **Kiểm tra hệ thống làm mát**: quạt gắn trục, tản nhiệt, đường gió.

## 4. Xử lý sự cố

### 4.1. Motor quay nhiều hơn định mức

- **Nguyên nhân**: lệch tâm trục, mất cân bằng rotor, gối đỡ hỏng, đai quá chặt hoặc quá lỏng, bánh răng mòn không đều.
- **Xử lý**:
  - Kiểm tra độ lệch tâm trục bằng cách gắn đồng hồ so trên trục, cho phép 0,05 mm.
  - Cân bằng rotor, kiểm tra cánh tản nhiệt có bị méo không.
  - Kiểm tra gối đỡ, thay mới nếu có vết nứt.
  - Kiểm tra độ căng dây đai theo khuyến cáo nhà sản xuất, thay nếu đã nứt hoặc mòn.
  - Kiểm tra bánh răng có bị mòn không đều, thay cặp bánh răng nếu cần.

### 4.2. Motor nóng bất thường

- **Nguyên nhân**: quá tải, thiếu dầu bôi trục, quạt làm mát hỏng hoặc bị kẹt, tản nhiệt bám bụi, điện áp thấp làm dòng tăng, xoắn dây động cơ.
- **Xử lý**:
  - Đo dòng điện, so sánh với dòng định mức trên tên đĩa.
  - Kiểm tra mức dầu bôi trục, bổ sung hoặc thay dầu.
  - Vệ sinh tản nhiệt, kiểm tra quạt làm mát còn quay không.
  - Đo điện áp 3 pha tại đầu ra tủ, sụt áp làm dòng tăng.
  - Kiểm tra xoắn dây bằng máy đo điện trở, hệ số không đồng đều > 2% là dấu hiệu hỏng.

### 4.3. Motor có tiếng ồn bất thường

- **Xử lý**:
  - Tiếng rào rào: kiểm tra ổ bi, bảo trì hoặc thay ổ bi.
  - Tiếng sột soạt: kiểm tra phớt, lệch tâm.
  - Tiếng gào rít: kiểm tra gối đỡ, độ lệch tâm.
  - Tiếng sột soạt đều đặn: có thể do rotor lệch tâm cần cân bằng lại.

### 4.4. Motor không khởi động

- **Xử lý**:
  - Kiểm tra aptomat, điện áp tủ.
  - Kiểm tra tụ bù công suất — tụ hỏng làm motor không khởi động được dù điện đủ.
  - Kiểm tra khởi động mềm có báo lỗi không.
  - Kiểm tra cơ khí: có kẹt trục không, quay tay có trục được không.

### 4.5. Motor quá nhiệt do thiếu tải

- **Hiện tượng**: động cơ nóng khi chạy không tải — dấu hiệu điện trở dây không đồng đều, xoắn dây hoặc tần số nguồn sai.
- **Xử lý**: đo điện trở dây 3 pha, so sánh; kiểm tra tần số nguồn cấp.

## 5. Bảo trì định kỳ

### 5.1. Hàng tháng

- Đo độ rung và ghi vào sổ vận hành.
- Kiểm tra nhiệt độ vỏ motor sau 2 giờ chạy.
- Kiểm tra mức dầu bôi trục.
- Kiểm tra độ chặt bulong chân đế và gối đỡ.

### 5.2. Hàng quý

- Bôi trơn lại ổ trục theo đúng loại mỡ quy định.
- Đo điện trở cách ly.
- Vệ sinh tản nhiệt, kiểm tra quạt làm mát.
- Kiểm tra độ căng dây đai nếu có truyền động đai.
- Kiểm tra tụ bù công suất.

### 5.3. Hàng năm

- Thay dầu bôi trục và thay lọc gió.
- Kiểm tra cân bằng rotor, đo độ lệch tâm.
- Hiệu chuẩn cảm biến nhiệt độ và dòng điện.
- Đo điện trở dây động cơ, đánh giá tình trạng cách điện.
- Thay phớt, ổ bi nếu đến hạn.
