package tndrive.api;

import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.MediaUseCases;
import tndrive.application.usecase.OperationsService;
import java.util.*;

@RestController
@RequestMapping({"/api/manager/evidence", "/api/admin/evidence"})
public class EvidenceController {
    private final OperationsService operations;
    private final MediaUseCases media;

    public EvidenceController(OperationsService operations, MediaUseCases media) {
        this.operations = operations;
        this.media = media;
    }

    @GetMapping
    public ResponseEntity<?> image(Authentication auth, @RequestParam String kind, @RequestParam String id) {
        String list = switch (kind) {
            case "blacklist" -> "blacklist";
            case "maintenance" -> "maintenance";
            default -> throw new IllegalArgumentException("Loại bằng chứng không hợp lệ");
        };
        var data = operations.snapshot(auth.getName());
        if (data.get(list) instanceof List<?> rows) {
            for (Object obj : rows) {
                if (obj instanceof Map<?, ?> row && id.equals(row.get("id"))) {
                    Object url = switch (kind) {
                        case "blacklist" -> row.get("evidence");
                        case "maintenance" -> row.get("photo");
                        default -> throw new IllegalArgumentException("Loại bằng chứng không hợp lệ");
                    };
                    if (url == null || url.toString().isBlank()) {
                        throw new IllegalArgumentException("Chưa có ảnh bằng chứng");
                    }
                    return ResponseEntity.ok()
                            .cacheControl(CacheControl.noStore())
                            .body(Map.of("url", media.signedUrl(url.toString())));
                }
            }
        }
        throw new SecurityException("Không có quyền xem bằng chứng này");
    }
}