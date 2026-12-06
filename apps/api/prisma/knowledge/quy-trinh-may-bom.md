# Quy trình xử lý sự cố bơm công nghiệp

## 1. Thông số vận hành chuẩn

| Thông số | Giá trị định mức | Ngưỡng cảnh báo | Ngưỡng dừng máy |
|---|---|---|---|
| Điện áp 3 pha | 380 V ± 5% | Lệch > 5% | Lệch > 10% |
| Dòng điện | Theo dòng định mức rơ-le | > 105% | > 115% |
| Áp suất hút | -0,5 bar (chân không) | > 0 bar | > 0,3 bar |
| Áp suất xả | Theo quy trình công nghệ | > 110% | > 120% |
| Nhiệt độ vỏ động cơ | 75 độ C | > 80 độ C | > 95 độ C |
| Độ rung tại gối đỡ | 2,8 mm/s | > 4,5 mm/s | > 7,1 mm/s |
| Rò rỉ cách điện | > 1 Mohm | < 0,5 Mohm | < 0,2 Mohm |

## 2. Quy trình chẩn đoán sự cố bơm theo thứ tự

Áp dụng nguyên tắc "dừng từ ngoài vào trong": kiểm tra nguồn điện, kiểm tra cơ khí trước khi tháo rời động cơ.

1. **Công lập an toàn**: cắt điện, khoá, gắn thẻ LOTO, xác nhận áp suất đường ống về 0 bar.
2. **Kiểm tra nguồn điện**: aptomat đã đóng chưa, điện áp 3 pha tại tủ, điện trở cách ly động cơ.
3. **Kiểm tra cơ khí**: xác nhận bơm không kẹt trục bằng cách quay tay trước khi khởi động.
4. **Kiểm tra đường ống**: van, lưới lọc, van một chiều, mực nước bể.
5. **Kiểm tra tải**: bơm có đang bị kéo tải quá thiết kế không (đóng van xả, đo dòng khởi động).

## 3. Xử lý sự cố thường gặp

### 3.1. Bơm không chạy, rơ-le không giật

- **Nguyên nhân**: mất nguồn điện, aptomat nhảy, rơ-le nhiệt giật, cuộn dây hỏng, công tắc không đóng.
- **Xử lý**:
  - Kiểm tra aptomat có nhảy không. Nếu nhảy, xem tải thực tế có vượt công suất không.
  - Kiểm tra điện áp 3 pha tại đầu ra tủ điện, yêu cầu 380V ± 5%.
  - Đo điện trở cách ly bằng megohmmét 500V, yêu cầu trên 1 Mohm.
  - Kiểm tra rơ-le nhiệt có giật liên tục không. Rơ-le giật khi chạy tải định mức nghĩa là động cơ quá nhiệt.
  - Đo điện trở cuộn dây: dưới 0,5 Mohm là dấu hiệu hỏng cách điện, cần thay động cơ.
- **Lưu ý**: tuyệt đối không đấu tắt rơ-le nhiệt để chạy tiếp.

### 3.2. Bơm chạy nhưng không có nước

- **Nguyên nhân**: van một chiều kẹt do cặn, lưới lọc đầu hút bị bám, mực nước bể chứa không đủ chiều sâu hút, bơm chạy ngược chiều, đường ống hút bị xẹp.
- **Xử lý**:
  - Tháo van một chiều ở đường ống hút, kiểm tra đĩa van có bị kẹt, có cặn bám hay không.
  - Vệ sinh lưới lọc đầu hút, kiểm tra lưới có bị rách không.
  - Đo mực nước bể chứa, chiều sâu hút tối thiểu bằng 1,5 lần đường kính ống hút.
  - Xác nhận hướng quay đúng: bơm quay ngược chiều sẽ không hút được nước.
- **Kiểm tra sau xử lý**: chạy thử 10 phút, theo dõi lưu lượng và dòng điện.

### 3.3. Bơm rung mạnh, tiếng ồn lớn

- **Nguyên nhân**: mất cân bằng rotor, lệch trục, xệ lắp đế hoặc gối đỡ mềm, xoắn ống hút, xâm nhập vật lạ, bánh răng quá mòn.
- **Xử lý**:
  - Đo độ rung bằng máy đo rung tại gối đỡ, ngưỡng cảnh báo 7,1 mm/s, ngưỡng nguy hiểm 11,2 mm/s.
  - Siết chân đế, kiểm tra gối đỡ chịu lực có bị lún, nứt hay không.
  - Tháo nắp hút ra, kiểm tra cánh bơm có bị vênh, mất cân bằng không.
  - Kiểm tra đường ống hút có bị xoắn, nứt, bị bóp méo không.
- **Lưu ý**: không được chạy tiếp bơm khi độ rung vượt 11,2 mm/s vì có nguy cơ vỡ trục.

### 3.4. Nhiệt độ động cơ vượt quá mức cho phép

- **Nguyên nhân**: tải quá 110% công suất định mức, quạt làm mát hỏng, tản nhiệt bị bụi bám chất, dầu bôi trục đặc hoặc cạn, xoắn dây động cơ.
- **Xử lý**:
  - Đo nhiệt độ vỏ động cơ bằng cảm biến tiếp xúc hoặc nhiệt kế hồng ngoại.
  - Kiểm tra tải thực tế có vượt 110% công suất định mức không.
  - Vệ sinh cánh tản nhiệt, kiểm tra quạt làm mát còn quay không, có bị kẹt vật lạ không.
  - Kiểm tra mức dầu bôi trục, bổ sung nếu dưới vạch, thay nếu dầu bị đặc hoặc đen.
  - Đo dòng điện 3 pha, so sánh với dòng định mức trên tên đĩa động cơ.
- **Tiêu chí dừng máy**: nhiệt độ vỏ trên 95 độ C phải dừng máy ngay.

### 3.5. Bơm rò rỉ dầu tại khớp nối

- **Nguyên nhân**: gioăng làm kín mòn, bulong khớp nối lỏng, trục thấy nước, vòng bi chơi.
- **Xử lý**:
  - Xác định vị trí rò bằng khăn giấy, lau sạch rồi chạy thử 15 phút để phát hiện điểm rò.
  - Kiểm tra độ chặt bulong khớp nối bằng cần siết với mô-men quy định.
  - Kiểm tra gioăng làm kín, thay mới nếu có vết nứt, chảy cứng hoặc biến dạng.
  - Kiểm tra vòng bi trục, thay nếu có rò rỉ dầu.
- **Lưu ý**: phải lau sạch vết dầu cũ trước khi chạy thử, nếu không sẽ tưởng rò vẫn còn.

### 3.6. Rò rỉ nước tại đường ống hút

- **Xử lý**: siết khớp nối flange, thay gioăng flange, kiểm tra mặt flange có bị xước hoặc lệch không.

## 4. Quy trình bảo trì định kỳ

### 4.1. Hàng tháng

- Đo độ rung tại gối đỡ, ghi vào sổ vận hành.
- Kiểm tra nhiệt độ vỏ động cơ sau 2 giờ chạy liên tục.
- Kiểm tra mức dầu bôi trục, bổ sung nếu dưới vạch.
- Kiểm tra độ chặt của các bulong chân đế.
- Vệ sinh lưới lọc đầu hút nếu đang ở vùng nhiều cặn.

### 4.2. Hàng quý

- Bôi trơn lại toàn bộ các ổ trục theo đúng loại mỡ quy định của nhà sản xuất.
- Kiểm tra và vệ sinh lưới lọc đầu hút.
- Đo điện trở cách ly động cơ.
- Kiểm tra hoạt động van một chiều.
- Đo lưu lượng và áp suất, so sánh với giá trị thiết kế.

### 4.3. Hàng năm

- Thay dầu bôi trục và thay lọc gió.
- Kiểm tra toàn bộ gối đỡ, thay mới nếu có vết nứt hoặc biến dạng.
- Hiệu chuẩn lại tất cả cảm biến đo lưu lượng và áp suất.
- Kiểm tra lực căng dây đai bánh nhỏ nếu có truyền động bằng đai.
- Kiểm tra phớt cơ khí, thay mới nếu mất trên 20% chiều dày.
