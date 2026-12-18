package tndrive.infrastructure.ai;

import org.springframework.web.bind.annotation.*;
import tndrive.infrastructure.ai.GeminiChatService;

@RestController
@RequestMapping("/api/public/chat")
public class PublicChatController {
    private final GeminiChatService chatService;

    public PublicChatController(GeminiChatService chatService) {
        this.chatService = chatService;
    }

    public record PublicChatRequest(String message) {}

    @GetMapping("/config")
    public GeminiChatService.ChatConfig config() {
        return chatService.getPublicConfig();
    }

    @PostMapping
    public GeminiChatService.ChatReply chat(@RequestBody PublicChatRequest req,jakarta.servlet.http.HttpServletRequest http) {
        return chatService.replyForGuest(req == null ? "" : req.message(),http.getRemoteAddr());
    }
}