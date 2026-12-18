package tndrive.infrastructure.persistence;
import java.time.ZoneId;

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
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Override
    @Transactional
    public HoldReceipt createHold(String phone, long vehicleId, RentalPeriod p, String voucherCode,boolean driver,List<String> extras) {
        LocalDateTime now = LocalDateTime.now(VN_ZONE);
        var cfg = jdbc.queryForMap(
                "SELECT giu_cho_phut, phan_tram_coc, dem_ve_sinh_phut FROM cau_hinh_he_thong WHERE ma_cau_hinh = 1");
        int holdMinutes = ((Number) cfg.get("giu_cho_phut")).intValue();
        int depositPercent = ((Number) cfg.get("phan_tram_coc")).intValue();
        int buffer = Math.max(0, ((Number) cfg.get("dem_ve_sinh_phut")).intValue());

        var vehicles = jdbc.query("""
        SELECT x.ma_xe, x.ma_chi_nhanh, x.gia_theo_ngay, x.trang_thai
        FROM xe x JOIN chi_nhanh b ON b.ma_chi_nhanh = x.ma_chi_nhanh
        WHERE x.ma_xe = ? AND x.trang_thai <> 'ngung_hoat_dong' AND b.trang_thai = 'hoat_dong' FOR UPDATE
        """, (rs, i) -> new Object[]{rs.getLong(1), rs.getLong(2), rs.getBigDecimal(3), rs.getString(4)}, vehicleId);
        if (vehicles.isEmpty()) throw new IllegalArgumentException("Xe không khả dụng");

        Object[] v = vehicles.get(0);
        String vehicleStatus = String.valueOf(v[3]);
        if ("can_ve_sinh".equals(vehicleStatus) && p.start().isBefore(now.plusMinutes(buffer))) {
            throw new IllegalArgumentException("Xe đang vệ sinh, vui lòng chọn giờ nhận trễ hơn");
        }
        if ("bao_duong".equals(vehicleStatus)) {
            Integer planned = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe = ? AND trang_thai = 'du_kien'", Integer.class, vehicleId);
            Integer inProgress = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe = ? AND trang_thai = 'dang_lam'", Integer.class, vehicleId);
            if (planned == null || planned == 0 || (inProgress != null && inProgress > 0)) {
                throw new IllegalArgumentException("Xe đang bảo dưỡng, chưa thể đặt lịch");
            }
        }

        long customerId = jdbc.queryForObject(
                "SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai = ? AND vai_tro = 'khach_hang' AND trang_thai = 'hoat_dong'",
                Long.class, phone);
        if (jdbc.queryForObject(
                "SELECT COUNT(*) FROM tai_khoan WHERE ma_tai_khoan = ? AND JSON_CONTAINS(COALESCE(blacklist_chi_nhanh, JSON_ARRAY()), JSON_OBJECT('branchId', ?), '$')",
                Integer.class, customerId, "b" + v[1]) > 0) {
            throw new IllegalArgumentException("Tài khoản bị hạn chế tại chi nhánh này");
        }

        LocalDateTime reqStartMinusBuffer = p.start().minusMinutes(buffer);
        LocalDateTime reqEndPlusBuffer = p.end().plusMinutes(buffer);

        Integer reserved = jdbc.queryForObject("""
        SELECT COUNT(*) FROM don_thue d WHERE d.ma_xe = ?
        AND (d.trang_thai IN ('da_coc', 'da_xac_nhan', 'dang_thue')
             OR (d.trang_thai = 'cho_coc' AND d.gio_giu_cho_den > ?))
        AND IF(d.trang_thai = 'dang_thue', GREATEST(d.ngay_tra, ?), d.ngay_tra) > ?
        AND d.ngay_nhan < ?
        """, Integer.class, vehicleId, now, now, reqStartMinusBuffer, reqEndPlusBuffer);
        Integer maintenance = jdbc.queryForObject("""
        SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe = ?
        AND trang_thai IN ('du_kien', 'dang_lam') AND bat_dau < ? AND ket_thuc > ?
        """, Integer.class, vehicleId, p.end(), p.start());
        if ((reserved != null && reserved > 0) || (maintenance != null && maintenance > 0)) {
            throw new IllegalArgumentException("Khoảng thời gian đã có lịch giữ xe hoặc bảo dưỡng");
        }

        var rental = ((BigDecimal) v[2]).multiply(BigDecimal.valueOf(p.roundedDays()));
        var driverFee=BigDecimal.valueOf(driver?350000L:0L).multiply(BigDecimal.valueOf(p.roundedDays()));
        if(extras.size()>50 || extras.stream().distinct().count()!=extras.size())
            throw new IllegalArgumentException("Danh sách dịch vụ không hợp lệ");
        record Line(long id,long units,BigDecimal price){}
        var lines=new java.util.ArrayList<Line>();
        for(String name:extras){
            var matches=jdbc.queryForList("SELECT * FROM dich_vu WHERE ten_dich_vu=? AND dang_ap_dung=1 FOR UPDATE",name);
            if(matches.size()!=1)throw new IllegalArgumentException("Dịch vụ đã thay đổi. Vui lòng tải lại.");
            var item=matches.get(0);
            long units=switch(item.get("don_vi").toString()){
                case "ngay" -> p.roundedDays();
                case "gio" -> (java.time.Duration.between(p.start(),p.end()).toSeconds()+3599)/3600;
                default -> 1L;
            };
            lines.add(new Line(((Number)item.get("ma_dich_vu")).longValue(),units,(BigDecimal)item.get("don_gia")));
        }
        var extraFee=lines.stream().map(l->l.price().multiply(BigDecimal.valueOf(l.units()))).reduce(BigDecimal.ZERO,BigDecimal::add);
        var base=rental.add(driverFee).add(extraFee);
        Long voucherId = null;
        BigDecimal discount = BigDecimal.ZERO;
        if (voucherCode != null && !voucherCode.isBlank()) {
            var vouchers = jdbc.queryForList(
                    "SELECT * FROM voucher WHERE ma_code = ? AND dang_ap_dung = 1 AND ? BETWEEN ngay_bat_dau AND ngay_ket_thuc AND (ma_chi_nhanh IS NULL OR ma_chi_nhanh = ?) FOR UPDATE",
                    voucherCode.trim(), now, v[1]);
            if (vouchers.isEmpty()) throw new IllegalArgumentException("Voucher không hợp lệ tại chi nhánh");
            var voucher = vouchers.get(0);
            voucherId = ((Number) voucher.get("ma_voucher")).longValue();
            if (base.compareTo((BigDecimal) voucher.get("don_toi_thieu")) < 0)
                throw new IllegalArgumentException("Chưa đạt đơn tối thiểu");
            int pending = jdbc.queryForObject(
                    "SELECT COUNT(*) FROM don_thue WHERE ma_voucher = ? AND trang_thai = 'cho_coc' AND gio_giu_cho_den > ?",
                    Integer.class, voucherId, now);
            if (voucher.get("so_luot_toi_da") != null
                    && pending + ((Number) voucher.get("so_luot_da_dung")).longValue() >= ((Number) voucher.get("so_luot_toi_da")).longValue()) {
                throw new IllegalArgumentException("Voucher hết lượt");
            }
            var value = new BigDecimal(voucher.get("gia_tri").toString());
            discount = "phan_tram".equals(voucher.get("kieu_giam"))
                    ? base.multiply(value).divide(BigDecimal.valueOf(100), 0, java.math.RoundingMode.HALF_UP)
                    : value;
            if (voucher.get("giam_toi_da") != null) discount = discount.min((BigDecimal) voucher.get("giam_toi_da"));
            discount = discount.min(base);
        }

        var total = base.subtract(discount);
        final Long appliedVoucher = voucherId;
        final BigDecimal appliedDiscount = discount;
        var deposit = total.multiply(BigDecimal.valueOf(depositPercent)).divide(BigDecimal.valueOf(100), 0, java.math.RoundingMode.HALF_UP);
        var expires = now.plusMinutes(holdMinutes);
        var keys = new GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement("""
            INSERT INTO don_thue (ma_khach_hang, ma_xe, ma_chi_nhanh, ngay_nhan, ngay_tra,
              gio_giu_cho_den, tien_thue_xe, tien_tai_xe, tien_dich_vu, tien_giam_gia,
              tong_tien, tien_coc, ma_voucher, trang_thai)
            VALUES (?,?,?,?,?,?,?,0,0,?,?,?,?,'cho_coc')
            """, Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, customerId);
            ps.setLong(2, vehicleId);
            ps.setLong(3, (long) v[1]);
            ps.setObject(4, p.start());
            ps.setObject(5, p.end());
            ps.setObject(6, expires);
            ps.setBigDecimal(7, rental);
            ps.setBigDecimal(8, appliedDiscount);
            ps.setBigDecimal(9, total);
            ps.setBigDecimal(10, deposit);
            ps.setObject(11, appliedVoucher);
            return ps;
        }, keys);
        long order=keys.getKey().longValue();
        jdbc.update("UPDATE don_thue SET hinh_thuc=?,tien_tai_xe=?,tien_dich_vu=? WHERE ma_don=?",driver?"co_tai_xe":"tu_lai",driverFee,extraFee,order);
        for(var line:lines)jdbc.update("INSERT INTO chi_tiet_dich_vu(ma_don,ma_dich_vu,so_luong,don_gia) VALUES(?,?,?,?)",order,line.id(),line.units(),line.price());
        return new HoldReceipt(order,total,deposit,expires);
    }

}
