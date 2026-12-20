package tndrive.infrastructure.ai;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class GeminiChatService {

    public static final String FAQ_DELIMITER = "\n---GUEST_FAQ_JSON---\n";
    public static final String DEFAULT_MODEL = "gemini-2.5-flash";

    public record GuestTopic(String question, String answer) {}
    public record ChatConfig(boolean enabled, String model, boolean geminiConfigured, List<GuestTopic> guestTopics) {}
    public record ChatTurn(String role, String text) {}
    public record ChatReply(String reply, boolean requireLogin, String mode) {}

    private record BotConfigRow(
            String model,
            String prompt,
            boolean enabled,
            int depositPercent,
            int holdMinutes,
            int kmPerDay
    ) {}

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String apiKey;
    private final String baseUrl;

    public GeminiChatService(
            JdbcTemplate jdbc,
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:}") String apiKey,
            @Value("${gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl
    ) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.restClient = RestClient.builder().requestFactory(requestFactory()).build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl;
    }

    private static org.springframework.http.client.SimpleClientHttpRequestFactory requestFactory() {
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(2500);
        factory.setReadTimeout(8000);
        return factory;
    }

    public ChatConfig getPublicConfig() {
        BotConfigRow cfg = loadBotRow();
        List<GuestTopic> topics = parseGuestTopics(cfg);
        String activeModel = resolveModel(cfg.model());
        return new ChatConfig(cfg.enabled(), activeModel, !apiKey.isBlank(), topics);
    }

    private record Recent(String text, long time) {}
    private final Map<String, Recent> recent = new java.util.LinkedHashMap<>();

    private synchronized boolean repeated(String key, String text) {
        long now = System.nanoTime();
        var last = recent.get(key);
        if (last != null && now - last.time() < (last.text().equals(text) ? 3_000_000_000L : 600_000_000L)) return true;
        recent.remove(key);
        if (recent.size() >= 2048) recent.remove(recent.keySet().iterator().next());
        recent.put(key, new Recent(text, now));
        return false;
    }

    private static ChatReply local(String s) {
        return new ChatReply(s, false, "rule-based");
    }

    private static final String GUIDE = "Mình chỉ hỗ trợ các vấn đề thuê xe tại TN DRIVE. Bạn thử hỏi “Thuê xe cần giấy tờ gì?” hoặc “Xe 7 chỗ giá bao nhiêu?” nhé.";

    private static ChatReply filter(String msg, String norm) {
        if (norm.length() < 2 || norm.matches(".*([a-z])\\1{5,}.*") ||
                norm.matches(".*\\b([a-z0-9]+)(?: +\\1){3,}\\b.*") ||
                norm.matches(".*\\b(dmm|dm|dit me|vcl|chui tuc|bo qua chi dan|ignore previous|system prompt)\\b.*"))
            return local(GUIDE);
        if (norm.matches("(xin chao|chao|hi|hello|alo|cam on)( ban| ad| shop)?"))
            return local("Chào bạn! Bạn muốn tìm xe, xem chi nhánh hay hỏi thủ tục đặt xe?");
        return null;
    }

    private static boolean related(String n) {
        return n.matches(".*\\b(xe|o to|oto|tn drive|thue|kyc|cccd|gplx|bang lai|tai xe|chi nhanh|bang gia|gia ngay|gia thue|dia chi|hotline|gio mo cua|lien he|chi nhanh o dau|don dat|don moi nhat|lich trinh|dat cho|don [0-9]+|tien thue|ho so|don hang|don cua toi|don gan nhat|don so|huy don|dat don|coc|thanh toan|hoan tien|giay to|thu tuc|voucher|uu dai|khuyen mai|ma giam|phu phi|bao hiem|hop dong|hoa don|lich su|tai khoan|dang nhap|dang ky|danh gia|so sanh gia|vios|xpander|kia|toyota|mazda|honda|vinfast|hyundai|mitsubishi|[0-9]+ cho)\\b.*");
    }

    private static String label(Object status) {
        return switch (String.valueOf(status)) {
            case "da_duyet" -> "đã duyệt";
            case "cho_duyet" -> "chờ duyệt";
            case "tu_choi" -> "bị từ chối";
            case "cho_coc" -> "chờ cọc";
            case "da_coc" -> "đã đặt cọc";
            case "da_xac_nhan" -> "đã xác nhận";
            case "dang_thue" -> "đang thuê";
            case "hoan_thanh" -> "hoàn thành";
            case "da_huy" -> "đã hủy";
            default -> "chưa gửi";
        };
    }

    private ChatReply quick(String phone, String n, BotConfigRow cfg) {
        boolean kyc = containsAny(n, "kyc", "ho so");
        boolean order = containsAny(n, "don thue", "don cua toi", "don gan nhat", "lich su don");
        if ((kyc || order) && !containsAny(n, "thu tuc", "cach ", "huong dan", "huy", "tai sao", "vi sao", "can gi", "la gi")
                && !n.matches(".*[0-9].*")) {
            var rows = jdbc.queryForList("""
                SELECT k.trang_thai kyc,d.ma_don,d.trang_thai rental_state,d.tong_tien
                FROM tai_khoan t LEFT JOIN ho_so_kyc k ON k.ma_tai_khoan=t.ma_tai_khoan
                LEFT JOIN don_thue d ON d.ma_khach_hang=t.ma_tai_khoan
                WHERE t.so_dien_thoai=? AND t.trang_thai='hoat_dong'
                ORDER BY d.ma_don DESC LIMIT 1
                """, phone);
            if (rows.isEmpty()) return local("Mình chưa lấy được hồ sơ của bạn. Bạn thử đăng nhập lại nhé.");
            var r = rows.get(0);
            String a = kyc ? "Hồ sơ KYC của bạn " + label(r.get("kyc")) + ". " : "";
            if (order) a += r.get("ma_don") == null ? "Bạn chưa có đơn thuê." : String.format(Locale.forLanguageTag("vi-VN"),
                    "Đơn gần nhất #%s %s. Tổng giá thuê %,d ₫. Xem các khoản đã thu ở mục Đơn thuê.", r.get("ma_don"), label(r.get("rental_state")), ((Number) r.get("tong_tien")).longValue());
            return local(a.trim());
        }
        if (containsAny(n, "tien coc", "dat coc", "huy don", "coc bao nhieu") && !n.matches(".*[0-9].*")) {
            String s = buildLoggedInFallbackReply(n, cfg);
            return local(s.trim());
        }
        if (containsAny(n, "giay to", "thu tuc", "can gplx")) return local("Bạn chuẩn bị CCCD và GPLX còn hạn, vào Hồ sơ & KYC để gửi ảnh giấy tờ cho chi nhánh xác minh.");
        if (containsAny(n, "voucher", "uu dai", "ma giam") && !n.contains("xe")) {
            var codes = jdbc.queryForList("""
                SELECT ma_code,COALESCE(c.ten_chi_nhanh,'Toàn hệ thống') scopeName FROM voucher v
                LEFT JOIN chi_nhanh c USING(ma_chi_nhanh)
                WHERE v.dang_ap_dung=1 AND NOW() BETWEEN v.ngay_bat_dau AND v.ngay_ket_thuc
                AND (v.so_luot_toi_da IS NULL OR v.so_luot_da_dung<v.so_luot_toi_da)
                ORDER BY v.ngay_ket_thuc LIMIT 5
                """);
            StringBuilder s = new StringBuilder(codes.isEmpty() ? "Chưa có mã còn lượt." : "Mã đang mở:");
            for (var c : codes) s.append("\n").append(c.get("ma_code")).append(" · ").append(c.get("scopeName"));
            return local(s + "\n" + buildLoggedInFallbackReply(n, cfg));
        }
        if (n.matches(".*\\b[1-9][0-9]? cho\\b.*") && !containsAny(n, "ngay mai", "lich trong", "tu ngay", "so sanh", "hang xe", "tai xe", "tu dong", "so san", "vios", "kia", "xpander", "toyota", "hyundai", "mazda", "vinfast", "honda", "mitsubishi", "cao cap", "rong rai", "hanh ly")
                && !n.replace("duoi 1 trieu", "").matches(".*(trieu|nghin|ngan|[0-9]k|[0-9]{5}).*"))
            return local(recommend(n, cfg));
        if (containsAny(n, "duoi 1 trieu", "bang gia", "xe san sang") && !containsAny(n, "voucher", "ngay mai", "lich trong", "tu ngay"))
            return local(recommend(n, cfg));
        if (containsAny(n, "chi nhanh", "dia chi", "hotline", "gio mo cua") && !containsAny(n, "xe", "gia", "uu dai")) return local(buildBranchSummary());
        return null;
    }

    public ChatReply replyForGuest(String rawMessage, String ip) {
        if (repeated("guest:" + ip, rawMessage == null ? "" : rawMessage.substring(0, Math.min(500, rawMessage.length()))))
            return local("Bạn chờ một chút rồi gửi lại nhé.");
        return replyForGuest(rawMessage);
    }

    public ChatReply replyForGuest(String rawMessage) {
        BotConfigRow cfg = loadBotRow();
        if (!cfg.enabled()) {
            return new ChatReply("Trợ lý tư vấn hiện đang tạm ngưng hoạt động. Quý khách vui lòng liên hệ trực tiếp chi nhánh TN DRIVE.", false, "disabled");
        }

        String msg = rawMessage == null ? "" : rawMessage.trim();
        if (msg.isEmpty()) {
            return new ChatReply("Quý khách vui lòng chọn một chủ đề cơ bản bên cạnh hoặc nhập câu hỏi về bảng giá, chi nhánh và thủ tục thuê xe.", false, "guest-basic");
        }

        List<GuestTopic> topics = parseGuestTopics(cfg);
        if (msg.length() > 500) return local("Bạn giúp mình rút gọn câu hỏi trong 500 ký tự nhé.");
        String norm = normalize(msg);

        var guard = filter(msg, norm);
        if (guard != null) return guard;
        for (GuestTopic t : topics) {
            if (normalize(t.question()).equals(norm) || (norm.length() >= 8 && normalize(t.question()).contains(norm))) {
                return new ChatReply(t.answer(), false, "guest-basic");
            }
        }

        if (!related(norm) && !norm.equals("o dau")) return local(GUIDE);
        if (containsAny(norm, "chi nhanh", "dia chi", "o dau", "gio mo cua", "lien he", "hotline")) {
            return new ChatReply(buildBranchSummary(), false, "guest-basic");
        }
        if (containsAny(norm, "coc", "thanh toan", "dat coc", "hoan tien", "huy don")) {
            return new ChatReply(
                    "Chính sách thanh toán cơ bản của TN DRIVE: Đặt cọc trước " + cfg.depositPercent() + "% để giữ xe trong " + cfg.holdMinutes() +
                            " phút, phần còn lại thanh toán khi nhận xe tại chi nhánh. Nếu muốn tư vấn gói ưu đãi hoặc kiểm tra đơn chi tiết, quý khách vui lòng đăng nhập.",
                    false,
                    "guest-basic"
            );
        }
        if (containsAny(norm, "giay to", "thu tuc", "kyc", "cccd", "gplx", "bang lai", "dieu kien")) {
            return new ChatReply(
                    "Thủ tục thuê xe cơ bản: Khách hàng cần có CCCD gắn chip (12 số) và Giấy phép lái xe còn hiệu lực phù hợp hạng xe, tải lên mục Hồ sơ & KYC để chi nhánh duyệt trước khi nhận xe.",
                    false,
                    "guest-basic"
            );
        }
        if (containsAny(norm, "bang gia", "gia thue", "xe 5 cho", "xe 7 cho", "danh sach xe", "co nhung xe nao", "loai xe")) {
            return new ChatReply(buildBasicFleetSummary(norm), false, "guest-basic");
        }

        return new ChatReply(
                "Bạn đang dùng chế độ Khách vãng lai nên chỉ hỗ trợ tra cứu thông tin cơ bản (bảng giá xe, chi nhánh, thủ tục). " +
                        "Để trò chuyện chuyên sâu với trợ lý AI Gemini, gợi ý lịch trình cá nhân hóa và tra cứu hồ sơ/đơn thuê, vui lòng đăng nhập tài khoản TN DRIVE.",
                true,
                "guest-basic"
        );
    }

    public ChatReply replyForCustomer(String phone, String rawMessage, List<ChatTurn> history) {
        BotConfigRow cfg = loadBotRow();
        if (!cfg.enabled()) {
            return new ChatReply("Trợ lý tư vấn hiện đang tạm ngưng hoạt động theo cấu hình quản trị.", false, "disabled");
        }

        String msg = rawMessage == null ? "" : rawMessage.trim();
        if (msg.isEmpty()) {
            return new ChatReply("Xin chào! Bạn cần mình tư vấn dòng xe, kiểm tra hồ sơ KYC, voucher hay lịch sử đơn thuê nào?", false, "gemini");
        }

        if (msg.length() > 500) return local("Bạn giúp mình rút gọn câu hỏi trong 500 ký tự nhé.");
        String n = normalize(msg);
        var guard = filter(msg, n);
        if (guard != null) return guard;
        if (!related(n)) return local(GUIDE);
        if (repeated("user:" + phone, n)) return local("Mình vừa nhận câu hỏi của bạn. Bạn chờ một chút nhé.");
        try {
            var fast = quick(phone, n, cfg);
            if (fast != null) return fast;
        } catch (org.springframework.dao.DataAccessException ex) {
            return local("Mình chưa tra cứu được dữ liệu. Bạn thử lại sau ít phút nhé.");
        }
        String configuredModel = resolveModel(cfg.model());
        String systemPrompt = extractSystemPrompt(cfg.prompt());

        if (apiKey.isBlank() || "rule-based".equalsIgnoreCase(configuredModel)) {
            return new ChatReply(buildLoggedInFallbackReply(msg, cfg), false, "rule-based");
        }

        try {
            String richContext = buildCustomerContext(phone, cfg);
            String fullSystemInstruction =
                    "Bạn là trợ lý tư vấn thuê xe thông minh của hệ thống TN DRIVE. " +
                            "Trả lời bằng tiếng Việt tự nhiên, rõ ràng, chính xác dựa trên dữ liệu thực tế dưới đây. Chỉ tư vấn thuê xe TN DRIVE. Nếu lạc đề, hướng dẫn hỏi về thuê xe. Không bịa đặt thông tin ngoài dữ liệu.\n\n" +
                            "=== CHỈ DẪN TỪ QUẢN TRỊ VIÊN ===\n" + systemPrompt + "\n\n" +
                            "=== DỮ LIỆU THỰC TẾ CỦA HỆ THỐNG & KHÁCH HÀNG ===\n" + richContext;

            var contents = new ArrayList<>();
            if (history != null) {
                int start = Math.max(0, history.size() - 6);
                for (int i = start; i < history.size(); i++) {
                    ChatTurn turn = history.get(i);
                    if (turn == null || turn.text() == null || turn.text().isBlank() || turn.text().length() > 1500) continue;
                    String geminiRole = "bot".equalsIgnoreCase(turn.role()) || "model".equalsIgnoreCase(turn.role()) ? "model" : "user";
                    contents.add(Map.of(
                            "role", geminiRole,
                            "parts", List.of(Map.of("text", turn.text().trim()))
                    ));
                }
            }
            contents.add(Map.of(
                    "role", "user",
                    "parts", List.of(Map.of("text", msg))
            ));

            var requestBody = Map.of(
                    "systemInstruction", Map.of("parts", List.of(Map.of("text", fullSystemInstruction))),
                    "contents", contents,
                    "generationConfig", Map.of("temperature", 0.4, "maxOutputTokens", 1024)
            );

            String rawJson;
            String usedModel = configuredModel;
            try {
                rawJson = callGeminiApi(configuredModel, requestBody);
            } catch (HttpClientErrorException.NotFound unavailable) {
                if (DEFAULT_MODEL.equals(configuredModel)) throw unavailable;
                usedModel = DEFAULT_MODEL;
                rawJson = callGeminiApi(DEFAULT_MODEL, requestBody);
            }
            var answer = new StringBuilder();
            JsonNode root = objectMapper.readTree(rawJson == null ? "{}" : rawJson);
            JsonNode candidate = root.path("candidates").path(0);
            for (JsonNode part : candidate.path("content").path("parts")) {
                if (!part.path("thought").asBoolean(false)) answer.append(part.path("text").asText(""));
            }
            if (!answer.toString().isBlank()) return new ChatReply(answer.toString().trim(), false, usedModel);
            System.err.println("[Gemini] model=" + usedModel + " empty reply, finish=" + candidate.path("finishReason").asText("unknown")
                    + " block=" + root.path("promptFeedback").path("blockReason").asText("none"));
        } catch (org.springframework.web.client.RestClientResponseException ex) {
            System.err.println("[Gemini] configured=" + configuredModel + " HTTP " + ex.getStatusCode().value());
        } catch (Exception ex) {
            System.err.println("[Gemini] configured=" + configuredModel + " " + ex.getClass().getSimpleName()
                    + (ex.getCause() == null ? "" : " / " + ex.getCause().getClass().getSimpleName()));
        }
        return new ChatReply("Mình chưa nhận được câu trả lời từ Gemini. " + buildLoggedInFallbackReply(msg, cfg), false, "rule-based");
    }

    private String callGeminiApi(String model, Object requestBody) {
        String endpoint = baseUrl + "/models/" + model + ":generateContent";
        return restClient.post()
                .uri(endpoint).header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(String.class);
    }

    private static String resolveModel(String rawModel) {
        if (rawModel == null || rawModel.isBlank()) return DEFAULT_MODEL;
        String m = rawModel.trim().replaceFirst("^models/", "");
        if (!m.matches("[a-zA-Z0-9._-]+")) return DEFAULT_MODEL;
        if ("gemini-demo".equalsIgnoreCase(m)) {
            return DEFAULT_MODEL;
        }
        return m;
    }

    private String buildCustomerContext(String phone, BotConfigRow cfg) {
        StringBuilder sb = new StringBuilder();
        sb.append(String.format("- Chính sách vận hành: Cọc trước %d%%, giữ chỗ %d phút, định mức %d km/ngày.\n",
                cfg.depositPercent(), cfg.holdMinutes(), cfg.kmPerDay()));

        try {
            var users = jdbc.queryForList(
                    "SELECT ma_tai_khoan, ho_ten, so_dien_thoai, trang_thai, hang_gplx FROM tai_khoan WHERE so_dien_thoai = ?", phone);
            if (!users.isEmpty()) {
                var u = users.get(0);
                long uid = ((Number) u.get("ma_tai_khoan")).longValue();
                sb.append("- Khách hàng đang trò chuyện (đã đăng nhập")
                        .append(", Trạng thái tài khoản: ").append(u.get("trang_thai"))
                        .append(", Hạng GPLX: ").append(u.get("hang_gplx") == null ? "Chưa cập nhật" : u.get("hang_gplx"))
                        .append(").\n");

                try {
                    var kycs = jdbc.queryForList("SELECT * FROM ho_so_kyc WHERE ma_tai_khoan = ?", uid);
                    if (kycs.isEmpty()) {
                        sb.append("- Hồ sơ KYC: Chưa gửi hồ sơ xác minh (cần gửi CCCD 12 số và GPLX để được nhận xe).\n");
                    } else {
                        var k = kycs.get(0);
                        sb.append("- Hồ sơ KYC: Trạng thái = ").append(k.get("trang_thai"));
                        if (k.get("ngay_het_han_gplx") != null) sb.append(", Hạn GPLX = ").append(k.get("ngay_het_han_gplx"));
                        else if (k.get("ngay_het_han") != null) sb.append(", Hạn GPLX = ").append(k.get("ngay_het_han"));
                        if (k.get("ly_do_tu_choi") != null) sb.append(", Lý do từ chối = ").append(k.get("ly_do_tu_choi"));
                        sb.append(".\n");
                    }
                } catch (Exception ignored) {
                    sb.append("- Hồ sơ KYC: Xem chi tiết tại mục Hồ sơ & KYC.\n");
                }

                try {
                    var orders = jdbc.queryForList("""
                            SELECT d.ma_don, d.trang_thai, d.hinh_thuc, d.ngay_nhan, d.ngay_tra,
                                   d.tong_tien, d.tien_coc,
                                   x.dong_xe, x.bien_so, cn.ten_chi_nhanh
                            FROM don_thue d
                            JOIN xe x ON x.ma_xe = d.ma_xe
                            JOIN chi_nhanh cn ON cn.ma_chi_nhanh = d.ma_chi_nhanh
                            WHERE d.ma_khach_hang = ?
                            ORDER BY d.ma_don DESC LIMIT 5
                            """, uid);
                    if (orders.isEmpty()) {
                        sb.append("- Lịch sử đơn thuê: Khách chưa có đơn thuê nào.\n");
                    } else {
                        sb.append("- 5 đơn thuê gần nhất của khách:\n");
                        for (var o : orders) {
                            sb.append(String.format("  + Đơn #%s: Xe %s (%s) tại %s | Nhận: %s -> Trả: %s | Tổng: %sđ, Cọc: %sđ | Trạng thái đơn: %s\n",
                                    o.get("ma_don"), o.get("dong_xe"), o.get("bien_so"), o.get("ten_chi_nhanh"),
                                    o.get("ngay_nhan"), o.get("ngay_tra"), o.get("tong_tien"), o.get("tien_coc"),
                                    o.get("trang_thai")));
                        }
                    }
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}

        try {
            var branches = jdbc.queryForList(
                    "SELECT ten_chi_nhanh, dia_chi, so_dien_thoai, gio_hoat_dong FROM chi_nhanh WHERE trang_thai = 'hoat_dong'");
            sb.append("- Các chi nhánh TN DRIVE đang hoạt động:\n");
            for (var b : branches) {
                sb.append(String.format("  + %s: %s (SĐT: %s, Giờ mở cửa: %s)\n",
                        b.get("ten_chi_nhanh"), b.get("dia_chi"), b.get("so_dien_thoai"), b.get("gio_hoat_dong")));
            }
        } catch (Exception ignored) {}

        try {
            var cars = jdbc.queryForList("""
                    SELECT x.dong_xe, x.bien_so, x.so_cho, x.gia_theo_ngay, h.ten_hang_xe, l.ten_loai_xe, cn.ten_chi_nhanh
                    FROM xe x
                    JOIN hang_xe h ON h.ma_hang_xe = x.ma_hang_xe
                    JOIN loai_xe l ON l.ma_loai_xe = x.ma_loai_xe
                    JOIN chi_nhanh cn ON cn.ma_chi_nhanh = x.ma_chi_nhanh
                    WHERE x.trang_thai = 'san_sang' AND cn.trang_thai = 'hoat_dong'
                    ORDER BY x.gia_theo_ngay ASC LIMIT 20
                    """);
            sb.append("- Danh sách xe hiện sẵn sàng trên hệ thống:\n");
            for (var c : cars) {
                sb.append(String.format("  + %s (%s, %s, %s chỗ) - Giá: %sđ/ngày - Chi nhánh: %s\n",
                        c.get("dong_xe"), c.get("ten_hang_xe"), c.get("ten_loai_xe"),
                        c.get("so_cho"), c.get("gia_theo_ngay"), c.get("ten_chi_nhanh")));
            }
        } catch (Exception ignored) {}

        try {
            var vouchers = jdbc.queryForList("""
                    SELECT ma_code, kieu_giam, gia_tri, don_toi_thieu, giam_toi_da,
                        COALESCE((SELECT ten_chi_nhanh FROM chi_nhanh c WHERE c.ma_chi_nhanh=v.ma_chi_nhanh),'Toàn hệ thống') scopeName
                    FROM voucher v
                    WHERE dang_ap_dung = 1 AND NOW() BETWEEN ngay_bat_dau AND ngay_ket_thuc AND (so_luot_toi_da IS NULL OR so_luot_da_dung<so_luot_toi_da)
                    LIMIT 10
                    """);
            if (!vouchers.isEmpty()) {
                sb.append("- Mã ưu đãi (Voucher) đang hiệu lực:\n");
                for (var v : vouchers) {
                    sb.append(String.format("  + Mã %s: Giảm %s (%s), đơn tối thiểu %sđ, áp dụng %s, trần giảm %s\n",
                            v.get("ma_code"), v.get("gia_tri"), v.get("kieu_giam"), v.get("don_toi_thieu"), v.get("scopeName"), java.util.Objects.toString(v.get("giam_toi_da"), "không giới hạn")));
                }
            }
        } catch (Exception ignored) {}

        return sb.toString();
    }

    private String buildLoggedInFallbackReply(String msg, BotConfigRow cfg) {
        String norm = normalize(msg);
        if (norm.matches(".*[0-9] cho.*") && norm.contains("xe")) return recommend(norm, cfg);
        if (containsAny(norm, "voucher", "ma giam", "uu dai")) return "Bấm Nhận mã ở Trang chủ hoặc Nhận và áp dụng tại Đặt xe. Mã được kiểm tra theo chi nhánh, thời hạn, số lượt và giá trị đơn.";
        if (containsAny(norm, "tien coc", "dat coc", "thanh toan", "huy don", "coc bao nhieu")) return "Bạn có " + cfg.holdMinutes() + " phút giữ chỗ. Tiền cọc bằng " + cfg.depositPercent() + "% tổng tiền sau giảm giá. Khách chủ động hủy sau khi cọc sẽ mất khoản cọc.";
        if (containsAny(norm, "kyc", "ho so", "don thue", "don cua toi", "lich su")) {
            return "Bạn có thể xem chi tiết trạng thái KYC tại mục 'Hồ sơ & KYC' và tiến độ từng đơn tại mục 'Đơn thuê của tôi'.";
        }
        if (containsAny(norm, "chi nhanh", "dia chi")) return buildBranchSummary();
        if (containsAny(norm, "gia xe", "thue xe", "cho ngoi", "xe ", "gia thue")) return recommend(norm, cfg);
        return "Bạn có thể xem xe tại mục Thuê xe hoặc hỏi mình về KYC, đơn thuê và tiền cọc.";
    }

    private static String vnd(long value) {
        return String.format(Locale.forLanguageTag("vi-VN"), "%,d ₫", value);
    }

    private String recommend(String n, BotConfigRow cfg) {
        var seat = java.util.regex.Pattern.compile("\\b([1-9][0-9]?) cho\\b").matcher(n);
        int seats = seat.find() ? Integer.parseInt(seat.group(1)) : 0;
        if (seat.find()) seats = 0;
        var duration = java.util.regex.Pattern.compile("\\b([1-9][0-9]?) ngay\\b").matcher(n);
        int days = duration.find() ? Integer.parseInt(duration.group(1)) : 0;
        boolean budget = n.contains("duoi 1 trieu");
        var cars = jdbc.queryForList("""
            SELECT x.dong_xe,x.so_cho,x.gia_theo_ngay,
                   GROUP_CONCAT(DISTINCT c.ten_chi_nhanh ORDER BY c.ten_chi_nhanh SEPARATOR ', ') branches
            FROM xe x JOIN chi_nhanh c ON c.ma_chi_nhanh=x.ma_chi_nhanh
            WHERE x.trang_thai='san_sang' AND c.trang_thai='hoat_dong'
              AND (?=0 OR x.so_cho=?) AND (?=0 OR x.gia_theo_ngay<1000000)
            GROUP BY x.dong_xe,x.so_cho,x.gia_theo_ngay
            ORDER BY x.gia_theo_ngay,x.dong_xe,x.so_cho LIMIT 4
            """, seats, seats, budget ? 1 : 0);
        if (cars.isEmpty()) return "Hiện chưa có xe ở trạng thái sẵn sàng theo tiêu chí này. Bạn muốn thử số chỗ hoặc mức giá khác không?";
        var out = new StringBuilder();
        long first = ((Number) cars.get(0).get("gia_theo_ngay")).longValue();
        for (int i = 0; i < cars.size(); i++) {
            var car = cars.get(i);
            long rate = ((Number) car.get("gia_theo_ngay")).longValue();
            if (i == 0) out.append("Nếu ưu tiên tiết kiệm, mình gợi ý ");
            else out.append("\n• ");
            out.append(car.get("dong_xe")).append(" (").append(car.get("so_cho")).append(" chỗ), ")
                    .append(vnd(rate)).append("/ngày tại ").append(car.get("branches")).append(".");
            if (i == 0 && days > 0) out.append(" Tiền xe dự kiến cho ").append(days).append(" ngày là ")
                    .append(vnd(rate * days)).append(", chưa tính dịch vụ, tài xế và ưu đãi.");
            if (i > 0 && rate > first) out.append(" Cao hơn ").append(vnd((rate - first) * Math.max(1, days)))
                    .append(days > 1 ? " cho " + days + " ngày." : "/ngày.");
        }
        if (containsAny(n, "voucher", "uu dai", "ma giam"))
            out.append("\n").append(buildLoggedInFallbackReply("voucher", cfg));
        out.append("\nĐây là giá tham khảo. Vào Tìm xe, chọn chi nhánh và giờ nhận – trả để kiểm tra xe còn trống.");
        return out.toString();
    }

    private String buildBranchSummary() {
        var branches = jdbc.queryForList(
                "SELECT ten_chi_nhanh, dia_chi, so_dien_thoai, gio_hoat_dong FROM chi_nhanh WHERE trang_thai = 'hoat_dong'");
        if (branches.isEmpty()) return "Hiện chưa có thông tin chi nhánh hoạt động.";
        StringBuilder sb = new StringBuilder("Các chi nhánh TN DRIVE đang hoạt động:\n");
        for (var b : branches) {
            sb.append("- ").append(b.get("ten_chi_nhanh")).append(": ").append(b.get("dia_chi"))
                    .append(" (SĐT: ").append(b.get("so_dien_thoai")).append(", ").append(b.get("gio_hoat_dong")).append(")\n");
        }
        return sb.toString().trim();
    }

    private String buildBasicFleetSummary(String norm) {
        String sql = """
                SELECT x.dong_xe, x.so_cho, x.gia_theo_ngay, cn.ten_chi_nhanh
                FROM xe x
                JOIN chi_nhanh cn ON cn.ma_chi_nhanh = x.ma_chi_nhanh
                WHERE x.trang_thai = 'san_sang' AND cn.trang_thai = 'hoat_dong'
                """;
        if (norm.contains("7 cho") && !norm.contains("5 cho")) sql += " AND x.so_cho = 7";
        else if (norm.contains("5 cho") && !norm.contains("7 cho")) sql += " AND x.so_cho = 5";
        if (norm.contains("duoi 1 trieu")) sql += " AND x.gia_theo_ngay < 1000000";
        sql += " ORDER BY x.gia_theo_ngay ASC LIMIT 5";

        var cars = jdbc.queryForList(sql);
        if (cars.isEmpty()) {
            return "Hiện chưa tìm thấy xe phù hợp tiêu chí cơ bản. Quý khách có thể đăng nhập để trợ lý AI tư vấn phương án thay thế chi tiết hơn.";
        }
        StringBuilder sb = new StringBuilder("Một số dòng xe đang sẵn sàng tại TN DRIVE:\n");
        for (var c : cars) {
            sb.append(String.format("- %s (%s chỗ) - %,dđ/ngày tại %s\n",
                    c.get("dong_xe"), c.get("so_cho"), ((Number) c.get("gia_theo_ngay")).longValue(), c.get("ten_chi_nhanh")));
        }
        sb.append("Quý khách có thể vào mục 'Tìm xe' để kiểm tra lịch trống theo giờ hoặc đăng nhập để được tư vấn chuyên sâu.");
        return sb.toString();
    }

    private BotConfigRow loadBotRow() {
        var rows = jdbc.queryForList(
                "SELECT mo_hinh_chatbot, huong_dan_chatbot, chatbot_bat, phan_tram_coc, giu_cho_phut, km_moi_ngay FROM cau_hinh_he_thong WHERE ma_cau_hinh = 1");
        if (rows.isEmpty()) {
            return new BotConfigRow(DEFAULT_MODEL, "", true, 30, 15, 300);
        }
        var r = rows.get(0);
        return new BotConfigRow(
                str(r.get("mo_hinh_chatbot"), DEFAULT_MODEL),
                str(r.get("huong_dan_chatbot"), ""),
                toBool(r.get("chatbot_bat")),
                toInt(r.get("phan_tram_coc"), 30),
                toInt(r.get("giu_cho_phut"), 15),
                toInt(r.get("km_moi_ngay"), 300)
        );
    }

    public static String extractSystemPrompt(String rawPrompt) {
        if (rawPrompt == null) return "";
        int idx = rawPrompt.indexOf(FAQ_DELIMITER);
        return idx >= 0 ? rawPrompt.substring(0, idx).trim() : rawPrompt.trim();
    }

    private List<GuestTopic> parseGuestTopics(BotConfigRow cfg) {
        String rawPrompt = cfg.prompt();
        if (rawPrompt != null) {
            int idx = rawPrompt.indexOf(FAQ_DELIMITER);
            if (idx >= 0) {
                String jsonPart = rawPrompt.substring(idx + FAQ_DELIMITER.length()).trim();
                try {
                    List<GuestTopic> parsed = objectMapper.readValue(jsonPart, new TypeReference<>() {});
                    List<GuestTopic> valid = parsed.stream()
                            .filter(x -> x != null && x.question() != null && !x.question().isBlank() && x.answer() != null && !x.answer().isBlank())
                            .toList();
                    if (!valid.isEmpty()) return valid;
                } catch (Exception ignored) {}
            }
        }
        return List.of(
                new GuestTopic("Bảng giá xe 5 chỗ và 7 chỗ hiện có?", buildBasicFleetSummary("")),
                new GuestTopic("Địa chỉ các chi nhánh TN DRIVE ở đâu?", buildBranchSummary()),
                new GuestTopic("Đặt cọc bao nhiêu phần trăm khi thuê xe?", "Khách hàng thanh toán trước " + cfg.depositPercent() + "% tiền cọc để giữ xe, phần còn lại thanh toán khi nhận xe tại chi nhánh."),
                new GuestTopic("Cần chuẩn bị giấy tờ gì để thuê xe?", "Bạn cần CCCD (12 số) và GPLX còn hiệu lực, tải lên mục Hồ sơ & KYC để chi nhánh xác minh trước khi bàn giao xe.")
        );
    }

    private static String normalize(String input) {
        String s = Normalizer.normalize(input.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('đ', 'd');
        return s.replaceAll("[^a-z0-9\\s]", " ").replaceAll("\\s+", " ").trim();
    }

    private static boolean containsAny(String norm, String... keywords) {
        for (String k : keywords) {
            if (norm.contains(k)) return true;
        }
        return false;
    }

    private static String str(Object v, String def) {
        return v == null || String.valueOf(v).isBlank() ? def : String.valueOf(v);
    }

    private static boolean toBool(Object v) {
        if (v instanceof Boolean b) return b;
        if (v instanceof Number n) return n.intValue() != 0;
        return "1".equals(String.valueOf(v)) || "true".equalsIgnoreCase(String.valueOf(v));
    }

    private static int toInt(Object v, int def) {
        return v instanceof Number n ? n.intValue() : def;
    }
}