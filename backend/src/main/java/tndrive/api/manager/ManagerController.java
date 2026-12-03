package tndrive.api.manager;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.FineUseCases;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.List;
import tndrive.domain.Fine;
@RestController @RequestMapping("/api/manager/fines")
public class ManagerController {
    private final FineUseCases fines;
    private final tndrive.application.usecase.operations.OperationsService operations;
    public ManagerController(FineUseCases fines,tndrive.application.usecase.operations.OperationsService operations){this.fines=fines;this.operations=operations;}
    public record FineResponse(long id,long bookingId,String noticeCode,BigDecimal amount,
                               String paymentStatus,LocalDateTime violationAt) {
        static FineResponse from(Fine f){return new FineResponse(f.id(),f.bookingId(),f.noticeCode(),f.amount(),f.paymentStatus(),f.violationAt());}
    }
    @GetMapping public List<FineResponse> fines(Authentication auth,@RequestParam long branchId){
        return fines.list(auth.getName(),branchId).stream().map(FineResponse::from).toList();
    }
    public record FineRequest(@Positive long branchId,@Positive long bookingId,@NotBlank String noticeCode,
         @NotNull LocalDateTime violationAt,@NotNull @Positive BigDecimal amount,
         @NotBlank String reason,@NotBlank String evidenceUrl){}
    @ResponseStatus(HttpStatus.CREATED) @PostMapping
    public Object create(Authentication auth,@Valid @RequestBody FineRequest r){
        var snapshot=operations.execute(auth.getName(),"fine-record",Map.of("bookingId",String.valueOf(r.bookingId()),"maThongBaoPhat",r.noticeCode(),"thoiGianViPham",r.violationAt().toString(),"soTien",r.amount(),"lyDo",r.reason(),"evidence",r.evidenceUrl()));
        return Map.of("status","created","smsStatus","NOT_SENT_PROVIDER_NOT_CONFIGURED");
    }
}
