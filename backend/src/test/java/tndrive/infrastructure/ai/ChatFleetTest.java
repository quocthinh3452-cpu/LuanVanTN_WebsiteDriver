package tndrive.infrastructure.ai;

import java.util.*;
import java.math.BigDecimal;
import tndrive.domain.*;
import tndrive.infrastructure.ai.GeminiChatService.ChatTurn;
import org.junit.jupiter.api.Test;

class ChatFleetTest {
    private static CatalogVehicle car(int id,String name,String brand,String status) {
        return new CatalogVehicle("v"+id,"b1","",name,brand,"Sedan",5,
            BigDecimal.valueOf(800000),BigDecimal.ZERO,0,0,"",status);
    }
    private static ChatTurn user(String s) { return new ChatTurn("user",s); }
    private static void check(boolean ok,String label) {
        if(!ok) throw new AssertionError(label);
    }
    @Test void chatScenarios() {
        var bot=new ChatFleet(
            ()->List.of(new Branch(1,"TN DRIVE Binh Tan","","",true),new Branch(2,"TN DRIVE Go Vap","","",true)),
            ()->List.of(car(1,"Vios","Toyota","ready"),car(2,"City","Honda","ready"),car(3,"X99","Newbrand","rented")),
            (branch,period,driver)-> {
                check(branch==1 && period.start().getHour()==8 && !driver,"Thông số tra lịch");
                return List.of(new Vehicle(3,1,"","X99",5,BigDecimal.TEN,""));
            });
        for(String s:List.of("Giá bên Mioto?", "Công ty ABC cho thuê xe?", "Có xe máy?", "Thuê xe đạp", "Xe tải"))
            check(ChatFleet.outside(new RentalQuestion(s))!=null,s);
        var first=user("Bên mình có cho thuê Lamborghini không?");
        check(bot.answer(first.text(),List.of()).contains("Lamborghini"),"Hãng lạ");
        check(bot.answer("Bình Tân",List.of(first)).contains("Lamborghini"),"Giữ hãng");
        check(bot.answer("chi nhánh bình tân",List.of(first,user("Bình Tân"))).contains("Lamborghini"),"Lượt ba");
        check(bot.answer("Địa chỉ Bình Tân",List.of(first))==null,"Chuyển chủ đề");
        check(bot.answer("Có Newbrand không?",List.of()).contains("sẵn sàng"),"Có trong danh mục nhưng bận");
        String toyota=bot.answer("Có Toyota không?",List.of(first));
        check(toyota.contains("Vios") && !toyota.contains("City"),"Đổi hãng");
        var previous=List.of(user("Có Toyota không?"),new ChatTurn("bot",toyota));
        String next=bot.answer("Còn xe nào khác?",previous);
        check(next.contains("City") && !next.contains("Vios"),"Loại mẫu đã gợi ý");
        String period="26/12/2030 08:00 đến 27/12/2030 17:00";
        String result=bot.answer("Xe 5 chỗ Bình Tân từ "+period,List.of());
        check(result.contains("X99") && !result.contains("City"),"Tra lịch theo mã xe");
        check(bot.answer("Xe từ "+period,List.of()).contains("chi nhánh"),"Thiếu chi nhánh");
        check(bot.answer("Bình Tân 31/02/2030 08:00 đến 02/03/2030 17:00",List.of()).contains("không hợp lệ"),"Ngày sai");
        check(bot.answer("Bình Tân 27/12/2030 17:00 đến 26/12/2030 08:00",List.of()).contains("không hợp lệ"),"Đảo giờ");
        check(bot.answer("Ferrari có cho thuê không?",List.of()).contains("Ferrari"),"Tên hãng đầu câu");
        check(bot.answer("Có cho thuê Zorvax không?",List.of()).contains("Zorvax"),"Hãng lạ chưa khai báo");
        check(bot.answer("Còn xe khác?",List.of(user("Xe 7 chỗ"),new ChatTurn("bot","Gợi ý Vios"))).contains("Chưa có mẫu khác"),"Giữ số chỗ");
        check(bot.answer("Bình Tân",List.of(user("Xe từ "+period))).contains("X99"),"Bổ sung chi nhánh sau ngày giờ");
        check(bot.answer("Tiền cọc bao nhiêu?",List.of())==null,"Giữ luồng FAQ");
    }
}
