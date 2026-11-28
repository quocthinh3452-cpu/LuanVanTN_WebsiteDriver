package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tndrive.application.port.AccountPort;
import java.sql.Statement;
import java.sql.Date;
import java.time.LocalDate;
@Repository
public final class JdbcAccountAdapter implements AccountPort {
    private final JdbcTemplate jdbc;
    public JdbcAccountAdapter(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public long createCustomer(String name,String phone,String hash){return insert(name,phone,hash,"khach_hang");}
    @Override @Transactional public long createEmployee(String name,String phone,String hash,String role,long branchId){
        long id=insert(name,phone,hash,role);
        jdbc.update("INSERT INTO nhan_su_chi_nhanh (ma_tai_khoan,ma_chi_nhanh,ngay_bat_dau,dang_lam_viec) VALUES (?,?,?,1)",id,branchId,Date.valueOf(LocalDate.now()));
        return id;
    }
    private long insert(String name,String phone,String hash,String role){
        var keys=new GeneratedKeyHolder();
        jdbc.update(c->{var ps=c.prepareStatement("INSERT INTO tai_khoan (ho_ten,so_dien_thoai,mat_khau_hash,vai_tro) VALUES (?,?,?,?)",Statement.RETURN_GENERATED_KEYS);
            ps.setString(1,name);ps.setString(2,phone);ps.setString(3,hash);ps.setString(4,role);return ps;},keys);
        return keys.getKey().longValue();
    }
}
