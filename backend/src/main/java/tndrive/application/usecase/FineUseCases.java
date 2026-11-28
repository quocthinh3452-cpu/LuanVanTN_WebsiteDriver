package tndrive.application.usecase;
import tndrive.application.port.BranchAssignmentPort;
import tndrive.application.port.FinePort;
import tndrive.domain.Fine;
import java.util.List;
import java.time.LocalDateTime;
import java.math.BigDecimal;
public final class FineUseCases {
    private final FinePort fines;
    private final BranchAssignmentPort membership;
    public FineUseCases(FinePort fines,BranchAssignmentPort membership){this.fines=fines;this.membership=membership;}
    public List<Fine> list(String managerPhone,long branchId){
        membership.requireAssigned(managerPhone,branchId);
        return fines.list(branchId);
    }
    public long record(String managerPhone,long branchId,long bookingId,String noticeCode,
                       LocalDateTime violationAt,BigDecimal amount,String reason,String evidenceUrl){
        membership.requireAssigned(managerPhone,branchId);
        if(bookingId<=0 || noticeCode==null || noticeCode.isBlank() || noticeCode.length()>100
           || violationAt==null || violationAt.isAfter(LocalDateTime.now())
           || amount==null || amount.signum()<=0 || reason==null || reason.isBlank()
           || evidenceUrl==null || !evidenceUrl.startsWith("https://"))
            throw new IllegalArgumentException("Thông tin vi phạm đã xác minh chưa hợp lệ");
        return fines.registerVerifiedFine(branchId,bookingId,managerPhone,noticeCode.trim(),
                                         violationAt,amount,reason.trim(),evidenceUrl.trim());
    }
}
