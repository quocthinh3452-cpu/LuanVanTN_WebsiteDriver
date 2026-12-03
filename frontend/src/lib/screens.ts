import type { Role, Screen } from "./types";
const make=(slug:string,title:string,view:Screen["view"],subtitle:string,required=true):Screen=>({slug,title,view,subtitle,required});
export const ROLE_NAMES:Record<Role,string>={customer:"Khách hàng",staff:"Nhân viên",manager:"Quản lý chi nhánh",admin:"Quản trị hệ thống"};
export const SCREENS:Record<Role,Screen[]>= {
customer:[
make("trang-chu","Trang chủ","home","Tìm và đặt xe nhanh chóng cùng TN DRIVE",false),
make("dang-ky","Đăng ký tài khoản","auth","Tạo tài khoản bằng số điện thoại chính chủ"),
make("dang-nhap","Đăng nhập hệ thống","auth","Truy cập tài khoản bằng số điện thoại và mật khẩu"),
make("ho-so","Thông tin tài khoản","profile","Xem thông tin và đổi mật khẩu",false),
make("ho-so-kyc","Thông tin cá nhân & KYC","profile","Xác minh CCCD và giấy phép lái xe"),
make("tim-xe","Tìm xe trống theo lịch","search","Lọc xe theo bãi nhận, thời gian và nhu cầu"),
make("tro-ly-ai","Tư vấn cùng trợ lý AI","chat","Gợi ý dòng xe theo nhu cầu và ngân sách"),
make("dat-xe","Đặt xe tự lái / có tài xế","booking","Chọn dịch vụ, phụ kiện và áp dụng voucher"),
make("thanh-toan-coc","Thanh toán cọc 30%","payment","Thanh toán trong thời gian giữ chỗ 10 phút"),
make("don-thue","Kết quả & lịch sử đơn thuê","history","Theo dõi trạng thái đơn, số tiền cọc và hợp đồng"),
make("chi-nhanh","Thông tin chi nhánh","branches","Địa điểm, hotline, bản đồ và xe tại từng bãi"),
make("dat-xe-nhanh","Đặt xe nhanh cho khách vãng lai","quick","Giữ xe với số điện thoại và ảnh GPLX"),
make("danh-gia","Đánh giá sau chuyến đi","review","Chấm sao và gửi phản hồi sau khi hoàn thành"),
make("chi-tiet-xe","Chi tiết phương tiện","detail","Thông số xe và lịch thuê",false)
],
staff:[
make("dang-nhap","Đăng nhập nhân viên","auth","Truy cập không gian vận hành bãi xe"),
make("tong-quan","Tổng quan ca làm việc","dashboard","Lịch giao nhận và đơn cần xử lý",false),
make("ho-so","Thông tin cá nhân","profile","Cập nhật liên lạc và mật khẩu"),
make("lich-lam-viec","Lịch làm việc & nhiệm vụ","simple","Lịch Check-in, Check-out và phân công"),
make("tham-dinh-kyc","Thẩm định KYC khách hàng","kyc-review","Kiểm tra CCCD, GPLX và duyệt đơn"),
make("ban-giao","Bàn giao xe (Check-in)","checkin","Ghi nhận hiện trạng, thu 70% và xác thực OTP"),
make("thu-hoi","Thu hồi xe (Check-out)","checkout","Tính phụ phí, quyết toán và bàn giao hồ sơ hậu kiểm"),
make("cap-nhat-xe","Cập nhật tình trạng xe","vehicle-condition","Km, nhiên liệu, vệ sinh và bảo trì")
],
manager:[
make("dang-nhap","Đăng nhập quản lý","auth","Điều hành hoạt động tại chi nhánh"),
make("tong-quan","Tổng quan chi nhánh","dashboard","Số đơn, doanh thu, đội xe và lịch giao nhận",false),
make("ho-so","Thông tin tài khoản","profile","Xem thông tin và đổi mật khẩu",false),
make("nhan-vien","Nhân viên & phân ca","shift","Lập ca trực và tránh trùng lịch"),
make("phan-cong","Phân công nhiệm vụ & tài xế","assignment","Điều phối nhân sự theo đơn đã duyệt KYC"),
make("thong-tin-chi-nhanh","Thông tin chi nhánh","simple","Giờ mở cửa, hotline và ảnh chi nhánh"),
make("xe-chi-nhanh","Quản lý xe chi nhánh","fleet","Thêm xe, cập nhật biển số, giá và ảnh"),
make("bao-duong","Lịch bảo dưỡng","maintenance","Khóa lịch xe để bảo trì và sửa chữa"),
make("hoa-don","Quản lý hóa đơn","invoices","Rà soát hậu kiểm phạt nguội và phát hành chứng từ"),
make("doanh-thu","Doanh thu chi nhánh","finance","Đối soát cọc 30%, tiền thuê 70% và phụ phí"),
make("voucher","Voucher chi nhánh","voucher","Khuyến mãi chỉ áp dụng tại bãi phụ trách"),
make("phu-phi","Phụ phí & bồi thường","fees","Quy tắc phí trễ, vượt km và hư hỏng"),
make("danh-gia","Phản hồi & Blacklist chi nhánh","feedback","Trả lời đánh giá và quản lý blacklist của chi nhánh"),
make("bao-cao","Báo cáo chi nhánh","report","Hiệu suất khai thác xe và doanh thu")
],
admin:[
make("dang-nhap","Đăng nhập quản trị","auth","Quyền truy cập cấp cao"),
make("tong-quan","Tổng quan toàn hệ thống","dashboard","Tình hình vận hành trên mọi chi nhánh",false),
make("ho-so","Thông tin tài khoản","profile","Xem thông tin và đổi mật khẩu",false),
make("chi-nhanh","Quản lý chi nhánh","branch-admin","Tạo, tạm ngưng và phân bổ quản lý chi nhánh"),
make("tai-khoan","Tài khoản & phân quyền","staff-admin","Cấp phát, điều chỉnh vai trò và khóa tài khoản"),
make("danh-muc","Danh mục dùng chung","catalog","Hãng xe, nhóm xe và dịch vụ"),
make("doi-xe","Giám sát & điều chuyển xe","fleet","Quản lý phương tiện giữa các chi nhánh"),
make("blacklist","Blacklist toàn hệ thống","blacklist","Tổng hợp blacklist từ mọi chi nhánh và thao tác tập trung"),
make("cau-hinh","Tham số vận hành","settings","Đệm vệ sinh, thời gian giữ cọc và kilomet"),
make("chatbot","Cấu hình Chatbot AI","ai","Kịch bản tư vấn, mô hình và kết nối"),
make("banner","Banner & trang chủ","banner","Nội dung chiến dịch trên website"),
make("voucher","Voucher toàn hệ thống","voucher","Phát hành và kiểm soát mã dùng chung"),
make("bao-cao","Báo cáo toàn hệ thống","report","So sánh doanh thu và hiệu suất các chi nhánh")
]};
export const countRequired=Object.values(SCREENS).reduce((a,bs)=>a+bs.filter(b=>b.required).length,0);
