package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tndrive.application.port.KycPort;
import tndrive.domain.KycCandidate;
import java.util.List;
@Repository
public final class JdbcKycAdapter implements KycPort {
    private final JdbcTemplate jdbc;
    public JdbcKycAdapter(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public List<KycCandidate> listPendingAtBranch(long branchId){
        return jdbc.query("""
            SELECT k.ma_tai_khoan,t.ho_ten,t.so_dien_thoai,k.trang_thai
            FROM ho_so_kyc k JOIN tai_khoan t ON t.ma_tai_khoan=k.ma_tai_khoan
            WHERE k.trang_thai='cho_duyet' AND EXISTS
               (SELECT 1 FROM don_thue d WHERE d.ma_khach_hang=t.ma_tai_khoan AND d.ma_chi_nhanh=? AND d.trang_thai='da_coc' AND DATE(d.ngay_tra)<=k.ngay_het_han_gplx)
            ORDER BY k.ma_tai_khoan
            """,(rs,i)->new KycCandidate(rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4)),branchId);
    }
    @Override public void approve(long customerId,long branchId,String staffPhone){
        if(customerId<=0)throw new IllegalArgumentException("Khách hàng không hợp lệ");
        int updated=jdbc.update("""
            UPDATE ho_so_kyc k SET k.trang_thai='da_duyet', k.ma_nguoi_duyet=
                (SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=?),
                k.ngay_duyet=NOW(),k.ly_do_tu_choi=NULL
            WHERE k.ma_tai_khoan=? AND k.trang_thai IN ('cho_duyet','da_duyet')
              AND k.so_cccd IS NOT NULL AND k.so_gplx IS NOT NULL
              AND k.ngay_het_han_gplx>=CURRENT_DATE()
              AND k.anh_cccd_truoc_url IS NOT NULL AND k.anh_cccd_sau_url IS NOT NULL
              AND k.anh_gplx_url IS NOT NULL
              AND EXISTS (SELECT 1 FROM don_thue d WHERE d.ma_khach_hang=k.ma_tai_khoan AND d.ma_chi_nhanh=? AND d.trang_thai='da_coc' AND DATE(d.ngay_tra)<=k.ngay_het_han_gplx)
            """,staffPhone,customerId,branchId);
        if(updated!=1)throw new IllegalArgumentException("Không đủ hồ sơ, không thuộc chi nhánh hoặc KYC đã xử lý");
    }
}
