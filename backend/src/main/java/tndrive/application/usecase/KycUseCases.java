package tndrive.application.usecase;
import tndrive.application.port.BranchAssignmentPort;
import tndrive.application.port.KycPort;
import tndrive.domain.KycCandidate;
import java.util.List;
public final class KycUseCases {
    private final KycPort kyc;
    private final BranchAssignmentPort membership;
    public KycUseCases(KycPort kyc,BranchAssignmentPort membership){this.kyc=kyc;this.membership=membership;}
    public List<KycCandidate> pending(String staffPhone,long branchId) {
        membership.requireAssigned(staffPhone,branchId);
        return kyc.listPendingAtBranch(branchId);
    }
    public void approve(String staffPhone,long branchId,long customerId) {
        membership.requireAssigned(staffPhone,branchId);
        kyc.approve(customerId,branchId,staffPhone);
    }
}
