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
import java.util.LinkedHashSet;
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
            int kmPerDay,
            int fineDays
    ) {}

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String apiKey;
    private final String baseUrl;
    private volatile String cachedWorkingModel;

    public GeminiChatService(
            JdbcTemplate jdbc,
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:}") String apiKey,
            @Value("${gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl
    ) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.restClient = RestClient.create();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl;
    }

    public ChatConfig getPublicConfig() {
        BotConfigRow cfg = loadBotRow();
        List<GuestTopic> topics = parseGuestTopics(cfg);
        String activeModel = cachedWorkingModel != null ? cachedWorkingModel : resolveModel(cfg.model());
        return new ChatConfig(cfg.enabled(), activeModel, !apiKey.isBlank(), topics);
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
        String norm = normalize(msg);

        for (GuestTopic t : topics) {
            if (normalize(t.question()).equals(norm) || (norm.length() >= 8 && normalize(t.question()).contains(norm))) {
                return new ChatReply(t.answer(), false, "guest-basic");
            }
        }

        if (containsAny(norm, "chi nhanh", "dia chi", "o dau", "gio mo cua", "lien he", "hotline")) {
            return new ChatReply(buildBranchSummary(), false, "guest-basic");
        }
        if (containsAny(norm, "coc", "thanh toan", "dat coc", "hoan tien", "huy don")) {
            return new ChatReply(
                    "Chính sách thanh toán cơ bản của TN DRIVE: Đặt cọc trước " + cfg.depositPercent() + "% để giữ xe trong " + cfg.holdMinutes() +
                    " phút, 70% còn lại thanh toán khi nhận xe tại chi nhánh. Nếu muốn tư vấn gói ưu đãi hoặc kiểm tra đơn chi tiết, quý khách vui lòng đăng nhập.",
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

        String configuredModel = resolveModel(cfg.model());
        String systemPrompt = extractSystemPrompt(cfg.prompt());

        if (apiKey.isBlank() || "rule-based".equalsIgnoreCase(configuredModel)) {
            return new ChatReply(buildLoggedInFallbackReply(msg), false, "rule-based");
        }

        try {
            String richContext = buildCustomerContext(phone, cfg);
            String fullSystemInstruction =
                    "Bạn là trợ lý tư vấn thuê xe thông minh của hệ thống TN DRIVE. " +
                    "Trả lời bằng tiếng Việt tự nhiên, rõ ràng, chính xác dựa trên dữ liệu thực tế dưới đây. Không bịa đặt thông tin ngoài dữ liệu.\n\n" +
                    "=== CHỈ DẪN TỪ QUẢN TRỊ VIÊN ===\n" + systemPrompt + "\n\n" +
                    "=== DỮ LIỆU THỰC TẾ CỦA HỆ THỐNG & KHÁCH HÀNG ===\n" + richContext;

            var contents = new ArrayList<>();
            if (history != null) {
                int start = Math.max(0, history.size() - 6);
                for (int i = start; i < history.size(); i++) {
                    ChatTurn turn = history.get(i);
                    if (turn == null || turn.text() == null || turn.text().isBlank()) continue;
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

            Set<String> candidates = new LinkedHashSet<>();
            if (cachedWorkingModel != null) candidates.add(cachedWorkingModel);
            candidates.add(configuredModel);
            candidates.addAll(List.of(
                    "gemini-2.5-flash",
                    "gemini-2.5-flash-lite",
                    "gemini-2.0-flash",
                    "gemini-flash-latest",
                    "gemini-3.8-flash",
                    "gemini-3.0-flash"
            ));

            String rawJson = null;
            String usedModel = configuredModel;
            HttpClientErrorException.NotFound lastNotFound = null;

            for (String candidate : candidates) {
                try {
                    usedModel = candidate;
                    rawJson = callGeminiApi(candidate, requestBody);
                    lastNotFound = null;
                    break;
                } catch (HttpClientErrorException.NotFound nf) {
                    System.err.println("[GeminiChatService] Model khong kha dung (404): " + candidate);
                    lastNotFound = nf;
                }
            }

            if (rawJson == null) {
                List<String> discoveredList = discoverAllAvailableModels();
                System.err.println("[GeminiChatService] Danh sach model Google tra ve cho API key: " + discoveredList);
                for (String discovered : discoveredList) {
                    if (candidates.contains(discovered)) continue;
                    try {
                        usedModel = discovered;
                        rawJson = callGeminiApi(discovered, requestBody);
                        lastNotFound = null;
                        break;
                    } catch (HttpClientErrorException.NotFound nf) {
                        lastNotFound = nf;
                    }
                }
                if (rawJson == null && lastNotFound != null) {
                    throw lastNotFound;
                }
            }

            cachedWorkingModel = usedModel;
            JsonNode root = objectMapper.readTree(rawJson);
            String answer = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("").trim();
            if (answer.isEmpty()) {
                return new ChatReply(buildLoggedInFallbackReply(msg), false, "rule-based");
            }
            return new ChatReply(answer, false, usedModel);
        } catch (HttpClientErrorException httpEx) {
            System.err.println("[GeminiChatService] Loi HTTP " + httpEx.getStatusCode() + ": " + httpEx.getResponseBodyAsString());
            return new ChatReply(
                    "Không thể nhận phản hồi từ Gemini AI lúc này (" + httpEx.getStatusCode().value() + "). Vui lòng kiểm tra log Backend IntelliJ.",
                    false,
                    "error-fallback"
            );
        } catch (Exception ex) {
            System.err.println("[GeminiChatService] Loi goi Gemini: " + ex.getMessage());
            return new ChatReply(
                    "Không thể nhận phản hồi từ Gemini AI lúc này (" + ex.getClass().getSimpleName() + "). Vui lòng kiểm tra log Backend IntelliJ.",
                    false,
                    "error-fallback"
            );
        }
    }

    private String callGeminiApi(String model, Object requestBody) {
        String endpoint = baseUrl + "/models/" + model + ":generateContent?key=" + apiKey;
        return restClient.post()
                .uri(endpoint)
                .contentType(MediaType.APPLICATION_JSON)
                .body(requestBody)
                .retrieve()
                .body(String.class);
    }

    private List<String> discoverAllAvailableModels() {
        List<String> flashModels = new ArrayList<>();
        List<String> otherModels = new ArrayList<>();
        try {
            String listJson = restClient.get()
                    .uri(baseUrl + "/models?key=" + apiKey)
                    .retrieve()
                    .body(String.class);
            JsonNode models = objectMapper.readTree(listJson).path("models");
            if (models.isArray()) {
                for (JsonNode m : models) {
                    String name = m.path("name").asText("");
                    if (name.startsWith("models/")) name = name.substring("models/".length());
                    boolean supportsGen = false;
                    for (JsonNode method : m.path("supportedGenerationMethods")) {
                        if ("generateContent".equals(method.asText())) {
                            supportsGen = true;
                            break;
                        }
                    }
                    if (supportsGen && name.contains("gemini")) {
                        if (name.contains("flash")) flashModels.add(name);
                        else otherModels.add(name);
                    }
                }
            }
        } catch (Exception ex) {
            System.err.println("[GeminiChatService] Khong lay duoc danh sach /models: " + ex.getMessage());
        }
        List<String> combined = new ArrayList<>(flashModels);
        combined.addAll(otherModels);
        return combined;
    }

    private static String resolveModel(String rawModel) {
        if (rawModel == null || rawModel.isBlank()) return DEFAULT_MODEL;
        String m = rawModel.trim();
        if ("gemini-demo".equalsIgnoreCase(m) || "gemini-2.5-pro".equalsIgnoreCase(m)) {
            return DEFAULT_MODEL;
        }
        return m;
    }

    private String buildCustomerContext(String phone, BotConfigRow cfg) {
        StringBuilder sb = new StringBuilder();
        sb.append(String.format("- Chính sách vận hành: Cọc trước %d%%, giữ chỗ %d phút, định mức %d km/ngày, hậu kiểm phạt nguội tối đa %d ngày sau trả xe.\n",
                cfg.depositPercent(), cfg.holdMinutes(), cfg.kmPerDay(), cfg.fineDays()));

        try {
            var users = jdbc.queryForList(
                    "SELECT ma_tai_khoan, ho_ten, so_dien_thoai, trang_thai, hang_gplx FROM tai_khoan WHERE so_dien_thoai = ?", phone);
            if (!users.isEmpty()) {
                var u = users.get(0);
                long uid = ((Number) u.get("ma_tai_khoan")).longValue();
                sb.append("- Khách hàng đang trò chuyện: ").append(u.get("ho_ten"))
                  .append(" (SĐT: ").append(u.get("so_dien_thoai"))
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
                                   d.tong_tien, d.tien_coc, d.trang_thai_ra_soat_phat_nguoi,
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
                            sb.append(String.format("  + Đơn #%s: Xe %s (%s) tại %s | Nhận: %s -> Trả: %s | Tổng: %sđ, Cọc: %sđ | Trạng thái đơn: %s | Hậu kiểm phạt nguội: %s\n",
                                    o.get("ma_don"), o.get("dong_xe"), o.get("bien_so"), o.get("ten_chi_nhanh"),
                                    o.get("ngay_nhan"), o.get("ngay_tra"), o.get("tong_tien"), o.get("tien_coc"),
                                    o.get("trang_thai"), o.get("trang_thai_ra_soat_phat_nguoi")));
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
                    SELECT ma_code, kieu_giam, gia_tri, don_toi_thieu
                    FROM voucher
                    WHERE dang_ap_dung = 1 AND ngay_ket_thuc >= NOW()
                    LIMIT 10
                    """);
            if (!vouchers.isEmpty()) {
                sb.append("- Mã ưu đãi (Voucher) đang hiệu lực:\n");
                for (var v : vouchers) {
                    sb.append(String.format("  + Mã %s: Giảm %s (%s), đơn tối thiểu %sđ\n",
                            v.get("ma_code"), v.get("gia_tri"), v.get("kieu_giam"), v.get("don_toi_thieu")));
                }
            }
        } catch (Exception ignored) {}

        return sb.toString();
    }

    private String buildLoggedInFallbackReply(String msg) {
        String norm = normalize(msg);
        if (containsAny(norm, "kyc", "ho so", "don thue", "don cua toi", "lich su")) {
            return "Bạn có thể xem chi tiết trạng thái KYC tại mục 'Hồ sơ & KYC' và tiến độ từng đơn tại mục 'Đơn thuê của tôi'.";
        }
        if (containsAny(norm, "chi nhanh", "dia chi")) return buildBranchSummary();
        return buildBasicFleetSummary(norm);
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
        if (norm.contains("7 cho")) sql += " AND x.so_cho = 7";
        else if (norm.contains("5 cho")) sql += " AND x.so_cho = 5";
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
                "SELECT mo_hinh_chatbot, huong_dan_chatbot, chatbot_bat, phan_tram_coc, giu_cho_phut, km_moi_ngay, han_hau_kiem_ngay FROM cau_hinh_he_thong WHERE ma_cau_hinh = 1");
        if (rows.isEmpty()) {
            return new BotConfigRow(DEFAULT_MODEL, "", true, 30, 15, 300, 7);
        }
        var r = rows.get(0);
        return new BotConfigRow(
                str(r.get("mo_hinh_chatbot"), DEFAULT_MODEL),
                str(r.get("huong_dan_chatbot"), ""),
                toBool(r.get("chatbot_bat")),
                toInt(r.get("phan_tram_coc"), 30),
                toInt(r.get("giu_cho_phut"), 15),
                toInt(r.get("km_moi_ngay"), 300),
                toInt(r.get("han_hau_kiem_ngay"), 7)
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
                new GuestTopic("Đặt cọc bao nhiêu phần trăm khi thuê xe?", "Khách hàng thanh toán trước " + cfg.depositPercent() + "% tiền cọc để giữ xe, 70% còn lại thanh toán khi nhận xe tại chi nhánh."),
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