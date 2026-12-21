package tndrive.infrastructure.persistence;

import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import com.fasterxml.jackson.databind.ObjectMapper;
import tndrive.domain.Operator;

// OperationsService.execute thực thi trong một giao dịch.
final class FeeCommands extends SqlSupport {
    FeeCommands(JdbcTemplate db, ObjectMapper json) { super(db, json); }

    void execute(Operator actor, String command, Map<String, Object> p) {
        if (!"quan_ly".equals(actor.role())) throw new SecurityException("Chỉ quản lý chi nhánh được sửa bảng phí");
        long branch = actor.branch();
        actor.checkBranch(id(p,"branchId"));
        boolean delete = "fee-delete".equals(command);
        boolean create = !delete && b(p,"create");
        long feeId = create ? 0 : id(p,"id");
        // Khóa theo chi nhánh kể cả khi chưa có quy tắc để ngăn hai lần bật đồng thời.
        check(!rows("SELECT ma_chi_nhanh FROM chi_nhanh WHERE ma_chi_nhanh=? FOR UPDATE",branch).isEmpty(),
                "Không tìm thấy chi nhánh");
        Map<String,Object> original = null;
        if (!create) {
            var saved = rows("""
                    SELECT ten_phi,nhom_phi,so_tien_co_dinh,dang_ap_dung FROM quy_dinh_phi
                    WHERE ma_quy_dinh=? AND ma_chi_nhanh=? AND ngay_xoa IS NULL FOR UPDATE
                    """,feeId,branch);
            check(!saved.isEmpty(),"Không tìm thấy quy tắc trong chi nhánh. Vui lòng tải lại.");
            original = saved.get(0);
            if (p.containsKey("oldName")) {
                check(s(original,"ten_phi").equals(s(p,"oldName")) &&
                      s(original,"nhom_phi").equals(s(p,"oldKind")) &&
                      n(original,"so_tien_co_dinh")==n(p,"oldAmount") &&
                      b(original,"dang_ap_dung")==b(p,"oldActive"),
                      "Quy tắc đã thay đổi. Vui lòng tải lại trước khi thao tác.");
            }
        }
        if (delete) {
            update("""
                UPDATE quy_dinh_phi SET ngay_xoa=NOW(), dang_ap_dung=0
                WHERE ma_quy_dinh=? AND ma_chi_nhanh=? AND ngay_xoa IS NULL
                """,feeId,branch);
            return;
        }

        boolean active = p.containsKey("active") ? b(p,"active") : create || b(original,"dang_ap_dung");
        String name = create || p.containsKey("name") ? req(p,"name",100) : s(original,"ten_phi");
        String kind = create || p.containsKey("kind") ? s(p,"kind") : s(original,"nhom_phi");
        long amount = create || p.containsKey("amount")
                ? range(p,"amount",1,999_999_999_999L) : n(original,"so_tien_co_dinh");
        check(Set.of("late","km","damage").contains(kind),"Loại phụ phí không hợp lệ");
        if (active) {
            check(rows("""
                SELECT ma_quy_dinh FROM quy_dinh_phi WHERE ma_chi_nhanh=? AND ma_quy_dinh<>?
                AND ngay_xoa IS NULL AND dang_ap_dung=1 AND nhom_phi=?
                AND (nhom_phi<>'damage' OR LOWER(TRIM(ten_phi))=LOWER(?)) FOR UPDATE
                """,branch,feeId,kind,name).isEmpty(),
                "damage".equals(kind) ? "Tên hạng mục này đã được áp dụng." :
                    "Chỉ được bật một mức phí cho mỗi loại trả trễ hoặc vượt km.");
        }
        if (create) {
            update("""
                INSERT INTO quy_dinh_phi(ma_chi_nhanh,ten_phi,kieu_tinh,so_tien_co_dinh,dang_ap_dung,nhom_phi)
                VALUES(?,?,'co_dinh',?,?,?)
                """,branch,name,amount,active,kind);
        } else {
            update("""
                UPDATE quy_dinh_phi SET ten_phi=?,nhom_phi=?,so_tien_co_dinh=?,dang_ap_dung=?
                WHERE ma_quy_dinh=? AND ma_chi_nhanh=? AND ngay_xoa IS NULL
                """,name,kind,amount,active,feeId,branch);
        }
    }
}
