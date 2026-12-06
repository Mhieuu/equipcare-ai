# Quy trình xử lý sự cố tủ điện và động cơ

## 1. Thông số vận hành chuẩn

| Thông số | Giá trị định mức | Ngưỡng cảnh báo | Ngưỡng dừng thiết bị |
|---|---|---|---|
| Điện áp 3 pha | 380 V ± 5% | Lệch > 5% | Lệch > 10% |
| Điện áp 1 pha | 220 V ± 5% | Lệch > 5% | Lệch > 10% |
| Điện trở cách ly động cơ | > 1 Mohm | < 0,5 Mohm | < 0,2 Mohm |
| Nhiệt độ tại điểm nối tủ | 55 độ C | > 70 độ C | > 85 độ C |
| Nhiệt độ vỏ động cơ | 75 độ C | > 80 độ C | > 95 độ C |
| Cài đặt relay quá tải | 115% dòng định mức | - | - |
| Cài đặt rơ-le nhiệt | 80 độ C, độ trễ 3 độ C | - | - |

## 2. Quy trình chẩn đoán theo thứ tự

Áp dụng đúng thứ tự sau, không được bỏ qua bước nào:

1. **An toàn**: xác nhận đã cắt điện, khoá, gắn thẻ LOTO, kiểm tra bằng đồng hồ còm.
2. **Đo điện áp** tại đầu ra tủ: 3 pha 380V ± 5%, 1 pha 220V ± 5%.
3. **Đo dòng** khi chạy tải định mức, không vượt 110% dòng định mức.
4. **Đo điện trở cách ly** bằng megohmmét 500V, yêu cầu > 1 Mohm.
5. **Kiểm tra cơ khí** trước khi kết luận lỗi điện — nhiều sự cố "điện" thực ra do cơ khí kéo tải.

## 3. Sự cố điện

### 3.1. Aptomat nhảy

- **Nguyên nhân**: tải thực tế vượt công suất aptomat, ngắn mạch, hỏng cách điện động cơ, thiếu hợp ly bù, quá tải do nhiệt độ tủ cao làm giảm khả năng tản nhiệt của aptomat.
- **Xử lý**:
  - Kiểm tra tải thực tế có vượt công suất aptomat không.
  - Đo điện trở cách ly của động cơ, dưới 0,5 Mohm là dấu hiệu hỏng cách điện.
  - Kiểm tra dây nối, siết lại đầu nối.
  - Tách từng tải để xác định tải gây nhảy.
  - Kiểm tra nhiệt độ tủ điện, nếu quá nóng thì aptomat sẽ nhảy do nhiệt.
- **Lưu ý**: không được thay aptomat bằng aptomat lớn hơn mà chưa xác định nguyên nhân thật.

### 3.2. Tủ điện nóng

- **Nguyên nhân**: đầu nối lỏng, điện trở tiếp xúc tăng sinh nhiệt, thanh cầu nối cháy, quạt tủ hỏng, bộ lọc bụi bị nghẽn, tủ đặt sai hướng ánh nắng.
- **Xử lý**:
  - Nhiệt độ tối đa cho phép tại điểm nối là 70 độ C.
  - Siết lại các đầu nối, thay thanh cầu nối có dấu hiệu cháy.
  - Kiểm tra quạt tủ điện và bộ lọc bụi.
  - Dùng nhiệt kế hồng ngoại quét toàn bộ điểm nối, ghi lại vị trí nóng nhất.
- **Tiêu chí dừng thiết bị**: nhiệt độ tại điểm nối trên 85 độ C phải dừng thiết bị, có nguy cơ cháy.

### 3.3. Động cơ quay ngược chiều

- **Xử lý**:
  - Đảo 2 dây đầu ra của tủ (đúng kỹ thuật điện).
  - Cần kiểm tra lại hướng quay sau khi đảo, tránh hư hỏng thiết bị.
  - Lập biên bản ghi nhận sự cố, tránh tái diễn do đấu nối sai từ đầu.

### 3.4. Động cơ quá tải (rơ-le nhiệt giật)

- **Xử lý**:
  - Đo dòng điện thực tế, so sánh với dòng định mức trên tên đĩa.
  - Kiểm tra tải cơ khí phía sau động cơ: nếu trục bị kẹt, dòng sẽ vượt ngay cả khi tải định mức.
  - Kiểm tra điện áp 3 pha có sụt áp không — sụt áp làm dòng tăng trên động cơ.
  - Chỉ cài lại rơ-le sau khi đã xác định và khắc phục nguyên nhân gốc.

### 3.5. Mất pha / pha lệch

- **Xử lý**:
  - Đo dòng điện cả 3 pha, pha bị mất sẽ gần bằng 0.
  - Kiểm tra tiếp xúc ở cầu chính và đầu nối động cơ.
  - Mất pha làm động cơ quay nghịch và nóng rất nhanh — phải cắt nguồn ngay.

## 4. Khởi động mềm và bảo vệ tải

- Động cơ trên 30 kW phải dùng khởi động mềm hoặc biến tần.
- Relay bảo vệ quá tải cài đặt 115% dòng định mức.
- Rơ-le nhiệt: nhiệt độ cài đặt 80 độ C, độ trễ 3 độ C.
- Tuyến ống: dùng biến tần cho bơm, quạt hút, máy nén, điều hoà, để tiết kiệm điện và tránh giật tải.
- Cài đặt tần số chuyển đổi (ramp) 3-5 giây để tránh dòng khởi động lớn.
- Với tải có moment xoay lớn, dùng biến tần có chức năng khởi động mềm đặc biệt.

## 5. Quy trình LOTO (khoá – gắn thẻ – kiểm tra)

Áp dụng cho mọi thao tác trên tủ điện:

1. Thông báo cho người liên quan trước khi cắt điện.
2. Cắt aptomat tổng, mở công tắc đảo chiều (isolator).
3. Khoá công tắc bằng ổ khoá riêng, gắn thẻ ghi rõ: người thực hiện, thời gian, lý do.
4. **Kiểm tra chắc chắn không còn điện** bằng đồng hồ còm tại đầu ra, đặt dòng thử trước rồi mới đo.
5. Nối đất tạm, phao đệm (shorting) nếu thao tác trên động cơ.

## 6. Bảo trì định kỳ

### 6.1. Hàng tháng

- Siết đầu nối tủ điện.
- Vệ sinh bộ lọc bụi quạt tủ.
- Ghi nhận nhiệt độ tại các điểm nối chính.

### 6.2. Hàng quý

- Đo cách điện toàn bộ động cơ.
- Kiểm tra tản nhiệt.
- Kiểm tra hoạt động chính xác của aptomat, relay, rơ-le nhiệt.
- Kiểm tra hệ thống nối đất.

### 6.3. Hàng năm

- Hiệu chuẩn lại aptomat và relay bằng thiết bị đo chuyên dụng.
- Thay tủ điện quá 10 năm.
- Đánh giá lại tải điện sau khi thay đổi quy trình sản xuất.
- Kiểm tra toàn bộ cáp điện, đặc biệt các đoạn nối ngoài trời.
