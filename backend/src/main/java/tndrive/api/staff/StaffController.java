package tndrive.api.staff;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.KycUseCases;
import java.util.Map;
import java.util.List;
import tndrive.domain.KycCandidate;
@RestController @RequestMapping("/api/staff/kyc")
public class StaffController {
    private final KycUseCases kyc;
    public StaffController(KycUseCases kyc){this.kyc=kyc;}
    public record PendingKycResponse(long customerId,String name,String phone,String status) {
        static PendingKycResponse from(KycCandidate c){return new PendingKycResponse(c.customerId(),c.name(),c.phone(),c.status());}
    }
    @GetMapping("/pending") public List<PendingKycResponse> pending(Authentication auth,@RequestParam long branchId){
        return kyc.pending(auth.getName(),branchId).stream().map(PendingKycResponse::from).toList();
    }
    @PostMapping("/{customerId}/approve") public Object approve(Authentication auth,
        @PathVariable long customerId,@RequestParam long branchId){
        kyc.approve(auth.getName(),branchId,customerId);
        return Map.of("status","da_duyet");
    }
}
