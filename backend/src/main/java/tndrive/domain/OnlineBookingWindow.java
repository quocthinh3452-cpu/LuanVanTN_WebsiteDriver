package tndrive.domain;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.regex.Pattern;

/** Áp dụng cho yêu cầu đặt mới trên web. Các thời điểm đều theo giờ Việt Nam. */
public record OnlineBookingWindow(int selfHours, int driverHours, int minimumHours, String hours) {
    private static final Pattern RANGE = Pattern.compile(
            "^([01]?[0-9]|2[0-3]):([0-5][0-9])\\s*[-–—]\\s*([01]?[0-9]|2[0-3]):([0-5][0-9])$");

    public OnlineBookingWindow {
        if (selfHours <= 0 || driverHours <= 0 || minimumHours <= 0)
            throw new IllegalArgumentException("Cấu hình thời gian thuê không hợp lệ");
    }

    public void validate(RentalPeriod period, boolean driver, LocalDateTime now) {
        int lead = driver ? driverHours : selfHours;
        if (period.start().isBefore(now.plusHours(lead)))
            throw new IllegalArgumentException((driver ? "Xe có tài xế" : "Xe tự lái")
                    + " cần đặt trước ít nhất " + lead + " giờ");
        if (Duration.between(period.start(), period.end()).compareTo(Duration.ofHours(minimumHours)) < 0)
            throw new IllegalArgumentException("Thời gian thuê tối thiểu là " + minimumHours + " giờ");
        var schedule = Schedule.parse(hours);
        if (!schedule.contains(period.start().toLocalTime()) || !schedule.contains(period.end().toLocalTime()))
            throw new IllegalArgumentException("Giờ nhận và trả xe phải trong giờ hoạt động của chi nhánh (" + hours + ")");
    }

    public record Schedule(LocalTime open, LocalTime close) {
        public static Schedule parse(String value) {
            String text = value == null ? "" : value.strip();
            if (text.equals("24/7") || text.matches("00:00\\s*[-–—]\\s*24:00"))
                return new Schedule(LocalTime.MIN, LocalTime.MAX);
            var m = RANGE.matcher(text);
            if (!m.matches()) throw new IllegalArgumentException("Giờ chi nhánh cần có dạng 07:00-21:00 hoặc 24/7");
            var start = LocalTime.of(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)));
            var end = LocalTime.of(Integer.parseInt(m.group(3)), Integer.parseInt(m.group(4)));
            if (start.equals(end)) throw new IllegalArgumentException("Nếu mở cả ngày, hãy nhập 24/7");
            return new Schedule(start, end);
        }

        public boolean contains(LocalTime time) {
            // Cho phép đúng giờ mở/đóng cửa và cả khung giờ qua nửa đêm.
            return open.isBefore(close)
                    ? !time.isBefore(open) && !time.isAfter(close)
                    : !time.isBefore(open) || !time.isAfter(close);
        }
    }
}
