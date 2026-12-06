# Quy trình quản lý bảo trì thiết bị (CMMS)

## 1. Nguyên tắc quản lý bảo trì

1. **Bảo trì theo thời gian chạy (runtime) và theo thời gian lịch** — thiết bị hoạt động nhiều cần bảo trì sớm hơn.
2. **Bảo trì dự phòng (predictive) ưu tiên hơn bảo trì định kỳ** khi có dữ liệu đo rung, nhiệt độ, dòng điện.
3. **Mọi công việc bảo trì phải có phiếu công việc (Work Order)** — không có phiếu thì không có dữ liệu chi phí, không đo được hiệu quả bảo trì.
4. **Khi gặp sự cố lặp lại trên cùng một thiết bị** phải mở phân tích nguyên nhân gốc (RCA), không chỉ sửa triệu chứng.
5. **Phải đóng phiếu công việc kèm thời gian thực tế** — đây là cơ sở để tính phân bổ chi phí bảo trì.

## 2. Phân loại bảo trì

| Loại | Mô tả | Ví dụ | Tần suất điển hình |
|---|---|---|---|
| Bảo trì định kỳ | Theo lịch thời gian cố định | Thay dầu, bôi trơn, hiệu chuẩn | Hàng tháng / quý / năm |
| Bảo trì theo điều kiện | Khi đạt ngưỡng đo (giờ chạy, rung, nhiệt) | Thay phớt khi đủ giờ chạy | Theo ngưỡng |
| Bảo trì dự phòng | Theo kết quả phân tích xu hướng | Can thiệp trước khi hỏng | Theo phân tích |
| Sửa chữa khẩn cấp | Sau sự cố | Thay bơm hỏng | Theo sự cố |

## 3. Quy trình lập kế hoạch bảo trì

### 3.1. Lập kế hoạch định kỳ

1. Xác định thiết bị cần lập kế hoạch theo phòng ban và loại thiết bị.
2. Chọn chu kỳ bảo trì theo khuyến cáo nhà sản xuất và lịch sử sự cố.
3. Đặt thời điểm bắt đầu kế hoạch, hệ thống sẽ tự sinh các lần xuất hiện (occurrence).
4. Mỗi lần xuất hiện có thể gắn với checklist công việc và danh sách vật tư cần dùng.

### 3.2. Sinh phiếu công việc từ kế hoạch

- Khi đến thời điểm, hệ thống tự sinh phiếu công việc loại "bảo trì định kỳ" (preventive).
- Phiếu liên kết với kế hoạch gốc để theo dõi lịch sử thực hiện.

### 3.3. Kế hoạch bảo trì theo tần suất

- Một kế hoạch có thể sinh ra nhiều lần xuất hiện theo chu kỳ: ngày, tuần, tháng, quý, năm.
- Số lần xuất hiện được giới hạn theo ngày kết thúc của kế hoạch, tránh sinh vô hạn.

## 4. Quy trình xử lý sự cố ( corrective maintenance)

1. **Ghi nhận sự cố** — người phát hiện tạo phiếu sự cố với mô tả hiện tượng, thiết bị liên quan, mức độ ảnh hưởng.
2. **Phân loại mức độ** — quyết định có cần dừng sản xuất hay không.
3. **Phân công kỹ thuật viên** — phân công theo chuyên môn và tải công việc.
4. **Tạo phiếu công việc sửa chữa** — liên kết với phiếu sự cố.
5. **Duyệt kế hoạch sửa chữa** nếu có phát sinh chi phí vật tư.
6. **Thực hiện** — ghi nhận thời gian thực tế, linh kiện đã dùng, kết quả.
7. **Đóng phiếu** — đóng phiếu công việc và phiếu sự cố.

## 5. Quy trình duyệt và phê duyệt

- **Ngưỡng phê duyệt theo giá trị**: sửa chữa dưới ngưỡng tiền → trưởng phòng duyệt; trên ngưỡng → giám đốc duyệt.
- **Duyệt một bước, nhiều cấp**: phiếu sửa chữa tạo từ sự cố phải qua bước duyệt của trưởng phòng bảo trì trước khi cấp vật tư.
- **Tự duyệt bị chặn**: người tạo phiếu không thể tự duyệt phiếu của chính mình.
- **Phiếu đã cấp vật tư không được xoá** — phải huỷ theo quy trình để giữ đúng dữ liệu chi phí.

## 6. Quản lý vật tư và linh kiện

- **Xuất vật tư khỏi kho** gắn với đúng một phiếu công việc đang thực hiện.
- **Số lượng xuất không được vượt quá số lượng đã cấp** — hệ thống kiểm tra tự động.
- **Số lượng tồn kho không được âm** — ràng buộc ở mức cơ sở dữ liệu, không phải chỉ ở tầng ứng dụng.
- **Phiếu nhập kho** phải có đơn vị và số lượng hợp lệ, số lượng tồn phải khớp kiểm kê.
- **Vật tư dưới ngưỡng tồn kho** được đưa vào danh sách cảnh báo tự động (low stock) để phòng vật tư kịp mua.

## 7. Tính SLA và theo dõi tiến độ

- Mỗi loại sự cố có một thời hạn phản hồi và thời hạn hoàn thành theo mức độ.
- **Đồng hồ SLA dừng** khi phiếu ở trạng thái chờ duyệt hoặc chờ vật tư — vì đây là thời gian không thuộc trách nhiệm kỹ thuật viên.
- **Đồng hồ SLA chạy lại** khi phiếu tiếp tục được xử lý.
- Trạng thái SLA: `ON_TIME` (đúng hạn), `AT_RISK` (sắp quá hạn), `BREACHED` (quá hạn), `PAUSED` (tạm dừng).
- Việc tạm dừng được ghi lại bằng ghi chú (note) với mốc thời gian bắt đầu và kết thúc, không phải chỉnh sửa trực tiếp số liệu.

## 8. Báo cáo và phân tích

- **KPI bảo trì**: tỷ lệ phiếu đúng hạn, thời gian trung bình sửa chữa (MTTR), tỷ lệ hỏng lặp lại.
- **Chi phí bảo trì theo thiết bị**: tổng chi phí vật tư + nhân công, theo dõi theo thời gian.
- **Phân tích theo loại sự cố**: tần suất hỏng của từng nhóm thiết bị để điều chỉnh kế hoạch bảo trì.
- **So sánh chi phí bảo trì với giá trị tài sản**: thiết bị có chi phí bảo trì vượt 50% giá trị tài sản trong 2 năm liên tiếp nên xem xét thay thế.

## 9. Chỉ số dữ liệu cần theo dõi

| Chỉ số | Công thức | Ý nghĩa |
|---|---|---|
| Tỷ lệ đúng hạn | Phiếu ON_TIME / tổng phiếu đã đóng | Chất lượng phục vụ bảo trì |
| MTTR | Tổng thời gian sửa / số phiếu | Hiệu quả xử lý sự cố |
| MTBF | Tổng thời gian chạy / số lần hỏng | Độ bền thiết bị |
| Tỷ lệ hỏng lặp lại | Sự cố đã từng xảy ra / tổng sự cố | Chất lượng khắc phục |
| Tỷ lệ cấp vật tư đúng hạn | Cấp đúng hạn / tổng yêu cầu | Năng lực quản lý kho |
