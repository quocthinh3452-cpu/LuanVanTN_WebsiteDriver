package tndrive.infrastructure.ai;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import static tndrive.infrastructure.ai.RentalQuestion.normalize;

/** Dữ liệu công khai sử dụng được cả khi chưa cấu hình Gemini. */
final class RentalAnswers {
    private final JdbcTemplate db;
    RentalAnswers(JdbcTemplate db) { this.db=db; }

    private static long number(Map<String,Object> row,String key) {
        return ((Number)row.getOrDefault(key,0)).longValue();
    }
    private static String money(long amount) {
        return String.format(Locale.forLanguageTag("vi-VN"),"%,d ₫",amount);
    }

    private List<Map<String,Object>> branches() {
        return db.queryForList("""
                SELECT ma_chi_nhanh,ten_chi_nhanh,dia_chi,so_dien_thoai,gio_hoat_dong
                FROM chi_nhanh WHERE trang_thai='hoat_dong' ORDER BY ma_chi_nhanh
                """);
    }

    private static boolean named(RentalQuestion q,Object name) {
        String place=normalize(String.valueOf(name)).replaceFirst("^(tn drive |chi nhanh )+","");
        return !place.isBlank() && q.has(place);
    }
    private static Set<Long> selected(RentalQuestion q,List<Map<String,Object>> places) {
        var ids=new HashSet<Long>();
        for(var b:places) if(named(q,b.get("ten_chi_nhanh"))) ids.add(number(b,"ma_chi_nhanh"));
        return ids;
    }

    String contacts(RentalQuestion q) {
        var places=branches();
        var ids=selected(q,places);
        var out=new StringJoiner("\n");
        for (var b:places) {
            if (!ids.isEmpty() && !ids.contains(number(b,"ma_chi_nhanh"))) continue;
            out.add(b.get("ten_chi_nhanh")+" · "+b.get("dia_chi")+"\n"+b.get("gio_hoat_dong")+" · "+b.get("so_dien_thoai"));
        }
        return out.length()==0 ? "Chưa có thông tin chi nhánh đang hoạt động." : out.toString();
    }

    // Cùng cách trừ lượt đang giữ chỗ và chưa hết hạn với JdbcBookingAdapter.
    private static final String PROMOTIONS="""
        SELECT v.ma_code,v.ma_chi_nhanh,v.kieu_giam,v.gia_tri,v.don_toi_thieu,v.giam_toi_da,
               COALESCE(c.ten_chi_nhanh,'Toàn hệ thống') scopeName,
               DATE_FORMAT(v.ngay_ket_thuc,'%d/%m/%Y %H:%i') expires
        FROM voucher v LEFT JOIN chi_nhanh c ON c.ma_chi_nhanh=v.ma_chi_nhanh
        WHERE v.dang_ap_dung=1 AND NOW() BETWEEN v.ngay_bat_dau AND v.ngay_ket_thuc
          AND (v.ma_chi_nhanh IS NULL OR c.trang_thai='hoat_dong')
          AND (v.so_luot_toi_da IS NULL OR v.so_luot_da_dung + (
              SELECT COUNT(*) FROM don_thue d WHERE d.ma_voucher=v.ma_voucher
                AND d.trang_thai='cho_coc' AND d.gio_giu_cho_den>NOW()
          ) < v.so_luot_toi_da)
        """;

    String promotions(RentalQuestion q) {
        var ids=selected(q,branches());
        String sql=PROMOTIONS;
        var args=new ArrayList<Object>();
        if (!q.code.isEmpty()) {sql+=" AND v.ma_code=?";args.add(q.code);}
        if (!ids.isEmpty()) {
            sql+=" AND (v.ma_chi_nhanh IS NULL OR v.ma_chi_nhanh IN ("+String.join(",",Collections.nCopies(ids.size(),"?"))+"))";
            args.addAll(ids);
        }
        var codes=db.queryForList(sql+" ORDER BY v.ngay_ket_thuc,v.ma_code LIMIT 6",args.toArray());
        String how="Ở bước Đặt xe, chọn “Nhận và áp dụng” trước khi đặt cọc. Hệ thống sẽ kiểm tra lại điều kiện và lượt còn lại.";
        if (codes.isEmpty()) return (q.code.isEmpty()?"Hiện chưa có mã giảm giá còn lượt phù hợp.":
                "Chưa tìm thấy mã "+q.code+" còn hiệu lực và còn lượt tại phạm vi đã chọn.")+"\n"+how;
        var out=new StringBuilder("Mã giảm giá đang áp dụng");
        for (var c:codes) {
            out.append("\n• ").append(c.get("ma_code")).append(" · ").append(c.get("scopeName"));
            if (c.get("gia_tri")!=null) {
                long value=number(c,"gia_tri");
                out.append(" · giảm ").append("phan_tram".equals(c.get("kieu_giam"))?value+"%":money(value));
            }
            if (c.get("giam_toi_da")!=null) out.append(", tối đa ").append(money(number(c,"giam_toi_da")));
            if (number(c,"don_toi_thieu")>0) out.append(", đơn từ ").append(money(number(c,"don_toi_thieu")));
            if (c.get("expires")!=null) out.append(", đến ").append(c.get("expires"));
        }
        return out.append("\n").append(how).toString();
    }

    String fleet(RentalQuestion q) {
        var ids=selected(q,branches());
        var cars=db.queryForList("""
                SELECT DISTINCT x.dong_xe,x.so_cho,x.gia_theo_ngay,h.ten_hang_xe,l.ten_loai_xe,
                       c.ma_chi_nhanh,c.ten_chi_nhanh
                FROM xe x JOIN chi_nhanh c ON c.ma_chi_nhanh=x.ma_chi_nhanh
                JOIN hang_xe h ON h.ma_hang_xe=x.ma_hang_xe
                JOIN loai_xe l ON l.ma_loai_xe=x.ma_loai_xe
                WHERE x.trang_thai='san_sang' AND c.trang_thai='hoat_dong'
                ORDER BY x.gia_theo_ngay,x.dong_xe,c.ten_chi_nhanh
                """);
        var tags = new LinkedHashSet<String>();
        for (String tag:RentalQuestion.VEHICLES) if(q.has(tag)) tags.add(tag);
        for (var c:cars) for(String key:List.of("ten_hang_xe","ten_loai_xe","dong_xe")){
            String tag=normalize(Objects.toString(c.get(key),""));
            if(!tag.isBlank() && q.has(tag)) tags.add(tag);
        }
        var out=new StringJoiner("\n");
        int limit=5;
        boolean both=q.has("5 cho") && q.has("7 cho");
        boolean alternatives=tags.size()>1 && q.has("va","voi","hay","hoac","vs","so sanh");
        var shown=new HashSet<String>();
        boolean forTrip=q.days>0 && q.has("tong","ca chuyen","ca dot","tat ca","tron goi");
        boolean withDriver=q.has("co tai xe","thue tai xe","kem tai xe","co nguoi lai","co lai");
        for (var car:cars) {
            if (!ids.isEmpty() && !ids.contains(number(car,"ma_chi_nhanh"))) continue;
            long seats=number(car,"so_cho"), rate=number(car,"gia_theo_ngay");
            if (both && seats!=5 && seats!=7) continue;
            if (q.seats>0 && (q.people ? seats<q.seats+(withDriver?1:0) : seats!=q.seats)) continue;
            String desc=normalize(car.get("dong_xe")+" "+car.get("ten_hang_xe")+" "+car.get("ten_loai_xe"));
            if (alternatives) {
                if (tags.stream().noneMatch(t -> RentalQuestion.matchesAny(desc,t))) continue;
            } else if (!tags.stream().allMatch(t -> RentalQuestion.matchesAny(desc,t))) continue;
            long day=rate+(withDriver?350000L:0L);
            long price=day*(forTrip?q.days:1);
            if (q.budget>0 && (q.has("duoi","nho hon")?price>=q.budget:price>q.budget)) continue;
            if ((alternatives || both) && !shown.add(desc)) continue;
            String line="• "+car.get("dong_xe")+" · "+seats+" chỗ · "+car.get("ten_chi_nhanh")+" · "+money(day)+"/ngày";
            if(q.days>0) line+=" · "+q.days+" ngày khoảng "+money(day*q.days);
            out.add(line);
            if(--limit==0) break;
        }
        if (out.length()==0) return "Chưa có xe sẵn sàng khớp tiêu chí này. Bạn có thể đổi chi nhánh, số chỗ hoặc ngân sách.";
        String prefix=withDriver?"Giá tham khảo đã gồm tài xế, chưa tính dịch vụ và ưu đãi.":"Giá xe tham khảo, chưa tính tài xế, dịch vụ và ưu đãi.";
        return prefix+"\n"+out+"\nVào Tìm xe, chọn chi nhánh và giờ nhận – trả để kiểm tra lịch trống chính xác.";
    }

    String fees(RentalQuestion q,int kmPerDay) {
        var ids=selected(q,branches());
        StringBuilder out=new StringBuilder("Định mức "+kmPerDay+" km/ngày thuê.");
        if (q.has("tra som","tra xe som","hoan tien")) {
            var policy=db.queryForList("SELECT nguong_hoan_gio,hoan_moi_gio FROM cau_hinh_he_thong WHERE ma_cau_hinh=1");
            if(!policy.isEmpty()) {
                var r=policy.get(0);
                out.append(" Nếu số giờ tròn trả sớm vượt ").append(r.get("nguong_hoan_gio")).append(" giờ, mức hoàn là ")
                    .append(money(number(r,"hoan_moi_gio"))).append("/giờ, tối đa bằng tổng tiền thuê.");
            }
            return out.toString();
        }
        String group=q.has("vuot km","vuot cay","dinh muc","bao nhieu km","so km","gioi han km")?"km":
                q.has("tre gio","tra tre","tra xe tre","tra muon","qua gio","phi tre","tra xe muon")?"late":
                q.has("boi thuong","den bu","hu hong","tray xuoc","xuoc xe","tray xe","ve sinh")?"damage":"";
        var rates=db.queryForList("""
            SELECT c.ma_chi_nhanh,c.ten_chi_nhanh,p.ten_phi,p.nhom_phi,p.so_tien_co_dinh
            FROM quy_dinh_phi p JOIN chi_nhanh c USING(ma_chi_nhanh)
            WHERE p.dang_ap_dung=1 AND c.trang_thai='hoat_dong'
            ORDER BY c.ma_chi_nhanh,p.ma_quy_dinh
            """);
        int n=0;
        for(var r:rates){
            if(!ids.isEmpty() && !ids.contains(number(r,"ma_chi_nhanh"))) continue;
            String kind=String.valueOf(r.get("nhom_phi"));
            if(!group.isEmpty() && !group.equals(kind)) continue;
            String unit=switch(kind){case "late" -> "/giờ";case "km" -> "/km";default -> "/lần";};
            out.append("\n• ").append(r.get("ten_chi_nhanh")).append(" · ").append(r.get("ten_phi")).append(" · ")
                    .append(money(number(r,"so_tien_co_dinh"))).append(unit);
            if(++n==8){out.append("\nBạn có thể hỏi theo chi nhánh để xem rõ hơn.");break;}
        }
        return n==0?out+"\nChưa thấy mức phí tương ứng đang áp dụng. Bạn nên xác nhận với chi nhánh.":out.toString();
    }

    String services() {
        var rows=db.queryForList("SELECT ten_dich_vu,don_gia,don_vi FROM dich_vu WHERE dang_ap_dung=1 ORDER BY ma_dich_vu LIMIT 12");
        var out=new StringBuilder("Dịch vụ có thể chọn khi đặt xe");
        for(var r:rows) out.append("\n• ").append(r.get("ten_dich_vu")).append(" · ")
                .append(money(number(r,"don_gia"))).append(switch(String.valueOf(r.get("don_vi"))){
                    case "ngay" -> "/ngày"; case "gio" -> "/giờ"; default -> "/lần";});
        return rows.isEmpty()?"Hiện chưa có dịch vụ bổ sung đang mở.":out.toString();
    }
}
