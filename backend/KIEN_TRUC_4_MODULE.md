# Thiết kế Clean Architecture cho 4 vai trò

## Các hướng phụ thuộc (bắt buộc)

```text
api/public,customer,staff,manager,admin
           |  (chỉ gọi Application UseCase)
           v
      application/usecase ----> application/port
           |                          ^
           v                          | implements
        domain                   infrastructure/persistence
                                      ^
                                      |
                     infrastructure/config + security
```

`domain` không import Spring/JDBC; `application` không import Spring, SQL hoặc bất kỳ package `infrastructure`/`api`. Adapter implement port, cấu hình DI ở ngoài.

## Phạm vi cho mỗi vai trò

| Module API | Use Case dùng chung | CSDL dùng |
|---|---|---|
| public | CatalogUseCases; AccountUseCases | chi_nhanh, xe, tai_khoan |
| customer | BookingUseCases | don_thue, xe, cau_hinh_he_thong |
| staff | KycUseCases | ho_so_kyc, don_thue, nhan_su_chi_nhanh |
| manager | FineUseCases | phi_phat_sinh, don_thue, nhan_su_chi_nhanh |
| admin | AdminUseCases; AccountUseCases | chi_nhanh, tai_khoan, nhan_su_chi_nhanh |

Phần API có 4 module role và 1 module public; Domain/Application **không chia theo role**, vì entity `don_thue` là cùng một thực thể.

## Chính sách bảo vệ

- Customer chỉ đọc đơn qua SĐT đã xác thực, không nhận customerId tùy ý.
- Staff/Manager chỉ thao tác với chi nhánh được phân công và còn hiệu lực.
- Admin chỉ tạo/đọc chi nhánh, tạo Staff/Manager (không tự cấp role khi đăng ký).
- Mật khẩu BCrypt; không lưu plaintext; API không trả password hash.
- Ghi phạt nguội giữ nguyên `don_thue.trang_thai=hoan_thanh`.
- Khi kiểm thử trên môi trường sản xuất, cần triển khai JWT/session, audit log, rate limit, OTP/SMS provider, kiểm tra thực tế hồ sơ và thông báo phạt. Không triển khai rỗng.
