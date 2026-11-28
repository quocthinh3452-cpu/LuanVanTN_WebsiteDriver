package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import tndrive.application.port.BranchAssignmentPort;
@Repository
public final class JdbcBranchAssignmentAdapter implements BranchAssignmentPort {
    private final JdbcTemplate jdbc;
    public JdbcBranchAssignmentAdapter(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public void requireAssigned(String phone,long branchId){
        if(branchId<=0) throw new IllegalArgumentException("Chi nhánh không hợp lệ");
        Integer n=jdbc.queryForObject("""
            SELECT COUNT(*) FROM nhan_su_chi_nhanh ns
            JOIN tai_khoan tk ON tk.ma_tai_khoan=ns.ma_tai_khoan
            WHERE tk.so_dien_thoai=? AND tk.trang_thai='hoat_dong'
              AND ns.ma_chi_nhanh=? AND ns.dang_lam_viec=1
            """,Integer.class,phone,branchId);
        if(n==null || n==0)throw new SecurityException("Không được truy cập dữ liệu chi nhánh này");
    }
}
