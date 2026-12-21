package tndrive.application.usecase;

import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;

/** Dùng chung cho báo giá, biểu mẫu thu hồi và lúc ghi nhận thanh toán. */
public record BranchFeePolicy(String branchId, List<Rule> rules, int kmPerDay,
                              int refundEarlyHours, long earlyRefundPerHour) {
    public record Rule(String id, String branchId, String name, String kind, long amount, boolean active) {
        public long number() { return Long.parseLong(id.substring(1)); }
    }

    public static BranchFeePolicy load(JdbcTemplate db, long branch, boolean settling) {
        String lock = settling ? " FOR UPDATE" : "";
        String key = "b" + branch;
        if (settling) {
            db.queryForMap("SELECT ma_chi_nhanh FROM chi_nhanh WHERE ma_chi_nhanh=? FOR UPDATE",branch);
        }
        var cfg = db.queryForMap("""
            SELECT km_moi_ngay, nguong_hoan_gio, hoan_moi_gio
            FROM cau_hinh_he_thong WHERE ma_cau_hinh=1
            """ + lock);
        var rules = db.query("""
            SELECT ma_quy_dinh,ten_phi,nhom_phi,so_tien_co_dinh
            FROM quy_dinh_phi WHERE ma_chi_nhanh=? AND dang_ap_dung=1 AND ngay_xoa IS NULL
            ORDER BY ma_quy_dinh
            """ + lock, (rs, i) -> new Rule("f" + rs.getLong("ma_quy_dinh"), key,
                rs.getString("ten_phi"), rs.getString("nhom_phi"), rs.getLong("so_tien_co_dinh"),true),branch);
        for (String kind : List.of("km","late")) {
            if (rules.stream().filter(r -> kind.equals(r.kind())).count()>1)
                throw new IllegalArgumentException("Chi nhánh đang bật nhiều mức phí cùng loại. Hãy kiểm tra bảng phí.");
        }
        return new BranchFeePolicy(key, rules,
                ((Number)cfg.get("km_moi_ngay")).intValue(),
                ((Number)cfg.get("nguong_hoan_gio")).intValue(),
                ((Number)cfg.get("hoan_moi_gio")).longValue());
    }
}
