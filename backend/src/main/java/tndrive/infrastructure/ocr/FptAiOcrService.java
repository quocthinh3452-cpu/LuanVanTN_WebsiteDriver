package tndrive.infrastructure.ocr;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Set;

@Service
public class FptAiOcrService {

    public record OcrResult(
            String type,
            String idNumber,
            String fullName,
            String dob,
            String expiryDate,
            String licenseClass,
            String address,
            boolean demoMode
    ) {}

    private static final DateTimeFormatter FPT_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final Set<String> VALID_CLASSES = Set.of("B", "B1", "C", "D");

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String idrUrl;
    private final String dlrUrl;
    private final boolean demoMode;

    public FptAiOcrService(
            ObjectMapper objectMapper,
            @Value("${fpt.ai.api-key:}") String apiKey,
            @Value("${fpt.ai.idr-url:https://api.fpt.ai/vision/idr/vnm}") String idrUrl,
            @Value("${fpt.ai.dlr-url:https://api.fpt.ai/vision/dlr/vnm}") String dlrUrl,
            @Value("${fpt.ai.demo-mode:true}") boolean demoMode
    ) {
        this.restClient = RestClient.create();
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.idrUrl = idrUrl;
        this.dlrUrl = dlrUrl;
        this.demoMode = demoMode;
    }

    public OcrResult extract(byte[] imageBytes, String originalFilename, String docType) {
        String normalizedType = docType == null ? "" : docType.trim().toLowerCase();
        if (!"cccd".equals(normalizedType) && !"gplx".equals(normalizedType)) {
            throw new IllegalArgumentException("Loại giấy tờ OCR phải là 'cccd' hoặc 'gplx'");
        }

        if (demoMode) {
            return mockResult(normalizedType);
        }

        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Chưa cấu hình fpt.ai.api-key");
        }

        String targetUrl = "cccd".equals(normalizedType) ? idrUrl : dlrUrl;
        String safeFilename = (originalFilename != null && !originalFilename.isBlank())
                ? originalFilename : normalizedType + ".jpg";

        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("image", new ByteArrayResource(imageBytes) {
            @Override
            public String getFilename() {
                return safeFilename;
            }
        });

        String rawResponse;
        try {
            rawResponse = restClient.post()
                    .uri(targetUrl)
                    .header("api-key", apiKey)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (RestClientException ex) {
            throw new IllegalArgumentException("Không thể kết nối dịch vụ OCR FPT.AI: " + ex.getMessage());
        }

        return parseFptResponse(rawResponse, normalizedType);
    }

    private OcrResult parseFptResponse(String rawJson, String docType) {
        try {
            JsonNode root = objectMapper.readTree(rawJson);
            int errorCode = root.path("errorCode").asInt(-1);
            if (errorCode != 0) {
                String msg = root.path("errorMessage").asText("Không nhận diện được thông tin trên ảnh");
                throw new IllegalArgumentException("OCR thất bại: " + msg);
            }

            JsonNode dataArray = root.path("data");
            if (!dataArray.isArray() || dataArray.isEmpty()) {
                throw new IllegalArgumentException("Không tìm thấy dữ liệu giấy tờ trong ảnh");
            }

            JsonNode item = dataArray.get(0);
            String idNumber = cleanDigits(item.path("id").asText(""));
            String fullName = item.path("name").asText("").trim();
            String dob = toIsoDate(item.path("dob").asText(""));
            String expiryDate = toIsoDate(item.path("doe").asText(""));
            String address = item.path("address").asText("").trim();

            if ("cccd".equals(docType) && idNumber.length() != 12) {
                throw new IllegalArgumentException("Không đọc được đủ 12 số CCCD, vui lòng chụp rõ mặt trước");
            }

            String licenseClass = "";
            if ("gplx".equals(docType)) {
                licenseClass = normalizeLicenseClass(item.path("class").asText(""));
                if (idNumber.isBlank()) {
                    throw new IllegalArgumentException("Không đọc được số GPLX, vui lòng chụp rõ nét hơn");
                }
            }

            return new OcrResult(docType, idNumber, fullName, dob, expiryDate, licenseClass, address, false);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Lỗi xử lý dữ liệu trả về từ FPT.AI");
        }
    }

    private OcrResult mockResult(String docType) {
        if ("cccd".equals(docType)) {
            return new OcrResult(
                    "cccd",
                    "079204001234",
                    "NGUYEN THANH NGUYEN",
                    "2004-04-30",
                    "2029-04-30",
                    "",
                    "Quận 8, TP. Hồ Chí Minh",
                    true
            );
        }
        return new OcrResult(
                "gplx",
                "790240098765",
                "NGUYEN THANH NGUYEN",
                "2004-04-30",
                LocalDate.now().plusYears(5).toString(),
                "B",
                "Quận 8, TP. Hồ Chí Minh",
                true
        );
    }

    private String cleanDigits(String raw) {
        return raw == null ? "" : raw.replaceAll("[^0-9]", "");
    }

    private String toIsoDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) return "";
        try {
            return LocalDate.parse(rawDate.trim(), FPT_DATE).toString();
        } catch (DateTimeParseException ex) {
            return "";
        }
    }

    private String normalizeLicenseClass(String rawClass) {
        if (rawClass == null) return "";
        String upper = rawClass.trim().toUpperCase();
        if ("B2".equals(upper)) return "B";
        return VALID_CLASSES.contains(upper) ? upper : "";
    }
}