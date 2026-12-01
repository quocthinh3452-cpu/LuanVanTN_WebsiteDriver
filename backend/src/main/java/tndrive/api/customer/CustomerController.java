package tndrive.api.customer;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.BookingUseCases;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import tndrive.domain.RentalPeriod;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api")
public class CustomerController {
    private final BookingUseCases bookings;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;

    public CustomerController(BookingUseCases bookings, JdbcTemplate jdbc, PasswordEncoder encoder) {
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.encoder = encoder;
    }

    public record BookingResponse(long id, long vehicleId, String status, LocalDateTime from,
                                  LocalDateTime to, BigDecimal total, String fineReviewStatus) {
        static BookingResponse from(Booking b) {
            return new BookingResponse(b.id(), b.vehicleId(), b.status(), b.start(), b.end(), b.total(), b.fineReviewStatus());
        }
    }

    public record HoldResponse(long bookingId, BigDecimal total, BigDecimal deposit, LocalDateTime expiresAt) {
        static HoldResponse from(HoldReceipt r) {
            return new HoldResponse(r.bookingId(), r.total(), r.deposit(), r.expiresAt());
        }
    }

    public record StatusResponse(String status) {}

    public record BookingStatusResponse(long bookingId, String status) {}

    public record ReviewResponse(long bookingId, int rating) {}

    public record CustomerBookingDetail(
            long id,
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
            String vehicleName,
            String plate,
            String kycStatus,
            String kycReason,
            Object rating,
            String reviewComment,
            String managerReply
    ) {}

    @GetMapping("/customer/bookings")
    public List<BookingResponse> bookings(Authentication auth) {
        return bookings.myBookings(auth.getName()).stream().map(BookingResponse::from).toList();
    }

    // 1. Lich su don thue chi tiet kem xe, KYC va danh gia
    @GetMapping("/customer/bookings/detail")
    public List<CustomerBookingDetail> bookingDetails(Authentication auth) {
        return jdbc.query("""
            SELECT d.ma_don, d.ma_xe, d.ma_chi_nhanh, d.hinh_thuc,
                   d.ngay_nhan, d.ngay_tra, d.gio_giu_cho_den,
                   d.tien_thue_xe, d.tien_dich_vu, d.tien_giam_gia,
                   d.tong_tien, d.tien_coc, d.trang_thai, d.ngay_dat,
                   x.dong_xe, x.bien_so,
                   k.trang_thai AS kyc_trang_thai, k.ly_do_tu_choi,
                   dg.so_sao, dg.noi_dung, dg.phan_hoi_quan_ly
            FROM don_thue d
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            JOIN xe x ON x.ma_xe = d.ma_xe
            LEFT JOIN ho_so_kyc k ON k.ma_tai_khoan = d.ma_khach_hang
            LEFT JOIN danh_gia dg ON dg.ma_don = d.ma_don
            WHERE tk.so_dien_thoai = ?
            ORDER BY d.ma_don DESC
            """, (rs, rowNum) -> new CustomerBookingDetail(
                rs.getLong("ma_don"),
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
                rs.getString("dong_xe"),
                rs.getString("bien_so"),
                rs.getString("kyc_trang_thai"),
                rs.getString("ly_do_tu_choi"),
                rs.getObject("so_sao"),
                rs.getString("noi_dung"),
                rs.getString("phan_hoi_quan_ly")
        ), auth.getName());
    }

    public record HoldRequest(@Positive long vehicleId, @NotNull LocalDateTime from, @NotNull LocalDateTime to) {}

    // 2. Dat xe & giu cho
    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("/customer/bookings/holds")
    public HoldResponse hold(Authentication auth, @Valid @RequestBody HoldRequest r) {
        return HoldResponse.from(bookings.hold(auth.getName(), r.vehicleId(), new RentalPeriod(r.from(), r.to())));
    }

    // 3. Dat xe nhanh khach vang lai
    public record QuickBookingRequest(@NotBlank String name,
                                      @Pattern(regexp = "^0[0-9]{9}$") String phone,
                                      @NotBlank String tempPassword,
                                      @Positive long vehicleId,
                                      @NotNull LocalDateTime from,
                                      @NotNull LocalDateTime to,
                                      @NotBlank String licensePhotoUrl) {}

    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("/public/quick-booking")
    @Transactional
    public HoldResponse quickBooking(@Valid @RequestBody QuickBookingRequest r) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM tai_khoan WHERE so_dien_thoai = ?", Integer.class, r.phone());
        if (count != null && count > 0) {
            throw new IllegalArgumentException("So dien thoai da co tai khoan, vui long dang nhap");
        }
        jdbc.update("""
            INSERT INTO tai_khoan (ho_ten, so_dien_thoai, mat_khau_hash, vai_tro, la_vang_lai, can_doi_mat_khau)
            VALUES (?, ?, ?, 'khach_hang', 1, 1)
            """, r.name().trim(), r.phone(), encoder.encode(r.tempPassword()));
        Long customerId = jdbc.queryForObject(
                "SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai = ?", Long.class, r.phone());
        jdbc.update("""
            INSERT INTO ho_so_kyc (ma_tai_khoan, anh_gplx_url, trang_thai)
            VALUES (?, ?, 'cho_duyet')
            """, customerId, r.licensePhotoUrl());
        return HoldResponse.from(bookings.hold(r.phone(), r.vehicleId(), new RentalPeriod(r.from(), r.to())));
    }

    // 4. Nop / cap nhat ho so KYC
    public record KycRequest(@Pattern(regexp = "^[0-9]{12}$") String soCccd,
                             @NotBlank String soGplx,
                             @NotNull LocalDate ngayHetHanGplx,
                             @NotBlank String anhCccdTruocUrl,
                             @NotBlank String anhCccdSauUrl,
                             @NotBlank String anhGplxUrl) {}

    @PostMapping("/customer/kyc")
    @Transactional
    public StatusResponse submitKyc(Authentication auth, @Valid @RequestBody KycRequest r) {
        if (!r.ngayHetHanGplx().isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("GPLX da het han");
        }
        Long userId = jdbc.queryForObject(
                "SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai = ?", Long.class, auth.getName());
        jdbc.update("""
            INSERT INTO ho_so_kyc (ma_tai_khoan, so_cccd, so_gplx, ngay_het_han_gplx,
                anh_cccd_truoc_url, anh_cccd_sau_url, anh_gplx_url, trang_thai, ly_do_tu_choi)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'cho_duyet', NULL)
            ON DUPLICATE KEY UPDATE
                so_cccd = VALUES(so_cccd), so_gplx = VALUES(so_gplx),
                ngay_het_han_gplx = VALUES(ngay_het_han_gplx),
                anh_cccd_truoc_url = VALUES(anh_cccd_truoc_url),
                anh_cccd_sau_url = VALUES(anh_cccd_sau_url),
                anh_gplx_url = VALUES(anh_gplx_url),
                trang_thai = 'cho_duyet', ly_do_tu_choi = NULL
            """, userId, r.soCccd(), r.soGplx().trim(), r.ngayHetHanGplx(),
                r.anhCccdTruocUrl(), r.anhCccdSauUrl(), r.anhGplxUrl());
        return new StatusResponse("cho_duyet");
    }

    // 5. Thanh toan coc 30%
    public record DepositRequest(@Pattern(regexp = "^(momo|vnpay|chuyen_khoan)$") String method, String txCode) {}

    @PostMapping("/customer/bookings/{bookingId}/deposit")
    @Transactional
    public BookingStatusResponse payDeposit(Authentication auth, @PathVariable long bookingId,
                                            @Valid @RequestBody DepositRequest r) {
        var rows = jdbc.queryForList("""
            SELECT d.ma_don, d.tien_coc, d.trang_thai, d.gio_giu_cho_den
            FROM don_thue d JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            WHERE d.ma_don = ? AND tk.so_dien_thoai = ? FOR UPDATE
            """, bookingId, auth.getName());
        if (rows.isEmpty()) throw new IllegalArgumentException("Khong tim thay don thue");
        var row = rows.get(0);
        if (!"cho_coc".equals(row.get("trang_thai"))) {
            throw new IllegalArgumentException("Don khong o trang thai cho coc");
        }
        Object expObj = row.get("gio_giu_cho_den");
        LocalDateTime exp = (expObj instanceof LocalDateTime ldt)
                ? ldt
                : (expObj instanceof java.sql.Timestamp ts ? ts.toLocalDateTime() : null);
        if (exp != null && exp.isBefore(LocalDateTime.now())) {
            jdbc.update("UPDATE don_thue SET trang_thai = 'da_huy' WHERE ma_don = ?", bookingId);
            throw new IllegalArgumentException("Da het thoi gian giu cho");
        }
        jdbc.update("""
            INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
            VALUES (?, 'tien_coc', ?, ?, ?, 'thanh_cong')
            """, bookingId, r.method(), row.get("tien_coc"), r.txCode());
        jdbc.update("UPDATE don_thue SET trang_thai = 'da_coc' WHERE ma_don = ?", bookingId);
        return new BookingStatusResponse(bookingId, "da_coc");
    }

    // 6. Khach huy don (mat 100% coc)
    @PostMapping("/customer/bookings/{bookingId}/cancel")
    @Transactional
    public BookingStatusResponse cancelBooking(Authentication auth, @PathVariable long bookingId) {
        int updated = jdbc.update("""
            UPDATE don_thue d JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            SET d.trang_thai = 'da_huy'
            WHERE d.ma_don = ? AND tk.so_dien_thoai = ?
              AND d.trang_thai IN ('cho_coc', 'da_coc', 'da_xac_nhan')
            """, bookingId, auth.getName());
        if (updated != 1) throw new IllegalArgumentException("Khong the huy don o trang thai hien tai");
        return new BookingStatusResponse(bookingId, "da_huy");
    }

    // 7. Danh gia chuyen di sau khi don hoan_thanh
    public record ReviewRequest(@Min(1) @Max(5) int rating, String comment, String photoUrl) {}

    @PostMapping("/customer/bookings/{bookingId}/review")
    @Transactional
    public ReviewResponse reviewTrip(Authentication auth, @PathVariable long bookingId,
                                     @Valid @RequestBody ReviewRequest r) {
        Integer valid = jdbc.queryForObject("""
            SELECT COUNT(*) FROM don_thue d
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            WHERE d.ma_don = ? AND tk.so_dien_thoai = ? AND d.trang_thai = 'hoan_thanh'
            """, Integer.class, bookingId, auth.getName());
        if (valid == null || valid == 0) {
            throw new IllegalArgumentException("Chi duoc danh gia don thue da hoan thanh");
        }
        String photo = (r.photoUrl() == null || r.photoUrl().isBlank()) ? null : r.photoUrl();
        jdbc.update("""
            INSERT INTO danh_gia (ma_don, so_sao, noi_dung, anh_danh_gia_urls)
            VALUES (?, ?, ?, IF(? IS NULL, NULL, JSON_ARRAY(?)))
            ON DUPLICATE KEY UPDATE
                so_sao = VALUES(so_sao), noi_dung = VALUES(noi_dung),
                anh_danh_gia_urls = VALUES(anh_danh_gia_urls)
            """, bookingId, r.rating(), r.comment(), photo, photo);
        return new ReviewResponse(bookingId, r.rating());
    }
}