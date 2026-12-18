package tndrive.application.port;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import tndrive.domain.RentalPeriod;
import java.util.List;
public interface BookingPort {
    List<Booking> findCustomerBookings(String phone);
    HoldReceipt createHold(String customerPhone, long vehicleId, RentalPeriod period, String voucherCode,boolean driver,List<String> extras);
}
