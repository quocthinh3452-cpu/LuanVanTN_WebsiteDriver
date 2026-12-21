package tndrive.infrastructure.ai;

import org.junit.jupiter.api.Test;
import tndrive.infrastructure.ai.GeminiChatService.ChatReply;
import tndrive.infrastructure.ai.GeminiChatService.ChatTurn;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;

class ChatVietnameseTest {
    @Test void recognizeEverydayVietnamese() {
        for (String text : List.of("Mã khuyến mãi", "ma khuyen mai", "co ma nao giam gia thue xe ko",
                "CTKM", "ưu đãi ở Gò Vấp", "co deal gi k", "tui muon xem uu dai", "xin code")) {
            var q = new RentalQuestion(text);
            assertTrue(q.promo);
            assertFalse(q.personal || q.advanced);
        }
        assertFalse(new RentalQuestion("xin ma OTP").promo);
        assertFalse(new RentalQuestion("phi vuot km").promo);
        assertFalse(new RentalQuestion("so sanh iphone").inScope());
        assertTrue(new RentalQuestion("don cua tui").personal);
        assertTrue(new RentalQuestion("so sanh Vios va Xpander").advanced);
        assertTrue(new RentalQuestion("đơn #18").order);
        assertTrue(new RentalQuestion("trả xe muộn").fees);
        assertTrue(new RentalQuestion("thue xe can gi").documents);
    }

    @Test void preserveOnlyRelevantUserCriteria() {
        var history = List.of(new ChatTurn("user","xe 7cho 3 ngay"), new ChatTurn("bot","Xe 5 chỗ"));
        var q = new RentalQuestion("duoi 1tr2 thi sao").followUp(history);
        assertEquals(7,q.seats);
        assertEquals(3,q.days);
        assertEquals(1_200_000L,q.budget);
        assertEquals(900_000L,new RentalQuestion("900k").budget);
        assertEquals(1_200_000L,new RentalQuestion("1,2 triệu").budget);
        var discounts = new RentalQuestion("o go vap thi sao").followUp(List.of(new ChatTurn("user","ma khuyen mai")));
        assertTrue(discounts.promo && discounts.has("go vap"));
        assertFalse(new RentalQuestion("thu tuc").followUp(history).fleet);
    }

    private static final class TestClock extends Clock {
        Instant now = Instant.parse("2026-12-21T16:59:59Z");
        public ZoneId getZone() { return ZoneId.of("Asia/Ho_Chi_Minh"); }
        public Instant instant() { return now; }
        public Clock withZone(ZoneId zone) { return Clock.fixed(now,zone); }
    }

    @Test void independentLimitsRefundsAndMidnight() {
        var time = new TestClock();
        var limit = new ChatAllowance(time);
        Supplier<ChatReply> answer = () -> new ChatReply("ok",false,"rule-based");
        limit.answer("guest:a",1,true,() -> new ChatReply("login",true,"guest-basic"));
        limit.answer("guest:a",1,true,() -> new ChatReply("retry",false,"unavailable"));
        assertThrows(IllegalStateException.class, () -> limit.answer("guest:a",1,true,() -> {
            throw new IllegalStateException();
        }));
        assertEquals("ok",limit.answer("guest:a",1,true,answer).reply());
        assertTrue(limit.answer("guest:a",1,true,answer).requireLogin());
        assertEquals("ok",limit.answer("guest:b",1,true,answer).reply());
        assertEquals("ok",limit.answer("member:a",1,false,answer).reply());
        var exhausted = limit.answer("member:a",1,false,answer);
        assertEquals("daily-limit",exhausted.mode());
        assertFalse(exhausted.requireLogin());
        time.now = time.now.plusSeconds(1);
        assertEquals("ok",limit.answer("guest:a",1,true,answer).reply());
        assertEquals("ok",limit.answer("member:a",1,false,answer).reply());
    }
}
