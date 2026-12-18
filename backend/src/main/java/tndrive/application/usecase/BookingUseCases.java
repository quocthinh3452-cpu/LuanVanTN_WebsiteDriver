package tndrive.application.usecase;
import java.time.ZoneId;

import tndrive.application.port.BookingPort;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import tndrive.domain.RentalPeriod;
import java.util.List;
import java.time.LocalDateTime;
public final class BookingUseCases {
    private final BookingPort bookings;
    public BookingUseCases(BookingPort bookings) {this.bookings=bookings;}
    public List<Booking> myBookings(String phone) {return bookings.findCustomerBookings(phone);}
    public HoldReceipt hold(String phone,long vehicleId,RentalPeriod period) {
        return hold(phone,vehicleId,period,null);
    }
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public HoldReceipt hold(String phone, long vehicleId, RentalPeriod period, String voucherCode) {
        return hold(phone,vehicleId,period,voucherCode,false,java.util.List.of());
    }
    public HoldReceipt hold(String phone,long vehicleId,RentalPeriod period,String voucherCode,boolean driver,java.util.List<String> extras) {
        if (vehicleId <= 0 || !period.start().isAfter(LocalDateTime.now(VN_ZONE)))
            throw new IllegalArgumentException("Xe hoặc ngày nhận không hợp lệ");
        return bookings.createHold(phone, vehicleId, period, voucherCode,driver,extras==null?java.util.List.of():extras);
    }

}
