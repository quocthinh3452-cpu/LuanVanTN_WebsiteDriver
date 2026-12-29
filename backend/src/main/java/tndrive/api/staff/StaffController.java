package tndrive.api.staff;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.jdbc.core.JdbcTemplate;
import tndrive.application.usecase.BranchFeePolicy;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.KycUseCases;
import tndrive.domain.KycCandidate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/staff")
public class StaffController {
    private final KycUseCases kyc;
    private final JdbcTemplate jdbc;

    public StaffController(KycUseCases kyc, JdbcTemplate jdbc) {
        this.kyc = kyc;
        this.jdbc = jdbc;
    }

    public record PendingKycResponse(long customerId, String name, String phone, String status) {
        static PendingKycResponse from(KycCandidate c) {
            return new PendingKycResponse(c.customerId(), c.name(), c.phone(), c.status());
        }
    }

    public record StatusResponse(String status) {}

    public record BookingStatusResponse(long bookingId, String status) {}

    public record StaffBookingItem(
            long id,
            long customerId,
            long vehicleId,
            long branchId,
            String service,
            Object startAt,
            Object endAt,
            Object expiresAt,
            Object baseAmount,
            Object addonAmount,
            Object discountAmount,
            Object total,
            Object deposit,
            String status,
            Object createdAt,
            String customerName,
            String customerPhone,
            String vehicleName,
            String plate,
            Object vehicleKm,
            Object vehicleFuel,
            String vehicleStatus,
            String soCccd,
            String soGplx,
            Object gplxExpiry,
            String cccdPhoto,
            String gplxPhoto,
            String kycStatus,
            String kycReason,
            String licenseClass,
            Object checkinKm,
            Object checkinFuel,
            Object checkinAt,
            Object checkinStaffId,
            String checkinStaffName,
            String checkinPhoto,
            String checkinNote,
            Object checkinCollected,
            Object checkoutStaffId,
            Object checkoutKm,
            Object checkoutFuel,
            Object checkoutAt,
            Object returnStaffId,
            Object staffId,
            Object driverId,
            String driverName,
            boolean scheduledForMe,
            boolean canCheckIn,
            String returnCoverReason,
            boolean canCheckOut
    ) {}

    // 1. Lay danh sach ho so KYC cho duyet
    @GetMapping("/kyc/pending")
    public List<PendingKycResponse> pending(Authentication auth, @RequestParam long branchId) {
        return kyc.pending(auth.getName(), branchId).stream().map(PendingKycResponse::from).toList();
    }

    // 2. Phe duyet KYC & chuyen don da_coc -> da_xac_nhan
    @PostMapping("/kyc/{customerId}/approve")
    @Transactional
    public StatusResponse approve(Authentication auth,
                                  @PathVariable long customerId,
                                  @RequestParam long branchId) {
        kyc.approve(auth.getName(), branchId, customerId);
        jdbc.update("""
            UPDATE don_thue
            SET trang_thai = 'da_xac_nhan'
            WHERE ma_khach_hang = ? AND ma_chi_nhanh = ? AND trang_thai = 'da_coc' AND DATE(ngay_tra)<=(SELECT ngay_het_han_gplx FROM ho_so_kyc WHERE ma_tai_khoan=don_thue.ma_khach_hang)
            """, customerId, branchId);
        return new StatusResponse("da_duyet");
    }

    // 3. Tu choi KYC (giu nguyen don da_coc de khach nop lai giay to)
    public record RejectRequest(@NotBlank String reason) {}

    @PostMapping("/kyc/{customerId}/reject")
    @Transactional
    public StatusResponse reject(Authentication auth,
                                 @PathVariable long customerId,
                                 @RequestParam long branchId,
                                 @Valid @RequestBody RejectRequest r) {
        assertBranch(auth, branchId);
        if (jdbc.queryForObject(
                "SELECT COUNT(*) FROM don_thue WHERE ma_khach_hang=? AND ma_chi_nhanh=? AND trang_thai='da_coc'",
                Integer.class, customerId, branchId) == 0) {
            throw new SecurityException("Khách không có đơn chờ duyệt tại chi nhánh");
        }
        Long staffId = jdbc.queryForObject(
                "SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai = ?", Long.class, auth.getName());
        if(r.reason().trim().length()>255)throw new IllegalArgumentException("Lý do tối đa 255 ký tự");
        int rejected=jdbc.update("""
            UPDATE ho_so_kyc
            SET trang_thai = 'tu_choi', ly_do_tu_choi = ?, ma_nguoi_duyet = ?, ngay_duyet = NOW()
            WHERE ma_tai_khoan = ? AND trang_thai='cho_duyet'
            """, r.reason().trim(), staffId, customerId);
        if(rejected!=1)throw new IllegalArgumentException("Hồ sơ chưa gửi hoặc đã xử lý");
        return new StatusResponse("tu_choi");
    }

    @GetMapping("/terms")
    public java.util.Map<String,String> terms(Authentication auth,@RequestParam long branchId){
        assertBranch(auth,branchId);
        return java.util.Map.of("terms",tndrive.application.usecase.RentalDocuments.terms(jdbc,branchId));
    }
    private void assertBranch(Authentication auth, long branch) {
        Integer allowed = jdbc.queryForObject(
                "SELECT COUNT(*) FROM nhan_su_chi_nhanh n JOIN tai_khoan t USING(ma_tai_khoan) WHERE t.so_dien_thoai=? AND n.ma_chi_nhanh=? AND n.dang_lam_viec=1",
                Integer.class, auth.getName(), branch);
        if (allowed == null || allowed == 0) throw new SecurityException("Ngoài phạm vi chi nhánh");
    }

    private record Handover(long staffId, LocalDateTime at) {}

    private Handover authorizeHandover(
            Authentication auth,
            long booking,
            boolean pickup,
            String expectedDriver, LocalDateTime returnAt) {

        var order = jdbc.queryForMap("""
        SELECT ma_chi_nhanh, hinh_thuc, ma_tai_xe,
               ma_nhan_vien_giao_nhan, ma_nhan_vien_thu, trang_thai
        FROM don_thue
        WHERE ma_don = ?
        FOR UPDATE
        """, booking);

        // Kiểm tra nhân viên thuộc đúng chi nhánh
        var staff = jdbc.queryForList("""
        SELECT t.ma_tai_khoan
        FROM tai_khoan t
        JOIN nhan_su_chi_nhanh n
            USING(ma_tai_khoan)
        WHERE t.so_dien_thoai = ?
          AND t.vai_tro = 'nhan_vien'
          AND t.trang_thai = 'hoat_dong'
          AND n.ma_chi_nhanh = ?
          AND n.dang_lam_viec = 1
        FOR UPDATE
        """, Long.class, auth.getName(),
                order.get("ma_chi_nhanh"));

        if (staff.isEmpty()) {
            throw new SecurityException(
                    "Bạn không phải nhân viên của chi nhánh này");
        }

        long staffId = staff.get(0);

        boolean driven =
                "co_tai_xe".equals(order.get("hinh_thuc"));

        String requiredStatus =
                pickup ? "da_xac_nhan" : "dang_thue";

        if (pickup && "da_coc".equals(order.get("trang_thai"))) {
            throw new IllegalArgumentException("Chưa thể giao xe. Cần duyệt KYC và xác nhận đơn trước khi bàn giao.");
        }
        if (!requiredStatus.equals(order.get("trang_thai"))) {
            throw new IllegalArgumentException(
                    "Đơn chưa đủ điều kiện hoặc đã được xử lý");
        }

        // Người trực cùng chi nhánh chỉ nhận thay nếu người được phân không trực.
        if (!pickup && order.get("ma_nhan_vien_thu") instanceof Number receiver
                && receiver.longValue() != staffId && !jdbc.queryForList("""
                    SELECT ma_lich FROM lich_lam_viec
                    WHERE ma_chi_nhanh=? AND ma_tai_khoan=? AND trang_thai_cong <> 'vang'
                      AND bat_dau <= NOW() AND NOW() < ket_thuc FOR UPDATE
                    """, order.get("ma_chi_nhanh"), receiver.longValue()).isEmpty()) {
            throw new SecurityException("Nhân viên được phân thu xe đang trực. Liên hệ quản lý để đổi người.");
        }
        if (pickup && (!(order.get("ma_nhan_vien_giao_nhan") instanceof Number owner)
                || owner.longValue() != staffId)) {
            throw new SecurityException("Bạn không được phân công giao xe cho đơn này");
        }
        if (!pickup && jdbc.queryForList("""
                SELECT ma_bien_ban FROM bien_ban_giao_nhan
                WHERE ma_don = ? AND loai_bien_ban = 'giao' AND da_xac_nhan = 1
                FOR UPDATE
                """, booking).isEmpty()) {
            throw new IllegalArgumentException("Thiếu biên bản giao xe đã xác nhận");
        }

        var shifts = jdbc.queryForList("""
        SELECT l.ma_lich, NOW() AS checked_at, l.bat_dau, l.ket_thuc
        FROM lich_lam_viec l
        JOIN don_thue d
            ON l.ma_chi_nhanh = d.ma_chi_nhanh
        WHERE d.ma_don = ?
          AND l.ma_tai_khoan = ?
          AND l.trang_thai_cong <> 'vang'
          AND l.bat_dau <= NOW()
          AND NOW() < l.ket_thuc
          AND (
              ? = 0 OR (
                  l.bat_dau <= d.ngay_nhan
                  AND d.ngay_nhan < l.ket_thuc
                  AND NOW() < d.ngay_tra
              )
          )
        FOR UPDATE
        """, booking, staffId, pickup ? 1 : 0);

        if (shifts.isEmpty()) {
            throw new SecurityException(
                    pickup ? "Bạn không có ca giao phù hợp hoặc đã quá giờ trả xe" : "Bạn không trong ca trực tại chi nhánh trả xe");
        }

        // Kiểm tra tài xế khi bàn giao xe
        if (pickup && driven) {

            if (order.get("ma_tai_xe") == null ||
                    !("tx" + order.get("ma_tai_xe"))
                            .equals(expectedDriver)) {

                throw new IllegalArgumentException(
                        "Tài xế chưa được phân công hoặc vừa thay đổi. "
                                + "Vui lòng tải lại danh sách");
            }

            var drivers = jdbc.queryForList("""
            SELECT tx.ma_tai_xe
            FROM don_thue d
            JOIN tai_xe tx
                USING(ma_tai_xe, ma_chi_nhanh)
            JOIN xe x
                ON x.ma_xe = d.ma_xe
                AND x.ma_chi_nhanh = d.ma_chi_nhanh
            WHERE d.ma_don = ?
              AND tx.dang_hoat_dong = 1
              AND tx.ngay_het_han >= DATE(d.ngay_tra)
              AND (
                  tx.hang_gplx IN ('D','D1','D2','E')
                  OR (
                      x.so_cho <= 9
                      AND tx.hang_gplx IN
                          ('B','B1','B2','C','C1')
                  )
              )
            FOR UPDATE
            """, booking);

            if (drivers.isEmpty()) {
                throw new IllegalArgumentException(
                        "Cần quản lý phân công tài xế hợp lệ trước khi giao xe");
            }

            // Kiểm tra tài xế đang có chuyến khác
            var busyDrivers = jdbc.queryForList("""
            SELECT ma_don
            FROM don_thue
            WHERE ma_tai_xe = ?
              AND ma_don <> ?
              AND (
                  trang_thai = 'dang_thue'
                  OR (
                      trang_thai IN ('da_coc','da_xac_nhan')
                      AND ngay_nhan <= NOW()
                      AND ngay_tra > NOW()
                  )
              )
            FOR UPDATE
            """, order.get("ma_tai_xe"), booking);

            if (!busyDrivers.isEmpty()) {
                throw new IllegalArgumentException(
                        "Tài xế còn chuyến khác chưa kết thúc");
            }
        }

        // Dùng đúng thời điểm kiểm tra ca để ghi biên bản, tránh lệch khi chuyển ca.
        var shift = shifts.get(0);
        LocalDateTime checkedAt = sqlTime(shift.get("checked_at"));
        if (!pickup && (returnAt.isBefore(sqlTime(shift.get("bat_dau")))
                || !returnAt.isBefore(sqlTime(shift.get("ket_thuc"))))) {
            throw new IllegalArgumentException("Giờ trả thực tế phải nằm trong ca trực hiện tại của người nhận xe.");
        }
        return new Handover(staffId, pickup ? checkedAt : returnAt);
    }

    private static LocalDateTime sqlTime(Object value) {
        return value instanceof java.sql.Timestamp ts ? ts.toLocalDateTime() : (LocalDateTime) value;
    }

    // 4. Lay danh sach don thue + thong tin KYC + bien ban giao nhan theo chi nhanh
    @GetMapping("/bookings")
    public List<StaffBookingItem> branchBookings(Authentication auth,
                                                 @RequestParam(required = false) Long branchId) {
        Long targetBranch = branchId;
        if (targetBranch == null) {
            var list = jdbc.queryForList("""
                SELECT ns.ma_chi_nhanh
                FROM nhan_su_chi_nhanh ns
                JOIN tai_khoan tk ON tk.ma_tai_khoan = ns.ma_tai_khoan
                WHERE tk.so_dien_thoai = ? AND ns.dang_lam_viec = 1
                LIMIT 1
                """, Long.class, auth.getName());
            if (list.isEmpty()) throw new SecurityException("Chưa được phân chi nhánh");
            targetBranch = list.get(0);
        }

        assertBranch(auth, targetBranch);
        return jdbc.query("""
    SELECT d.ma_don,
           d.ma_khach_hang,
           d.ma_xe,
           d.ma_chi_nhanh,
           tx.ho_ten AS ten_tai_xe,

           (
               l.ma_lich IS NOT NULL
               AND (
                   (d.hinh_thuc = 'co_tai_xe'
                    AND tx.ma_tai_xe IS NOT NULL)
                   OR d.ma_nhan_vien_giao_nhan = nv.ma_tai_khoan
               )
           ) AS scheduled_for_me,

           (
               d.trang_thai = 'da_xac_nhan'
               AND k.trang_thai = 'da_duyet'
               AND k.ngay_het_han_gplx >= DATE(d.ngay_tra)
               AND d.ma_nhan_vien_giao_nhan = nv.ma_tai_khoan
               AND l.trang_thai_cong <> 'vang'
               AND NOW() < d.ngay_tra
               AND l.bat_dau <= NOW()
               AND NOW() < l.ket_thuc
               AND (
                   (
                       d.hinh_thuc = 'tu_lai'
                       AND d.ma_nhan_vien_giao_nhan = nv.ma_tai_khoan
                   )
                   OR (
                       d.hinh_thuc = 'co_tai_xe'
                       AND tx.dang_hoat_dong = 1
                       AND tx.ngay_het_han >= DATE(d.ngay_tra)
                   )
               )
           ) AS can_check_in,

           (
               d.trang_thai = 'dang_thue'
               AND bbg.da_xac_nhan = 1
               AND bbn.ma_bien_ban IS NULL
               AND duty.ma_lich IS NOT NULL
               AND (d.ma_nhan_vien_thu = nv.ma_tai_khoan OR receiver_shift.ma_lich IS NULL)
           ) AS can_check_out,
           CASE
             WHEN d.trang_thai <> 'dang_thue' OR duty.ma_lich IS NULL
               OR receiver_shift.ma_lich IS NOT NULL OR d.ma_nhan_vien_thu = nv.ma_tai_khoan THEN NULL
             WHEN d.ma_nhan_vien_thu IS NULL THEN 'unassigned'
             WHEN EXISTS (
               SELECT 1 FROM lich_lam_viec ca
               WHERE ca.ma_chi_nhanh=d.ma_chi_nhanh AND ca.ma_tai_khoan=d.ma_nhan_vien_thu
                 AND ca.trang_thai_cong='vang' AND ca.bat_dau <= NOW() AND NOW() < ca.ket_thuc
             ) THEN 'absent'
             WHEN EXISTS (
               SELECT 1 FROM lich_lam_viec ca
               WHERE ca.ma_chi_nhanh=d.ma_chi_nhanh AND ca.ma_tai_khoan=d.ma_nhan_vien_thu
                 AND ca.bat_dau <= d.ngay_tra AND d.ngay_tra < ca.ket_thuc
                 AND ca.ket_thuc <= NOW()
             ) THEN 'ended'
             ELSE 'off'
           END AS return_cover_reason,

           d.ma_nhan_vien_thu,
           d.ma_nhan_vien_giao_nhan,
           d.ma_tai_xe,
           d.hinh_thuc,
           d.ngay_nhan,
           d.ngay_tra,
           d.gio_giu_cho_den,
           d.tien_thue_xe,
           d.tien_dich_vu + d.tien_tai_xe AS tien_dich_vu,
           d.tien_giam_gia,
           d.tong_tien,
           d.tien_coc,
           d.trang_thai,
           d.ngay_dat,

           tk.ho_ten,
           tk.so_dien_thoai,

           x.dong_xe,
           x.bien_so,
           x.so_km,
           x.nhien_lieu_phan_tram,
           x.trang_thai AS xe_trang_thai,

           k.so_cccd,
           k.so_gplx,
           k.ngay_het_han_gplx,
           tk.hang_gplx,
           k.anh_cccd_truoc_url,
           k.anh_gplx_url,
           k.trang_thai AS kyc_trang_thai,
           k.ly_do_tu_choi,

           bbg.so_km AS checkin_km,
           bbg.nhien_lieu_phan_tram AS checkin_fuel,
           bbg.thoi_gian AS checkin_at,
           bbg.ma_nhan_vien AS checkin_staff_id,
           giver.ho_ten AS checkin_staff_name,
           CASE WHEN duty.ma_lich IS NOT NULL AND d.trang_thai = 'dang_thue'
                THEN JSON_UNQUOTE(JSON_EXTRACT(bbg.anh_hien_trang_urls, '$[0]')) END AS checkin_photo,
           bbg.tinh_trang_xe AS checkin_note,
           (SELECT SUM(g.so_tien) FROM giao_dich g WHERE g.ma_don=d.ma_don
             AND g.loai_giao_dich='tien_con_lai' AND g.trang_thai='thanh_cong') AS checkin_collected,
           bbn.ma_nhan_vien AS checkout_staff_id,

           bbn.so_km AS checkout_km,
           bbn.nhien_lieu_phan_tram AS checkout_fuel,
           bbn.thoi_gian AS checkout_at

    FROM don_thue d

    JOIN tai_khoan nv
        ON nv.so_dien_thoai = ?
        AND nv.vai_tro = 'nhan_vien'
        AND nv.trang_thai = 'hoat_dong'

    LEFT JOIN tai_xe tx
        ON tx.ma_tai_xe = d.ma_tai_xe
        AND tx.ma_chi_nhanh = d.ma_chi_nhanh

    LEFT JOIN lich_lam_viec l
        ON l.ma_lich = (
            SELECT MIN(ca.ma_lich)
            FROM lich_lam_viec ca
            WHERE ca.ma_chi_nhanh = d.ma_chi_nhanh
              AND ca.ma_tai_khoan = nv.ma_tai_khoan
              AND ca.bat_dau <= d.ngay_nhan
              AND d.ngay_nhan < ca.ket_thuc
        )

    JOIN tai_khoan tk
        ON tk.ma_tai_khoan = d.ma_khach_hang

    JOIN xe x
        ON x.ma_xe = d.ma_xe

    LEFT JOIN ho_so_kyc k
        ON k.ma_tai_khoan = d.ma_khach_hang
        AND (d.trang_thai NOT IN ('dang_thue','da_xac_nhan') OR d.ma_nhan_vien_giao_nhan = nv.ma_tai_khoan)

    LEFT JOIN bien_ban_giao_nhan bbg
        ON bbg.ma_don = d.ma_don
        AND bbg.loai_bien_ban = 'giao'

    LEFT JOIN tai_khoan giver ON giver.ma_tai_khoan = bbg.ma_nhan_vien
    LEFT JOIN lich_lam_viec duty ON duty.ma_lich = (
        SELECT MIN(ca.ma_lich) FROM lich_lam_viec ca
        WHERE ca.ma_chi_nhanh = d.ma_chi_nhanh AND ca.ma_tai_khoan = nv.ma_tai_khoan
          AND ca.trang_thai_cong <> 'vang' AND ca.bat_dau <= NOW() AND NOW() < ca.ket_thuc
    )
    LEFT JOIN lich_lam_viec receiver_shift ON receiver_shift.ma_lich = (
        SELECT MIN(ca.ma_lich) FROM lich_lam_viec ca
        WHERE ca.ma_chi_nhanh=d.ma_chi_nhanh AND ca.ma_tai_khoan=d.ma_nhan_vien_thu
          AND ca.trang_thai_cong <> 'vang' AND ca.bat_dau <= NOW() AND NOW() < ca.ket_thuc
    )
    LEFT JOIN bien_ban_giao_nhan bbn
        ON bbn.ma_don = d.ma_don
        AND bbn.loai_bien_ban = 'nhan'

    WHERE d.ma_chi_nhanh = ?
      AND (
          d.hinh_thuc = 'tu_lai'
          OR d.trang_thai NOT IN ('da_xac_nhan', 'dang_thue')
          OR (d.ma_nhan_vien_giao_nhan = nv.ma_tai_khoan
              AND (d.trang_thai = 'dang_thue' OR (tx.ma_tai_xe IS NOT NULL AND l.ma_lich IS NOT NULL)))
          OR (d.trang_thai IN ('da_xac_nhan', 'dang_thue') AND (
              (d.trang_thai = 'dang_thue' AND duty.ma_lich IS NOT NULL)
              OR EXISTS (
                  SELECT 1 FROM lich_lam_viec upcoming
                  WHERE upcoming.ma_chi_nhanh = d.ma_chi_nhanh
                    AND upcoming.ma_tai_khoan = nv.ma_tai_khoan
                    AND upcoming.trang_thai_cong <> 'vang'
                    AND upcoming.bat_dau <= d.ngay_tra AND d.ngay_tra < upcoming.ket_thuc
              )
          ))
      )
    ORDER BY d.ma_don DESC
    """, (rs, rowNum) -> new StaffBookingItem(
                rs.getLong("ma_don"),
                rs.getLong("ma_khach_hang"),
                rs.getLong("ma_xe"),
                rs.getLong("ma_chi_nhanh"),
                rs.getString("hinh_thuc"),
                rs.getObject("ngay_nhan"),
                rs.getObject("ngay_tra"),
                rs.getObject("gio_giu_cho_den"),
                rs.getObject("tien_thue_xe"),
                rs.getObject("tien_dich_vu"),
                rs.getObject("tien_giam_gia"),
                rs.getObject("tong_tien"),
                rs.getObject("tien_coc"),
                rs.getString("trang_thai"),
                rs.getObject("ngay_dat"),
                rs.getString("ho_ten"),
                rs.getString("so_dien_thoai"),
                rs.getString("dong_xe"),
                rs.getString("bien_so"),
                rs.getObject("so_km"),
                rs.getObject("nhien_lieu_phan_tram"),
                rs.getString("xe_trang_thai"),
                rs.getString("so_cccd"),
                rs.getString("so_gplx"),
                rs.getObject("ngay_het_han_gplx"),
                rs.getString("anh_cccd_truoc_url"),
                rs.getString("anh_gplx_url"),
                rs.getString("kyc_trang_thai"),
                rs.getString("ly_do_tu_choi"),
                rs.getString("hang_gplx"),
                rs.getObject("checkin_km"),
                rs.getObject("checkin_fuel"),
                rs.getObject("checkin_at"),
                rs.getObject("checkin_staff_id"),
                rs.getString("checkin_staff_name"),
                rs.getString("checkin_photo"),
                rs.getString("checkin_note"),
                rs.getObject("checkin_collected"),
                rs.getObject("checkout_staff_id"),
                rs.getObject("checkout_km"),
                rs.getObject("checkout_fuel"),
                rs.getObject("checkout_at"),
                rs.getObject("ma_nhan_vien_thu"),
                rs.getObject("ma_nhan_vien_giao_nhan"),
                rs.getObject("ma_tai_xe"),
                rs.getString("ten_tai_xe"),
                rs.getBoolean("scheduled_for_me"),
                rs.getBoolean("can_check_in"),
                rs.getString("return_cover_reason"),
                rs.getBoolean("can_check_out")
        ), auth.getName(), targetBranch);
    }

    // 5. Ban giao xe (Check-in): da_xac_nhan -> dang_thue
    public record CheckInRequest(
            @Min(0) int soKm,
            @Min(0) @Max(100) int nhienLieu,
            @NotNull BigDecimal collectedBalance,
            @NotBlank String photoUrl,
            String driverId,
            @jakarta.validation.constraints.Size(max = 255) String conditionNote
    ) {}

    @PostMapping("/bookings/{bookingId}/checkin")
    @Transactional
    public BookingStatusResponse checkIn(Authentication auth,
                                         @PathVariable long bookingId,
                                         @Valid @RequestBody CheckInRequest r) {
        var handover = authorizeHandover(
                auth,
                bookingId,
                true,
                r.driverId(), null
        );

        var rows = jdbc.queryForList("""
            SELECT d.ma_xe, d.trang_thai, d.tong_tien, d.tien_coc, x.so_km AS currentKm,x.trang_thai carStatus
            FROM don_thue d JOIN xe x ON x.ma_xe = d.ma_xe
            WHERE d.ma_don = ? FOR UPDATE
            """, bookingId);
        if (rows.isEmpty()) throw new IllegalArgumentException("Khong tim thay don thue");
        var row = rows.get(0);
        if (!"da_xac_nhan".equals(row.get("trang_thai"))) {
            throw new IllegalArgumentException("Don chua du dieu kien ban giao (can trang thai da_xac_nhan)");
        }
        if(!"san_sang".equals(row.get("carStatus"))||jdbc.queryForObject("""
            SELECT COUNT(*) FROM don_thue d JOIN ho_so_kyc k ON k.ma_tai_khoan=d.ma_khach_hang
            WHERE d.ma_don=? AND k.trang_thai='da_duyet' AND k.ngay_het_han_gplx>=DATE(d.ngay_tra)
            AND NOT EXISTS(SELECT 1 FROM lich_bao_duong m WHERE m.ma_xe=d.ma_xe AND m.trang_thai IN ('du_kien','dang_lam') AND m.bat_dau<=NOW())
            """,Integer.class,bookingId)!=1)throw new IllegalArgumentException("Xe chưa sẵn sàng hoặc hồ sơ không đủ hiệu lực đến ngày trả");
        int currentKm = ((Number) row.get("currentKm")).intValue();
        if (r.soKm() < currentKm) {
            throw new IllegalArgumentException("So km ban giao khong duoc nho hon km hien tai cua xe");
        }

        BigDecimal expected = ((BigDecimal) row.get("tong_tien")).subtract((BigDecimal) row.get("tien_coc"));
        if (r.collectedBalance().compareTo(expected) != 0)
            throw new IllegalArgumentException("Chưa thu đúng số tiền còn lại");
        if (r.collectedBalance().compareTo(BigDecimal.ZERO) > 0) {
            jdbc.update("""
                INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
                VALUES (?, 'tien_con_lai', 'tien_mat', ?, ?, 'thanh_cong')
                """, bookingId, r.collectedBalance(), "BAL-" + bookingId + "-" + System.currentTimeMillis());
        }

        jdbc.update("""
            INSERT INTO bien_ban_giao_nhan
                (ma_don, loai_bien_ban, ma_nhan_vien, thoi_gian, so_km, nhien_lieu_phan_tram, tinh_trang_xe, anh_hien_trang_urls, da_xac_nhan)
            VALUES (?, 'giao', ?, ?, ?, ?, ?, JSON_ARRAY(?), 1)
            ON DUPLICATE KEY UPDATE
                ma_nhan_vien = VALUES(ma_nhan_vien), thoi_gian = VALUES(thoi_gian),
                tinh_trang_xe = VALUES(tinh_trang_xe),
                so_km = VALUES(so_km), nhien_lieu_phan_tram = VALUES(nhien_lieu_phan_tram),
                anh_hien_trang_urls = VALUES(anh_hien_trang_urls), da_xac_nhan = 1
            """, bookingId, handover.staffId(), handover.at(), r.soKm(), r.nhienLieu(),
                r.conditionNote() == null ? "" : r.conditionNote().trim(), r.photoUrl());

        int updated = jdbc.update("""
    UPDATE don_thue
    SET trang_thai = 'dang_thue'

    WHERE ma_don = ?
      AND trang_thai = 'da_xac_nhan'
      AND ma_nhan_vien_giao_nhan = ?
    """, bookingId, handover.staffId());

        if (updated != 1) {
            throw new IllegalStateException(
                    "Đơn đã được nhân viên khác bàn giao");
        }
        jdbc.update("""
            UPDATE xe SET trang_thai = 'dang_thue', so_km = ?, nhien_lieu_phan_tram = ?
            WHERE ma_xe = ?
            """, r.soKm(), r.nhienLieu(), row.get("ma_xe"));

        return new BookingStatusResponse(bookingId, "dang_thue");
    }

    // 6. Thu hoi xe & quyet toan (Check-out): dang_thue -> hoan_thanh
    public record CheckOutRequest(@Min(0) int soKm,
                                  @Min(0) @Max(100) int nhienLieu,
                                  @NotNull LocalDateTime returnAt,
                                  boolean damage,Long damageId,
                                  @NotNull BigDecimal extraFee,
                                  @NotNull BigDecimal refund,
                                  @NotBlank String photoUrl) {}

    @GetMapping("/fee-policy")
    public BranchFeePolicy feePolicy(Authentication auth, @RequestParam("branchId") long branchId) {
        assertBranch(auth, branchId);
        return BranchFeePolicy.load(jdbc, branchId, false);
    }

    // Giữ API dạng mảng cho các màn hình cũ.
    @GetMapping("/fees")
    public List<BranchFeePolicy.Rule> fees(Authentication auth, @RequestParam("branchId") long branchId) {
        return feePolicy(auth, branchId).rules();
    }

    private record Charge(BranchFeePolicy.Rule rule, String type, long quantity, long amount) {}

    private List<Charge> verifySettlement(Authentication auth, long id, CheckOutRequest r) {
        var data=jdbc.queryForMap("""
            SELECT d.ma_chi_nhanh,d.tong_tien,b.so_km,b.thoi_gian,
            GREATEST(1, CEIL(1.000000 * TIMESTAMPDIFF(SECOND,d.ngay_nhan,d.ngay_tra) / 86400)) rentalDays,
            TIMESTAMPDIFF(SECOND,d.ngay_tra,?) deltaSeconds
            FROM don_thue d JOIN bien_ban_giao_nhan b USING(ma_don)
            WHERE d.ma_don=? AND b.loai_bien_ban='giao' AND b.da_xac_nhan=1
            FOR UPDATE
            """,r.returnAt(),id);
        java.util.function.ToLongFunction<String> value=k->((Number)data.get(k)).longValue();
        long travel=r.soKm()-value.applyAsLong("so_km");
        Object start=data.get("thoi_gian");
        var pickup=start instanceof java.sql.Timestamp ts?ts.toLocalDateTime():(LocalDateTime)start;
        if(travel<0||r.returnAt().isBefore(pickup.withSecond(0).withNano(0))||r.returnAt().isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusMinutes(1)))
            throw new IllegalArgumentException("Kiểm tra thời gian nhận trả thực tế và số km");

        long branch = value.applyAsLong("ma_chi_nhanh");
        assertBranch(auth,branch);
        var policy = BranchFeePolicy.load(jdbc,branch,true);
        long delta = value.applyAsLong("deltaSeconds");
        long lateHours = Math.max(0,(delta + 3599) / 3600);
        long earlyHours = Math.max(0,-delta / 3600);
        long extraKm = Math.max(0,travel - value.applyAsLong("rentalDays") * policy.kmPerDay());
        var charges = new java.util.ArrayList<Charge>();
        boolean found = false;
        long total = 0;
        for (var rule : policy.rules()) {
            long quantity;
            String type;
            switch (rule.kind()) {
                case "late" -> { quantity = lateHours; type = "tre_gio"; }
                case "km" -> { quantity = extraKm; type = "khac"; }
                case "damage" -> {
                    if (!r.damage() || r.damageId()==null || rule.number()!=r.damageId()) continue;
                    quantity = 1;
                    type = "hu_hong";
                    found = true;
                }
                default -> throw new IllegalArgumentException("Nhóm phụ phí không hợp lệ");
            }
            if (quantity == 0 || rule.amount() == 0) continue;
            if (rule.amount() < 0 || rule.amount() > (999_999_999_999L - total) / quantity)
                throw new IllegalArgumentException("Tổng phụ phí vượt giới hạn lưu trữ. Hãy kiểm tra số km và thời gian.");
            long amount = quantity * rule.amount();
            total += amount;
            charges.add(new Charge(rule,type,quantity,amount));
        }
        if (r.damage()!=found || (!r.damage() && r.damageId()!=null))
            throw new IllegalArgumentException("Mức bồi thường không còn hiệu lực tại chi nhánh. Hãy chọn lại.");
        long refund = earlyHours > policy.refundEarlyHours()
            ? BigDecimal.valueOf(earlyHours).multiply(BigDecimal.valueOf(policy.earlyRefundPerHour()))
                .min(BigDecimal.valueOf(value.applyAsLong("tong_tien"))).longValueExact()
            : 0;
        if (r.extraFee().compareTo(BigDecimal.valueOf(total))!=0 || r.refund().compareTo(BigDecimal.valueOf(refund))!=0)
            throw new IllegalArgumentException("Phí hoặc tiền hoàn đã thay đổi. Kiểm tra lại trước khi xác nhận.");
        return charges;
    }

    @PostMapping("/bookings/{bookingId}/checkout")
    @Transactional
    public BookingStatusResponse checkOut(Authentication auth,
                                          @PathVariable long bookingId,
                                          @Valid @RequestBody CheckOutRequest r) {
        var handover = authorizeHandover(
                auth,
                bookingId,
                false,
                null, r.returnAt()
        );

        var rows = jdbc.queryForList("""
            SELECT d.ma_xe, d.trang_thai
            FROM don_thue d
            WHERE d.ma_don = ? FOR UPDATE
            """, bookingId);
        if (rows.isEmpty()) throw new IllegalArgumentException("Khong tim thay don thue");
        var row = rows.get(0);
        if (!"dang_thue".equals(row.get("trang_thai"))) {
            throw new IllegalArgumentException("Chi thu hoi duoc don dang o trang thai dang_thue");
        }
        var charges = verifySettlement(auth,bookingId,r);

        jdbc.update("""
            INSERT INTO bien_ban_giao_nhan
                (ma_don, loai_bien_ban, ma_nhan_vien, thoi_gian, so_km, nhien_lieu_phan_tram, tinh_trang_xe, anh_hien_trang_urls, da_xac_nhan)
            VALUES (?, 'nhan', ?, ?, ?, ?, ?, JSON_ARRAY(?), 1)
            """, bookingId, handover.staffId(), handover.at(), r.soKm(), r.nhienLieu(),
                r.damage() ? "Co hu hong can boi thuong" : "Thu hoi xe binh thuong", r.photoUrl());

        if (r.extraFee().compareTo(BigDecimal.ZERO) > 0) {
            // Ghi từng khoản theo giá lúc thu. Chỉ tạo một giao dịch cho tổng phụ phí.
            for (var charge : charges) {
                var rule = charge.rule();
                String description = rule.name() + " · " + charge.quantity() + " × " + rule.amount() + " đ";
                jdbc.update("""
                    INSERT INTO phi_phat_sinh
                      (ma_don,ma_quy_dinh,loai,loai_phi,so_tien,ly_do,trang_thai_thu,ngay_thu,da_duyet)
                    VALUES (?,?,'thu_them',?,?,?,'da_thu',NOW(),1)
                    """, bookingId,rule.number(),charge.type(),charge.amount(),description);
            }
            jdbc.update("""
                INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
                VALUES (?, 'phu_phi', 'tien_mat', ?, ?, 'thanh_cong')
                """, bookingId, r.extraFee(), "FEE-" + bookingId + "-" + System.currentTimeMillis());
        }

        if (r.refund().compareTo(BigDecimal.ZERO) > 0) {
            jdbc.update("""
                INSERT INTO phi_phat_sinh (ma_don, loai, loai_phi, so_tien, ly_do, trang_thai_thu, ngay_thu, da_duyet)
                VALUES (?, 'hoan_giam', 'khac', ?, 'Hoan tien tra xe som', 'da_thu', NOW(), 1)
                """, bookingId, r.refund());
            jdbc.update("""
                INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
                VALUES (?, 'hoan_tien', 'tien_mat', ?, ?, 'thanh_cong')
                """, bookingId, r.refund(), "REF-" + bookingId + "-" + System.currentTimeMillis());
        }

        jdbc.update("""
            UPDATE don_thue
            SET trang_thai = 'hoan_thanh'
            WHERE ma_don = ?
            """, bookingId);

        jdbc.update("""
            UPDATE xe SET trang_thai = 'can_ve_sinh', so_km = ?, nhien_lieu_phan_tram = ?
            WHERE ma_xe = ?
            """, r.soKm(), r.nhienLieu(), row.get("ma_xe"));

        return new BookingStatusResponse(bookingId, "hoan_thanh");
    }

    public record ScheduleItem(long id, long branchId, String branchName, Object startAt, Object endAt, String note,
                               String attendance, Object actualStart, Object actualEnd, int breakMinutes) {}

    public record StaffVehicleItem(long id, String plate, String name, int seats, Object pricePerDay,
                                   int km, int fuel, String status, long branchId) {}

    // 7. Xem lich lam viec & nhiem vu cua nhan vien
    @GetMapping("/schedule")
    public List<ScheduleItem> mySchedule(Authentication auth, @RequestParam(value="month",required=false) String month) {
        var period = java.time.YearMonth.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        if (month != null) {
            try { period = java.time.YearMonth.parse(month); }
            catch (java.time.DateTimeException e) { throw new IllegalArgumentException("Tháng không hợp lệ"); }
            if (period.getYear()<1000 || period.getYear()>9998) throw new IllegalArgumentException("Năm không hợp lệ");
        }
        var from = period.atDay(1).atStartOfDay();
        var to = period.plusMonths(1).atDay(1).atStartOfDay();
        // Lịch giao nhận mặc định vẫn có ca tương lai. Bảng công lấy đúng tháng đã chọn.
        String filter = month == null ? " AND l.ket_thuc>? " : """
            AND ((l.ket_thuc>? AND l.bat_dau<?) OR
                 (l.trang_thai_cong='da_xac_nhan' AND l.gio_ra_thuc_te>? AND l.gio_vao_thuc_te<?))
            """;
        Object[] args = month == null ? new Object[]{auth.getName(),from}
                : new Object[]{auth.getName(),from,to,from,to};
        return jdbc.query("""
            SELECT l.ma_lich, l.ma_chi_nhanh, cn.ten_chi_nhanh, l.bat_dau, l.ket_thuc, l.noi_dung,
                   l.trang_thai_cong, l.gio_vao_thuc_te, l.gio_ra_thuc_te, l.phut_nghi
            FROM lich_lam_viec l
            JOIN tai_khoan tk ON tk.ma_tai_khoan = l.ma_tai_khoan
            JOIN chi_nhanh cn ON cn.ma_chi_nhanh = l.ma_chi_nhanh
            WHERE tk.so_dien_thoai = ? AND tk.vai_tro='nhan_vien' AND tk.trang_thai='hoat_dong'
            """ + filter + " ORDER BY l.bat_dau ASC", (rs, rowNum) -> new ScheduleItem(
                rs.getLong("ma_lich"),
                rs.getLong("ma_chi_nhanh"),
                rs.getString("ten_chi_nhanh"),
                rs.getObject("bat_dau"),
                rs.getObject("ket_thuc"),
                rs.getString("noi_dung"),
                rs.getString("trang_thai_cong"),
                rs.getObject("gio_vao_thuc_te"),
                rs.getObject("gio_ra_thuc_te"),
                rs.getInt("phut_nghi")
        ), args);
    }

    // 8. Lay toan bo danh sach xe tai chi nhanh (gom san_sang, dang_thue, can_ve_sinh, bao_duong)
    @GetMapping("/vehicles")
    public List<StaffVehicleItem> branchVehicles(Authentication auth, @RequestParam long branchId) {
        assertBranch(auth, branchId);
        return jdbc.query("""
            SELECT ma_xe, bien_so, dong_xe, so_cho, gia_theo_ngay, so_km, nhien_lieu_phan_tram, trang_thai, ma_chi_nhanh
            FROM xe
            WHERE ma_chi_nhanh = ?
            ORDER BY ma_xe ASC
            """, (rs, rowNum) -> new StaffVehicleItem(
                rs.getLong("ma_xe"),
                rs.getString("bien_so"),
                rs.getString("dong_xe"),
                rs.getInt("so_cho"),
                rs.getObject("gia_theo_ngay"),
                rs.getInt("so_km"),
                rs.getInt("nhien_lieu_phan_tram"),
                rs.getString("trang_thai"),
                rs.getLong("ma_chi_nhanh")
        ), branchId);
    }

    // 9. Cap nhat tinh trang xe (can_ve_sinh -> san_sang / bao_duong)
    public record VehicleConditionRequest(@NotBlank String status,
                                          @Min(0) int soKm,
                                          @Min(0) @Max(100) int nhienLieu,
                                          String reason, String photoUrl) {}

    @PatchMapping("/vehicles/{vehicleId}/condition")
    @Transactional
    public BookingStatusResponse updateVehicleCondition(Authentication auth, @PathVariable long vehicleId,
                                                        @Valid @RequestBody VehicleConditionRequest r) {
        assertBranch(auth, jdbc.queryForObject("SELECT ma_chi_nhanh FROM xe WHERE ma_xe=?", Long.class, vehicleId));
        if (!java.util.Set.of("san_sang", "can_ve_sinh", "bao_duong").contains(r.status()))
            throw new IllegalArgumentException("Trạng thái xe không hợp lệ");
        if ("bao_duong".equals(r.status()) && (r.reason() == null || r.reason().isBlank() || r.photoUrl() == null || !r.photoUrl().startsWith("https://")))
            throw new IllegalArgumentException("Cần lý do và ảnh sự cố");
        jdbc.queryForMap("SELECT ma_xe FROM xe WHERE ma_xe=? FOR UPDATE",vehicleId);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND (trang_thai='dang_lam' OR (trang_thai='du_kien' AND bat_dau<=NOW()))", Integer.class, vehicleId) > 0)
            throw new IllegalArgumentException("Xe còn lịch bảo dưỡng");
        int updated = jdbc.update("""
            UPDATE xe
            SET trang_thai = ?, so_km = ?, nhien_lieu_phan_tram = ?
            WHERE ma_xe = ? AND trang_thai NOT IN ('dang_thue','ngung_hoat_dong')
            """, r.status(), r.soKm(), r.nhienLieu(), vehicleId);
        if (updated != 1) {
            throw new IllegalArgumentException("Khong the cap nhat xe dang trong chuyen thue");
        }
        if ("bao_duong".equals(r.status()) && r.reason() != null && !r.reason().isBlank()) {
            jdbc.update("""
                INSERT INTO lich_bao_duong (ma_xe, bat_dau, ket_thuc, ly_do, trang_thai, anh_minh_chung_url)
                VALUES (?, NOW(), DATE_ADD(NOW(), INTERVAL 1 DAY), ?, 'dang_lam', ?)
                """, vehicleId, r.reason().trim(), r.photoUrl());
        }
        return new BookingStatusResponse(vehicleId, r.status());
    }
}
