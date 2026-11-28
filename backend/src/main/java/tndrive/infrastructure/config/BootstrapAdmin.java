package tndrive.infrastructure.config;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
@Configuration
public class BootstrapAdmin {
    @Bean ApplicationRunner seedFirstAdmin(JdbcTemplate jdbc, PasswordEncoder encoder,
            @Value("${app.bootstrap.admin-phone:}") String phone,
            @Value("${app.bootstrap.admin-password:}") String password){
        return args->{
            if(phone.isBlank() && password.isBlank()) return;
            if(!phone.matches("0[0-9]{9}") || password.length()<12)
                throw new IllegalStateException("Bootstrap admin cần SĐT 10 chữ số và mật khẩu từ 12 ký tự");
            Integer existing=jdbc.queryForObject("SELECT COUNT(*) FROM tai_khoan WHERE vai_tro='quan_tri'",Integer.class);
            if(existing!=null && existing==0){
                jdbc.update("INSERT INTO tai_khoan(ho_ten,so_dien_thoai,mat_khau_hash,vai_tro) VALUES ('TN DRIVE Admin',?,?,'quan_tri')",
                    phone,encoder.encode(password));
            }
        };
    }
}
