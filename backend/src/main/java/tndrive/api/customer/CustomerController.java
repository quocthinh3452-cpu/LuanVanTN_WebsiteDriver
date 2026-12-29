package tndrive.api.customer;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import tndrive.application.usecase.RentalDocuments;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tndrive.application.usecase.BookingUseCases;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import tndrive.domain.RentalPeriod;
import tndrive.infrastructure.persistence.OnlineBookingChecks;
import tndrive.infrastructure.ocr.FptAiOcrService;
import tndrive.infrastructure.ocr.FptAiOcrService.OcrResult;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api")
public class CustomerController {
    private final BookingUseCases bookings;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final tndrive.application.usecase.MediaUseCases media;
    private final FptAiOcrService ocrService;
    private final java.util.Map<String, Long> guestUploads = new java.util.concurrent.ConcurrentHashMap<>();

    public CustomerController(BookingUseCases bookings,
                              JdbcTemplate jdbc,
                              PasswordEncoder encoder,
                              tndrive.application.usecase.MediaUseCases media,
                              FptAiOcrService ocrService) {
        this.bookings = bookings;
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.media = media;
        this.ocrService = ocrService;
    }

    public record BookingResponse(long id, long vehicleId, String status, LocalDateTime from,
                                  LocalDateTime to, BigDecimal total) {
        static BookingResponse from(Booking b) {
            return new BookingResponse(b.id(), b.vehicleId(), b.status(), b.start(), b.end(), b.total());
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
            boolean paymentReview,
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
            String managerReply,
            String contractBody,
            String invoiceNo,
            Object invoiceTotal,
            Object paidDeposit,
            Object paidBalance,
            Object paidExtra,
            Object paidRefund
    ) {}

    @GetMapping("/customer/bookings")
    public List<BookingResponse> bookings(Authentication auth) {
        return bookings.myBookings(auth.getName()).stream().map(BookingResponse::from).toList();
    }

    @GetMapping("/customer/bookings/detail")
    public List<CustomerBookingDetail> bookingDetails(Authentication auth) {
        return jdbc.query("""
            SELECT d.ma_don, d.ma_xe, d.ma_chi_nhanh, d.hinh_thuc,
                   d.ngay_nhan, d.ngay_tra, d.gio_giu_cho_den,
                   d.tien_thue_xe, d.tien_dich_vu+d.tien_tai_xe AS tien_dich_vu, d.tien_giam_gia,
                   d.tong_tien, d.tien_coc, d.trang_thai, d.ngay_dat,
                   x.dong_xe, x.bien_so,
                   k.trang_thai AS kyc_trang_thai, k.ly_do_tu_choi,
                   dg.so_sao, dg.noi_dung, dg.phan_hoi_quan_ly, ct.body,h.so_hoa_don,h.tong_thanh_toan,
                   g.dep,g.bal,g.extra,g.refund,
                   EXISTS(SELECT 1 FROM giao_dich rv WHERE rv.ma_don=d.ma_don AND rv.trang_thai='cho_doi_soat') payment_review
            FROM don_thue d
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            JOIN xe x ON x.ma_xe = d.ma_xe
            LEFT JOIN ho_so_kyc k ON k.ma_tai_khoan = d.ma_khach_hang
            LEFT JOIN hop_dong ct ON ct.booking_id=d.ma_don
            LEFT JOIN hoa_don h ON h.ma_don=d.ma_don AND h.trang_thai='da_duyet'
            LEFT JOIN (SELECT ma_don,SUM(IF(loai_giao_dich='tien_coc',so_tien,0)) dep,
               SUM(IF(loai_giao_dich='tien_con_lai',so_tien,0)) bal,
               SUM(IF(loai_giao_dich='phu_phi',so_tien,0)) extra,
               SUM(IF(loai_giao_dich='hoan_tien',so_tien,0)) refund
               FROM giao_dich WHERE trang_thai='thanh_cong' GROUP BY ma_don) g ON g.ma_don=d.ma_don
            LEFT JOIN danh_gia dg ON dg.ma_don = d.ma_don
            WHERE tk.so_dien_thoai = ?
            ORDER BY d.ma_don DESC
            """, (rs, rowNum) -> new CustomerBookingDetail(
                rs.getBoolean("payment_review"),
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
                rs.getString("phan_hoi_quan_ly"),
                rs.getString("body"),
                rs.getString("so_hoa_don"),
                rs.getObject("tong_thanh_toan"),
                rs.getObject("dep"),
                rs.getObject("bal"),
                rs.getObject("extra"),
                rs.getObject("refund")
        ), auth.getName());
    }

    public record HoldRequest(@Positive long vehicleId, @NotNull LocalDateTime from, @NotNull LocalDateTime to, String voucherCode, boolean driver, List<String> extras) {}

    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("/customer/bookings/holds")
    public HoldResponse hold(Authentication auth, @Valid @RequestBody HoldRequest r) {
        var period = new RentalPeriod(r.from(), r.to());
        OnlineBookingChecks.forVehicle(jdbc, r.vehicleId(), period, r.driver());
        return HoldResponse.from(bookings.hold(auth.getName(), r.vehicleId(), period, r.voucherCode(), r.driver(), r.extras()));
    }

    public record QuickBookingRequest(@NotBlank String name,
                                      @Pattern(regexp = "^0[0-9]{9}$") String phone,
                                      @NotBlank String tempPassword,
                                      @Positive long vehicleId,
                                      @NotNull LocalDateTime from,
                                      @NotNull LocalDateTime to,
                                      @NotBlank String licensePhotoUrl) {}

    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping(value = "/public/quick-booking", consumes = org.springframework.http.MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public java.util.Map<String, Object> quickBooking(@RequestParam String name, @RequestParam String phone, @RequestParam String tempPassword,
                                                      @RequestParam long vehicleId, @RequestParam @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
                                                      @RequestParam @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
                                                      @RequestParam org.springframework.web.multipart.MultipartFile file, jakarta.servlet.http.HttpServletRequest request) throws java.io.IOException {
        if (!phone.matches("0[0-9]{9}") || name.isBlank() || name.length() > 100 || tempPassword.length() < 12 || tempPassword.length() > 64)
            throw new IllegalArgumentException("Thông tin đặt nhanh không hợp lệ");
        // Đặt nhanh chỉ hỗ trợ tự lái. Kiểm tra trước khi tải ảnh hoặc tạo tài khoản.
        var period = new RentalPeriod(from, to);
        OnlineBookingChecks.forVehicle(jdbc, vehicleId, period, false);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM tai_khoan WHERE so_dien_thoai=?", Integer.class, phone) > 0)
            throw new IllegalArgumentException("Số điện thoại đã có tài khoản, vui lòng đăng nhập");
        long now = System.currentTimeMillis();
        guestUploads.entrySet().removeIf(e -> now - e.getValue() > 60000);
        if (guestUploads.putIfAbsent(request.getRemoteAddr(), now) != null)
            throw new IllegalArgumentException("Vui lòng thử lại sau một phút");
        if (file.isEmpty() || file.getSize() > 5 * 1024 * 1024)
            throw new IllegalArgumentException("Ảnh tối đa 5MB");
        String url = media.upload(file.getBytes(), "kyc", java.util.Set.of("ROLE_CUSTOMER"));
        jdbc.update("INSERT INTO tai_khoan(ho_ten,so_dien_thoai,mat_khau_hash,vai_tro,la_vang_lai,can_doi_mat_khau) VALUES(?,?,?,'khach_hang',1,1)", name.trim(), phone, encoder.encode(tempPassword));
        Long customerId = jdbc.queryForObject("SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=?", Long.class, phone);
        jdbc.update("INSERT INTO ho_so_kyc(ma_tai_khoan,anh_gplx_url,trang_thai) VALUES(?,?,'chua_gui')", customerId, url);
        var hold = bookings.hold(phone, vehicleId, period);
        return java.util.Map.of("bookingId", hold.bookingId(), "total", hold.total(), "deposit", hold.deposit(), "expiresAt", hold.expiresAt(), "licensePhotoUrl", url);
    }

    @GetMapping("/customer/kyc")
    public Map<String, Object> myKyc(Authentication auth) {
        var rows = jdbc.queryForList("""
            SELECT k.so_cccd, k.so_gplx, k.ngay_het_han_gplx,
                   k.anh_cccd_truoc_url, k.anh_cccd_sau_url, k.anh_gplx_url,
                   k.trang_thai, k.ly_do_tu_choi, tk.hang_gplx
            FROM ho_so_kyc k
            JOIN tai_khoan tk ON tk.ma_tai_khoan = k.ma_tai_khoan
            WHERE tk.so_dien_thoai = ?
            """, auth.getName());
        if (rows.isEmpty()) {
            return Map.of("exists", false);
        }
        var r = rows.get(0);
        if ("chua_gui".equals(r.get("trang_thai"))) return Map.of("exists", false);
        var res = new LinkedHashMap<String, Object>();
        res.put("exists", true);
        res.put("soCccd", r.get("so_cccd") != null ? r.get("so_cccd").toString() : "");
        res.put("soGplx", r.get("so_gplx") != null ? r.get("so_gplx").toString() : "");
        res.put("ngayHetHanGplx", r.get("ngay_het_han_gplx") != null ? r.get("ngay_het_han_gplx").toString() : "");
        res.put("hangGplx", r.get("hang_gplx") != null ? r.get("hang_gplx").toString() : "");
        res.put("anhCccdTruocUrl", r.get("anh_cccd_truoc_url") != null ? r.get("anh_cccd_truoc_url").toString() : "");
        res.put("anhCccdSauUrl", r.get("anh_cccd_sau_url") != null ? r.get("anh_cccd_sau_url").toString() : "");
        res.put("anhGplxUrl", r.get("anh_gplx_url") != null ? r.get("anh_gplx_url").toString() : "");
        res.put("status", r.get("trang_thai") != null ? r.get("trang_thai").toString() : "cho_duyet");
        res.put("reason", r.get("ly_do_tu_choi") != null ? r.get("ly_do_tu_choi").toString() : "");
        return res;
    }

    @PostMapping(value = "/customer/kyc/ocr", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public OcrResult scanKycDocument(
            @RequestParam("type") String type,
            @RequestParam("file") MultipartFile file
    ) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn ảnh giấy tờ để quét");
        }
        if (file.getSize() > 5 * 1024 * 1024) {
            throw new IllegalArgumentException("Ảnh tối đa 5MB");
        }
        String contentType = file.getContentType();
        String normalizedContentType = contentType == null ? "" : contentType.trim().toLowerCase();
        if (!Set.of("image/jpeg", "image/jpg", "image/png").contains(normalizedContentType)) {
            throw new IllegalArgumentException("Chỉ hỗ trợ ảnh JPG hoặc PNG");
        }
        return ocrService.extract(file.getBytes(), file.getOriginalFilename(), type);
    }

    public record KycRequest(
            @NotBlank(message = "Vui lòng nhập số CCCD.")
            @Pattern(regexp = "^[0-9]{12}$", message = "Số CCCD phải gồm đúng 12 chữ số.")
            String soCccd,

            @NotBlank(message = "Vui lòng nhập số GPLX.")
            @Pattern(regexp = "^[A-Za-z0-9]{6,20}$", message = "Số GPLX gồm 6 đến 20 ký tự chữ hoặc số.")
            String soGplx,

            @NotNull(message = "Vui lòng chọn ngày hết hạn GPLX.")
            LocalDate ngayHetHanGplx,

            @NotBlank(message = "Thiếu ảnh CCCD mặt trước.")
            String anhCccdTruocUrl,

            @NotBlank(message = "Thiếu ảnh CCCD mặt sau.")
            String anhCccdSauUrl,

            @NotBlank(message = "Thiếu ảnh GPLX.")
            String anhGplxUrl,

            @NotBlank(message = "Vui lòng chọn hạng GPLX.")
            @Pattern(
                    regexp = "^(B|B1|B2|C|C1|D|D1|D2|E)$",
                    message = "Hạng GPLX không hợp lệ."
            )
            String hangGplx
    ) {}

    @PostMapping("/customer/kyc")
    @Transactional
    public StatusResponse submitKyc(Authentication auth, @Valid @RequestBody KycRequest r) {
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        if (r.ngayHetHanGplx().isBefore(today)) {
            throw new IllegalArgumentException("Ngày hết hạn GPLX phải từ hôm nay trở đi.");
        }

        String cleanCccd = r.soCccd().trim();
        int provinceCode = Integer.parseInt(cleanCccd.substring(0, 3));
        int genderCentury = cleanCccd.charAt(3) - '0';
        int birthYear = (genderCentury <= 1 ? 1900 : 2000) + Integer.parseInt(cleanCccd.substring(4, 6));
        int currentYear = today.getYear();
        if (provinceCode < 1 || provinceCode > 96 || genderCentury > 3 || birthYear < 1920 || birthYear > currentYear) {
            throw new IllegalArgumentException("Số CCCD không đúng cấu trúc hợp lệ.");
        }
        if (currentYear - birthYear < 18) {
            throw new IllegalArgumentException("Người thuê xe tự lái phải từ đủ 18 tuổi trở lên.");
        }

        String cleanGplx = r.soGplx().trim().toUpperCase();
        String normalizedGplx = cleanGplx.replaceAll("[\\s-]+", "");

        List<String> urls = List.of(
                r.anhCccdTruocUrl().trim(),
                r.anhCccdSauUrl().trim(),
                r.anhGplxUrl().trim()
        );
        if (urls.stream().anyMatch(u -> !u.startsWith("https://") || u.length() > 500)) {
            throw new IllegalArgumentException("Đường dẫn ảnh giấy tờ không hợp lệ.");
        }
        if (urls.get(0).equals(urls.get(1)) || urls.get(0).equals(urls.get(2)) || urls.get(1).equals(urls.get(2))) {
            throw new IllegalArgumentException("3 ảnh giấy tờ không được trùng nhau.");
        }

        Long userId = jdbc.queryForObject(
                "SELECT ma_tai_khoan FROM tai_khoan WHERE so_dien_thoai=? AND vai_tro='khach_hang' AND trang_thai='hoat_dong'",
                Long.class,
                auth.getName()
        );
        if (userId == null) {
            throw new IllegalArgumentException("Không tìm thấy tài khoản khách hàng hợp lệ.");
        }

        Integer dupCccd = jdbc.queryForObject("""
                SELECT COUNT(*) FROM ho_so_kyc
                WHERE so_cccd = ?
                  AND ma_tai_khoan <> ?
                  AND trang_thai IN ('cho_duyet', 'da_duyet')
                """, Integer.class, cleanCccd, userId);
        if (dupCccd != null && dupCccd > 0) {
            throw new IllegalArgumentException("Số CCCD này đã được đăng ký cho một tài khoản khác.");
        }

        Integer dupGplx = jdbc.queryForObject("""
                SELECT COUNT(*) FROM ho_so_kyc
                WHERE REPLACE(REPLACE(UPPER(COALESCE(so_gplx, '')), ' ', ''), '-', '') = ?
                  AND ma_tai_khoan <> ?
                  AND trang_thai IN ('cho_duyet', 'da_duyet')
                """, Integer.class, normalizedGplx, userId);
        if (dupGplx != null && dupGplx > 0) {
            throw new IllegalArgumentException("Số GPLX này đã được đăng ký cho một tài khoản khác.");
        }

        RentalDocuments.submit(
                jdbc,
                userId,
                cleanCccd,
                cleanGplx,
                r.hangGplx().trim().toUpperCase(),
                r.ngayHetHanGplx(),
                urls.get(0),
                urls.get(1),
                urls.get(2)
        );
        return new StatusResponse("cho_duyet");
    }

    @GetMapping("/customer/bookings/{bookingId}/contract")
    public java.util.Map<String, String> preview(Authentication auth, @PathVariable long bookingId) {
        return java.util.Map.of("body", RentalDocuments.preview(jdbc, bookingId, auth.getName()));
    }

    public record DepositRequest(boolean agreed, @NotBlank String contract, @NotBlank @Pattern(regexp = "^(momo|vnpay|chuyen_khoan)$") String method, @NotBlank String txCode) {}

    @PostMapping("/customer/bookings/{bookingId}/deposit")
    @Transactional
    public BookingStatusResponse payDeposit(Authentication auth, @PathVariable long bookingId,
                                            @Valid @RequestBody DepositRequest r) {
        if ("vnpay".equals(r.method())) throw new IllegalArgumentException("Thanh toán VNPay cần xác nhận từ cổng thanh toán.");
        var rows = jdbc.queryForList("""
            SELECT d.ma_don, d.tien_coc, d.trang_thai, d.gio_giu_cho_den, d.ma_voucher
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
        if (exp == null || !exp.isAfter(LocalDateTime.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) {
            jdbc.update("UPDATE don_thue SET trang_thai = 'da_huy' WHERE ma_don = ?", bookingId);
            throw new IllegalArgumentException("Da het thoi gian giu cho");
        }
        if (jdbc.queryForObject("""
                SELECT COUNT(*) FROM giao_dich WHERE ma_don=? AND loai_giao_dich='tien_coc'
                AND (trang_thai IN ('thanh_cong','cho_doi_soat') OR (phuong_thuc='vnpay'
                AND trang_thai='cho_xu_ly' AND COALESCE(vnp_het_han,DATE_ADD(ngay_giao_dich,INTERVAL 15 MINUTE))>NOW()))
                """, Integer.class, bookingId) > 0) {
            throw new IllegalArgumentException("Đơn đã có giao dịch. Kiểm tra trước khi thanh toán lại.");
        }
        if (!r.agreed() || !RentalDocuments.preview(jdbc, bookingId, auth.getName()).equals(r.contract()))
            throw new IllegalArgumentException("Vui lòng xem và đồng ý bản hợp đồng hiện tại");
        RentalDocuments.save(jdbc, bookingId, r.contract(), "customer");
        jdbc.update("""
            INSERT INTO giao_dich (ma_don, loai_giao_dich, phuong_thuc, so_tien, ma_giao_dich_cong, trang_thai)
            VALUES (?, 'tien_coc', ?, ?, ?, 'thanh_cong')
            """, bookingId, r.method(), row.get("tien_coc"), r.txCode());
        if (row.get("ma_voucher") != null)
            jdbc.update("UPDATE voucher SET so_luot_da_dung=so_luot_da_dung+1 WHERE ma_voucher=?", row.get("ma_voucher"));
        boolean valid = jdbc.queryForObject("""
            SELECT COUNT(*) FROM ho_so_kyc k JOIN don_thue d ON d.ma_khach_hang=k.ma_tai_khoan
            WHERE d.ma_don=? AND k.trang_thai='da_duyet' AND k.ngay_het_han_gplx>=DATE(d.ngay_tra)
            """, Integer.class, bookingId) > 0;
        String status = valid ? "da_xac_nhan" : "da_coc";
        jdbc.update("UPDATE don_thue SET trang_thai=? WHERE ma_don=?", status, bookingId);
        return new BookingStatusResponse(bookingId, status);
    }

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

    public record ReviewRequest(@Min(1) @Max(5) int rating, String comment, String photoUrl, List<String> photoUrls) {}

    @PostMapping("/customer/bookings/{bookingId}/review")
    @Transactional
    public ReviewResponse reviewTrip(Authentication auth, @PathVariable long bookingId,
                                     @Valid @RequestBody ReviewRequest r) {
        if (r.comment() == null || r.comment().isBlank() || r.comment().length() > 1000)
            throw new IllegalArgumentException("Đánh giá từ 1 đến 1.000 ký tự");
        Integer valid = jdbc.queryForObject("""
            SELECT COUNT(*) FROM don_thue d
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            WHERE d.ma_don = ? AND tk.so_dien_thoai = ? AND d.trang_thai = 'hoan_thanh'
            """, Integer.class, bookingId, auth.getName());
        if (valid == null || valid == 0) {
            throw new IllegalArgumentException("Chi duoc danh gia don thue da hoan thanh");
        }
        List<String> photos = r.photoUrls() != null ? r.photoUrls() : (r.photoUrl() == null || r.photoUrl().isBlank() ? List.of() : List.of(r.photoUrl()));
        if (photos.size() > 5 || photos.stream().anyMatch(x -> x == null || !x.startsWith("https://") || x.length() > 500))
            throw new IllegalArgumentException("Tối đa 5 ảnh hợp lệ");
        if (jdbc.queryForObject("SELECT COUNT(*) FROM danh_gia WHERE ma_don=?", Integer.class, bookingId) > 0)
            throw new IllegalArgumentException("Đơn đã được đánh giá");
        String imageJson;
        try {
            imageJson = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(photos);
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("Ảnh đánh giá không hợp lệ");
        }
        jdbc.update("INSERT INTO danh_gia (ma_don,so_sao,noi_dung,anh_danh_gia_urls) VALUES (?,?,?,?)", bookingId, r.rating(), r.comment(), imageJson);
        return new ReviewResponse(bookingId, r.rating());
    }
}
