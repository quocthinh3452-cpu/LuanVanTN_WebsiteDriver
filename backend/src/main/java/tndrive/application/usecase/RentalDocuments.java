package tndrive.application.usecase;

import org.springframework.jdbc.core.JdbcTemplate;
import java.time.LocalDate;
import java.util.*;

public final class RentalDocuments {
    private RentalDocuments(){}
    public static String terms(JdbcTemplate db,Object branch){
        var list=db.queryForList("SELECT id,terms FROM tn_drive_archive.contract_template WHERE branch_id=? ORDER BY id DESC LIMIT 1",branch);
        if(!list.isEmpty())return "Điều khoản · Bản #"+list.get(0).get("id")+"\n"+list.get(0).get("terms");
        return """
            Điều khoản · Mẫu mặc định
            1. Tiền cọc được trừ vào tổng tiền thuê. Khách chủ động hủy sau khi đặt cọc sẽ mất toàn bộ tiền cọc.
            2. Khách cung cấp giấy tờ hợp lệ để xác minh trước khi nhận xe. Hai bên kiểm tra tình trạng, số km và nhiên liệu khi giao và trả xe.
            3. Khách trả xe đúng hạn. Phí trễ giờ, vượt km, hư hỏng và khoản hoàn nếu có được đối chiếu khi trả xe theo quy định chi nhánh. Phạt nguội phát sinh trong thời gian thuê được đối chiếu riêng theo chứng từ.
            """.strip();
    }
    public static String preview(JdbcTemplate db,long id,String phone) {
        var rows=db.queryForList("""
            SELECT d.*,t.ho_ten,x.bien_so,x.dong_xe,c.ten_chi_nhanh,
              (SELECT GROUP_CONCAT(CONCAT(v.ten_dich_vu,' × ',ct.so_luong) ORDER BY v.ma_dich_vu SEPARATOR ', ')
               FROM chi_tiet_dich_vu ct JOIN dich_vu v USING(ma_dich_vu) WHERE ct.ma_don=d.ma_don) items
            FROM don_thue d JOIN tai_khoan t ON d.ma_khach_hang=t.ma_tai_khoan
            JOIN xe x ON x.ma_xe=d.ma_xe JOIN chi_nhanh c ON c.ma_chi_nhanh=d.ma_chi_nhanh
            WHERE d.ma_don=? AND t.so_dien_thoai=? AND d.trang_thai='cho_coc' AND t.trang_thai='hoat_dong'
            """,id,phone);
        if(rows.isEmpty()) throw new IllegalArgumentException("Không tìm thấy đơn chờ cọc");
        var r=rows.get(0);
        return String.format(Locale.forLanguageTag("vi-VN"),"""
            TN DRIVE  |  HỢP ĐỒNG THUÊ XE #%s
            Bên cho thuê: TN Drive – %s
            Bên thuê: %s · %s
            Xe: %s · %s · %s
            Nhận: %s  –  Trả: %s
            Tiền xe: %,d ₫  ·  Tài xế: %,d ₫
            Dịch vụ: %s (%,d ₫)  ·  Giảm giá: %,d ₫
            Tổng: %,d ₫  ·  Cọc: %,d ₫  ·  Thu khi giao xe: %,d ₫

            %s
            """,id,r.get("ten_chi_nhanh"),r.get("ho_ten"),phone,r.get("dong_xe"),r.get("bien_so"),
                "co_tai_xe".equals(r.get("hinh_thuc"))?"Có tài xế":"Tự lái",r.get("ngay_nhan"),r.get("ngay_tra"),
                amount(r,"tien_thue_xe"),amount(r,"tien_tai_xe"),Objects.toString(r.get("items"),"Không"),amount(r,"tien_dich_vu"),
                amount(r,"tien_giam_gia"),amount(r,"tong_tien"),amount(r,"tien_coc"),amount(r,"tong_tien")-amount(r,"tien_coc"),terms(db,r.get("ma_chi_nhanh")));
    }
    private static long amount(Map<String,Object> row,String key){return ((Number)row.get(key)).longValue();}
    public static void save(JdbcTemplate db,long id,String body,String actor){
        if(db.update("""
            INSERT INTO tn_drive_archive.contracts(booking_id,customer_id,branch_id,accepted_by,body)
            SELECT ma_don,ma_khach_hang,ma_chi_nhanh,?,? FROM don_thue WHERE ma_don=? AND trang_thai='cho_coc'
            """,actor,body,id)!=1)throw new IllegalArgumentException("Không lưu được hợp đồng");
    }
    public static void submit(JdbcTemplate db,long user,String ccid,String license,String grade,LocalDate expiry,String front,String back,String photo){
        if(ccid==null||!ccid.matches("[0-9]{12}")||license==null||!license.matches("[A-Za-z0-9]{6,20}")||
           grade==null||!Set.of("B","B1","B2","C","C1","D","D1","D2","E").contains(grade)||expiry==null||
           expiry.isBefore(LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"))))
            throw new IllegalArgumentException("Kiểm tra CCCD, số, hạng và hạn GPLX");
        for(String url:new String[]{front,back,photo})if(url==null||!url.startsWith("https://")||!url.contains("/tndrive/kyc/")||url.length()>500)
            throw new IllegalArgumentException("Cần đủ ảnh hai mặt CCCD và GPLX đã tải lên");
        db.queryForMap("SELECT ma_tai_khoan FROM tai_khoan WHERE ma_tai_khoan=? FOR UPDATE",user);
        if(!db.queryForList("SELECT ma_tai_khoan FROM ho_so_kyc WHERE ma_tai_khoan<>? AND (so_cccd=? OR so_gplx=?) FOR UPDATE",user,ccid,license).isEmpty())
            throw new IllegalArgumentException("CCCD hoặc GPLX đã gắn với tài khoản khác");
        db.update("UPDATE tai_khoan SET hang_gplx=? WHERE ma_tai_khoan=?",grade,user);
        if(db.queryForList("SELECT ma_tai_khoan FROM ho_so_kyc WHERE ma_tai_khoan=? FOR UPDATE",user).isEmpty())
            db.update("INSERT INTO ho_so_kyc(ma_tai_khoan) VALUES(?)",user);
        db.update("""
            UPDATE ho_so_kyc SET so_cccd=?,so_gplx=?,ngay_het_han_gplx=?,anh_cccd_truoc_url=?,anh_cccd_sau_url=?,
            anh_gplx_url=?,trang_thai='cho_duyet',ly_do_tu_choi=NULL,ma_nguoi_duyet=NULL,ngay_duyet=NULL WHERE ma_tai_khoan=?
            """,ccid,license,expiry,front,back,photo,user);
    }
}
