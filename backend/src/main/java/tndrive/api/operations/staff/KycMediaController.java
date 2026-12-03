package tndrive.api.operations.staff;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.MediaUseCases;
import java.util.*;
@RestController
@RequestMapping("/api/staff/kyc")
public class KycMediaController {
    private final JdbcTemplate jdbc; private final MediaUseCases media;
    public KycMediaController(JdbcTemplate jdbc,MediaUseCases media){this.jdbc=jdbc;this.media=media;}
    @GetMapping("/booking/{bookingId}/images")
    public ResponseEntity<Map<String,String>> images(Authentication auth,@PathVariable long bookingId){
        var rows=jdbc.queryForList("""
            SELECT k.anh_cccd_truoc_url,k.anh_cccd_sau_url,k.anh_gplx_url FROM don_thue d
            JOIN ho_so_kyc k ON k.ma_tai_khoan=d.ma_khach_hang
            JOIN nhan_su_chi_nhanh n ON n.ma_chi_nhanh=d.ma_chi_nhanh AND n.dang_lam_viec=1
            JOIN tai_khoan t ON t.ma_tai_khoan=n.ma_tai_khoan
            WHERE d.ma_don=? AND t.so_dien_thoai=? AND d.trang_thai IN ('da_coc','da_xac_nhan')
            """,bookingId,auth.getName());
        if(rows.isEmpty())throw new SecurityException("Không có quyền xem hồ sơ đơn này");
        Map<String,String> result=new LinkedHashMap<>();var row=rows.get(0);
        String[] fields={"anh_cccd_truoc_url","anh_cccd_sau_url","anh_gplx_url"};String[] keys={"front","back","license"};
        for(int i=0;i<fields.length;i++){
            Object value=row.get(fields[i]);if(value!=null)try{result.put(keys[i],media.signedUrl(value.toString()));}catch(IllegalArgumentException ignored){}
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }
}
