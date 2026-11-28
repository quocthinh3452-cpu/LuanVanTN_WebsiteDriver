package tndrive.domain;
import java.time.Duration;
import java.time.LocalDateTime;
public record RentalPeriod(LocalDateTime start, LocalDateTime end) {
    public RentalPeriod {
        if (start == null || end == null || !start.isBefore(end))
            throw new IllegalArgumentException("Thời gian thuê không hợp lệ");
    }
    public long roundedDays() {
        long minutes = Duration.between(start,end).toMinutes();
        return Math.max(1,(minutes+1439)/1440);
    }
}
