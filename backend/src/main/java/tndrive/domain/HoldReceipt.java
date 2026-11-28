package tndrive.domain;
import java.math.BigDecimal;
import java.time.LocalDateTime;
public record HoldReceipt(long bookingId, BigDecimal total, BigDecimal deposit, LocalDateTime expiresAt) {}
