package tndrive.domain;
import java.math.BigDecimal;
import java.time.LocalDateTime;
public record Fine(long id, long bookingId, String noticeCode, BigDecimal amount,
                   String paymentStatus, LocalDateTime violationAt) {}
