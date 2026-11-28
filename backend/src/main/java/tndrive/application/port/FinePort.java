package tndrive.application.port;
import tndrive.domain.Fine;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
public interface FinePort {
    List<Fine> list(long branchId);
    long registerVerifiedFine(long branchId, long bookingId, String managerPhone,
                              String noticeCode, LocalDateTime violationAt,
                              BigDecimal amount, String reason, String evidenceUrl);
}
