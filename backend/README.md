# TN DRIVE Backend — Clean Architecture chuẩn, 4 vai trò

**Java 17 · Spring Boot 3.5.16 · Maven · MySQL · IntelliJ IDEA**

## 1. Nguyên tắc thiết kế

Bốn vai trò **Customer / Staff / Manager / Admin** được tách ở lớp HTTP Controller và phân quyền.
**Không** tạo bốn bộ Entity/Service/Repository riêng, vì các vai trò cùng thao tác lên `don_thue`, `xe`, `tai_khoan`, `chi_nhanh`.

Luồng gọi: `api/{role}` → `application/usecase` → `application/port` ← `infrastructure/persistence` → MySQL.
- `domain`: Java thuần, business model và value object; không import Spring, JDBC, JSON.
- `application`: Use Case và port/interface; không import Spring/SQL.
- `api`: controller, HTTP request validation, DTO nhận/trả riêng, RBAC URL, không truy vấn DB.
- `infrastructure`: JDBC, Spring Security, cấu hình Bean, transaction, Bcrypt.
- **Chỉ tạo class đã được gọi bởi endpoint chạy thật.** Mở rộng theo nghiệp vụ, không theo số bảng.

## 2. Chức năng hiện có (mẫu hoạt động cho cả 4 vai trò)

| Vai trò | Endpoint | Chức năng |
|---|---|---|
| Public | `GET /api/public/branches` | Chi nhánh hoạt động |
| Public | `GET /api/public/vehicles/available?branchId=1&from=2027-01-05T08:00:00&to=2027-01-06T08:00:00` | Xe trống theo lịch |
| Public | `POST /api/public/register` | Đăng ký bằng SĐT, BCrypt |
| Customer | `GET /api/customer/bookings` | Đơn của chính tài khoản |
| Customer | `POST /api/customer/bookings/holds` | Giữ xe 10 phút theo cấu hình, transaction + khóa xe |
| Staff | `GET /api/staff/kyc/pending?branchId=1` | KYC khách có đơn tại chi nhánh được phân công |
| Staff | `POST /api/staff/kyc/{customerId}/approve?branchId=1` | Duyệt KYC đủ CCCD/GPLX/hình ảnh |
| Manager | `GET /api/manager/fines?branchId=1` | Xem phạt nguội thuộc chi nhánh |
| Manager | `POST /api/manager/fines` | Ghi nhận khoản phạt đã xác minh (không gửi SMS giả) |
| Admin | `GET /api/admin/branches` | Xem toàn bộ chi nhánh |
| Admin | `POST /api/admin/branches` | Tạo chi nhánh |
| Admin | `POST /api/admin/employees` | Tạo Staff hoặc Manager và phân công chi nhánh |
| Public | `GET /actuator/health` | Health check |

**Chưa triển khai:** thanh toán thật, JWT, SMS, gửi OTP, check-in/out, cho thuê tại quầy, các chức năng còn lại trong 41 chức năng FE. Không có class rỗng cho các chức năng chưa làm.

## 3. Cách mở bằng IntelliJ

1. File → Open → chọn thư mục chứa `pom.xml`.
2. Trust Project, đợi Maven tải dependencies (lần đầu cần Internet).
3. File → Project Structure → **Project SDK = Java 17**.
4. Settings → Build, Execution, Deployment → Build Tools → Maven → Runner → **JRE = Java 17**.
5. Dùng MySQL 8+, chạy `database/01_TN_DRIVE_21_TABLES.sql` để tạo DB mới `tn_drive_gon_v3`.
   Nếu DB hiện tại vẫn là `tn_drive_gon_v2`, hãy sao lưu rồi chạy SQL migration thay vì tạo mới.
6. Run → Edit Configurations → Environment variables:
   `DB_URL=jdbc:mysql://localhost:3306/tn_drive_gon_v3?connectionTimeZone=Asia/Ho_Chi_Minh`
   `DB_USERNAME=root` và `DB_PASSWORD=...`.
7. Chạy `src/main/java/tndrive/TnDriveApplication.java`.
8. Kiểm tra `http://localhost:8080/actuator/health`.

Chạy test/build bằng Maven tool window của IntelliJ hoặc Terminal: `mvn clean test`, `mvn spring-boot:run` (khi Maven đã cài trong PATH).

### Tạo tài khoản Admin lần đầu (không có password mặc định)

Thêm ENV **một lần duy nhất** khi khởi động trên CSDL đã tạo:
- `BOOTSTRAP_ADMIN_PHONE=0901234567`
- `BOOTSTRAP_ADMIN_PASSWORD=<mật khẩu mạnh ít nhất 12 ký tự>`

Chương trình chỉ thêm Admin nếu database CHƯA có admin. Sau lần đầu, gỡ 2 ENV này rồi khởi động lại.
Khi đã có Admin, gọi `POST /api/admin/branches` để tạo chi nhánh; tiếp tục `POST /api/admin/employees` để tạo Staff/Manager.
Tạo Customer bằng `POST /api/public/register`.

### Cách test API bằng IntelliJ HTTP Client

Xem `api-test.http` (sửa số điện thoại, mật khẩu, mã chi nhánh theo dữ liệu thật).

## 4. Lưu ý Security và nghiệp vụ

- Project hiện dùng **HTTP Basic + BCrypt + role-based access** để dễ thử nghiệm 4 vai trò. Chỉ dùng HTTPS và hạn chế trong môi trường phát triển. Để tích hợp Next.js production nên thay bằng JWT/BFF hoặc session cookie an toàn, cơ chế CSRF tương ứng.
- API Staff/Manager còn kiểm tra nhân viên có trong `nhan_su_chi_nhanh` (chỉ xác thực vai trò là **chưa đủ**).
- Khi giữ xe, transaction khóa dòng `xe` để tránh giữ trùng; kiểm tra lịch bảo dưỡng và thời gian đệm. Một khách giữ chỗ chưa đồng nghĩa đã thanh toán.
- Sau Check-out: đơn `hoan_thanh`, hậu kiểm phạt nguội ở `don_thue.trang_thai_ra_soat_phat_nguoi`, khoản tiền đã xác minh ở `phi_phat_sinh`.
- API phạt nguội chỉ **ghi nhận dữ liệu do Manager khai đã kiểm tra**; chưa thể tự xác minh vi phạm qua hệ thống CSGT, chưa gửi SMS tự động.
- Không cho phép tự đăng ký Staff/Manager/Admin qua endpoint công khai.
- Cấu trúc SQL có 21 bảng; chỉ map/truy vấn những bảng cần cho API đang triển khai.

## 5. Khi triển khai 41 chức năng

Thêm `application/usecase` khi xuất hiện nghiệp vụ mới, khai báo `application/port` nếu cần giao tiếp ngoài, tạo `infrastructure/persistence` adapter và Controller theo role. Ví dụ:
- Customer: đặt xe, dịch vụ, voucher, giỏ xe, đánh giá.
- Staff: tạo đơn trực tiếp tại quầy, duyệt KYC, giao/nhận xe.
- Manager: duyệt hóa đơn, hậu kiểm, SMS qua Port/Adapter, blacklist chi nhánh.
- Admin: danh mục, quản lý tài khoản, bảng giá, cấu hình hệ thống.

Không chuyển `domain` hoặc `application` sang phụ thuộc trực tiếp Spring/JDBC. Không chia DB theo role.

## 6. Mức độ kiểm thử bản đóng gói

- Đã dùng `javac --release 17` để kiểm tra trực tiếp tất cả class Domain/Application.
- Đã kiểm tra SQL 21 bảng và file ZIP.
- **Chưa chạy được `mvn test`/`mvn package` hoặc test integration với MySQL** tại môi trường tạo file vì không có Maven và không truy cập được Maven Central. Hãy chạy trong IntelliJ; không coi đây là backend production đã kiểm thử đầy đủ.
