package tndrive.api;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import tndrive.api.dto.BranchResponse;
import tndrive.api.dto.VehicleResponse;
import tndrive.application.usecase.AccountUseCases;
import tndrive.application.usecase.CatalogUseCases;
import tndrive.domain.RentalPeriod;
import tndrive.infrastructure.persistence.OnlineBookingChecks;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/public")
public class PublicController {
    private final CatalogUseCases catalog;
    private final AccountUseCases accounts;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();

    public PublicController(CatalogUseCases catalog, AccountUseCases accounts, JdbcTemplate jdbc) {
        this.catalog = catalog;
        this.accounts = accounts;
        this.jdbc = jdbc;
    }

    public record PublicVehicleReview(
            long id,
            long bookingId,
            String customerName,
            int rating,
            String comment,
            String reviewDate,
            List<String> images,
            String managerReply
    ) {}

    @GetMapping("/vehicles")
    public List<tndrive.domain.CatalogVehicle> vehicles() {
        return catalog.publicVehicles();
    }

    @GetMapping("/branches")
    public List<BranchResponse> branches() {
        return catalog.branches().stream().map(BranchResponse::from).toList();
    }

    @GetMapping("/vehicles/available")
    public List<VehicleResponse> available(
            @RequestParam long branchId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(defaultValue = "false") boolean driver,
            org.springframework.security.core.Authentication auth) {
        var period = new RentalPeriod(from, to);
        // Chỉ nhân viên đăng nhập mới tra lịch tại quầy sát giờ. Các API đặt online luôn kiểm tra lại.
        boolean staff = auth != null && auth.isAuthenticated()
                && auth.getAuthorities().stream().anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
        if (!staff) OnlineBookingChecks.forBranch(jdbc, branchId, period, driver);
        return catalog.search(branchId, period).stream().map(VehicleResponse::from).toList();
    }

    @GetMapping("/vehicles/{vehicleId}/reviews")
    public List<PublicVehicleReview> vehicleReviews(@PathVariable long vehicleId) {
        return jdbc.query("""
            SELECT dg.*, tk.ho_ten
            FROM danh_gia dg
            JOIN don_thue d ON d.ma_don = dg.ma_don
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            WHERE d.ma_xe = ?
            ORDER BY dg.ma_don DESC
            """, (rs, rowNum) -> mapReviewRow(rs), vehicleId);
    }

    @GetMapping("/branches/{branchId}/reviews")
    public List<PublicVehicleReview> branchReviews(@PathVariable long branchId) {
        return jdbc.query("""
            SELECT dg.*, tk.ho_ten
            FROM danh_gia dg
            JOIN don_thue d ON d.ma_don = dg.ma_don
            JOIN tai_khoan tk ON tk.ma_tai_khoan = d.ma_khach_hang
            JOIN xe x ON x.ma_xe = d.ma_xe
            WHERE x.ma_chi_nhanh = ?
            ORDER BY dg.ma_don DESC
            """, (rs, rowNum) -> mapReviewRow(rs), branchId);
    }

    private PublicVehicleReview mapReviewRow(ResultSet rs) throws java.sql.SQLException {
        long bookingId = rs.getLong("ma_don");
        return new PublicVehicleReview(
                bookingId,
                bookingId,
                rs.getString("ho_ten"),
                rs.getInt("so_sao"),
                rs.getString("noi_dung") != null ? rs.getString("noi_dung") : "",
                extractReviewDate(rs),
                parseImages(rs.getString("anh_danh_gia_urls")),
                rs.getString("phan_hoi_quan_ly") != null ? rs.getString("phan_hoi_quan_ly") : ""
        );
    }

    private String extractReviewDate(ResultSet rs) {
        try {
            var meta = rs.getMetaData();
            for (int i = 1; i <= meta.getColumnCount(); i++) {
                String col = meta.getColumnLabel(i).toLowerCase();
                if (col.contains("ngay") || col.contains("created") || col.contains("thoi_gian")) {
                    Timestamp ts = rs.getTimestamp(i);
                    if (ts != null) {
                        return ts.toLocalDateTime().format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
                    }
                }
            }
        } catch (Exception ignored) {}
        return "";
    }

    private List<String> parseImages(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) return List.of();
        try {
            List<String> list = mapper.readValue(rawJson, new TypeReference<List<String>>() {});
            return list != null ? list : List.of();
        } catch (Exception e) {
            return List.of();
        }
    }

    public record RegisterRequest(@NotBlank String name, @NotBlank String phone, @NotBlank String password) {}

    @ResponseStatus(HttpStatus.CREATED)
    @PostMapping("/register")
    public Object register(@Valid @RequestBody RegisterRequest r) {
        return Map.of("customerId", accounts.registerCustomer(r.name(), r.phone(), r.password()));
    }
}
