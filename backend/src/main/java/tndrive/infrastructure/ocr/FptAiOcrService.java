package tndrive.infrastructure.ocr;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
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

    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;
    private static final int MIN_IMAGE_BYTES = 10_000;

    private static final List<DateTimeFormatter> DATE_FORMATTERS = List.of(
            DateTimeFormatter.ofPattern("dd/MM/yyyy"),
            DateTimeFormatter.ofPattern("d/M/yyyy"),
            DateTimeFormatter.ofPattern("dd-MM-yyyy"),
            DateTimeFormatter.ofPattern("d-M-yyyy"),
            DateTimeFormatter.ISO_LOCAL_DATE
    );

    private static final Set<String> VALID_CLASSES = Set.of(
            "B", "B1", "B2", "C", "C1", "D", "D1", "D2", "E"
    );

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
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(10_000);
        requestFactory.setReadTimeout(20_000);

        this.restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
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

        // Luôn kiểm tra ảnh hợp lệ trước khi gọi API để tránh tốn lượt quét thật
        validateDocumentImage(imageBytes, normalizedType);

        if (demoMode) {
            return mockResult(normalizedType);
        }

        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Chưa cấu hình fpt.ai.api-key. Vui lòng tự nhập thông tin.");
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
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 401 || status == 403) {
                throw new IllegalArgumentException("API key FPT.AI không hợp lệ hoặc không có quyền OCR. Vui lòng tự nhập thông tin.");
            }
            if (status == 429) {
                throw new IllegalArgumentException("Tài khoản FPT.AI đã hết lượt hoặc vượt giới hạn quét OCR. Vui lòng tự nhập thông tin.");
            }
            throw new IllegalArgumentException("Dịch vụ OCR FPT.AI phản hồi lỗi (HTTP " + status + "). Vui lòng tự nhập thông tin.");
        } catch (RestClientException ex) {
            throw new IllegalArgumentException("Không thể kết nối dịch vụ OCR FPT.AI. Vui lòng tự nhập thông tin.");
        }

        if (rawResponse == null || rawResponse.isBlank()) {
            throw new IllegalArgumentException("FPT.AI không trả về dữ liệu. Vui lòng tự nhập thông tin.");
        }

        return parseFptResponse(rawResponse, normalizedType);
    }

    private void validateDocumentImage(byte[] imageBytes, String docType) {
        if (imageBytes == null || imageBytes.length < MIN_IMAGE_BYTES) {
            throw new IllegalArgumentException("Ảnh quá mờ hoặc dung lượng quá nhỏ, không thể đọc " + docType.toUpperCase());
        }
        if (imageBytes.length > MAX_IMAGE_BYTES) {
            throw new IllegalArgumentException("Dung lượng ảnh vượt quá 5MB.");
        }

        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(imageBytes));
            if (img == null) {
                throw new IllegalArgumentException("File tải lên không phải định dạng ảnh hợp lệ (JPG/PNG).");
            }
            int width = img.getWidth();
            int height = img.getHeight();
            if (width < 400 || height < 250) {
                throw new IllegalArgumentException("Độ phân giải ảnh quá thấp, vui lòng chụp rõ nét hơn.");
            }
            // Thẻ CCCD/GPLX chuẩn có tỷ lệ ngang (width > height)
            double ratio = (double) width / height;
            if (ratio < 1.25 || ratio > 1.95) {
                throw new IllegalArgumentException("Khung hình không khớp tỷ lệ thẻ " + docType.toUpperCase() + " (vui lòng cắt sát hoặc chụp ngang thẻ).");
            }
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Không thể đọc dữ liệu hình ảnh tải lên.");
        }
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
                throw new IllegalArgumentException("Không tìm thấy dữ liệu giấy tờ trong ảnh.");
            }

            JsonNode item = dataArray.get(0);
            String rawId = item.path("id").asText("");
            String idNumber = "cccd".equals(docType) ? cleanDigits(rawId) : cleanAlphanumeric(rawId);
            String fullName = cleanText(item.path("name").asText(""));
            String dob = toIsoDate(cleanText(item.path("dob").asText("")));
            String rawExpiry = cleanText(item.path("doe").asText(""));
            String isoExpiry = toIsoDate(rawExpiry);
            String expiryDate = isoExpiry.isEmpty() ? rawExpiry : isoExpiry;
            String address = cleanText(item.path("address").asText(""));
            String licenseClass = "gplx".equals(docType)
                    ? normalizeLicenseClass(item.path("class").asText(""))
                    : "";

            // Chỉ báo lỗi khi không đọc được bất kỳ trường hữu ích nào, tránh vứt bỏ kết quả đọc một phần
            if ("cccd".equals(docType) && idNumber.isBlank()) {
                throw new IllegalArgumentException("Không đọc được số CCCD rõ ràng, bạn vui lòng tự nhập tay.");
            }
            if ("gplx".equals(docType) && idNumber.isBlank() && expiryDate.isBlank() && licenseClass.isBlank()) {
                throw new IllegalArgumentException("Không đọc được thông tin GPLX rõ ràng, bạn vui lòng tự nhập tay.");
            }

            return new OcrResult(docType, idNumber, fullName, dob, expiryDate, licenseClass, address, false);
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Lỗi xử lý dữ liệu trả về từ FPT.AI. Vui lòng tự nhập thông tin.");
        }
    }

    private OcrResult mockResult(String docType) {
        // Chế độ demo không trả dữ liệu giả/cá nhân để form luôn để trống cho khách tự nhập
        return new OcrResult(docType, "", "", "", "", "", "", true);
    }

    private String cleanDigits(String raw) {
        return raw == null ? "" : raw.replaceAll("[^0-9]", "");
    }

    private String cleanAlphanumeric(String raw) {
        return raw == null ? "" : raw.replaceAll("[^A-Za-z0-9]", "");
    }

    private String cleanText(String raw) {
        if (raw == null) return "";
        String trimmed = raw.trim();
        if (trimmed.equalsIgnoreCase("N/A") || trimmed.equalsIgnoreCase("NONE") || trimmed.equalsIgnoreCase("null")) {
            return "";
        }
        return trimmed;
    }

    private String toIsoDate(String rawDate) {
        if (rawDate == null || rawDate.isBlank()) return "";
        String trimmed = rawDate.trim();
        for (DateTimeFormatter formatter : DATE_FORMATTERS) {
            try {
                return LocalDate.parse(trimmed, formatter).toString();
            } catch (DateTimeParseException ignored) {
                // Thử định dạng kế tiếp
            }
        }
        return "";
    }

    private String normalizeLicenseClass(String rawClass) {
        String cleaned = cleanText(rawClass).toUpperCase();
        if (cleaned.isEmpty()) return "";
        String stripped = cleaned.replaceFirst("^(HẠNG|HANG|CLASS)\\s*", "").trim();
        return VALID_CLASSES.contains(stripped) ? stripped : cleaned;
    }
}
