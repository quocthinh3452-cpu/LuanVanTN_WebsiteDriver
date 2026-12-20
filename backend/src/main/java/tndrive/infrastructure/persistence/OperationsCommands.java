package tndrive.infrastructure.persistence;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.time.*;
import org.springframework.jdbc.core.JdbcTemplate;
import tndrive.application.usecase.AccountUseCases;
import com.fasterxml.jackson.databind.ObjectMapper;
import tndrive.domain.Operator;

final class OperationsCommands extends SqlSupport {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final AccountUseCases accounts;
    OperationsCommands(JdbcTemplate db,ObjectMapper json,AccountUseCases accounts){super(db,json);this.accounts=accounts;}
    private void branch(Operator a,long id){a.checkBranch(id);check(count("SELECT COUNT(*) FROM chi_nhanh WHERE ma_chi_nhanh=?",id)==1,"Chi nhánh không tồn tại");}
    private Map< String, Object > vehicle(Operator a,long id){var r=row("SELECT * FROM xe WHERE ma_xe=? FOR UPDATE",id);a.checkBranch(n(r,"ma_chi_nhanh"));return r;}
    private Map< String, Object > order(Operator a,long id){var r=row("SELECT * FROM don_thue WHERE ma_don=? FOR UPDATE",id);a.checkBranch(n(r,"ma_chi_nhanh"));return r;}
    private void staff(long id,long branch){check(count("SELECT COUNT(*) FROM tai_khoan t JOIN nhan_su_chi_nhanh n USING(ma_tai_khoan) WHERE t.ma_tai_khoan=? AND n.ma_chi_nhanh=? AND n.dang_lam_viec=1 AND t.vai_tro='nhan_vien' AND t.trang_thai='hoat_dong'",id,branch)==1,"Nhân viên không hợp lệ tại chi nhánh");row("SELECT ma_tai_khoan FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE",id);}
    private boolean busy(long id){return count("SELECT COUNT(*) FROM don_thue WHERE ma_xe=? AND (trang_thai IN ('da_coc','da_xac_nhan','dang_thue') OR (trang_thai='cho_coc' AND gio_giu_cho_den>NOW()))",id)>0;}
    private boolean activeMaintenance(long id){return count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND trang_thai IN ('du_kien','dang_lam')",id)>0;}
    private void interval(LocalDateTime start,LocalDateTime end){check(end.isAfter(start),"Kết thúc phải sau bắt đầu");}
    private void noRental(long car,LocalDateTime from,LocalDateTime to){check(count("SELECT COUNT(*) FROM don_thue WHERE ma_xe=? AND (trang_thai IN ('da_coc','da_xac_nhan','dang_thue') OR (trang_thai='cho_coc' AND gio_giu_cho_den>NOW())) AND ngay_nhan<? AND ngay_tra>?",car,to,from)==0,"Xe có đơn thuê trùng lịch");}

    void execute(Operator a,String command,Map< String, Object > p){
        switch(command){
            case "branch-save" -> saveBranch(a,p);
            case "employee-create" -> createEmployee(a,p);
            case "voucher-delete" -> {
                long i=id(p,"id");
                var v=row("SELECT ma_chi_nhanh,so_luot_da_dung FROM voucher WHERE ma_voucher=? FOR UPDATE",i);
                if(v.get("ma_chi_nhanh")==null)a.requireAdmin();else a.checkBranch(n(v,"ma_chi_nhanh"));
                check(n(v,"so_luot_da_dung")==0 && count("SELECT COUNT(*) FROM don_thue WHERE ma_voucher=?",i)==0,"Mã đã gắn với đơn. Hãy tắt mã để giữ lịch sử.");
                update("DELETE FROM voucher WHERE ma_voucher=?",i);
            }
            case "employee-update" -> updateEmployee(a,p);
            case "employee-reset-password" -> resetEmployeePassword(a, p);
            case "category-save","category-delete" -> category(a,command,p);
            case "vehicle-save" -> saveVehicle(a,p);
            case "shift-create","shift-update","shift-delete" -> shift(a,command,p);
            case "contract-publish" -> {
                check("quan_ly".equals(a.role()),"Chỉ quản lý được phát hành mẫu");
                String terms=req(p,"terms",12000).replace("\r","");
                check(terms.length()>=30 && terms.chars().noneMatch(c->c<32 && c!=10 && c!=9),"Nội dung điều khoản chưa hợp lệ");
                update("INSERT INTO mau_hop_dong(branch_id,created_by,terms) VALUES(?,?,?)",a.branch(),a.id(),terms);
            }
            case "driver-add" -> addDriver(a,p);
            case "assignment-save" -> assign(a,p);
            case "maintenance-create","maintenance-done","maintenance-cancel" -> maintenance(a,command,p);
            case "voucher-save" -> voucher(a,p);
            case "fee-save" -> fee(a,p);
            case "review-reply" -> {long i=id(p,"id");var r=row("SELECT d.ma_chi_nhanh FROM danh_gia g JOIN don_thue d USING(ma_don) WHERE g.ma_danh_gia=?",i);a.checkBranch(n(r,"ma_chi_nhanh"));update("UPDATE danh_gia SET phan_hoi_quan_ly=?,ma_nguoi_phan_hoi=? WHERE ma_danh_gia=?",req(p,"reply",1000),a.id(),i);}
            case "blacklist-add","blacklist-remove" -> blacklist(a,command,p);
            case "booking-cancel" -> cancel(a,p);
            case "invoice-issue" -> invoice(a,p);
            case "settings-save" -> settings(a,p);
            case "ai-save" -> {a.requireAdmin();update("UPDATE cau_hinh_he_thong SET mo_hinh_chatbot=?,huong_dan_chatbot=?,chatbot_bat=? WHERE ma_cau_hinh=1",req(p,"model",60),req(p,"prompt",10000),b(p,"enabled"));}
            case "banner-save" -> {a.requireAdmin();String heading=req(p,"heading",120),image=url(p,"image",true),subtitle=s(p,"subtitle");check(subtitle.length()<=500,"Mô tả quá dài");var old=rows("SELECT ma_banner FROM banner ORDER BY thu_tu,ma_banner LIMIT 1 FOR UPDATE");if(old.isEmpty())update("INSERT INTO banner(tieu_de,anh_banner_url,mo_ta,dang_hien) VALUES(?,?,?,?)",heading,image,subtitle,b(p,"enabled"));else update("UPDATE banner SET tieu_de=?,anh_banner_url=?,mo_ta=?,dang_hien=? WHERE ma_banner=?",heading,image,subtitle,b(p,"enabled"),old.get(0).get("ma_banner"));}
            default -> throw new IllegalArgumentException("Thao tác không được hỗ trợ");
        }
    }

    private void saveBranch(Operator a,Map< String, Object > p){
        boolean create=b(p,"create");long i=create?0:id(p,"id");if(create)a.requireAdmin();else branch(a,i);
        String name=req(p,"name",100),address=req(p,"address",255),phone=phone(p),hours=req(p,"hours",100),maps=url(p,"mapsUrl",false);
        check(count("SELECT COUNT(*) FROM chi_nhanh WHERE ma_chi_nhanh<>? AND (ten_chi_nhanh=? OR dia_chi=?)",i,name,address)==0,"Chi nhánh trùng tên hoặc địa chỉ");
        String state=b(p,"active")?"hoat_dong":"tam_ngung";if(create){update("INSERT INTO chi_nhanh(ten_chi_nhanh,dia_chi,so_dien_thoai,lien_ket_google_maps,gio_hoat_dong,trang_thai) VALUES(?,?,?,?,?,?)",name,address,phone,maps,hours,state);i=db.queryForObject("SELECT LAST_INSERT_ID()",Long.class);}else update("UPDATE chi_nhanh SET ten_chi_nhanh=?,dia_chi=?,so_dien_thoai=?,lien_ket_google_maps=?,gio_hoat_dong=?,trang_thai=? WHERE ma_chi_nhanh=?",name,address,phone,maps,hours,state,i);
        if(a.admin()&&optionalId(p,"managerId")!=null){long m=id(p,"managerId");check(count("SELECT COUNT(*) FROM tai_khoan WHERE ma_tai_khoan=? AND vai_tro='quan_ly' AND trang_thai='hoat_dong'",m)==1,"Quản lý không hợp lệ");check(count("SELECT COUNT(*) FROM nhan_su_chi_nhanh WHERE ma_tai_khoan=? AND ma_chi_nhanh<>? AND dang_lam_viec=1",m,i)==0,"Quản lý đã phụ trách chi nhánh khác");update("UPDATE nhan_su_chi_nhanh n JOIN tai_khoan t USING(ma_tai_khoan) SET n.dang_lam_viec=0 WHERE n.ma_chi_nhanh=? AND t.vai_tro='quan_ly' AND n.ma_tai_khoan<>?",i,m);update("INSERT INTO nhan_su_chi_nhanh(ma_tai_khoan,ma_chi_nhanh,ngay_bat_dau,dang_lam_viec) VALUES(?,?,CURDATE(),1) ON DUPLICATE KEY UPDATE dang_lam_viec=1",m,i);}
    }

    private void createEmployee(Operator a, Map< String, Object > p) {
        a.requireAdmin();
        long br = id(p,"branchId");
        branch(a,br);
        String role = s(p,"role");
        check(Set.of("staff","manager").contains(role),"Vai trò không hợp lệ");
        Object value = p.get("password");
        String pw = value instanceof String ? (String)value : null;
        long employeeId = accounts.createEmployee(req(p,"name",100),phone(p),pw,
                role.equals("staff")?"nhan_vien":"quan_ly",br);
        update("UPDATE tai_khoan SET hang_gplx=? WHERE ma_tai_khoan=?",s(p,"licenseClass"),employeeId);
    }

    private void updateEmployee(Operator a,Map< String, Object > p){
        a.requireAdmin();
        long i=id(p,"id");
        var old=row("SELECT vai_tro,trang_thai FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE",i);
        check(Set.of("nhan_vien","quan_ly").contains(s(old,"vai_tro")),"Không thể sửa tài khoản này");
        boolean active=b(p,"active");
        boolean alreadyLocked="tam_khoa".equals(s(old,"trang_thai"));
        String role=s(p,"role");
        check(Set.of("staff","manager").contains(role),"Vai trò không hợp lệ");
        String nextRole=role.equals("staff")?"nhan_vien":"quan_ly";
        long br=id(p,"branchId");
        branch(a,br);
        boolean moved=count("SELECT COUNT(*) FROM nhan_su_chi_nhanh WHERE ma_tai_khoan=? AND ma_chi_nhanh=? AND dang_lam_viec=1",i,br)==0;
        if(!active||moved||!nextRole.equals(s(old,"vai_tro")))
            check(count("""
    SELECT COUNT(*)
    FROM don_thue
    WHERE trang_thai IN ('da_coc','da_xac_nhan','dang_thue')
    AND ma_nhan_vien_giao_nhan = ?
    """, i) == 0,
    "Nhân sự còn nhiệm vụ đang hoạt động");
        if(moved){
            check(count("SELECT COUNT(*) FROM lich_lam_viec WHERE ma_tai_khoan=? AND ket_thuc>NOW()",i)==0,"Cần xử lý ca trực tương lai trước khi điều chuyển");
            update("UPDATE nhan_su_chi_nhanh SET dang_lam_viec=0 WHERE ma_tai_khoan=?",i);
            update("INSERT INTO nhan_su_chi_nhanh(ma_tai_khoan,ma_chi_nhanh,ngay_bat_dau,dang_lam_viec) VALUES(?,?,CURDATE(),1) ON DUPLICATE KEY UPDATE dang_lam_viec=1",i,br);
        }
        String reason = s(p, "lockReason");
        if(!active) check(!reason.isBlank(),"Thiếu lý do khóa");
        check(reason.length() <= 255, "Lý do khóa quá dài");
        if (!active) {
            if (alreadyLocked) {
                update("UPDATE tai_khoan SET trang_thai='tam_khoa',vai_tro=?,hang_gplx=?,ho_ten=?,ly_do_khoa=COALESCE(NULLIF(?,''),ly_do_khoa),ma_nguoi_khoa=COALESCE(ma_nguoi_khoa,?),ngay_khoa=COALESCE(ngay_khoa,NOW()) WHERE ma_tai_khoan=?",
                        nextRole, s(p, "licenseClass"), req(p, "name", 100), reason, a.id(), i);
            } else {
                update("UPDATE tai_khoan SET trang_thai='tam_khoa',vai_tro=?,hang_gplx=?,ho_ten=?,ly_do_khoa=?,ma_nguoi_khoa=?,ngay_khoa=NOW() WHERE ma_tai_khoan=?",
                        nextRole, s(p, "licenseClass"), req(p, "name", 100), reason, a.id(), i);
            }
        } else {
            update("UPDATE tai_khoan SET trang_thai='hoat_dong',vai_tro=?,hang_gplx=?,ho_ten=?,ly_do_khoa=NULL,ma_nguoi_khoa=NULL,ngay_khoa=NULL WHERE ma_tai_khoan=?",
                    nextRole, s(p, "licenseClass"), req(p, "name", 100), i);
        }
    }

    private void resetEmployeePassword(Operator a, Map<String, Object> p) {
        a.requireAdmin();
        long i = id(p, "id");
        var old = row("SELECT vai_tro FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE", i);
        check(Set.of("nhan_vien", "quan_ly").contains(s(old, "vai_tro")),
                "Không thể cấp lại mật khẩu cho tài khoản này");
        String[] encoded = accounts.prepareTempPassword(req(p, "password", 100));
        update("UPDATE tai_khoan SET mat_khau_hash=?, mat_khau_tam_ma_hoa=?, can_doi_mat_khau=1 WHERE ma_tai_khoan=?",
                encoded[0], encoded[1], i);
    }

    private void category(Operator a,String cmd,Map< String, Object > p){a.requireAdmin();String group=s(p,"group");String[] cols=switch(group){case "Hãng xe"->new String[]{"hang_xe","ma_hang_xe","ten_hang_xe","h"};case "Loại xe"->new String[]{"loai_xe","ma_loai_xe","ten_loai_xe","l"};case "Dịch vụ"->new String[]{"dich_vu","ma_dich_vu","ten_dich_vu","s"};default->throw new IllegalArgumentException("Danh mục không hợp lệ");};boolean create=b(p,"create");long i=create?0:id(p,"id");if(!create)check(s(p,"id").startsWith(cols[3]),"Không đổi nhóm danh mục");if(cmd.equals("category-delete")){check(count("SELECT COUNT(*) FROM "+(group.equals("Dịch vụ")?"chi_tiet_dich_vu":"xe")+" WHERE "+cols[1]+"=?",i)==0,"Danh mục đang được sử dụng");update("DELETE FROM "+cols[0]+" WHERE "+cols[1]+"=?",i);return;}String name=req(p,"name",group.equals("Loại xe")?50:group.equals("Dịch vụ")?80:60);check(count("SELECT COUNT(*) FROM "+cols[0]+" WHERE "+cols[2]+"=? AND "+cols[1]+"<>?",name,i)==0,"Danh mục đã tồn tại");if(group.equals("Dịch vụ")){long price=range(p,"price",0,999999999999L);String unit=s(p,"unit");check(Set.of("lan","ngay","gio").contains(unit),"Đơn vị không hợp lệ");if(create)update("INSERT INTO dich_vu(ten_dich_vu,don_vi,don_gia,dang_ap_dung) VALUES(?,?,?,?)",name,unit,price,b(p,"active"));else update("UPDATE dich_vu SET ten_dich_vu=?,don_vi=?,don_gia=?,dang_ap_dung=? WHERE ma_dich_vu=?",name,unit,price,b(p,"active"),i);}else if(create)update("INSERT INTO "+cols[0]+"("+cols[2]+") VALUES(?)",name);else update("UPDATE "+cols[0]+" SET "+cols[2]+"=? WHERE "+cols[1]+"=?",name,i);}
    private void saveVehicle(Operator a,Map< String, Object > p){boolean create=b(p,"create");long br=id(p,"branchId");branch(a,br);long i=create?0:id(p,"id");var old=create?null:vehicle(a,i);if(old!=null&&n(old,"ma_chi_nhanh")!=br){a.requireAdmin();check(!busy(i)&&!activeMaintenance(i),"Xe còn lịch thuê hoặc bảo dưỡng");check(count("SELECT COUNT(*) FROM chi_nhanh WHERE ma_chi_nhanh=? AND trang_thai='hoat_dong'",br)==1,"Chi nhánh đích tạm ngưng");}String state=switch(s(p,"status")){case "ready"->"san_sang";case "rented"->"dang_thue";case "cleaning"->"can_ve_sinh";case "maintenance"->"bao_duong";case "inactive"->"ngung_hoat_dong";default->throw new IllegalArgumentException("Trạng thái xe không hợp lệ");};if(old!=null&&!state.equals(s(old,"trang_thai"))){check(!state.equals("dang_thue")&&!s(old,"trang_thai").equals("dang_thue"),"Trạng thái đang thuê chỉ thay đổi qua giao nhận");check(!busy(i),"Xe còn lịch thuê");check(!(state.equals("ngung_hoat_dong")&&activeMaintenance(i)),"Xe còn lịch bảo dưỡng");check(!state.equals("bao_duong")&&count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND trang_thai='dang_lam'",i)==0,"Cập nhật qua lịch bảo dưỡng");}if(create)check(state.equals("san_sang"),"Xe mới phải sẵn sàng");long brand=db.queryForObject("SELECT ma_hang_xe FROM hang_xe WHERE ten_hang_xe=?",Long.class,req(p,"brand",60));long kind=db.queryForObject("SELECT ma_loai_xe FROM loai_xe WHERE ten_loai_xe=?",Long.class,req(p,"category",50));Object[] args={req(p,"plate",15).toUpperCase(),br,kind,brand,req(p,"name",60),range(p,"seats",1,60),range(p,"pricePerDay",1,999999999999L),range(p,"pricePerHour",1,999999999999L),state,url(p,"image",false)};if(create)update("INSERT INTO xe(bien_so,ma_chi_nhanh,ma_loai_xe,ma_hang_xe,dong_xe,so_cho,gia_theo_ngay,gia_theo_gio,trang_thai,anh_dai_dien_url) VALUES(?,?,?,?,?,?,?,?,?,?)",args);else {var all=Arrays.copyOf(args,11);all[10]=i;update("UPDATE xe SET bien_so=?,ma_chi_nhanh=?,ma_loai_xe=?,ma_hang_xe=?,dong_xe=?,so_cho=?,gia_theo_ngay=?,gia_theo_gio=?,trang_thai=?,anh_dai_dien_url=? WHERE ma_xe=?",all);}}
    private void shift(Operator a,String cmd,Map< String, Object > p){
        long i=cmd.equals("shift-create")?0:id(p,"id");
        if(i!=0){var old=row("SELECT * FROM lich_lam_viec WHERE ma_lich=? FOR UPDATE",i);a.checkBranch(n(old,"ma_chi_nhanh"));
            check(count("SELECT COUNT(*) FROM lich_lam_viec WHERE ma_lich=? AND bat_dau>NOW()",i)==1,"Chỉ sửa hoặc xóa ca chưa bắt đầu");
            check(rows("""
    SELECT d.ma_don
    FROM don_thue d

    JOIN lich_lam_viec l
        ON l.ma_chi_nhanh = d.ma_chi_nhanh
        AND l.ma_tai_khoan = d.ma_nhan_vien_giao_nhan

    WHERE l.ma_lich = ?
      AND (
          (
              d.trang_thai IN (
                  'da_coc',
                  'da_xac_nhan'
              )
              AND l.bat_dau <= d.ngay_nhan
              AND d.ngay_nhan < l.ket_thuc
          )

          OR

          (
              d.hinh_thuc = 'co_tai_xe'
              AND d.trang_thai IN (
                  'da_coc',
                  'da_xac_nhan',
                  'dang_thue'
              )
              AND l.bat_dau <= d.ngay_tra
              AND d.ngay_tra < l.ket_thuc
          )
      )

    FOR UPDATE
    """, i).isEmpty(),
                    "Ca này đã có nhiệm vụ giao hoặc nhận xe"
            );
            if(cmd.equals("shift-delete")){update("DELETE FROM lich_lam_viec WHERE ma_lich=?",i);return;}
            check(n(old,"ma_chi_nhanh")==id(p,"branchId"),"Không đổi chi nhánh của ca");
        }
        long br=id(p,"branchId"),person=id(p,"personId");branch(a,br);staff(person,br);
        var from=date(p,"start");var to=date(p,"end");interval(from,to);
        check(from.isAfter(LocalDateTime.now(VN_ZONE))&&Duration.between(from,to).toMinutes()<=960,"Ca phải ở tương lai và tối đa 16 giờ");
        check(count("SELECT COUNT(*) FROM lich_lam_viec WHERE ma_tai_khoan=? AND ma_lich<>? AND bat_dau<? AND ket_thuc>?",person,i,to,from)==0,"Trùng ca trực");
        if(i==0)update("INSERT INTO lich_lam_viec(ma_tai_khoan,ma_chi_nhanh,bat_dau,ket_thuc,noi_dung) VALUES(?,?,?,?,'Ca trực')",person,br,from,to);
        else update("UPDATE lich_lam_viec SET ma_tai_khoan=?,bat_dau=?,ket_thuc=? WHERE ma_lich=?",person,from,to,i);
    }
    private void addDriver(Operator a, Map<String,Object> p) {

        if (!"quan_ly".equals(a.role())) {
            throw new SecurityException(
                    "Chỉ quản lý chi nhánh được thêm tài xế"
            );
        }

        check(!p.containsKey("personId"),
                "Cần tạo hồ sơ riêng, không chọn nhân viên");

        long branch = a.branch();

        String name = req(p, "name", 100);
        String phone = new tndrive.domain.PhoneNumber(phone(p)).value();
        String license = req(p, "license", 20)
                .toUpperCase(Locale.ROOT);

        String grade = req(p, "grade", 3)
                .toUpperCase(Locale.ROOT);

        // Kiểm tra số GPLX
        check(license.matches("[A-Z0-9]{6,20}"),
                "Số GPLX gồm 6–20 chữ hoặc số");

        // Kiểm tra hạng GPLX
        check(b(p, "verified")
                        && Set.of("B","B1","B2","C","C1",
                        "D","D1","D2","E").contains(grade),
                "Vui lòng xác minh giấy phép lái xe");

        // Kiểm tra ngày hết hạn GPLX
        LocalDate expiry;

        try {
            expiry = LocalDate.parse(req(p, "expiry", 10));
        } catch (java.time.format.DateTimeParseException ex) {
            throw new IllegalArgumentException(
                    "Ngày hết hạn không hợp lệ"
            );
        }

        check(!expiry.isBefore(LocalDate.now(VN_ZONE)),
                "Giấy phép lái xe đã hết hạn");

        // Không cho lấy nhân viên làm tài xế
        check(rows("""
        SELECT ma_tai_khoan
        FROM tai_khoan
        WHERE so_dien_thoai = ?
        AND vai_tro IN ('nhan_vien','quan_ly','quan_tri')
        FOR UPDATE
        """, phone).isEmpty(),
                "Số điện thoại đã thuộc tài khoản nội bộ");

        // Kiểm tra trùng tài xế
        check(count("""
        SELECT COUNT(*)
        FROM tai_xe
        WHERE so_dien_thoai = ?
        OR so_gplx = ?
        """, phone, license) == 0,
                "Số điện thoại hoặc GPLX đã tồn tại");

        // Thêm tài xế vào chi nhánh của quản lý
        update("""
        INSERT INTO tai_xe (
            ma_chi_nhanh,
            ho_ten,
            so_dien_thoai,
            so_gplx,
            hang_gplx,
            ngay_het_han
        )
        VALUES (?, ?, ?, ?, ?, ?)
        """,
                branch,
                name,
                phone,
                license,
                grade,
                expiry
        );
    }
    private void assign(Operator a, Map<String,Object> p) {

        if (!"quan_ly".equals(a.role())) {
            throw new SecurityException(
                    "Chỉ quản lý chi nhánh được phân công"
            );
        }

        long id = id(p, "bookingId");

        // Lấy đơn thuê và kiểm tra chi nhánh
        var booking = order(a, id);

        long branch = n(booking, "ma_chi_nhanh");

        String status = s(booking, "trang_thai");

        boolean driven = "co_tai_xe".equals(
                s(booking, "hinh_thuc")
        );

        check(
                "da_xac_nhan".equals(status)
                        || (driven && "da_coc".equals(status)),
                "Đơn chưa đủ điều kiện hoặc đã bàn giao"
        );

        var start = date(booking, "ngay_nhan");
        var end = date(booking, "ngay_tra");

        // ===================================
        // TRƯỜNG HỢP 1: THUÊ XE CÓ TÀI XẾ
        // ===================================

        if (driven) {

            check(s(p, "driverId").matches("tx[1-9][0-9]*"),
                    "Vui lòng chọn tài xế riêng của chi nhánh");

            long driver = id(p, "driverId");

            // Kiểm tra tài xế thuộc chi nhánh
            var drivers = rows("""
            SELECT hang_gplx
            FROM tai_xe
            WHERE ma_tai_xe = ?
            AND ma_chi_nhanh = ?
            AND dang_hoat_dong = 1
            AND ngay_het_han >= DATE(?)
            FOR UPDATE
            """,
                    driver, branch, end
            );

            check(!drivers.isEmpty(),
                    "Tài xế không hợp lệ hoặc GPLX hết hạn");

            // Kiểm tra số chỗ ngồi của xe
            int seats = count("""
            SELECT so_cho
            FROM xe
            WHERE ma_xe = ?
            """,
                    booking.get("ma_xe")
            );

            String grade = s(drivers.get(0), "hang_gplx");

            check(
                    (seats <= 9 &&
                            Set.of("B","B1","B2","C","C1")
                                    .contains(grade))
                            || Set.of("D","D1","D2","E")
                            .contains(grade),
                    "Hạng GPLX không phù hợp với xe"
            );

            // Kiểm tra trùng lịch tài xế
            check(rows("""
            SELECT ma_don
            FROM don_thue
            WHERE ma_tai_xe = ?
            AND ma_don <> ?
            AND trang_thai IN (
                'da_coc',
                'da_xac_nhan',
                'dang_thue'
            )
            AND ngay_nhan < ?
            AND (
                ngay_tra > ?
                OR (
                    trang_thai = 'dang_thue'
                    AND ngay_tra <= NOW()
                )
            )
            FOR UPDATE
            """,
                            driver, id, end, start
                    ).isEmpty(),
                    "Tài xế đang trùng lịch hoặc chưa kết thúc chuyến");

            // Phân công tài xế
            // Bắt buộc chọn nhân viên giao nhận
            check(
                    s(p, "staffId").matches("u[1-9][0-9]*"),
                    "Hãy chọn một nhân viên phụ trách cả giao và nhận xe"
            );

            long nvId = id(p, "staffId");
            long donId = id(p, "bookingId");

// Kiểm tra cùng một nhân viên có ca
// tại thời điểm nhận xe và trả xe
            var caHopLe = rows("""
    SELECT cn.ma_lich AS ca_nhan,
           ct.ma_lich AS ca_tra

    FROM don_thue d

    JOIN nhan_su_chi_nhanh n
        ON n.ma_chi_nhanh = d.ma_chi_nhanh

    JOIN tai_khoan t
        ON t.ma_tai_khoan = n.ma_tai_khoan

    JOIN lich_lam_viec cn
        ON cn.ma_chi_nhanh = d.ma_chi_nhanh
        AND cn.ma_tai_khoan = t.ma_tai_khoan
        AND cn.bat_dau <= d.ngay_nhan
        AND d.ngay_nhan < cn.ket_thuc

    JOIN lich_lam_viec ct
        ON ct.ma_chi_nhanh = d.ma_chi_nhanh
        AND ct.ma_tai_khoan = t.ma_tai_khoan
        AND ct.bat_dau <= d.ngay_tra
        AND d.ngay_tra < ct.ket_thuc

    WHERE d.ma_don = ?
      AND t.ma_tai_khoan = ?
      AND n.dang_lam_viec = 1
      AND t.vai_tro = 'nhan_vien'
      AND t.trang_thai = 'hoat_dong'

    FOR UPDATE
    """, donId, nvId);

            check(
                    !caHopLe.isEmpty(),
                    "Cần cùng một nhân viên có ca ở cả giờ nhận và giờ trả xe"
            );

// Lưu tài xế và nhân viên giao nhận
            update("""
    UPDATE don_thue
    SET ma_tai_xe = ?,
        ma_nhan_vien_giao_nhan = ?
    WHERE ma_don = ?
    """, id(p, "driverId"), nvId, donId);

            return;
        }

        // ===================================
        // TRƯỜNG HỢP 2: THUÊ XE TỰ LÁI
        // ===================================

        check(s(p, "driverId").isEmpty(),
                "Đơn tự lái không được phân công tài xế");

        check(s(p, "staffId").matches("u[1-9][0-9]*"),
                "Vui lòng chọn nhân viên giao nhận");

        long employee = id(p, "staffId");

        // Kiểm tra nhân viên đúng chi nhánh và đúng ca
        check(!rows("""
        SELECT l.ma_lich
        FROM lich_lam_viec l

        JOIN nhan_su_chi_nhanh n
        USING(ma_chi_nhanh, ma_tai_khoan)

        JOIN tai_khoan t
        USING(ma_tai_khoan)

        WHERE l.ma_tai_khoan = ?
        AND l.ma_chi_nhanh = ?
        AND n.dang_lam_viec = 1
        AND t.vai_tro = 'nhan_vien'
        AND t.trang_thai = 'hoat_dong'
        AND l.bat_dau <= ?
        AND l.ket_thuc > ?

        FOR UPDATE
        """,
                        employee, branch, start, start
                ).isEmpty(),
                "Nhân viên không có ca trực phù hợp");

        // Kiểm tra trùng lịch nhân viên
        check(rows("""
        SELECT ma_don
        FROM don_thue
        WHERE ma_don <> ?
        AND trang_thai IN ('da_xac_nhan','dang_thue')
        AND ma_nhan_vien_giao_nhan = ?
        AND hinh_thuc = 'tu_lai'
        AND ngay_nhan < ?
        AND ngay_tra > ?
        FOR UPDATE
        """,
                        id, employee, end, start
                ).isEmpty(),
                "Nhân viên đang trùng lịch");

        // Lưu nhân viên giao nhận
        update("""
        UPDATE don_thue
        SET ma_nhan_vien_giao_nhan = ?,
            ma_tai_xe = NULL
        WHERE ma_don = ?
        """,
                employee, id
        );
    }

    private void maintenance(Operator a,String cmd,Map< String, Object > p){
        if(cmd.equals("maintenance-cancel")){long i=id(p,"id");var m=row("SELECT * FROM lich_bao_duong WHERE ma_bao_duong=? FOR UPDATE",i);long car=n(m,"ma_xe");vehicle(a,car);check(count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_bao_duong=? AND trang_thai='du_kien' AND bat_dau>NOW()",i)==1,"Chỉ hủy lịch dự kiến chưa bắt đầu");update("UPDATE lich_bao_duong SET trang_thai='da_huy' WHERE ma_bao_duong=?",i);if(count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND trang_thai IN ('du_kien','dang_lam') AND bat_dau<=NOW()",car)==0)update("UPDATE xe SET trang_thai='can_ve_sinh' WHERE ma_xe=? AND trang_thai='bao_duong'",car);return;}
        if(cmd.equals("maintenance-done")){long i=id(p,"id");var m=row("SELECT * FROM lich_bao_duong WHERE ma_bao_duong=? FOR UPDATE",i);long car=n(m,"ma_xe");vehicle(a,car);check(count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_bao_duong=? AND bat_dau<=NOW() AND trang_thai IN ('du_kien','dang_lam')",i)==1,"Lịch chưa bắt đầu hoặc đã kết thúc");update("UPDATE lich_bao_duong SET trang_thai='hoan_tat' WHERE ma_bao_duong=?",i);if(count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND trang_thai IN ('du_kien','dang_lam') AND bat_dau<=NOW()",car)==0)update("UPDATE xe SET trang_thai='can_ve_sinh' WHERE ma_xe=? AND trang_thai='bao_duong'",car);return;}
        long car=id(p,"vehicleId");var v=vehicle(a,car);check(!Set.of("dang_thue","ngung_hoat_dong").contains(s(v,"trang_thai")),"Xe đang thuê");var from=date(p,"start");var to=date(p,"end");interval(from,to);check(!from.isBefore(LocalDateTime.now(VN_ZONE)),"Không lập lịch bảo dưỡng quá khứ");noRental(car,from,to);check(count("SELECT COUNT(*) FROM lich_bao_duong WHERE ma_xe=? AND trang_thai IN ('du_kien','dang_lam') AND bat_dau<? AND ket_thuc>?",car,to,from)==0,"Trùng lịch bảo dưỡng");
        update("INSERT INTO lich_bao_duong(ma_xe,bat_dau,ket_thuc,ly_do,chi_phi_du_kien,trang_thai) VALUES(?,?,?,?,?,'du_kien')",
                car, from, to, req(p, "description", 255), range(p, "cost", 0, 999999999999L));
        if (!from.isAfter(LocalDateTime.now(VN_ZONE))) {
            update("UPDATE xe SET trang_thai='bao_duong' WHERE ma_xe=?", car);
        }
    }

    private void voucher(Operator a,Map< String, Object > p){boolean create=b(p,"create");Long br=optionalId(p,"branchId");if(br==null)a.requireAdmin();else branch(a,br);if(!create){long i=id(p,"id");var old=row("SELECT ma_chi_nhanh FROM voucher WHERE ma_voucher=? FOR UPDATE",i);if(old.get("ma_chi_nhanh")==null)a.requireAdmin();else a.checkBranch(n(old,"ma_chi_nhanh"));update("UPDATE voucher SET dang_ap_dung=? WHERE ma_voucher=?",b(p,"active"),i);return;}String code=req(p,"code",30).toUpperCase(),type=s(p,"type");check(code.matches("[A-Z0-9_-]{4,24}")&&Set.of("percent","fixed").contains(type),"Mã hoặc kiểu voucher không hợp lệ");long value=range(p,"value",1,type.equals("percent")?100:4294967295L);var from=date(p,"start");var to=date(p,"end");interval(from,to);check(to.isAfter(LocalDateTime.now(VN_ZONE)),"Voucher hết hạn");update("INSERT INTO voucher(ma_code,ma_chi_nhanh,kieu_giam,gia_tri,don_toi_thieu,so_luot_toi_da,ngay_bat_dau,ngay_ket_thuc,dang_ap_dung) VALUES(?,?,?,?,?,?,?,?,?)",code,br,type.equals("percent")?"phan_tram":"so_tien",value,range(p,"minSpend",0,999999999999L),range(p,"quota",1,4294967295L),from,to,b(p,"active"));}
    private void fee(Operator a,Map< String, Object > p){long br=id(p,"branchId");branch(a,br);if(!b(p,"create")){long i=id(p,"id");var r=row("SELECT ma_chi_nhanh FROM quy_dinh_phi WHERE ma_quy_dinh=?",i);a.checkBranch(n(r,"ma_chi_nhanh"));update("UPDATE quy_dinh_phi SET dang_ap_dung=? WHERE ma_quy_dinh=?",b(p,"active"),i);return;}String kind=s(p,"kind"),name=req(p,"name",100);check(Set.of("late","km","damage").contains(kind),"Nhóm phí sai");check(count("SELECT COUNT(*) FROM quy_dinh_phi WHERE ma_chi_nhanh=? AND dang_ap_dung=1 AND nhom_phi=? AND (ten_phi=? OR nhom_phi<>'damage')",br,kind,name)==0,"Quy tắc phí trùng");update("INSERT INTO quy_dinh_phi(ma_chi_nhanh,ten_phi,kieu_tinh,so_tien_co_dinh,dang_ap_dung,nhom_phi) VALUES(?,?,'co_dinh',?,1,?)",br,name,range(p,"amount",1,999999999999L),kind);}
    private void blacklist(Operator a,String cmd,Map< String, Object > p){long user=id(p,"personId");var r=row("SELECT * FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE",user);check("khach_hang".equals(s(r,"vai_tro")),"Không phải khách hàng");boolean global="admin".equals(s(p,"source"));if(global)a.requireAdmin();long br=global&&cmd.equals("blacklist-remove")?0:id(p,"branchId");if(global&&cmd.equals("blacklist-add"))branch(a,br);if(!global){a.checkBranch(br);check(count("SELECT COUNT(*) FROM don_thue WHERE ma_khach_hang=? AND ma_chi_nhanh=?",user,br)>0,"Khách chưa có giao dịch tại chi nhánh");}String reason=req(p,"reason",255);if(cmd.equals("blacklist-add")){check(count("SELECT COUNT(*) FROM don_thue WHERE ma_khach_hang=? AND trang_thai='dang_thue'",user)==0,"Khách còn chuyến chưa thu hồi");String evidence=url(p,"evidence",true);var item=map("id",UUID.randomUUID().toString(),"personId",key("u",user),"branchId",key("b",br),"source",global?"admin":"manager","reason",reason,"evidence",evidence,"createdAt",LocalDateTime.now(VN_ZONE).toString());if(global){check(!"danh_sach_den".equals(s(r,"trang_thai")),"Khách đã bị khóa toàn hệ thống");update("UPDATE tai_khoan SET trang_thai='danh_sach_den',ly_do_khoa=?,ma_nguoi_khoa=?,ngay_khoa=NOW(),blacklist_toan_he_thong=? WHERE ma_tai_khoan=?",reason,a.id(),encode(List.of(item)),user);}else{var list=objects(r.get("blacklist_chi_nhanh"));check(list.stream().noneMatch(x->key("b",br).equals(s(x,"branchId"))),"Đã blacklist tại chi nhánh");list.add(item);update("UPDATE tai_khoan SET blacklist_chi_nhanh=? WHERE ma_tai_khoan=?",encode(list),user);}}else if(global){update("UPDATE tai_khoan SET trang_thai='hoat_dong',ly_do_khoa=NULL,ma_nguoi_khoa=NULL,ngay_khoa=NULL,blacklist_toan_he_thong=NULL WHERE ma_tai_khoan=? AND trang_thai='danh_sach_den'",user);}else{var list=objects(r.get("blacklist_chi_nhanh"));list.removeIf(x->key("b",br).equals(s(x,"branchId")));update("UPDATE tai_khoan SET blacklist_chi_nhanh=? WHERE ma_tai_khoan=?",encode(list),user);}}
    private void cancel(Operator a,Map< String, Object > p){long i=id(p,"id");var o=order(a,i);check(Set.of("cho_coc","da_coc","da_xac_nhan").contains(s(o,"trang_thai")),"Không thể hủy đơn ở trạng thái này");check(b(p,"confirmed"),"Cần xác nhận chính sách cọc");update("UPDATE don_thue SET trang_thai='da_huy',gio_giu_cho_den=NULL WHERE ma_don=?",i);}
    private void invoice(Operator a,Map< String, Object > p){long i=id(p,"id");var o=order(a,i);check("hoan_thanh".equals(s(o,"trang_thai"))&&count("SELECT COUNT(*) FROM bien_ban_giao_nhan WHERE ma_don=? AND loai_bien_ban='nhan' AND da_xac_nhan=1",i)>0,"Chưa hoàn tất trả xe");if(count("SELECT COUNT(*) FROM hoa_don WHERE ma_don=? AND trang_thai='da_duyet'",i)>0)return;var amounts=row("SELECT COALESCE(SUM(IF(loai_giao_dich IN ('tien_coc','tien_con_lai'),so_tien,0)),0) rental,COALESCE(SUM(IF(loai_giao_dich='phu_phi',so_tien,0)),0) extra,COALESCE(SUM(IF(loai_giao_dich='hoan_tien',so_tien,0)),0) refund FROM giao_dich WHERE ma_don=? AND trang_thai='thanh_cong'",i);check(n(amounts,"rental")>=n(o,"tong_tien"),"Chưa thu đủ tiền thuê");check(count("SELECT COUNT(*) FROM phi_phat_sinh WHERE ma_don=? AND trang_thai_thu='chua_thu'",i)==0,"Chưa quyết toán phụ phí");long total=n(amounts,"rental")+n(amounts,"extra")-n(amounts,"refund");check(total>=0,"Tổng thanh toán không hợp lệ");update("INSERT INTO hoa_don(ma_don,so_hoa_don,tong_thanh_toan,ma_nguoi_duyet,trang_thai,ngay_duyet) VALUES(?,?,?,?, 'da_duyet',NOW()) ON DUPLICATE KEY UPDATE tong_thanh_toan=VALUES(tong_thanh_toan),ma_nguoi_duyet=VALUES(ma_nguoi_duyet),trang_thai='da_duyet',ngay_duyet=NOW()",i,"TN-"+i,total,a.id());}
    private void settings(Operator a,Map< String, Object > p){a.requireAdmin();update("UPDATE cau_hinh_he_thong SET giu_cho_phut=?,dem_ve_sinh_phut=?,phan_tram_coc=?,km_moi_ngay=?,nguong_hoan_gio=?,hoan_moi_gio=? WHERE ma_cau_hinh=1",range(p,"holdMinutes",5,30),range(p,"cleaningBufferMinutes",1,240),range(p,"depositPercent",1,100),range(p,"kmPerDay",50,1000),range(p,"refundEarlyHours",1,24),range(p,"earlyRefundPerHour",1,999999999999L));}
}
