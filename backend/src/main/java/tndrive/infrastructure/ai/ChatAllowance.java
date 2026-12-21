package tndrive.infrastructure.ai;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.function.Supplier;
import tndrive.infrastructure.ai.GeminiChatService.ChatReply;

/** Một backend TN DRIVE. Lượt trong ngày được lưu riêng theo IP khách và tài khoản. */
final class ChatAllowance {
    private final Clock clock;
    private final Map<String,Integer> used=new HashMap<>();
    private LocalDate day;
    ChatAllowance(Clock clock) { this.clock=clock; }

    ChatReply answer(String key,int max,boolean guest,Supplier<ChatReply> work) {
        LocalDate today;
        synchronized(this) {
            today=LocalDate.now(clock);
            if(!today.equals(day)) { used.clear(); day=today; }
            int current=used.getOrDefault(key,0);
            if(current>=max) return new ChatReply(guest
                ?"Bạn đã dùng hết lượt hỏi cơ bản hôm nay. Đăng nhập để tiếp tục hoặc quay lại sau 0 giờ."
                :"Bạn đã dùng hết lượt tư vấn chuyên sâu hôm nay. Bạn vẫn có thể hỏi giá, mã giảm, thủ tục và các thông tin cơ bản.",
                guest, "daily-limit",0,max);
            if(current==0 && used.size()>=50000)
                return new ChatReply("Hệ thống đang bận. Bạn thử lại sau nhé.",false,"busy");
            used.put(key,current+1);
        }
        boolean charged=false;
        try {
            var result=work.get();
            if(result.requireLogin() || "unavailable".equals(result.mode())) return result;
            charged=true;
            synchronized(this) {
                return new ChatReply(result.reply(),false,result.mode(),Math.max(0,max-used.getOrDefault(key,0)),max);
            }
        } finally {
            if(!charged) synchronized(this) {
                if(today.equals(day)) used.computeIfPresent(key,(k,count)->count<=1?null:count-1);
            }
        }
    }
}
