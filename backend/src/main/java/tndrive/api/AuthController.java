package tndrive.api;

import jakarta.annotation.PostConstruct;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;

    public AuthController(JdbcTemplate jdbc, PasswordEncoder encoder) {
        this.jdbc = jdbc;
        this.encoder = encoder;
    }

    public record UserMeResponse(long id, String name, String phone, String role, Long branchId) {}

    public record ProfileUpdateRequest(@NotBlank String name, String newPassword) {}

    public record StatusResponse(String status) {}

    @PostConstruct
    public void syncDemoPasswords() {
        jdbc.update(
                "UPDATE tai_khoan SET mat_khau_hash = ? WHERE so_dien_thoai IN ('0901234567', '0902222222')",
                encoder.encode("1234567890")
        );
    }

    @GetMapping("/me")
    public UserMeResponse me(Authentication auth) {
        return jdbc.queryForObject("""
            SELECT tk.ma_tai_khoan,
                   tk.ho_ten,
                   tk.so_dien_thoai,
                   tk.vai_tro,
                   (SELECT ns.ma_chi_nhanh FROM nhan_su_chi_nhanh ns
                    WHERE ns.ma_tai_khoan = tk.ma_tai_khoan AND ns.dang_lam_viec = 1 LIMIT 1) AS branch_id
            FROM tai_khoan tk
            WHERE tk.so_dien_thoai = ? AND tk.trang_thai = 'hoat_dong'
            """, (rs, rowNum) -> new UserMeResponse(
                rs.getLong("ma_tai_khoan"),
                rs.getString("ho_ten"),
                rs.getString("so_dien_thoai"),
                rs.getString("vai_tro"),
                rs.getObject("branch_id") == null ? null : rs.getLong("branch_id")
        ), auth.getName());
    }

    @PutMapping("/profile")
    public StatusResponse updateProfile(Authentication auth, @Valid @RequestBody ProfileUpdateRequest r) {
        if (r.newPassword() != null && !r.newPassword().isBlank()) {
            if (r.newPassword().length() < 6) {
                throw new IllegalArgumentException("Mat khau moi phai tu 6 ky tu tro len");
            }
            jdbc.update("""
                UPDATE tai_khoan
                SET ho_ten = ?, mat_khau_hash = ?, can_doi_mat_khau = 0
                WHERE so_dien_thoai = ?
                """, r.name().trim(), encoder.encode(r.newPassword()), auth.getName());
        } else {
            jdbc.update("""
                UPDATE tai_khoan
                SET ho_ten = ?
                WHERE so_dien_thoai = ?
                """, r.name().trim(), auth.getName());
        }
        return new StatusResponse("updated");
    }
}