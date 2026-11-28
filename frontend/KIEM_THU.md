# KỊCH BẢN KIỂM THỬ GIAO DIỆN NGHIỆP VỤ TN DRIVE

## Chuẩn bị
- Mở website `http://localhost:3000`.
- Đầu thanh công cụ có nút `Đặt lại demo`, giúp khôi phục dữ liệu mẫu khi thử lại.
- Dùng tài khoản minh họa từ README.
- Chỉ dùng ảnh giả/dữ liệu thử; không nhập ảnh CCCD thật.

## 01. Tìm xe trống và giữ chỗ
1. Customer → Tìm xe trống theo lịch.
2. Chọn Bình Tân, giờ nhận ngày mai, giờ trả 3 ngày sau.
3. Xe đang bảo dưỡng hoặc được giữ chỗ trùng lịch không được xuất hiện.
4. Chọn `Mitsubishi Xpander`, điền Voucher `TNDWELCOME` nếu đủ đơn tối thiểu.
5. Bấm giữ chỗ để tạo `holding`, thời gian đếm ngược 10 phút.
6. Xác nhận thanh toán cọc demo để chuyển `deposited`.
7. Đổi qua lịch sử đơn: hiển thị 30% đã cọc và 70% còn lại.

### Trường hợp lỗi nên thử
- Giờ trả sớm hơn giờ nhận → không cho đặt.
- Xe đang bảo dưỡng → không xuất hiện xe trống.
- Voucher sai chi nhánh hoặc hết hạn → báo lỗi.
- Không thanh toán trong thời hạn → hủy đơn `holding` khi còn thời gian hệ thống chạy.

## 02. KYC và nhận xe
1. Customer đăng nhập `0901234567 / 123456`.
2. Màn Hồ sơ & KYC → nhập CCCD 12 số, GPLX, hạng B, ngày hết hạn tương lai; chọn 2 ảnh JPG/PNG demo.
3. Staff đăng nhập `0902222222 / 123456`.
4. Thẩm định KYC → chọn đơn `TN-1001` đang chờ duyệt và xác nhận đã đối chiếu.
5. Bấm Phê duyệt → trạng thái `kyc-approved`.
6. Vào Check-in → chọn đơn `TN-1002` hoặc đơn vừa duyệt.
7. Nhập km, nhiên liệu và ảnh demo; xác nhận thu đủ 70%; OTP giả `123456`.
8. Xác nhận → đơn chuyển `rented`, xe chuyển `rented`.

### Trường hợp lỗi nên thử
- Không có CCCD → từ chối phê duyệt.
- Từ chối KYC không nhập lý do → lỗi.
- Không nhập ảnh xe hoặc thu chưa đủ 70% → không bàn giao.
- OTP khác `123456` → lỗi.

## 03. Thu hồi xe và bồi thường
1. Staff → Thu hồi xe.
2. Chọn `TN-1003` đang thuê.
3. Km trả ít hơn km giao → lỗi.
4. Chọn giờ trả muộn, km vượt định mức, đánh dấu hư hỏng → các mức phí được tính theo quy tắc bãi.
5. Tải ảnh, đánh dấu đã quyết toán và xác nhận.
6. Đơn → `completed`, xe → `cleaning`; `fineReview.state = dang_theo_doi`.
7. Customer → Đơn thuê → thấy `Hoàn thành`, được bấm `Đánh giá` ngay trong khi hậu kiểm vẫn đang theo dõi.
8. Manager → Quản lý hóa đơn → Xuất chứng từ tiền thuê demo ngay sau Check-out (không cần đợi hậu kiểm).
9. Manager → Theo dõi phạt nguội → khi nhận thông báo chính thức, nhập mã thông báo, thời gian nằm trong chuyến, tiền và URL bằng chứng HTTPS → tạo bản ghi `phiPhatSinh`.
10. Khoản phạt phát sinh ở trạng thái `Chưa thu`, đơn vẫn `completed`, khách vẫn được đánh giá.
11. Manager → Xác nhận đã thu, hậu kiểm chuyển `da_xu_ly` khi mọi khoản đã thu; kết thúc hậu kiểm khi không còn khoản chưa thu.
12. Thử nhập mã thông báo trùng hoặc giờ ngoài khoảng chuyến → hệ thống từ chối.

## 04. Ca trực và điều phối
1. Manager → Nhân viên & phân ca → tạo ca ở tương lai.
2. Tạo một ca trùng với người đó → lỗi.
3. Manager → Phân công nhiệm vụ → chọn đơn `kyc-approved`, nhân viên đang trong ca.
4. Thử nhân viên không có ca / trùng nhiệm vụ → lỗi.

## 05. Bảo trì và trạng thái xe
1. Manager → Lịch bảo dưỡng.
2. Chọn xe có đơn đã đặt cọc trùng lịch → báo xung đột.
3. Chọn xe trống và tạo lịch hợp lệ → xe thành `maintenance`, ẩn khỏi Customer.
4. Staff → Cập nhật tình trạng xe → chuyển `ready` sau khi hoàn thành bảo trì/vệ sinh (đây là chuyển thủ công trong demo).

## 06. Admin
- Tạo 2 tài khoản có trùng email/điện thoại → bị chặn.
- Tạo 2 xe trùng biển số → bị chặn.
- Tạm ngưng chi nhánh → Customer không thấy xe ở bãi đó.
- Admin đặt thời gian giữ cọc 3 phút → bị chặn vì không trong khoảng 5–30 phút.
- Voucher trùng mã với Voucher chi nhánh → bị chặn.
- Blacklist khách đang thuê → bị chặn.
- Không nhập API Key thật vào frontend.

## 07. Mục tiêu test
Phiên bản này nhằm cho người dùng và giảng viên kiểm tra **cách tổ chức chức năng, logic điều kiện, trạng thái và UX**. Các thao tác thanh toán, ký số, SMS, Gemini, KYC, chống trùng khi nhiều người đặt đồng thời cần backend trước khi vận hành thật.
