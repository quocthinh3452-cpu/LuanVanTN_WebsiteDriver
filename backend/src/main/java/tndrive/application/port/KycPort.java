package tndrive.application.port;
import tndrive.domain.KycCandidate;
import java.util.List;
public interface KycPort {
    List<KycCandidate> listPendingAtBranch(long branchId);
    void approve(long customerId, long branchId, String staffPhone);
}
