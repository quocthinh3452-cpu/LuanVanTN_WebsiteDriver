package tndrive.infrastructure.security;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.*;
import org.springframework.stereotype.Service;
@Service
public class JdbcUserDetails implements UserDetailsService {
    private final JdbcTemplate jdbc;
    public JdbcUserDetails(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public UserDetails loadUserByUsername(String phone) throws UsernameNotFoundException {
        var users=jdbc.query("SELECT so_dien_thoai,mat_khau_hash,vai_tro,trang_thai FROM tai_khoan WHERE so_dien_thoai=?",
            (rs,i)->{
                String role=switch(rs.getString("vai_tro")){
                    case "khach_hang" -> "CUSTOMER";
                    case "nhan_vien" -> "STAFF";
                    case "quan_ly" -> "MANAGER";
                    case "quan_tri" -> "ADMIN";
                    default -> throw new IllegalStateException("Role không hợp lệ");
                };
                return User.withUsername(rs.getString("so_dien_thoai"))
                    .password(rs.getString("mat_khau_hash"))
                    .roles(role)
                    .disabled(!"hoat_dong".equals(rs.getString("trang_thai")))
                    .build();
            },phone);
        if(users.isEmpty())throw new UsernameNotFoundException("Không tồn tại tài khoản");
        return users.get(0);
    }
}
