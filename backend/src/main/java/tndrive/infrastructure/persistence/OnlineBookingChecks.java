package tndrive.infrastructure.persistence;

import java.time.LocalDateTime;
import java.time.ZoneId;
import org.springframework.jdbc.core.JdbcTemplate;
import tndrive.domain.OnlineBookingWindow;
import tndrive.domain.RentalPeriod;

public final class OnlineBookingChecks {
    private OnlineBookingChecks() {}
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String POLICY = """
        SELECT c.dat_truoc_tu_lai_gio, c.dat_truoc_co_tai_xe_gio, c.thue_toi_thieu_gio, b.gio_hoat_dong
        FROM chi_nhanh b JOIN cau_hinh_he_thong c ON c.ma_cau_hinh = 1
        WHERE b.trang_thai = 'hoat_dong' AND b.ma_chi_nhanh =
        """;

    public static void forBranch(JdbcTemplate jdbc, long branchId, RentalPeriod period, boolean driver) {
        check(jdbc, POLICY + "?", branchId, period, driver);
    }

    public static void forVehicle(JdbcTemplate jdbc, long vehicleId, RentalPeriod period, boolean driver) {
        // Không nhận chi nhánh từ trình duyệt khi giữ chỗ.
        check(jdbc, POLICY + "(SELECT ma_chi_nhanh FROM xe WHERE ma_xe = ?)", vehicleId, period, driver);
    }

    private static void check(JdbcTemplate jdbc, String sql, long id, RentalPeriod period, boolean driver) {
        var windows = jdbc.query(sql, (rs, i) -> new OnlineBookingWindow(
                rs.getInt(1), rs.getInt(2), rs.getInt(3), rs.getString(4)), id);
        if (windows.isEmpty()) throw new IllegalArgumentException("Không tìm thấy chi nhánh đang hoạt động hoặc cấu hình thuê xe");
        windows.get(0).validate(period, driver, LocalDateTime.now(VN));
    }
}
