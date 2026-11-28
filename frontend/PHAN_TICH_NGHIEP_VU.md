# PHÂN TÍCH NGHIỆP VỤ & PHƯƠNG ÁN THIẾT KẾ GIAO DIỆN TN DRIVE

Cơ sở: tài liệu mô tả chi tiết 41 chức năng và các quy trình nghiệp vụ do người dùng cung cấp ngày 26/11/2026.

## I. Các thực thể trọng tâm
- **Khách hàng / Tài khoản:** điện thoại, vai trò, trạng thái kích hoạt, hồ sơ xác thực.
- **Hồ sơ KYC:** CCCD, GPLX, hạng, hạn dùng, ảnh, trạng thái chờ/duyệt/từ chối.
- **Chi nhánh:** địa chỉ, hotline, giờ mở cửa, trạng thái vận hành, quản lý.
- **Xe:** biển số duy nhất, loại/hãng, giá/ngày, bãi hiện tại, km/nhiên liệu, trạng thái.
- **Đơn thuê:** xe, lịch nhận/trả, dịch vụ, phụ kiện, Voucher, cọc 30%, còn lại 70%, trạng thái.
- **Giao nhận xe:** ảnh hiện trạng, km, nhiên liệu, tiền thu, OTP/chữ ký.
- **Lịch ca và nhiệm vụ:** nhân viên, tài xế, đơn thuê, bãi, thời gian.
- **Bảo trì:** khoảng thời gian khóa xe, chi phí, nội dung.
- **Voucher:** áp dụng toàn hệ thống/chi nhánh, hạn dùng, số lượt, mức giảm.
- **Phụ phí:** quá giờ, vượt km, hư hỏng; liên kết vào Check-out.
- **Hóa đơn và đối soát:** 30% cọc, 70% thu tại bãi, phụ phí, hoàn tiền.
- **Đánh giá:** đơn đã hoàn tất, số sao, ảnh, phản hồi quản lý.
- **Tham số hệ thống:** thời hạn giữ chỗ, đệm vệ sinh, kilomet.
- **BlackList:** khách vi phạm, bằng chứng, chặn đơn và khóa tài khoản.

## II. Quy trình xuyên suốt

```text
Customer Tìm xe hợp lệ
  ├─ Chọn chi nhánh + thời gian
  ├─ Loại xe bảo trì / đang thuê / trùng lịch / cần vệ sinh
  └─ Chọn xe
         ↓
Customer Đặt xe + dịch vụ + Voucher
         ↓
Kiểm tra chống trùng lịch & tạo giữ xe (mặc định 10 phút)
         ├─ Hết hạn ──> Hủy đơn tạm / giải phóng xe
         └─ Thanh toán cọc 30% (DEMO)
                   ↓
         Đã cọc – Chờ KYC
                   ↓
Staff kiểm tra CCCD/GPLX
         ├─ Từ chối ──> Hủy + ghi nhận khoản cọc cần hoàn
         └─ Duyệt KYC
                   ↓
Manager phân công nhân viên và tài xế theo ca
                   ↓
Staff Check-in – km, nhiên liệu, ảnh, thu 70%, OTP
                   ↓
         Đơn ĐANG THUÊ / Xe ĐANG SỬ DỤNG
                   ↓
Staff Check-out – km mới, giờ thực tế, ảnh
                   ↓
Tính phí quá giờ/vượt km/hư hỏng và khoản hoàn
                   ↓
Quyết toán → CHỜ RÀ SOÁT PHẠT NGUỘI
         Xe chuyển CẦN VỆ SINH
                   ↓
Manager rà soát và kết thúc đơn → Hóa đơn demo
                   ↓
Customer đánh giá → Manager trả lời
```

## III. Quyền và giao diện từng vai trò

### Customer (11 chức năng)
1. Đăng ký bằng điện thoại chính chủ.
2. Đăng nhập bằng điện thoại, mật khẩu.
3. Hồ sơ và KYC (CCCD + GPLX + ảnh, chờ thẩm định).
4. Tìm xe trống theo thời gian thực, bãi nhận, bộ lọc.
5. Chatbot tư vấn (Gemini trong hệ thật, demo theo từ khóa).
6. Đặt xe tự lái/có tài xế, phụ kiện, Voucher.
7. Thanh toán cọc 30% qua MoMo/VNPay (mô phỏng).
8. Lịch sử đơn, trạng thái, cọc/còn lại, hợp đồng mô phỏng.
9. Chi nhánh, địa chỉ, hotline, Google Maps và xe tại bãi.
10. Đặt nhanh vãng lai kèm GPLX, tạo tài khoản demo ngầm.
11. Đánh giá đơn hoàn tất, tối đa 5 ảnh và phản hồi.

**UI:** website công khai, header ngang, ảnh xe lớn, bộ lọc, card giá, quy trình booking, checkout độc lập; auth tách riêng.

### Staff (7 chức năng)
1. Đăng nhập nội bộ.
2. Thông tin cá nhân và thay đổi mật khẩu.
3. Lịch ca, công việc giao/nhận, bộ lọc ngày.
4. KYC: duyệt / từ chối, yêu cầu lý do và ảnh/hạng bằng.
5. Check-in: chỉ đơn đã duyệt, km, nhiên liệu, ảnh, thu 70%, OTP demo.
6. Check-out: chỉ đơn đang thuê, km trả >= km đầu, phí và hoàn, quyết toán.
7. Trạng thái xe: cập nhật km/nhiên liệu/vệ sinh/bảo trì; bảo trì cần lý do + ảnh.

**UI:** Sidebar dọc ưu tiên tác vụ trong ngày, bảng đơn nghiệp vụ và form chi tiết.

### Manager (12 chức năng)
1. Đăng nhập.
2. Nhân viên & phân ca, kiểm tra trùng ca.
3. Phân công nhiệm vụ/tài xế, kiểm tra ca và trùng chuyến.
4. Quản lý thông tin chi nhánh phụ trách.
5. Xe chi nhánh: biển số, giá, đặc tính, ảnh.
6. Lịch bảo dưỡng và khóa xe khi trùng lịch.
7. Hóa đơn/chứng từ: phát hành ngay sau khi Check-out và quyết toán, không cần đợi rà soát phạt nguội. Phạt nguội nếu có được ghi phát sinh riêng sau khi có thông báo xác minh.
8. Doanh thu: tách cọc, thu tại bãi, phụ phí và hoàn tiền.
9. Voucher riêng chi nhánh, kiểm tra mã duy nhất.
10. Quy tắc phí và bảng bồi thường áp dụng Check-out.
11. Phản hồi đánh giá khách hàng.
12. Báo cáo và thống kê chi nhánh.

**UI:** Dashboard doanh thu, sidebar dọc, lịch phân ca, các bảng đơn có thao tác cụ thể, phạm vi dữ liệu theo chi nhánh.

### Admin (11 chức năng)
1. Đăng nhập cấp cao (demo không có MFA thật).
2. Mở/tạm ngưng chi nhánh.
3. Cấp tài khoản nhân viên/quản lý, phân quyền, khóa.
4. Danh mục loại xe/hãng/dịch vụ dùng chung.
5. Giám sát/điều chuyển xe giữa chi nhánh.
6. Blacklist, yêu cầu lý do + bằng chứng và kiểm tra đơn đang thuê.
7. Cấu hình tham số vận hành.
8. Cấu hình kịch bản Chatbot và mô hình (không lưu API key ở client).
9. Banner và nội dung trang chủ.
10. Voucher toàn hệ thống, không trùng mã cục bộ.
11. Báo cáo so sánh chi nhánh.

**UI:** Sidebar dọc chuyên nghiệp, bảng tập trung toàn hệ thống, form cấu hình và phân quyền.

## IV. Trạng thái đơn thuê, xe và KYC

Đơn thuê:
- `holding` → Chờ thanh toán cọc (10 phút mặc định).
- `deposited` → Đã cọc, chờ KYC.
- `kyc-approved` → Đã duyệt KYC, chờ bàn giao.
- `rented` → Đang thuê.
- `completed` → Hoàn thành ngay sau khi Staff Check-out/quyết toán; Customer được đánh giá ngay.
- Theo dõi hậu kiểm riêng: `chua_ra_soat`, `dang_theo_doi`, `phat_hien_vi_pham`, `da_xu_ly`, `ket_thuc_theo_doi` (lưu trong `don_thue.trang_thai_ra_soat_phat_nguoi`).
- Manager xác nhận phạt thực tế -> ghi khoản tiền vào `phi_phat_sinh` với `loai_phi=phat_nguoi`, không thay đổi trạng thái `completed`.
- Chứng từ tiền thuê không phải chờ hậu kiểm; phát hiện phạt muộn xử lý khoản thu bổ sung riêng.
- `cancelled` → Hủy; khi từ chối KYC có thể phát sinh ghi nhận khoản cọc cần hoàn.

Xe:
- `ready`, `rented`, `cleaning`, `maintenance`.
- Chỉ `ready` tại bãi đang hoạt động, không có lịch chồng lấn mới đưa vào tìm kiếm.

KYC: `pending`, `approved`, `rejected`.

## V. Quy tắc kiểm tra nghiệp vụ trong source

- Ngày nhận phải ở tương lai, ngày trả sau ngày nhận.
- Lọc xe đã có đơn giữ chỗ còn hiệu lực / đã cọc / đã duyệt / đang thuê và trùng lịch.
- Kể cả thời gian đệm vệ sinh và lịch bảo dưỡng.
- 30% cọc và 70% còn lại tính sau Voucher/phụ kiện.
- Mã Voucher duy nhất, đúng phạm vi, đủ lượt dùng và chưa hết hạn.
- Check-in chỉ đơn KYC được duyệt; yêu cầu ảnh hiện trạng và ghi nhận thu 70%.
- Check-out không chấp nhận km trả thấp hơn lúc bàn giao.
- Phí trễ, vượt km, hư hỏng theo bảng giá; hoàn tiền trả sớm trên ngưỡng cấu hình.
- Bảo dưỡng không thể chồng lịch đơn đã cọc.
- Phân ca tránh lịch quá khứ, trùng lịch; phân công nhân viên theo ca.
- Blacklist yêu cầu bằng chứng và chặn khi khách đang thuê xe.
- Admin cấu hình thời gian chờ thanh toán trong ngưỡng 5–30 phút.

## VI. Chức năng có trong yêu cầu nhưng chưa có tích hợp thật

- Backend/MySQL, REST API, đồng bộ nhiều máy và phân quyền server.
- Đặt chỗ nguyên tử chống tranh chấp với cơ sở dữ liệu.
- MoMo/VNPay và callback xác thực.
- Tải KYC lên kho ảnh thực, OCR và kiểm tra giấy tờ.
- Gemini API, API key trên backend và kiểm tra kết nối.
- SMS OTP, chữ ký điện tử.
- Hợp đồng PDF có giá trị pháp lý và hóa đơn điện tử thật.
- Hệ thống giao thông/tra cứu phạt nguội thật.
- Gửi email, notification và báo cáo kế toán chính thức.

Các nút demo được gắn nhãn rõ, không giả vờ đã thực hiện giao dịch hoặc xác minh thực.

## VII. Quy tắc trình bày Figma sau khi chốt FE

- Desktop chuẩn 1920 × 1200, mỗi màn hình/ trạng thái là một Frame riêng, bật Clip content nếu cần.
- Section: Customer Website, Customer Auth, Staff, Manager, Admin.
- Customer: Header trang web, hero/car listing, form và checkout.
- Ba vai trò nội bộ: Sidebar trái 286px, topbar 74px, content card/table.
- Font Roboto; xanh dương #1765D5, navy #112A48, nền #F5F7FA.
- Bổ sung 5 màn hình tạo ngữ cảnh (trang chủ, chi tiết xe và 3 tổng quan) ngoài 41 chức năng bắt buộc.


## VII. Cập nhật V3.5 — Hoàn thành đơn thuê và hậu kiểm độc lập

- Staff: Check-out có biên bản + quyết toán đủ thì chuyển trạng thái đơn `completed`, xe `cleaning` và hậu kiểm `dang_theo_doi`.
- Customer: đơn `completed` được đánh giá/bình luận dù hồ sơ hậu kiểm chưa đóng.
- Manager: theo dõi thông báo phạt nguội từ nguồn có thẩm quyền, nhập mã thông báo, thời gian vi phạm, tiền và chứng cứ HTTPS; chỉ khoản đã xác minh mới thêm vào `phiPhatSinh` (tương ứng bảng `phi_phat_sinh` trên MySQL).
- Manager: khi đã thu khoản phạt, xác nhận trạng thái `da_xu_ly`; khi hết giai đoạn hậu kiểm và không còn khoản chưa thu, xác nhận `ket_thuc_theo_doi`.
- Sau phát hành chứng từ tiền thuê, phạt nguội xuất hiện muộn không sửa lại trạng thái đơn. Lập hồ sơ thu bổ sung riêng và xử lý chứng từ theo quy định.
- 30% TN DRIVE là một phần tiền thuê đã thanh toán, không đồng nghĩa khoản ký quỹ phạt nguội; không mặc định giữ cọc vô thời hạn.
- Source vẫn là frontend demo `localStorage`; SQL là thiết kế schema cho backend tương lai, chưa có kết nối MySQL.
