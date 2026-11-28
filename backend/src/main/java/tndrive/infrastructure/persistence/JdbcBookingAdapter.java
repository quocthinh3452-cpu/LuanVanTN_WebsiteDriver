package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tndrive.application.port.BookingPort;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import tndrive.domain.RentalPeriod;
import java.util.List;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.sql.Statement;
@Repository
public final class JdbcBookingAdapter implements BookingPort {
    private final JdbcTemplate jdbc;
    public JdbcBookingAdapter(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public List<Booking> findCustomerBookings(String phone){
        return jdbc.query("""
            SELECT d.ma_don,d.ma_xe,d.trang_thai,d.ngay_nhan,d.ngay_tra,d.tong_tien,d.trang_thai_ra_soat_phat_nguoi
            FROM don_thue d JOIN tai_khoan a ON a.ma_tai_khoan=d.ma_khach_hang
            WHERE a.so_dien_thoai=? ORDER BY d.ngay_dat DESC
            """,(rs,i)->new Booking(rs.getLong("ma_don"),rs.getLong("ma_xe"),rs.getString("trang_thai"),
            rs.getTimestamp("ngay_nhan").toLocalDateTime(),rs.getTimestamp("ngay_tra").toLocalDateTime(),
            rs.getBigDecimal("tong_tien"),rs.getString("trang_thai_ra_soat_phat_nguoi")),phone);
    }
    @Override @Transactional public HoldReceipt createHold(String phone,long vehicleId,RentalPeriod p){
        // A vehicle row lock serializes simultaneous hold requests across app instances on MySQL InnoDB.
        var vehicles=jdbc.query("""
            SELECT x.ma_xe,x.ma_chi_nhanh,x.gia_theo_ngay
            FROM xe x JOIN chi_nhanh b ON b.ma_chi_nhanh=x.ma_chi_nhanh
            WHERE x.ma_xe=? AND x.trang_thai='san_sang' AND b.trang_thai='hoat_dong' FOR UPDATE
            """,(rs,i)->new Object[]{rs.getLong(1),rs.getLong(2),rs.getBigDecimal(3)},vehicleId);
        if(vehicles.isEmpty()) throw new IllegalArgumentException("Xe không khả dụng");
        Object[] v=vehicles.get(0);
        long customerId=jdbc.queryForObject("SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=? AND vai_tro='khach_hang' AND trang_thai='hoat_dong'",Long.class,phone);
        var cfg=jdbc.queryForMap("SELECT giu_cho_phut,phan_tram_coc,dem_ve_sinh_phut FROM cau_hinh_he_thong WHERE ma_cau_hinh=1");
        int holdMinutes=((Number)cfg.get("giu_cho_phut")).intValue();
        int depositPercent=((Number)cfg.get("phan_tram_coc")).intValue();
        int buffer=((Number)cfg.get("dem_ve_sinh_phut")).intValue();
        Integer reserved=jdbc.queryForObject("""
            SELECT COUNT(*) FROM don_thue d WHERE d.ma_xe=?
            AND (d.trang_thai IN ('da_coc','da_xac_nhan','dang_thue')
                 OR (d.trang_thai='cho_coc' AND d.gio_giu_cho_den>NOW()))
            AND ? < DATE_ADD(d.ngay_tra,INTERVAL ? MINUTE)
            AND ? > DATE_SUB(d.ngay_nhan,INTERVAL ? MINUTE)
            """,Integer.class,vehicleId,p.start(),buffer,p.end(),buffer);
        Integer maintenance=jdbc.queryForObject("""
            SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=?
             AND trang_thai IN ('du_kien','dang_lam') AND bat_dau<? AND ket_thuc>?
            """,Integer.class,vehicleId,p.end(),p.start());
        if((reserved!=null && reserved>0)||(maintenance!=null && maintenance>0))
            throw new IllegalArgumentException("Khoảng thời gian đã có lịch giữ xe hoặc bảo dưỡng");
        var total=((BigDecimal)v[2]).multiply(BigDecimal.valueOf(p.roundedDays()));
        var deposit=total.multiply(BigDecimal.valueOf(depositPercent)).divide(BigDecimal.valueOf(100),0,java.math.RoundingMode.HALF_UP);
        var expires=LocalDateTime.now().plusMinutes(holdMinutes);
        var keys=new GeneratedKeyHolder();
        jdbc.update(c->{var ps=c.prepareStatement("""
            INSERT INTO don_thue (ma_khach_hang,ma_xe,ma_chi_nhanh,ngay_nhan,ngay_tra,
              gio_giu_cho_den,tien_thue_xe,tien_tai_xe,tien_dich_vu,tien_giam_gia,
              tong_tien,tien_coc,trang_thai)
            VALUES (?,?,?,?,?,?,?,0,0,0,?,?,'cho_coc')
            """,Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1,customerId);ps.setLong(2,vehicleId);ps.setLong(3,(long)v[1]);
            ps.setObject(4,p.start());ps.setObject(5,p.end());ps.setObject(6,expires);
            ps.setBigDecimal(7,total);ps.setBigDecimal(8,total);ps.setBigDecimal(9,deposit);
            return ps;},keys);
        return new HoldReceipt(keys.getKey().longValue(),total,deposit,expires);
    }
}
