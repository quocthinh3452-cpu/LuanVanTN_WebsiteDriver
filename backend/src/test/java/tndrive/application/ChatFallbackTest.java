package tndrive.application;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Test;
import tndrive.infrastructure.ai.GeminiChatService;

class ChatFallbackTest {
    @Test void filterBothModes(){
        var bot=new GeminiChatService(mock(JdbcTemplate.class),new ObjectMapper(),"","https://example.invalid");
        for(String q:List.of("vvvvvvvvvv","abc abc abc abc","dạy tôi nấu cơm","???","asdfghjkl")){
            assertTrue(bot.replyForGuest(q).reply().contains("chỉ hỗ trợ"));
            assertTrue(bot.replyForCustomer("me",q,List.of()).reply().contains("chỉ hỗ trợ"));
        }
        assertTrue(bot.replyForGuest("Đơn thuê của tôi").requireLogin());
        assertTrue(bot.replyForGuest("Giấy tờ thuê xe").reply().contains("CCCD"));
    }
    @Test void latestBookingWithoutApi(){
        var db=mock(JdbcTemplate.class);
        when(db.queryForList(contains("rental_state"),eq("me"))).thenReturn(List.of(Map.of(
                "kyc","da_duyet","ma_don",18,"rental_state","da_coc","tong_tien",1360000)));
        var bot=new GeminiChatService(db,new ObjectMapper(),"","https://example.invalid");
        String q="Kiểm tra trạng thái hồ sơ KYC và đơn thuê gần nhất của tôi";
        var r=bot.replyForCustomer("me",q,List.of());
        assertTrue(r.reply().contains("#18")&&r.reply().contains("đã duyệt")&&r.reply().contains("đã đặt cọc"));
        assertTrue(bot.replyForCustomer("me",q,List.of()).reply().contains("chờ"));
    }
    @Test void templateByBranch(){
        var db=mock(JdbcTemplate.class);
        when(db.queryForList(contains("mau_hop_dong"),eq(2L))).thenReturn(List.of(Map.of("id",7,"terms","Điều mới")));
        assertTrue(tndrive.application.usecase.RentalDocuments.terms(db,2L).contains("#7\nĐiều mới"));
        assertFalse(tndrive.application.usecase.RentalDocuments.terms(db,1L).contains("Điều mới"));
    }
    @Test void offlineChatUsesActualDepositRate(){
        var db=mock(JdbcTemplate.class);
        when(db.queryForList(contains("mo_hinh_chatbot"))).thenReturn(List.of(Map.of(
                "mo_hinh_chatbot","gemini-2.5-pro","chatbot_bat",true,"phan_tram_coc",45,"giu_cho_phut",12)));
        var bot=new GeminiChatService(db,new ObjectMapper(),"","https://example.invalid");
        var response=bot.replyForCustomer("test","Tiền cọc bao nhiêu?",List.of());
        assertEquals("rule-based",response.mode());
        assertTrue(response.reply().contains("45%"));
        assertTrue(response.reply().contains("12 phút"));
        assertEquals("gemini-2.5-pro",bot.getPublicConfig().model());
        assertFalse(bot.getPublicConfig().geminiConfigured());
    }
}
