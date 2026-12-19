package tndrive.infrastructure.persistence;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class OperationsExpiryJob {
    private static final Logger log = LoggerFactory.getLogger(OperationsExpiryJob.class);

    private final JdbcTemplate jdbc;
    private final boolean noShowEnabled;
    private final int noShowGraceMinutes;

    public OperationsExpiryJob(
            JdbcTemplate jdbc,
            @Value("${app.booking.no-show-enabled:true}") boolean noShowEnabled,
            @Value("${app.booking.no-show-grace-minutes:120}") int noShowGraceMinutes
    ) {
        this.jdbc = jdbc;
        this.noShowEnabled = noShowEnabled;
        this.noShowGraceMinutes = Math.max(1, noShowGraceMinutes);
    }

    @Scheduled(fixedDelayString = "${app.booking.no-show-check-ms:60000}")
    public void expire() {
        jdbc.update("""
            UPDATE xe x JOIN lich_bao_duong m USING(ma_xe)
            SET x.trang_thai='bao_duong',m.trang_thai='dang_lam'
            WHERE m.trang_thai IN ('du_kien','dang_lam') AND m.bat_dau<=NOW()
            AND x.trang_thai IN ('san_sang','can_ve_sinh','bao_duong')
            """);

        jdbc.update("UPDATE don_thue SET trang_thai='da_huy' WHERE trang_thai='cho_coc' AND gio_giu_cho_den<=NOW()");

        jdbc.update("""
            UPDATE don_thue d JOIN cau_hinh_he_thong c ON c.ma_cau_hinh=1
            JOIN bien_ban_giao_nhan b ON b.ma_don=d.ma_don AND b.loai_bien_ban='nhan' AND b.da_xac_nhan=1
            SET d.trang_thai_ra_soat_phat_nguoi='ket_thuc_theo_doi',d.ngay_ket_thuc_ra_soat=NOW()
            WHERE d.trang_thai='hoan_thanh' AND d.trang_thai_ra_soat_phat_nguoi IN ('chua_ra_soat','dang_theo_doi')
            AND TIMESTAMPADD(DAY,c.han_hau_kiem_ngay,b.thoi_gian)<=NOW()
            AND NOT EXISTS(SELECT 1 FROM phi_phat_sinh p WHERE p.ma_don=d.ma_don AND p.loai_phi='phat_nguoi' AND p.trang_thai_thu='chua_thu')
            """);

        if (noShowEnabled) {
            releaseNoShowBookings();
        }
    }

    private void releaseNoShowBookings() {
        List<Long> expiredIds = jdbc.queryForList("""
            SELECT ma_don
            FROM don_thue
            WHERE trang_thai IN ('da_coc', 'da_xac_nhan')
              AND TIMESTAMPADD(MINUTE, ?, ngay_nhan) <= NOW()
              AND NOT EXISTS (
                  SELECT 1
                  FROM bien_ban_giao_nhan b
                  WHERE b.ma_don = don_thue.ma_don AND b.da_xac_nhan = 1
              )
            """, Long.class, noShowGraceMinutes);

        for (Long bookingId : expiredIds) {
            int updated = jdbc.update("""
                UPDATE don_thue
                SET trang_thai = 'da_huy'
                WHERE ma_don = ?
                  AND trang_thai IN ('da_coc', 'da_xac_nhan')
                  AND TIMESTAMPADD(MINUTE, ?, ngay_nhan) <= NOW()
                  AND NOT EXISTS (
                      SELECT 1
                      FROM bien_ban_giao_nhan b
                      WHERE b.ma_don = don_thue.ma_don AND b.da_xac_nhan = 1
                  )
                """, bookingId, noShowGraceMinutes);

            if (updated > 0) {
                log.info("[No-show] Tu dong huy don #{} (qua gio nhan > {} phut), giu 100% tien coc va giai phong xe.",
                        bookingId, noShowGraceMinutes);
            }
        }
    }
}
