package tndrive.api.customer;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.infrastructure.ai.GeminiChatService;

import java.util.List;

@RestController
@RequestMapping("/api/customer/chat")
public class CustomerChatController {
    private final GeminiChatService chatService;

    public CustomerChatController(GeminiChatService chatService) {
        this.chatService = chatService;
    }

    public record CustomerChatRequest(String message, List<GeminiChatService.ChatTurn> history) {}

    @PostMapping
    public GeminiChatService.ChatReply chat(Authentication auth, @RequestBody CustomerChatRequest req) {
        return chatService.replyForCustomer(
                auth.getName(),
                req == null ? "" : req.message(),
                req == null ? List.of() : req.history()
        );
    }
}