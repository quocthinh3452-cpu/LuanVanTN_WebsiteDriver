package tndrive.infrastructure.persistence;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import tndrive.domain.Operator;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
//File quan trọng nhất. Chứa quy tắc phân ca, sửa/xóa, chống trùng, xác nhận công và các câu SQL ghi vào lich_lam_viec.
// OperationsService.execute bao toàn bộ lệnh trong một giao dịch.
final class ShiftOperations extends SqlSupport {
    private final Clock clock;

    ShiftOperations(JdbcTemplate db, ObjectMapper json) {
        this(db, json, Clock.system(ZoneId.of("Asia/Ho_Chi_Minh")));
    }

    ShiftOperations(JdbcTemplate db, ObjectMapper json, Clock clock) {
        super(db, json);
        this.clock = clock;
    }

    void execute(Operator actor, String command, Map<String,Object> p) {
        if (!"quan_ly".equals(actor.role())) throw new SecurityException("Chỉ quản lý chi nhánh được thao tác");
        long branch = actor.branch();
        if (p.containsKey("branchId")) actor.checkBranch(id(p,"branchId"));
        switch (command) {
            case "shift-create" -> create(branch,p);
            case "shift-update", "shift-delete" -> change(branch,p,command.equals("shift-delete"));
            case "shift-confirm", "shift-confirm-many" -> confirm(actor,p,command.equals("shift-confirm-many"));
            default -> throw new IllegalArgumentException("Thao tác ca không hợp lệ");
        }
    }

    private static SortedSet<Long> ids(Map<String,Object> p, String listKey, String singleKey) {
        var result = new TreeSet<Long>();
        if (!p.containsKey(listKey)) {
            result.add(id(p,singleKey));
        } else {
            check(p.get(listKey) instanceof List<?>, "Danh sách không hợp lệ");
            for (Object value : (List<?>) p.get(listKey)) {
                check(value != null && result.add(id(map("id",value),"id")), "Mã bị trùng hoặc để trống");
            }
        }
        check(!result.isEmpty() && result.first() > 0, "Chọn ít nhất một mục hợp lệ");
        return result;
    }

    private String activeEmployee(long person, long branch) {
        var people = rows("""
            SELECT t.ho_ten FROM tai_khoan t JOIN nhan_su_chi_nhanh n USING(ma_tai_khoan)
            WHERE t.ma_tai_khoan=? AND n.ma_chi_nhanh=? AND n.dang_lam_viec=1
              AND t.vai_tro='nhan_vien' AND t.trang_thai='hoat_dong' FOR UPDATE
            """,person,branch);
        check(!people.isEmpty(),"Nhân viên không hoạt động hoặc không thuộc chi nhánh");
        return s(people.get(0),"ho_ten");
    }

    private Map<String,Object> pending(long branch, long shift) {
        var found = rows("""
            SELECT * FROM lich_lam_viec WHERE ma_lich=? AND ma_chi_nhanh=? FOR UPDATE
            """,shift,branch);
        check(!found.isEmpty(),"Không tìm thấy ca trong chi nhánh. Vui lòng tải lại lịch.");
        var old = found.get(0);
        check("cho_xac_nhan".equals(s(old,"trang_thai_cong")),"Ca đã chốt công, không thể ghi lại");
        return old;
    }

    private static void duration(LocalDateTime start, LocalDateTime end) {
        check(start.getSecond()==0 && end.getSecond()==0 && start.getNano()==0 && end.getNano()==0,
              "Nhập thời gian theo phút");
        check(end.isAfter(start) && !end.isAfter(start.plusHours(16)),
              "Giờ kết thúc phải sau giờ bắt đầu và ca tối đa 16 giờ");
    }

    private String validatePlan(Map<String,Object> p, LocalDateTime start, LocalDateTime end,
                                LocalDateTime now) {
        duration(start,end);
        check(!start.toLocalDate().isBefore(now.toLocalDate()) && end.isAfter(now),
              "Chỉ xếp ca từ hôm nay và chưa kết thúc");
        if (!start.isBefore(now.truncatedTo(ChronoUnit.MINUTES))) return "Ca trực";
        check(b(p,"acknowledged") && !s(p,"reason").isBlank(),
              "Ca đã bắt đầu hôm nay. Cần xác nhận và ghi lý do xếp bổ sung.");
        return "Xếp bổ sung: " + req(p,"reason",230);
    }

    private void available(long person, String name, long except, LocalDateTime start, LocalDateTime end) {
        // [bắt đầu, kết thúc) cho phép hai ca liền kề. Không khóa cả khung giờ của chi nhánh.
        check(rows("""
            SELECT ma_lich FROM lich_lam_viec WHERE ma_tai_khoan=? AND ma_lich<>?
              AND bat_dau<? AND ket_thuc>? FOR UPDATE
            """,person,except,end,start).isEmpty(),name + " đã có ca trùng thời gian");
    }

    private void create(long branch, Map<String,Object> p) {
        var employees = ids(p,"personIds","personId");
        var start = date(p,"start");
        var end = date(p,"end");
        // Khóa từng người theo thứ tự mã ổn định, kiểm tra cả nhóm trước lần ghi đầu tiên.
        for (long person : employees) {
            String name = activeEmployee(person,branch);
            available(person,name,0,start,end);
        }
        String note = validatePlan(p,start,end,LocalDateTime.now(clock));
        for (long person : employees) {
            update("""
                INSERT INTO lich_lam_viec(ma_tai_khoan,ma_chi_nhanh,bat_dau,ket_thuc,noi_dung)
                VALUES(?,?,?,?,?)
                """,person,branch,start,end,note);
        }
    }

    private void change(long branch, Map<String,Object> p, boolean delete) {
        long shift = id(p,"id");
        var old = pending(branch,shift);
        var start = date(old,"bat_dau");
        var end = date(old,"ket_thuc");
        long person = n(old,"ma_tai_khoan");
        if (p.containsKey("oldStart")) {
            check(start.equals(date(p,"oldStart")) && end.equals(date(p,"oldEnd"))
                    && person==id(p,"oldPersonId"),"Lịch đã thay đổi, vui lòng tải lại");
        }
        var now = LocalDateTime.now(clock);
        check(end.isAfter(now),"Ca đã kết thúc, không được sửa hoặc xóa");
        boolean live = !start.isAfter(now);
        check(!delete || !live,"Không thể xóa ca đang trực");
        var newEnd = delete ? end : date(p,"end");
        // Ca tương lai đã gắn nhiệm vụ phải được điều phối lại. Với ca đang trực,
        // chỉ kiểm tra đoạn bị cắt nếu người quản lý rút ngắn ca.
        if (!live || newEnd.isBefore(end)) {
            var lower = live ? newEnd : start;
            check(rows("""
                SELECT ma_don FROM don_thue WHERE ma_chi_nhanh=?
                AND trang_thai IN ('da_coc','da_xac_nhan','dang_thue')
                AND ((ma_nhan_vien_giao_nhan=? AND trang_thai<>'dang_thue' AND ngay_nhan>=? AND ngay_nhan<?)
                  OR (ma_nhan_vien_thu=? AND ngay_tra>=? AND ngay_tra<?)) FOR UPDATE
                """,branch,person,lower,end,person,lower,end).isEmpty(),
                "Ca có nhiệm vụ giao hoặc thu xe. Hãy điều phối lại trước.");
        }
        if (delete) {
            update("DELETE FROM lich_lam_viec WHERE ma_lich=? AND ma_chi_nhanh=?",shift,branch);
            return;
        }
        var newStart = date(p,"start");
        long newPerson = id(p,"personId");
        String note;
        if (live) {
            check(person==newPerson && start.equals(newStart) && newEnd.isAfter(now),
                  "Ca đang trực chỉ được điều chỉnh giờ kết thúc còn ở tương lai");
            duration(newStart,newEnd);
            note = s(old,"noi_dung");
        } else {
            note = validatePlan(p,newStart,newEnd,now);
        }
        available(newPerson,activeEmployee(newPerson,branch),shift,newStart,newEnd);
        update("""
            UPDATE lich_lam_viec SET ma_tai_khoan=?,bat_dau=?,ket_thuc=?,noi_dung=?
            WHERE ma_lich=? AND ma_chi_nhanh=?
            """,newPerson,newStart,newEnd,note,shift,branch);
    }

    private void checkHandoverTimes(long branch, long person, long shift,
                                    LocalDateTime start, LocalDateTime end,
                                    LocalDateTime in, LocalDateTime out) {
        // Đối chiếu người ký từng biên bản, kể cả khi hai nhân viên khác nhau.
        var events = rows("""
                SELECT bb.ma_don, bb.loai_bien_ban, bb.thoi_gian
                FROM bien_ban_giao_nhan bb
                JOIN don_thue d ON d.ma_don = bb.ma_don
                WHERE bb.ma_nhan_vien = ? AND d.ma_chi_nhanh = ?
                  AND bb.da_xac_nhan = 1 AND bb.loai_bien_ban IN ('giao','nhan')
                  AND bb.thoi_gian >= ? AND bb.thoi_gian < ?
                ORDER BY bb.thoi_gian FOR UPDATE
                """, person, branch, start, end);
        for (var event : events) {
            var at = date(event, "thoi_gian");
            String action = "giao".equals(s(event,"loai_bien_ban")) ? "giao xe" : "nhận xe";
            String detail = "Ca #" + shift + ": nhân viên đã " + action + " đơn #" + n(event, "ma_don")
                    + " lúc " + at.format(java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss dd/MM/yyyy")) + ". ";
            check(in != null && out != null, detail + "Không thể ghi vắng.");
            check(!at.isBefore(in) && at.isBefore(out),
                    detail + "Giờ vào phải trước hoặc bằng và giờ ra phải sau thời điểm này.");
        }
    }

    private void confirm(Operator actor, Map<String,Object> p, boolean many) {
        check(many == p.containsKey("ids"), "Danh sách ca không hợp lệ");
        var selected = ids(p,"ids","id");
        String state = s(p,"attendance");
        boolean absent = "vang".equals(state);
        check("da_xac_nhan".equals(state) || (!many && absent),"Trạng thái công không hợp lệ");
        String note = s(p,"attendanceNote");
        check(note.length()<=255 && (!absent || !note.isBlank()),"Ghi lý do khi vắng, tối đa 255 ký tự");
        long rest = absent ? 0 : range(p,"breakMinutes",0,959);
        for (long shift : selected) {
            var old = pending(actor.branch(),shift);
            var start = date(old,"bat_dau");
            var end = date(old,"ket_thuc");
            var now = LocalDateTime.now(clock);
            check(!end.isAfter(now),"Chỉ xác nhận công khi ca đã kết thúc");
            LocalDateTime in = null, out = null;
            if (!absent) {
                in = many ? start : date(p,"actualStart");
                out = many ? end : date(p,"actualEnd");
                duration(in,out);
                check(!out.isAfter(now) && in.isBefore(end) && out.isAfter(start),
                      "Giờ thực tế phải giao với ca đã phân và không vượt thời điểm hiện tại");
                check(Duration.between(in,out).toMinutes()>rest,"Phút nghỉ phải ít hơn thời lượng làm");
                check((!in.isBefore(start) && !out.isAfter(end)) || !note.isBlank(),
                      "Cần ghi chú khi làm ngoài giờ đã phân");
                long person = n(old,"ma_tai_khoan");
                // Cho phép chốt ca lịch sử của người đã chuyển chi nhánh.
                check(!rows("SELECT ma_tai_khoan FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE",person).isEmpty(),
                      "Không tìm thấy nhân viên");
                check(rows("""
                    SELECT ma_lich FROM lich_lam_viec WHERE ma_tai_khoan=? AND ma_lich<>?
                      AND trang_thai_cong='da_xac_nhan' AND gio_vao_thuc_te<? AND gio_ra_thuc_te>? FOR UPDATE
                    """,person,shift,out,in).isEmpty(),"Giờ thực tế trùng ca đã xác nhận của nhân viên");
            }
            checkHandoverTimes(actor.branch(), n(old,"ma_tai_khoan"), shift, start, end, in, out);
            check(db.update("""
                UPDATE lich_lam_viec SET trang_thai_cong=?,gio_vao_thuc_te=?,gio_ra_thuc_te=?,
                    phut_nghi=?,ghi_chu_cong=?,ma_nguoi_xac_nhan=?,thoi_gian_xac_nhan=?
                WHERE ma_lich=? AND ma_chi_nhanh=? AND trang_thai_cong='cho_xac_nhan'
                """,state,in,out,rest,note,actor.id(),now.withNano(0),shift,actor.branch())==1,
                "Ca đã thay đổi, vui lòng tải lại lịch");
        }
    }
}
