package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tndrive.application.port.FinePort;
import tndrive.domain.Fine;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.sql.Statement;
import com.fasterxml.jackson.databind.ObjectMapper;
@Repository
public final class JdbcFineAdapter implements FinePort {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    public JdbcFineAdapter(JdbcTemplate jdbc,ObjectMapper mapper){this.jdbc=jdbc;this.mapper=mapper;}
    @Override public List<Fine> list(long branchId){
        return jdbc.query("""
            SELECT p.ma_khoan_phi,p.ma_don,p.ma_thong_bao_phat,p.so_tien,p.trang_thai_thu,p.thoi_gian_vi_pham
            FROM phi_phat_sinh p JOIN don_thue d ON d.ma_don=p.ma_don
            WHERE p.loai_phi='phat_nguoi' AND d.ma_chi_nhanh=? ORDER BY p.ma_khoan_phi DESC
            """,(rs,i)->new Fine(rs.getLong(1),rs.getLong(2),rs.getString(3),rs.getBigDecimal(4),rs.getString(5),
                 rs.getTimestamp(6)==null?null:rs.getTimestamp(6).toLocalDateTime()),branchId);
    }
    @Override @Transactional public long registerVerifiedFine(long branchId,long bookingId,String managerPhone,
             String noticeCode,LocalDateTime violationAt,BigDecimal amount,String reason,String evidenceUrl){
        var rows=jdbc.query("""
            SELECT trang_thai,ngay_nhan,ngay_tra FROM don_thue
            WHERE ma_don=? AND ma_chi_nhanh=? FOR UPDATE
            """,(rs,i)->new Object[]{rs.getString(1),rs.getTimestamp(2).toLocalDateTime(),
            rs.getTimestamp(3).toLocalDateTime()},bookingId,branchId);
        if(rows.isEmpty() || !"hoan_thanh".equals(rows.get(0)[0]))
            throw new IllegalArgumentException("Chỉ ghi nhận phạt nguội cho đơn đã hoàn thành thuộc chi nhánh");
        // Actual check-in/out timestamps and official notice must be verified by the manager.
        // The reservation interval is NOT sufficient evidence to attribute an official fine.
        String images;
        try { images=mapper.writeValueAsString(List.of(evidenceUrl)); }
        catch(Exception e){throw new IllegalArgumentException("URL bằng chứng không hợp lệ");}
        var keys=new GeneratedKeyHolder();
        jdbc.update(c->{var ps=c.prepareStatement("""
            INSERT INTO phi_phat_sinh (ma_don,loai,loai_phi,so_tien,ly_do,anh_minh_chung_urls,
                 ma_thong_bao_phat,thoi_gian_vi_pham,trang_thai_thu,ma_quan_ly_duyet,da_duyet)
            VALUES (?,'thu_them','phat_nguoi',?,?,?,?,?,'chua_thu',
                (SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=?),1)
            """,Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1,bookingId);ps.setBigDecimal(2,amount);ps.setString(3,reason);
            ps.setString(4,images);ps.setString(5,noticeCode);ps.setObject(6,violationAt);
            ps.setString(7,managerPhone);return ps;},keys);
        jdbc.update("""
            UPDATE don_thue SET trang_thai_ra_soat_phat_nguoi='phat_hien_vi_pham',
              ma_quan_ly_ra_soat=(SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=?),
              ngay_bat_dau_ra_soat=COALESCE(ngay_bat_dau_ra_soat,NOW()),ngay_ket_thuc_ra_soat=NULL
            WHERE ma_don=?
            """,managerPhone,bookingId);
        return keys.getKey().longValue();
    }
}
