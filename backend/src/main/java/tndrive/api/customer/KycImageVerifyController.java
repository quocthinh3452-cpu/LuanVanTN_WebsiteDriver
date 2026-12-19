package tndrive.api.customer;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import tndrive.infrastructure.kyc.GeminiKycVerifyService;
import tndrive.infrastructure.kyc.GeminiKycVerifyService.KycVerifyResult;

import java.io.IOException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Set;

@RestController
@RequestMapping("/api")
public class KycImageVerifyController {

    private static final Set<String> VALID_CLASSES = Set.of(
            "B", "B1", "B2", "C", "C1", "D", "D1", "D2", "E"
    );
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final GeminiKycVerifyService verifyService;
    private final JdbcTemplate jdbc;

    public KycImageVerifyController(GeminiKycVerifyService verifyService, JdbcTemplate jdbc) {
        this.verifyService = verifyService;
        this.jdbc = jdbc;
    }

    @PostMapping(value = "/customer/kyc/verify-images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public KycVerifyResult verifyImages(
            Authentication auth,
            @RequestParam("cccdFront") MultipartFile cccdFront,
            @RequestParam("cccdBack") MultipartFile cccdBack,
            @RequestParam("gplx") MultipartFile gplx,
            @RequestParam("soCccd") String soCccd,
            @RequestParam("soGplx") String soGplx,
            @RequestParam("hangGplx") String hangGplx,
            @RequestParam("ngayHetHanGplx") String ngayHetHanGplx
    ) throws IOException {
        LocalDate today = LocalDate.now(VN_ZONE);
        String cleanCccd = soCccd == null ? "" : soCccd.trim();
        String cleanGplx = soGplx == null ? "" : soGplx.trim().toUpperCase();
        String normalizedGplx = cleanGplx.replaceAll("[\\s-]+", "");
        String cleanClass = hangGplx == null ? "" : hangGplx.trim().toUpperCase();
        String cleanExpiry = ngayHetHanGplx == null ? "" : ngayHetHanGplx.trim();

        if (!cleanCccd.matches("^[0-9]{12}$")) {
            throw new IllegalArgumentException("Số CCCD phải gồm đúng 12 chữ số.");
        }
        validateCccdStructure(cleanCccd, today);

        if (!cleanGplx.matches("^[A-Za-z0-9]{6,20}$")) {
            throw new IllegalArgumentException("Số GPLX gồm 6 đến 20 ký tự chữ hoặc số.");
        }
        if (!VALID_CLASSES.contains(cleanClass)) {
            throw new IllegalArgumentException("Hạng GPLX không hợp lệ.");
        }

        LocalDate expiryDate;
        try {
            expiryDate = LocalDate.parse(cleanExpiry);
        } catch (DateTimeParseException ex) {
            throw new IllegalArgumentException("Ngày hết hạn GPLX không đúng định dạng.");
        }
        if (expiryDate.isBefore(today)) {
            throw new IllegalArgumentException("Ngày hết hạn GPLX phải từ hôm nay trở đi.");
        }

        var users = jdbc.queryForList(
                "SELECT ma_tai_khoan, ho_ten FROM tai_khoan WHERE so_dien_thoai=? AND vai_tro='khach_hang' AND trang_thai='hoat_dong'",
                auth.getName()
        );
        if (users.isEmpty()) {
            throw new IllegalArgumentException("Không tìm thấy tài khoản khách hàng hợp lệ.");
        }
        long userId = ((Number) users.get(0).get("ma_tai_khoan")).longValue();
        String expectedName = users.get(0).get("ho_ten") == null ? "" : users.get(0).get("ho_ten").toString().trim();

        // Chặn sớm trùng CCCD / GPLX trước khi đọc ảnh và gọi Gemini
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

        validateMultipart(cccdFront, "Ảnh CCCD mặt trước");
        validateMultipart(cccdBack, "Ảnh CCCD mặt sau");
        validateMultipart(gplx, "Ảnh GPLX");

        return verifyService.verify(
                cccdFront.getBytes(),
                cccdBack.getBytes(),
                gplx.getBytes(),
                cleanCccd,
                cleanGplx,
                cleanClass,
                expiryDate.toString(),
                expectedName
        );
    }

    private void validateCccdStructure(String cleanCccd, LocalDate today) {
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
    }

    private void validateMultipart(MultipartFile file, String label) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Thiếu " + label + ".");
        }
        if (file.getSize() > 5 * 1024 * 1024) {
            throw new IllegalArgumentException(label + " tối đa 5MB.");
        }
        String contentType = file.getContentType();
        String normalized = contentType == null ? "" : contentType.trim().toLowerCase();
        if (!Set.of("image/jpeg", "image/jpg", "image/png").contains(normalized)) {
            throw new IllegalArgumentException(label + " chỉ hỗ trợ định dạng JPG hoặc PNG.");
        }
    }
}
