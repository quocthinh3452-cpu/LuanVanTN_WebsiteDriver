package tndrive.infrastructure.kyc;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class GeminiKycVerifyService {

    public record SlotCheck(
            String slot,
            boolean ok,
            String detectedType,
            String orientation,
            String quality,
            String issue
    ) {}

    public record KycVerifyResult(
            boolean checked,
            boolean passed,
            String summary,
            List<String> issues,
            List<String> warnings,
            List<SlotCheck> slots
    ) {}

    private record HttpCallResult(int status, String body) {}

    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final int MIN_IMAGE_BYTES = 10_000;
    private static final int CONNECT_TIMEOUT_MS = 5_000;
    private static final int READ_TIMEOUT_MS = 12_000;
    private static final long MAX_TOTAL_AI_MS = 35_000L;
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private static final List<String> FALLBACK_MODELS = List.of(
            "gemini-3.5-flash-lite",
            "gemini-3.6-flash",
            "gemini-3.5-flash",
            "gemini-3.1-flash-lite",
            "gemini-3.8-flash"
    );

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String baseUrl;
    private final String model;
    private final boolean enabled;

    public GeminiKycVerifyService(
            ObjectMapper objectMapper,
            @Value("${gemini.api-key:}") String apiKey,
            @Value("${gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl,
            @Value("${gemini.kyc-model:gemini-3.5-flash-lite}") String model,
            @Value("${gemini.kyc-check-enabled:true}") boolean enabled
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(CONNECT_TIMEOUT_MS);
        requestFactory.setReadTimeout(READ_TIMEOUT_MS);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        this.objectMapper = objectMapper;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = (baseUrl == null ? "" : baseUrl.trim()).replaceAll("/+$", "");
        this.model = model == null ? "" : model.trim().replaceFirst("^models/", "");
        this.enabled = enabled;
    }

    public KycVerifyResult verify(
            byte[] cccdFrontBytes,
            byte[] cccdBackBytes,
            byte[] gplxBytes,
            String soCccd,
            String soGplx,
            String hangGplx,
            String ngayHetHanGplx,
            String expectedAccountName
    ) {
        // === TẦNG 1: KIỂM TRA CỤC BỘ (0ms mạng, luôn chạy kể cả khi AI tắt hoặc lỗi) ===
        String frontMime = validateImageFile(cccdFrontBytes, "Ảnh CCCD mặt trước");
        String backMime = validateImageFile(cccdBackBytes, "Ảnh CCCD mặt sau");
        String gplxMime = validateImageFile(gplxBytes, "Ảnh GPLX");

        validateNoDuplicateImages(cccdFrontBytes, cccdBackBytes, gplxBytes);
        validateDocumentRules(soCccd, ngayHetHanGplx);

        if (!enabled) {
            return new KycVerifyResult(
                    false,
                    true,
                    "Kiểm tra ảnh AI đang tạm tắt; hồ sơ sẽ được nhân viên thẩm định thủ công.",
                    List.of(),
                    List.of("Chưa chạy kiểm tra ảnh tự động (GEMINI_KYC_CHECK_ENABLED=false)."),
                    List.of()
            );
        }

        if (apiKey.isBlank()) {
            return failSafeResult("Chưa cấu hình GEMINI_API_KEY");
        }

        // === TẦNG 2: KIỂM TRA AI GEMINI THEO CƠ CHẾ FAIL-SAFE ===
        String prompt = buildPrompt(soCccd, soGplx, hangGplx, ngayHetHanGplx, expectedAccountName);

        List<Object> parts = List.of(
                Map.of("text", "Ảnh 1 (slot=cccdFront): Khách tải lên cho ô Ảnh CCCD mặt trước."),
                inlineImagePart(frontMime, cccdFrontBytes),
                Map.of("text", "Ảnh 2 (slot=cccdBack): Khách tải lên cho ô Ảnh CCCD mặt sau."),
                inlineImagePart(backMime, cccdBackBytes),
                Map.of("text", "Ảnh 3 (slot=gplx): Khách tải lên cho ô Ảnh GPLX."),
                inlineImagePart(gplxMime, gplxBytes),
                Map.of("text", prompt)
        );

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("contents", List.of(Map.of("parts", parts)));
        payload.put("generationConfig", Map.of(
                "responseMimeType", "application/json"
        ));

        List<String> candidates = resolveModelCandidates();
        long startNanos = System.nanoTime();
        String rawResponse = null;

        for (int i = 0; i < candidates.size(); i++) {
            long elapsedMs = (System.nanoTime() - startNanos) / 1_000_000L;
            if (elapsedMs >= MAX_TOTAL_AI_MS) {
                return failSafeResult("Quá tổng thời gian chờ (" + elapsedMs + "ms) trước khi thử model " + candidates.get(i));
            }

            String candidateModel = candidates.get(i);
            String url = baseUrl + "/models/" + candidateModel + ":generateContent";
            try {
                HttpCallResult call = postRawBytes(url, payload);
                int status = call.status();
                String body = call.body();

                if (status >= 200 && status < 300) {
                    rawResponse = body;
                    System.err.println("[Gemini KYC] Thanh cong voi model: " + candidateModel);
                    break;
                }

                System.err.println("[Gemini KYC] model=" + candidateModel + " HTTP " + status + " body=" + body);

                if (status == 401 || status == 403) {
                    return failSafeResult("GEMINI_API_KEY không hợp lệ hoặc thiếu quyền (HTTP " + status + ")");
                }

                boolean retryable = status == 404
                        || status == 429
                        || status == 500
                        || status == 502
                        || status == 503
                        || status == 504;
                if (retryable && i < candidates.size() - 1) {
                    continue;
                }
                return failSafeResult("model=" + candidateModel + " HTTP " + status);
            } catch (RestClientException ex) {
                System.err.println("[Gemini KYC] model=" + candidateModel + " error=" + ex.getClass().getSimpleName() + ": " + ex.getMessage());
                if (isSocketTimeout(ex) && i < candidates.size() - 1) {
                    continue;
                }
                return failSafeResult("Lỗi kết nối/timeout tới Gemini: " + ex.getClass().getSimpleName());
            }
        }

        if (rawResponse == null || rawResponse.isBlank()) {
            return failSafeResult("Không nhận được phản hồi từ các model Gemini");
        }
        return parseResponse(rawResponse);
    }

    private HttpCallResult postRawBytes(String url, Map<String, Object> payload) {
        return restClient.post()
                .uri(url)
                .header("x-goog-api-key", apiKey)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .exchange((req, res) -> {
                    HttpStatusCode statusCode = res.getStatusCode();
                    byte[] bytes = readAllBytesSafe(res.getBody());
                    String text = new String(bytes, StandardCharsets.UTF_8);
                    return new HttpCallResult(statusCode.value(), text);
                });
    }

    private byte[] readAllBytesSafe(InputStream body) {
        if (body == null) {
            return new byte[0];
        }
        try (InputStream in = body) {
            return in.readAllBytes();
        } catch (IOException ex) {
            return new byte[0];
        }
    }

    private KycVerifyResult failSafeResult(String logReason) {
        System.err.println("[Gemini KYC] FAIL-SAFE (chuyen duyet thu cong): " + logReason);
        return new KycVerifyResult(
                false,
                true,
                "Hệ thống kiểm tra ảnh tự động đang tạm bận; hồ sơ vẫn được gửi để nhân viên chi nhánh thẩm định thủ công.",
                List.of(),
                List.of("Chưa hoàn tất kiểm tra ảnh tự động do dịch vụ AI đang tạm gián đoạn. Nhân viên chi nhánh sẽ kiểm tra trực tiếp hồ sơ của bạn."),
                List.of()
        );
    }

    private boolean isSocketTimeout(Throwable ex) {
        Throwable cur = ex;
        while (cur != null) {
            if (cur instanceof SocketTimeoutException) {
                return true;
            }
            cur = cur.getCause();
        }
        return false;
    }

    private void validateNoDuplicateImages(byte[] frontBytes, byte[] backBytes, byte[] gplxBytes) {
        String frontHash = sha256Hex(frontBytes);
        String backHash = sha256Hex(backBytes);
        String gplxHash = sha256Hex(gplxBytes);

        if (frontHash.equals(backHash) && frontHash.equals(gplxHash)) {
            throw new IllegalArgumentException("Cả 3 ảnh giấy tờ đang bị trùng nhau. Vui lòng tải đúng ảnh CCCD mặt trước, mặt sau và GPLX.");
        }
        if (frontHash.equals(backHash)) {
            throw new IllegalArgumentException("Ảnh CCCD mặt trước và mặt sau đang bị trùng nhau. Vui lòng chọn đúng 2 mặt khác nhau.");
        }
        if (frontHash.equals(gplxHash)) {
            throw new IllegalArgumentException("Ảnh CCCD mặt trước và ảnh GPLX đang bị trùng nhau. Vui lòng tải đúng ảnh giấy phép lái xe.");
        }
        if (backHash.equals(gplxHash)) {
            throw new IllegalArgumentException("Ảnh CCCD mặt sau và ảnh GPLX đang bị trùng nhau. Vui lòng tải đúng ảnh giấy phép lái xe.");
        }
    }

    private String sha256Hex(byte[] bytes) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Không khởi tạo được thuật toán SHA-256.", ex);
        }
    }

    private void validateDocumentRules(String soCccd, String ngayHetHanGplx) {
        String cleanCccd = soCccd == null ? "" : soCccd.trim();
        if (!cleanCccd.matches("\\d{12}")) {
            throw new IllegalArgumentException("Số CCCD phải gồm đúng 12 chữ số.");
        }

        int provinceCode = Integer.parseInt(cleanCccd.substring(0, 3));
        if (provinceCode < 1 || provinceCode > 96) {
            throw new IllegalArgumentException("Mã tỉnh/thành trên số CCCD (3 số đầu) không hợp lệ.");
        }

        int genderCentury = cleanCccd.charAt(3) - '0';
        if (genderCentury > 3) {
            throw new IllegalArgumentException("Chữ số thứ 4 của số CCCD không hợp lệ.");
        }

        int centuryBase = (genderCentury <= 1) ? 1900 : 2000;
        int birthYear = centuryBase + Integer.parseInt(cleanCccd.substring(4, 6));
        int currentYear = LocalDate.now(VN_ZONE).getYear();
        if (birthYear < 1920 || birthYear > currentYear) {
            throw new IllegalArgumentException("Năm sinh suy ra từ số CCCD không hợp lệ.");
        }
        if (currentYear - birthYear < 18) {
            throw new IllegalArgumentException("Người thuê xe tự lái phải từ đủ 18 tuổi trở lên (theo năm sinh trên CCCD).");
        }

        String cleanExpiry = ngayHetHanGplx == null ? "" : ngayHetHanGplx.trim();
        if (cleanExpiry.matches("\\d{4}-\\d{2}-\\d{2}")) {
            try {
                LocalDate expiryDate = LocalDate.parse(cleanExpiry);
                if (expiryDate.isBefore(LocalDate.now(VN_ZONE))) {
                    throw new IllegalArgumentException("Giấy phép lái xe đã hết hạn. Vui lòng cập nhật GPLX còn hiệu lực.");
                }
            } catch (DateTimeParseException ex) {
                throw new IllegalArgumentException("Ngày hết hạn GPLX không hợp lệ.");
            }
        }
    }

    private List<String> resolveModelCandidates() {
        Set<String> candidates = new LinkedHashSet<>();
        if (!model.isBlank()) {
            candidates.add(model);
        }
        candidates.addAll(FALLBACK_MODELS);
        return new ArrayList<>(candidates);
    }

    private String validateImageFile(byte[] bytes, String label) {
        if (bytes == null || bytes.length < MIN_IMAGE_BYTES) {
            throw new IllegalArgumentException(label + " quá nhỏ hoặc bị mờ, vui lòng chọn ảnh rõ nét hơn.");
        }
        if (bytes.length > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException(label + " vượt quá dung lượng tối đa 5MB.");
        }

        String mimeType = detectMimeType(bytes);
        if (mimeType == null) {
            throw new IllegalArgumentException(label + " phải là định dạng ảnh JPG hoặc PNG thật.");
        }

        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(bytes));
            if (img == null) {
                throw new IllegalArgumentException(label + " bị lỗi dữ liệu, không thể đọc được.");
            }
            if (img.getWidth() < 250 || img.getHeight() < 250) {
                throw new IllegalArgumentException(label + " có độ phân giải quá thấp, vui lòng chụp rõ nét hơn.");
            }
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Không thể đọc dữ liệu " + label + ".");
        }
        return mimeType;
    }

    private String detectMimeType(byte[] bytes) {
        if (bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (bytes.length >= 8
                && (bytes[0] & 0xFF) == 0x89
                && bytes[1] == 0x50
                && bytes[2] == 0x4E
                && bytes[3] == 0x47
                && bytes[4] == 0x0D
                && bytes[5] == 0x0A
                && bytes[6] == 0x1A
                && bytes[7] == 0x0A) {
            return "image/png";
        }
        return null;
    }

    private Map<String, Object> inlineImagePart(String mimeType, byte[] bytes) {
        return Map.of(
                "inlineData", Map.of(
                        "mimeType", mimeType,
                        "data", Base64.getEncoder().encodeToString(bytes)
                )
        );
    }

    private String buildPrompt(
            String soCccd,
            String soGplx,
            String hangGplx,
            String ngayHetHanGplx,
            String expectedAccountName
    ) {
        String expectedJson;
        try {
            Map<String, String> expected = new LinkedHashMap<>();
            expected.put("soCccd", soCccd);
            expected.put("soGplx", soGplx);
            expected.put("hangGplx", hangGplx);
            expected.put("ngayHetHanGplx", ngayHetHanGplx);
            expected.put("tenTaiKhoan", expectedAccountName == null ? "" : expectedAccountName);
            expectedJson = objectMapper.writeValueAsString(expected);
        } catch (Exception ex) {
            expectedJson = "{}";
        }

        return """
            Bạn là hệ thống kiểm tra chất lượng và tính hợp lệ ảnh hồ sơ KYC cho dịch vụ thuê xe tự lái Việt Nam (TN DRIVE).
            Hãy kiểm tra 3 ảnh được cung cấp (cccdFront, cccdBack, gplx) và đối chiếu với dữ liệu khách hàng đã tự nhập dưới đây:
            %s

            Các tiêu chí bắt buộc kiểm tra:
            1. Đúng loại giấy tờ và đúng mặt cho từng ô:
               - cccdFront: PHẢI là mặt trước CCCD hoặc thẻ Căn cước Việt Nam (có quốc huy, ảnh chân dung, số định danh 12 số). Nếu là mặt sau, GPLX hoặc ảnh khác -> ok=false.
               - cccdBack: PHẢI là mặt sau CCCD hoặc thẻ Căn cước Việt Nam (có đặc điểm nhận dạng/vân tay/chip/QR/dòng MRZ). Nếu là mặt trước, GPLX hoặc ảnh khác -> ok=false.
               - gplx: PHẢI là Giấy phép lái xe (GPLX) Việt Nam. Nếu là CCCD hoặc ảnh khác -> ok=false.
            2. Góc chụp và hướng ảnh:
               - Nếu ảnh bị xoay dọc 90 độ, xoay ngược 180 độ, nghiêng lệch nặng gây khó đọc -> orientation="rotated" hoặc "upside_down", ok=false.
            3. Chất lượng ảnh:
               - Nếu ảnh bị mờ nhòe nặng, chói lóa che mất số/chữ quan trọng, quá tối hoặc bị cắt mất góc/mất phần thông tin -> quality thuộc ["blurry","glare","cropped","dark","bad"], ok=false.
            4. Đối chiếu dữ liệu khách nhập (CHỈ đánh lỗi nếu đọc rõ trên ảnh và chắc chắn không khớp):
               - So sánh soCccd với số định danh trên cccdFront. Nếu đọc rõ không khớp -> thêm lỗi vào issues.
               - Nếu nhìn rõ dòng MRZ chứa dãy 12 số ở cccdBack và nó chắc chắn khác với soCccd trên cccdFront -> thêm lỗi nghi vấn nhầm mặt trước/mặt sau của 2 thẻ khác nhau vào issues.
               - So sánh soGplx với số GPLX trên ảnh gplx (bỏ qua khoảng trắng, dấu gạch). Nếu đọc rõ không khớp -> thêm lỗi vào issues.
               - So sánh hangGplx với hạng ghi trên gplx. Nếu đọc rõ không khớp -> thêm lỗi vào issues (nói rõ trên ảnh là hạng gì, khách nhập hạng gì).
               - So sánh ngayHetHanGplx (định dạng YYYY-MM-DD) với ngày hết hạn / Có giá trị đến trên gplx. Nếu đọc rõ không khớp -> thêm lỗi vào issues.
               - Nếu ảnh mờ đến mức không đọc được số CCCD hoặc số GPLX -> thêm lỗi yêu cầu chụp lại rõ nét hơn vào issues.
            5. Đối chiếu tên tài khoản (tenTaiKhoan):
               - CHỈ thêm vào warnings (TUYỆT ĐỐI KHÔNG đưa vào issues và KHÔNG làm passed=false) nếu họ tên trên thẻ đọc rõ và khác với tenTaiKhoan.

            Trả về DUY NHẤT một đối tượng JSON hợp lệ bằng tiếng Việt ngắn gọn, dễ hiểu, đúng cấu trúc sau:
            {
              "passed": true/false,
              "summary": "Tóm tắt 1 câu ngắn gọn",
              "issues": ["Danh sách lỗi bắt buộc khách sửa/chụp lại, rỗng nếu đạt"],
              "warnings": ["Danh sách cảnh báo nhẹ nếu có, rỗng nếu không có"],
              "slots": [
                {
                  "slot": "cccdFront",
                  "ok": true/false,
                  "detectedType": "CCCD mặt trước / CCCD mặt sau / GPLX / Ảnh khác",
                  "orientation": "ok / rotated / upside_down / unknown",
                  "quality": "ok / blurry / glare / cropped / dark / bad",
                  "issue": "Rỗng nếu ok=true, nêu rõ lỗi ngắn gọn nếu ok=false"
                },
                {
                  "slot": "cccdBack",
                  "ok": true/false,
                  "detectedType": "...",
                  "orientation": "...",
                  "quality": "...",
                  "issue": "..."
                },
                {
                  "slot": "gplx",
                  "ok": true/false,
                  "detectedType": "...",
                  "orientation": "...",
                  "quality": "...",
                  "issue": "..."
                }
              ]
            }

            Quy tắc: passed chỉ được phép là true khi cả 3 slots đều ok=true và mảng issues rỗng.
            """.formatted(expectedJson);
    }

    private KycVerifyResult parseResponse(String rawResponse) {
        try {
            JsonNode envelope = objectMapper.readTree(rawResponse);
            JsonNode candidates = envelope.path("candidates");
            if (!candidates.isArray() || candidates.isEmpty()) {
                return failSafeResult("empty candidates, blockReason="
                        + envelope.path("promptFeedback").path("blockReason").asText("none"));
            }

            JsonNode candidate = candidates.get(0);
            StringBuilder textBuilder = new StringBuilder();
            for (JsonNode part : candidate.path("content").path("parts")) {
                if (!part.path("thought").asBoolean(false)) {
                    textBuilder.append(part.path("text").asText(""));
                }
            }
            String cleaned = textBuilder.toString().trim();
            if (cleaned.isEmpty()) {
                return failSafeResult("empty text, finishReason="
                        + candidate.path("finishReason").asText("unknown"));
            }

            if (cleaned.startsWith("```")) {
                cleaned = cleaned.replaceFirst("^```(?:json)?\\s*", "").replaceFirst("\\s*```$", "").trim();
            }

            JsonNode json = objectMapper.readTree(cleaned);
            List<String> issues = readStringList(json.path("issues"));
            List<String> warnings = readStringList(json.path("warnings"));
            List<SlotCheck> slots = new ArrayList<>();

            JsonNode slotsNode = json.path("slots");
            if (slotsNode.isArray()) {
                for (JsonNode s : slotsNode) {
                    boolean ok = s.path("ok").asBoolean(false);
                    String issue = s.path("issue").asText("").trim();
                    SlotCheck sc = new SlotCheck(
                            s.path("slot").asText(""),
                            ok,
                            s.path("detectedType").asText(""),
                            s.path("orientation").asText("unknown"),
                            s.path("quality").asText("unknown"),
                            issue
                    );
                    slots.add(sc);
                    if (!ok && !issue.isBlank() && issues.stream().noneMatch(i -> i.equalsIgnoreCase(issue))) {
                        issues.add(issue);
                    }
                }
            }

            if (slots.isEmpty() && issues.isEmpty()) {
                return failSafeResult("Phản hồi JSON từ Gemini thiếu trường slots");
            }

            boolean modelPassed = json.path("passed").asBoolean(false);
            boolean allSlotsOk = !slots.isEmpty() && slots.stream().allMatch(SlotCheck::ok);
            boolean finalPassed = modelPassed && allSlotsOk && issues.isEmpty();

            if (!finalPassed && issues.isEmpty()) {
                issues.add("Một số ảnh giấy tờ chưa rõ nét hoặc chưa khớp thông tin đã nhập, vui lòng kiểm tra lại.");
            }

            String summary = json.path("summary").asText(
                    finalPassed ? "Cả 3 ảnh giấy tờ hợp lệ." : "Ảnh giấy tờ hoặc thông tin nhập chưa đạt yêu cầu."
            ).trim();

            return new KycVerifyResult(true, finalPassed, summary, issues, warnings, slots);
        } catch (Exception ex) {
            return failSafeResult("parse error: " + ex.getMessage());
        }
    }

    private List<String> readStringList(JsonNode node) {
        List<String> list = new ArrayList<>();
        if (node != null && node.isArray()) {
            for (JsonNode item : node) {
                String value = item.asText("").trim();
                if (!value.isEmpty()) list.add(value);
            }
        }
        return list;
    }
}
