package tndrive.domain;
import java.math.BigDecimal;
import java.time.LocalDateTime;
public record Booking(long id, long vehicleId, String status, LocalDateTime start,
                      LocalDateTime end, BigDecimal total, String fineReviewStatus) {}
