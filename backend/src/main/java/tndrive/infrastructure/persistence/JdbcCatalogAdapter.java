package tndrive.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import tndrive.application.port.CatalogPort;
import tndrive.domain.Branch;
import tndrive.domain.RentalPeriod;
import tndrive.domain.Vehicle;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

@Repository
public final class JdbcCatalogAdapter implements CatalogPort {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final JdbcTemplate jdbc;

    public JdbcCatalogAdapter(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    private static final String BRANCH_SQL =
            "SELECT ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai FROM chi_nhanh ";

    private List<Branch> branches(String where) {
        return jdbc.query(BRANCH_SQL + where + " ORDER BY ma_chi_nhanh", (rs, i) -> new Branch(
                rs.getLong("ma_chi_nhanh"),
                rs.getString("ten_chi_nhanh"),
                rs.getString("dia_chi"),
                rs.getString("so_dien_thoai"),
                "hoat_dong".equals(rs.getString("trang_thai"))
        ));
    }

    @Override
    public List<tndrive.domain.CatalogVehicle> publicVehicles() {
        return jdbc.query("""
            SELECT x.*, h.ten_hang_xe, l.ten_loai_xe FROM xe x
            JOIN hang_xe h USING(ma_hang_xe) JOIN loai_xe l USING(ma_loai_xe)
            JOIN chi_nhanh cn ON cn.ma_chi_nhanh = x.ma_chi_nhanh
            WHERE cn.trang_thai = 'hoat_dong' AND x.trang_thai <> 'ngung_hoat_dong'
            ORDER BY x.ma_xe
            """, (rs, i) -> new tndrive.domain.CatalogVehicle(
                "v" + rs.getLong("ma_xe"),
                "b" + rs.getLong("ma_chi_nhanh"),
                rs.getString("bien_so"),
                rs.getString("dong_xe"),
                rs.getString("ten_hang_xe"),
                rs.getString("ten_loai_xe"),
                rs.getInt("so_cho"),
                rs.getBigDecimal("gia_theo_ngay"),
                rs.getBigDecimal("gia_theo_gio"),
                rs.getInt("so_km"),
                rs.getInt("nhien_lieu_phan_tram"),
                rs.getString("anh_dai_dien_url"),
                switch (rs.getString("trang_thai")) {
                    case "san_sang" -> "ready";
                    case "dang_thue" -> "rented";
                    case "can_ve_sinh" -> "cleaning";
                    default -> "maintenance";
                }
        ));
    }

    @Override public List<Branch> activeBranches() { return branches("WHERE trang_thai='hoat_dong'"); }
    @Override public List<Branch> allBranches() { return branches(""); }

    @Override
    public List<Vehicle> availableVehicles(long branchId, RentalPeriod p) {
        LocalDateTime now = LocalDateTime.now(VN_ZONE);
        Integer cfgBuffer = jdbc.query(
                "SELECT dem_ve_sinh_phut FROM cau_hinh_he_thong WHERE ma_cau_hinh = 1",
                rs -> rs.next() ? rs.getInt(1) : 0
        );
        int buffer = cfgBuffer == null ? 0 : Math.max(0, cfgBuffer);

        LocalDateTime nowPlusBuffer = now.plusMinutes(buffer);
        LocalDateTime reqStartMinusBuffer = p.start().minusMinutes(buffer);
        LocalDateTime reqEndPlusBuffer = p.end().plusMinutes(buffer);

        return jdbc.query("""
            SELECT x.ma_xe, x.ma_chi_nhanh, x.bien_so, x.dong_xe, x.so_cho, x.gia_theo_ngay, x.anh_dai_dien_url
            FROM xe x
            JOIN chi_nhanh cn ON cn.ma_chi_nhanh = x.ma_chi_nhanh
            WHERE x.ma_chi_nhanh = ?
              AND cn.trang_thai = 'hoat_dong'
              AND x.trang_thai <> 'ngung_hoat_dong'
              AND (x.trang_thai <> 'can_ve_sinh' OR ? >= ?)
              AND (
                    x.trang_thai <> 'bao_duong'
                    OR (
                         EXISTS (
                           SELECT 1 FROM lich_bao_duong lb
                           WHERE lb.ma_xe = x.ma_xe AND lb.trang_thai = 'du_kien'
                         )
                         AND NOT EXISTS (
                           SELECT 1 FROM lich_bao_duong lb2
                           WHERE lb2.ma_xe = x.ma_xe AND lb2.trang_thai = 'dang_lam'
                         )
                       )
                  )
              AND NOT EXISTS (
                    SELECT 1 FROM lich_bao_duong l
                    WHERE l.ma_xe = x.ma_xe
                      AND l.trang_thai IN ('du_kien', 'dang_lam')
                      AND l.bat_dau < ?
                      AND l.ket_thuc > ?
                  )
              AND NOT EXISTS (
                    SELECT 1 FROM don_thue d
                    WHERE d.ma_xe = x.ma_xe
                      AND (
                            d.trang_thai IN ('da_coc', 'da_xac_nhan', 'dang_thue')
                            OR (d.trang_thai = 'cho_coc' AND d.gio_giu_cho_den > ?)
                          )
                      AND IF(d.trang_thai = 'dang_thue', GREATEST(d.ngay_tra, ?), d.ngay_tra) > ?
                      AND d.ngay_nhan < ?
                  )
            ORDER BY x.ma_xe
            """, (rs, i) -> new Vehicle(
                        rs.getLong("ma_xe"),
                        rs.getLong("ma_chi_nhanh"),
                        rs.getString("bien_so"),
                        rs.getString("dong_xe"),
                        rs.getInt("so_cho"),
                        rs.getBigDecimal("gia_theo_ngay"),
                        rs.getString("anh_dai_dien_url")
                ),
                branchId,
                p.start(), nowPlusBuffer,
                p.end(), p.start(),
                now, now, reqStartMinusBuffer, reqEndPlusBuffer
        );
    }

    @Override
    public long createBranch(String name, String address, String phone) {
        var keys = new GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement(
                    "INSERT INTO chi_nhanh (ten_chi_nhanh,dia_chi,so_dien_thoai) VALUES (?,?,?)",
                    Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, name);
            ps.setString(2, address);
            ps.setString(3, phone);
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }
}
