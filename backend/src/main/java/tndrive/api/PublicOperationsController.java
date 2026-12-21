package tndrive.api;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController
@RequestMapping("/api/public/operations")
public class PublicOperationsController {
    private final JdbcTemplate jdbc;
    public PublicOperationsController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @GetMapping("/fees")
    public tndrive.application.usecase.BranchFeePolicy fees(@RequestParam("branchId") long branchId) {
        if (jdbc.queryForList("SELECT ma_chi_nhanh FROM chi_nhanh WHERE ma_chi_nhanh=? AND trang_thai='hoat_dong'",branchId).isEmpty())
            throw new IllegalArgumentException("Không tìm thấy chi nhánh đang hoạt động");
        return tndrive.application.usecase.BranchFeePolicy.load(jdbc,branchId,false);
    }

    @GetMapping public Map<String,Object> config(){
        var settings = jdbc.queryForMap("""
                SELECT giu_cho_phut holdMinutes, dem_ve_sinh_phut cleaningBufferMinutes,
                       dat_truoc_tu_lai_gio selfLeadHours, dat_truoc_co_tai_xe_gio driverLeadHours,
                       thue_toi_thieu_gio minRentalHours, phan_tram_coc depositPercent,
                       km_moi_ngay kmPerDay, nguong_hoan_gio refundEarlyHours, hoan_moi_gio earlyRefundPerHour
                FROM cau_hinh_he_thong WHERE ma_cau_hinh=1
                """);
        var hours = new LinkedHashMap<String,String>();
        jdbc.query("SELECT ma_chi_nhanh, gio_hoat_dong FROM chi_nhanh WHERE trang_thai='hoat_dong'",
                rs -> { hours.put("b" + rs.getLong(1), rs.getString(2)); });
        settings.put("branchHours", hours);
        var ai=jdbc.queryForMap("SELECT mo_hinh_chatbot model,chatbot_bat enabled FROM cau_hinh_he_thong WHERE ma_cau_hinh=1");
        var banner=jdbc.queryForList("SELECT tieu_de heading,mo_ta subtitle,anh_banner_url image,dang_hien enabled FROM banner ORDER BY thu_tu,ma_banner LIMIT 1");
        var vouchers=jdbc.queryForList("SELECT CONCAT('vc',ma_voucher) id,ma_code code,IF(ma_chi_nhanh IS NULL,'global','branch') `scope`,COALESCE(CONCAT('b',ma_chi_nhanh),'') branchId,IF(kieu_giam='phan_tram','percent','fixed') type,gia_tri value,giam_toi_da maxDiscount,don_toi_thieu minSpend,COALESCE(so_luot_toi_da,4294967295) quota,so_luot_da_dung used,DATE_FORMAT(ngay_bat_dau,'%Y-%m-%dT%H:%i:%s') `start`,DATE_FORMAT(ngay_ket_thuc,'%Y-%m-%dT%H:%i:%s') `end`,dang_ap_dung active FROM voucher WHERE dang_ap_dung=1 AND ngay_ket_thuc>=NOW()");
        var services=jdbc.queryForList("SELECT ten_dich_vu name,don_gia price,don_vi unit FROM dich_vu WHERE dang_ap_dung=1 ORDER BY ma_dich_vu");
        return Map.of("services",services,"settings",settings,"ai",ai,"banner",banner.isEmpty()?Map.of("heading","","subtitle","","image","","enabled",false):banner.get(0),"vouchers",vouchers);
    }
}
