package tndrive.infrastructure.persistence;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import tndrive.application.usecase.AccountUseCases;
import org.springframework.stereotype.Repository;
import com.fasterxml.jackson.databind.ObjectMapper;
import tndrive.application.port.OperationsPort;
import tndrive.domain.Operator;
//file tra tài khoản đang hoạt động và chi nhánh đang làm việc.
// Chuyển truy vấn đọc cho OperationsQueries, lệnh ghi cho OperationsCommands.
@Repository
public class JdbcOperationsAdapter extends SqlSupport implements OperationsPort {
    private final OperationsQueries queries;
    private final OperationsCommands commands;
    public JdbcOperationsAdapter(JdbcTemplate jdbc,ObjectMapper mapper,AccountUseCases accounts){super(jdbc,mapper);queries=new OperationsQueries(jdbc,mapper);commands=new OperationsCommands(jdbc,mapper,accounts);}
    public Operator operator(String phone){var r=row("SELECT t.ma_tai_khoan,t.vai_tro,(SELECT MIN(n.ma_chi_nhanh) FROM nhan_su_chi_nhanh n WHERE n.ma_tai_khoan=t.ma_tai_khoan AND n.dang_lam_viec=1) branch FROM tai_khoan t WHERE so_dien_thoai=? AND trang_thai='hoat_dong'",phone);String role=s(r,"vai_tro");if(!role.equals("quan_tri")&&!role.equals("quan_ly"))throw new SecurityException("Không có quyền điều hành");var actor=new Operator(n(r,"ma_tai_khoan"),role,r.get("branch")==null?null:n(r,"branch"));if(!actor.admin())actor.branch();return actor;}
    public Map<String,Object> snapshot(Operator a){return queries.snapshot(a);}
    public void execute(Operator a,String command,Map<String,Object> payload){commands.execute(a,command,payload);}
}
