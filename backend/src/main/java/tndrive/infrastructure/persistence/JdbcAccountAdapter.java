package tndrive.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tndrive.application.port.AccountPort;
import java.sql.Statement;

@Repository
public final class JdbcAccountAdapter implements AccountPort {
    private final JdbcTemplate jdbc;
    public JdbcAccountAdapter(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    @Override public long createCustomer(String name, String phone, String hash) {
        return insert(name, phone, hash, "khach_hang", null);
    }
    @Override @Transactional
    public long createEmployee(String name,
                               String phone,
                               String hash,
                               String initialCipher,
                               String role,
                               long branchId) {

        // Kiểm tra số điện thoại đã thuộc tài xế hay chưa
        if (!jdbc.queryForList("""
        SELECT ma_tai_xe
        FROM tai_xe
        WHERE so_dien_thoai = ?
        FOR UPDATE
        """, phone).isEmpty()) {

            throw new IllegalArgumentException(
                    "Số điện thoại đã thuộc hồ sơ tài xế, không thể tạo tài khoản nhân sự"
            );
        }

        // Tạo tài khoản nhân sự
        long id = insert(name, phone, hash, role, initialCipher);

        // Phân nhân sự vào chi nhánh
        jdbc.update("""
        INSERT INTO nhan_su_chi_nhanh(
            ma_tai_khoan,
            ma_chi_nhanh,
            ngay_bat_dau,
            dang_lam_viec
        )
        VALUES(?, ?, CURDATE(), 1)
        """, id, branchId);

        return id;
    }
    private long insert(String name, String phone, String hash, String role, String cipher) {
        var keys = new GeneratedKeyHolder();
        jdbc.update(c -> {
            var ps = c.prepareStatement("""
                INSERT INTO tai_khoan(ho_ten,so_dien_thoai,mat_khau_hash,vai_tro,
                                     can_doi_mat_khau,mat_khau_tam_ma_hoa)
                VALUES(?,?,?,?,?,?)
                """, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, name); ps.setString(2, phone); ps.setString(3, hash);
            ps.setString(4, role); ps.setBoolean(5, cipher != null); ps.setString(6, cipher);
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }
    @Override public Profile profile(String phone) {
        return jdbc.queryForObject("""
            SELECT t.ma_tai_khoan,t.ho_ten,t.so_dien_thoai,t.vai_tro,t.can_doi_mat_khau,
              (SELECT MIN(n.ma_chi_nhanh) FROM nhan_su_chi_nhanh n
                WHERE n.ma_tai_khoan=t.ma_tai_khoan AND n.dang_lam_viec=1) branch_id
            FROM tai_khoan t WHERE t.so_dien_thoai=? AND t.trang_thai='hoat_dong'
            """, (rs,i) -> new Profile(rs.getLong("ma_tai_khoan"),rs.getString("ho_ten"),
                rs.getString("so_dien_thoai"),rs.getString("vai_tro"),
                rs.getObject("branch_id")==null ? null : rs.getLong("branch_id"),
                rs.getBoolean("can_doi_mat_khau")), phone);
    }
    @Override public String passwordHash(String phone) {
        return jdbc.queryForObject("SELECT mat_khau_hash FROM tai_khoan WHERE so_dien_thoai=? AND trang_thai='hoat_dong'", String.class, phone);
    }
    @Override public String initialCipher(long id) {
        return jdbc.queryForObject("""
            SELECT CASE WHEN can_doi_mat_khau=1 THEN mat_khau_tam_ma_hoa ELSE NULL END
            FROM tai_khoan WHERE ma_tai_khoan=? AND vai_tro IN ('nhan_vien','quan_ly')
            """, String.class, id);
    }
    @Override public void updateName(String phone, String name) {
        jdbc.update("UPDATE tai_khoan SET ho_ten=? WHERE so_dien_thoai=? AND trang_thai='hoat_dong'", name, phone);
    }
    @Override public boolean changePassword(String phone, String name, String oldHash, String newHash) {
        return jdbc.update("""
            UPDATE tai_khoan SET ho_ten=?,mat_khau_hash=?,can_doi_mat_khau=0,mat_khau_tam_ma_hoa=NULL
            WHERE so_dien_thoai=? AND BINARY mat_khau_hash=BINARY ? AND trang_thai='hoat_dong'
            """, name, newHash, phone, oldHash)==1;
    }
}
