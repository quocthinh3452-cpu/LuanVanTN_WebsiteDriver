package tndrive.api.staff;
import tndrive.application.usecase.RentalDocuments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.BookingUseCases;
import tndrive.domain.RentalPeriod;
import java.time.*;
import java.math.*;
import java.util.*;
@RestController
@RequestMapping("/api/staff/walk-in")
public class WalkInController {
    private final JdbcTemplate jdbc;private final BookingUseCases bookings;
    public WalkInController(JdbcTemplate jdbc,BookingUseCases bookings){this.jdbc=jdbc;this.bookings=bookings;}
    public record Request(String name,String phone,long vehicleId,LocalDateTime from,LocalDateTime to,String service,
        String ccid,String license,String licenseClass,LocalDate expiry,String front,String back,String licensePhoto,String method,boolean agreed,String terms,boolean depositPaid,BigDecimal confirmedDeposit){}
    @PostMapping @Transactional
    public Map<String,Object> create(Authentication auth,@RequestBody Request r){
        if(r.from()==null||r.to()==null||r.name()==null||r.phone()==null||!r.phone().matches("0[0-9]{9}")||r.ccid()==null||!r.ccid().matches("[0-9]{12}")||r.license()==null||!r.license().matches("[A-Za-z0-9]{6,20}")||r.expiry()==null||r.expiry().isBefore(r.to().toLocalDate())||r.licenseClass()==null||!Set.of("B","B1","B2","C1","C","D","D1","D2","E").contains(r.licenseClass())||!r.depositPaid()||r.method()==null||!Set.of("tien_mat","chuyen_khoan").contains(r.method())||r.service()==null||!Set.of("self","driver").contains(r.service()))throw new IllegalArgumentException("Thông tin đơn tại quầy không hợp lệ");
        for(String url:List.of(Objects.toString(r.front(),""),Objects.toString(r.back(),""),Objects.toString(r.licensePhoto(),"")))if(!url.startsWith("https://")||!url.contains("/tndrive/kyc/")||url.length()>500)throw new IllegalArgumentException("Cần đủ ảnh KYC đã tải lên");
        var access=jdbc.queryForList("SELECT x.ma_chi_nhanh FROM xe x JOIN nhan_su_chi_nhanh n USING(ma_chi_nhanh) JOIN tai_khoan t USING(ma_tai_khoan) WHERE x.ma_xe=? AND t.so_dien_thoai=? AND n.dang_lam_viec=1",r.vehicleId(),auth.getName());
        if(access.isEmpty())throw new SecurityException("Xe ngoài chi nhánh phụ trách");
        var customers=jdbc.queryForList("SELECT ma_tai_khoan,ho_ten FROM tai_khoan WHERE so_dien_thoai=? AND vai_tro='khach_hang' AND trang_thai='hoat_dong' FOR UPDATE",r.phone());
        if(customers.isEmpty())throw new IllegalArgumentException("Khách cần đăng ký tài khoản hoạt động trước khi lập đơn tại quầy");
        var customer=customers.get(0);long userId=((Number)customer.get("ma_tai_khoan")).longValue();
        if(!customer.get("ho_ten").toString().trim().equalsIgnoreCase(r.name().trim()))throw new IllegalArgumentException("Họ tên không khớp tài khoản");
        var period=new RentalPeriod(r.from(),r.to());var hold=bookings.hold(r.phone(),r.vehicleId(),period);
        BigDecimal total=hold.total(),deposit=hold.deposit();
        if("driver".equals(r.service())){
            // Keep the existing quoted driver price; no add-on selection in the walk-in form.
            BigDecimal driver=BigDecimal.valueOf(350000).multiply(BigDecimal.valueOf(period.roundedDays()));total=total.add(driver);
            int percent=jdbc.queryForObject("SELECT phan_tram_coc FROM cau_hinh_he_thong WHERE ma_cau_hinh=1",Integer.class);
            deposit=total.multiply(BigDecimal.valueOf(percent)).divide(BigDecimal.valueOf(100),0,RoundingMode.HALF_UP);
            jdbc.update("UPDATE don_thue SET hinh_thuc='co_tai_xe',tien_tai_xe=?,tong_tien=?,tien_coc=? WHERE ma_don=?",driver,total,deposit,hold.bookingId());
        }
        if(r.confirmedDeposit()==null||deposit.compareTo(r.confirmedDeposit())!=0)throw new IllegalArgumentException("Số tiền cọc thay đổi; vui lòng kiểm tra lại số tiền thực thu");
        RentalDocuments.submit(jdbc,userId,r.ccid(),r.license(),r.licenseClass(),r.expiry(),r.front(),r.back(),r.licensePhoto());
        if(!r.agreed())throw new IllegalArgumentException("Cần xác nhận khách đã đồng ý hợp đồng");
        String body=RentalDocuments.preview(jdbc,hold.bookingId(),r.phone());
        if(r.terms()==null || !RentalDocuments.terms(jdbc,access.get(0).get("ma_chi_nhanh")).equals(r.terms()) || !body.endsWith("\n"+r.terms()+"\n"))
            throw new IllegalArgumentException("Mẫu hợp đồng đã thay đổi. Vui lòng đọc lại trước khi xác nhận.");
        RentalDocuments.save(jdbc,hold.bookingId(),body,"staff:"+jdbc.queryForObject("SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=?",Long.class,auth.getName()));
        jdbc.update("INSERT INTO giao_dich(ma_don,loai_giao_dich,phuong_thuc,so_tien,ma_giao_dich_cong,trang_thai) VALUES(?,'tien_coc',?,?,?,'thanh_cong')",hold.bookingId(),r.method(),deposit,"QUAY-"+hold.bookingId());
        jdbc.update("UPDATE don_thue SET trang_thai='da_coc' WHERE ma_don=?",hold.bookingId());
        return Map.of("bookingId",hold.bookingId(),"total",total,"deposit",deposit);
    }
}
