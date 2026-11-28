# TN DRIVE — Frontend Next.js bám sát nghiệp vụ (V3.5)

Bộ source thiết kế lại từ tài liệu **nghiệp vụ TN DRIVE** do người dùng cung cấp. Frontend demo gồm **41 chức năng bắt buộc** và **5 màn hình bổ trợ** trên 4 vai trò: Customer (11), Staff (7), Manager (12), Admin (11).

**Giao diện:**
- Customer: website thuê xe kiểu thương mại, header ngang, hero, card xe, trang KYC, lịch sử, checkout.
- Đăng nhập/đăng ký: trang riêng, bố cục chia đôi.
- Staff / Manager / Admin: giao diện quản trị riêng, sidebar dọc, bộ lọc, bảng nghiệp vụ, các form và trạng thái cụ thể.
- Màu chính xanh dương (#1765D5), Navy (#112A48), Roboto, hỗ trợ responsive và thiết kế desktop 1920 × 1200.

## 1. Điều kiện chạy

- Node.js 20.9+ (khuyên dùng Node 22 LTS hoặc phiên bản tương thích).
- npm và trình duyệt Chrome/Edge.
- Kết nối Internet để tải dependency và hiển thị **ảnh minh họa** từ Unsplash.

## 2. Chạy project trên Windows

Giải nén ZIP, mở terminal tại thư mục có **package.json**, chạy:

```powershell
npm install
npm run dev
```

Sau đó truy cập: **http://localhost:3000**

Nếu cổng 3000 đang sử dụng:

```powershell
npm run dev -- -p 3001
```

Kiểm tra TypeScript và kiểm thử quy tắc thuần:

```powershell
npm run typecheck
npm run test:rules
npm run build
```

Nếu chạy lần đầu gặp lỗi PowerShell script policy, mở **Command Prompt** trong thư mục dự án và thử lại các lệnh npm.

## 3. Các URL chính

| Phân hệ | Trang |
|---|---|
| Khách hàng | http://localhost:3000 |
| Tìm xe | http://localhost:3000/customer/tim-xe |
| Đặt xe | http://localhost:3000/customer/dat-xe |
| Đặt nhanh | http://localhost:3000/customer/dat-xe-nhanh |
| Đơn thuê | http://localhost:3000/customer/don-thue |
| KYC | http://localhost:3000/customer/ho-so-kyc |
| Nhân viên | http://localhost:3000/staff/tong-quan |
| Quản lý chi nhánh | http://localhost:3000/manager/tong-quan |
| Admin | http://localhost:3000/admin/tong-quan |

Chuyển vai trò qua thanh **DEMO · 41 NGHIỆP VỤ** trên đầu trang. Chuyển nhanh chỉ là tính năng demo dành cho người đánh giá, **không phải kiểm soát phân quyền bảo mật**.

## 4. Tài khoản demo

| Vai trò | Số điện thoại | Mật khẩu |
|---|---|---|
| Customer | 0901234567 | 123456 |
| Staff | 0902222222 | 123456 |
| Manager | 0903333333 | 123456 |
| Admin | 0904444444 | 123456 |

Ngoài ra có tài khoản nhân viên/khách hàng mẫu để thao tác.
Bản demo có chức năng đăng ký và thêm tài khoản; thông tin lưu trong `localStorage` của trình duyệt.

## 5. Kịch bản test liên hoàn

Tình huống có sẵn:
- `TN-1001`: Đã đặt cọc, chờ nhân viên **duyệt KYC**.
- `TN-1002`: Đã duyệt KYC, chờ **Check-in**.
- `TN-1003`: Đang thuê, chờ **Check-out**.
- `TN-1005`: Đã hoàn thành đơn thuê, hậu kiểm đang theo dõi; khách đánh giá được ngay, Manager vẫn quản lý phạt nguội độc lập.
- `TN-1004`: Hoàn thành, cho phép khách **đánh giá**.
- `TN-1006`: Đang giữ chỗ tạm, có hạn chờ thanh toán.

Kiểm thử chuỗi:
1. Customer → Tìm xe → chọn xe trống và thời gian phù hợp.
2. Chọn tự lái/có tài xế, phụ kiện và mã `TNDWELCOME` hoặc `BINTAN50` theo chi nhánh.
3. Tạo đơn giữ chỗ → Payment → bấm **Mô phỏng thanh toán thành công** để ghi nhận cọc 30%.
4. Customer → Hồ sơ KYC → cung cấp CCCD/GPLX (demo chỉ lưu tên file và phần số đã che).
5. Staff → Thẩm định KYC → duyệt. 
6. Manager → Phân công nhân viên, tài xế nếu cần.
7. Staff → Check-in: ghi km/nhiên liệu/ảnh, xác nhận thu **70%**, mã OTP demo `123456`.
8. Staff → Check-out: ghi km/trả thực tế, tính phí trễ/vượt km/hỏng và hoàn tiền trả sớm; chốt quyết toán.
9. Manager → Hóa đơn → Rà soát phạt nguội, kết thúc đơn và xuất chứng từ TXT demo.
10. Customer → Lịch sử → Đánh giá đơn hoàn thành; Manager → Phản hồi khách hàng.

## 6. Nguyên tắc nghiệp vụ chính

| Quy tắc | Frontend demo |
|---|---|
| Cọc 30%, thu 70% khi giao xe | Có |
| Giữ xe mặc định 10 phút (cấu hình 5–30 phút) | Có |
| Lọc xe trùng lịch, vệ sinh, bảo dưỡng và chi nhánh ngưng | Có (cục bộ) |
| Trùng biển số, tài khoản, Voucher | Có |
| KYC thiếu CCCD/GPLX → không duyệt | Có |
| Check-in chỉ khi KYC đã duyệt | Có |
| Check-in cần thu 70%, ảnh xe và OTP | Có (OTP giả lập 123456) |
| Check-out không nhận km âm / km nhỏ hơn lúc giao | Có |
| Phí trả trễ, vượt km, hư hỏng, hoàn tiền trả sớm | Có (mức tiền minh họa) |
| Khóa xe bảo dưỡng khỏi trang tìm kiếm | Có |
| Quản lý chỉ xử lý chi nhánh phụ trách | Có trong giao diện nghiệp vụ, chưa có ủy quyền server |
| Admin chỉnh tham số vận hành, voucher chung và blacklist | Có |
| Gemini API, MoMo/VNPay, SMS, chữ ký số | **Chưa tích hợp thật** |

## 7. Cấu trúc source

```text
TN-DRIVE-NEXTJS-BUSINESS-V3/
├─ package.json
├─ tsconfig.json
├─ next.config.ts
├─ README.md
├─ PHAN_TICH_NGHIEP_VU.md
├─ KIEM_THU.md
├─ DANH_SACH_41_CHUC_NANG.csv
├─ scripts/
│  └─ check-business.cjs
└─ src/
   ├─ app/
   │  ├─ layout.tsx
   │  ├─ globals.css
   │  └─ [[...route]]/page.tsx
   ├─ lib/
   │  ├─ types.ts       # Các thực thể nghiệp vụ
   │  ├─ screens.ts     # 41 chức năng và 5 màn hình phụ
   │  ├─ rules.ts       # Tính tiền, kiểm tra xe trống, voucher, thời gian
   │  └─ seed.ts        # Dữ liệu giả lập
   └─ components/
      ├─ App.tsx        # Route và hai layout public/internal
      ├─ Auth.tsx       # Đăng nhập/đăng ký riêng
      ├─ Customer.tsx   # Website và giao dịch thuê xe
      ├─ Internal.tsx   # Nghiệp vụ Staff/Manager/Admin
      ├─ Store.tsx      # localStorage demo
      ├─ UI.tsx         # Component dùng chung
      └─ time.ts
```

## 8. Giới hạn và lưu ý an toàn

**Đây là frontend prototype**, không phải hệ thống thuê xe production:

- Tài khoản và mật khẩu demo lưu cục bộ, **không** có backend bảo mật và phân quyền thật.
- Dữ liệu từ nhiều tab hoặc máy khác nhau **không đồng bộ**. Khóa xe 10 phút chỉ là mô phỏng giao diện, không thể chống tranh chấp hai khách đồng thời ở quy mô thật.
- Mã OTP `123456` là demo, không gửi SMS.
- MoMo/VNPay, Gemini API, gửi email, hóa đơn điện tử, hợp đồng PDF có giá trị pháp lý, upload hồ sơ và chữ ký điện tử **chưa có tích hợp thật**.
- Ảnh giấy tờ **không tải lên máy chủ**, frontend chỉ lưu tên tệp và số định danh đã che. Không nhập CCCD thật khi demo.
- Không lưu API Key Gemini vào frontend; API Key thật phải nằm ở backend, dùng biến môi trường.
- Hình xe dùng ảnh Unsplash minh họa, **không đảm bảo đúng mẫu xe**.
- Doanh thu, phí, nhân viên, địa chỉ bãi và giá trong demo đều là dữ liệu mô phỏng.

## 9. Tiếp tục chỉnh giao diện

Bạn có thể gửi ảnh màn hình từng route để yêu cầu đổi layout, thêm trường, đổi sidebar hoặc cải tiến bố cục. Sau khi chốt frontend mới chuyển sang Figma 1920×1200. Dùng chức năng **Đặt lại demo** ở thanh trên cùng để khôi phục dữ liệu mẫu.

**Đọc tiếp:** `PHAN_TICH_NGHIEP_VU.md` và `KIEM_THU.md`.


## 7. V3.5 — Hậu kiểm phạt nguội tách khỏi vòng đời đơn

- `Staff /staff/thu-hoi`: Khi xác nhận đã nhận xe và quyết toán, đơn được `completed`, xe `cleaning`, trạng thái hậu kiểm `dang_theo_doi`.
- `Customer /customer/don-thue`: Thấy đơn `Hoàn thành` và nút đánh giá dù Manager còn rà soát; khách cũng có thể xem trạng thái hậu kiểm đang theo dõi.
- `Manager /manager/hoa-don`: Phát hành chứng từ tiền thuê ngay sau Check-out. Theo dõi hậu kiểm riêng, ghi phạt nguội đã xác minh với mã thông báo, thời điểm vi phạm, số tiền, link HTTPS chứng cứ; xác nhận khoản thu riêng.
- Cấu trúc demo `db.phiPhatSinh` tương ứng bảng SQL `phi_phat_sinh`. Một khoản chỉ được tạo khi xác nhận có vi phạm và phải liên kết `bookingId`. Không cộng khoản phạt chưa thu vào doanh thu tiền thuê.
- `Store.tsx` sẽ nâng dữ liệu localStorage cũ: đơn `pending-fine-review` có biên bản Check-out hoàn tất chuyển sang `completed`; dữ liệu người dùng/Blacklist giữ nguyên.
- MySQL SQL đi kèm là thiết kế backend, frontend **chưa kết nối DB**. Vui lòng xem `HUONG_DAN_UPGRADE_V3_5.md`.
