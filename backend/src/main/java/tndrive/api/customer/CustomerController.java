package tndrive.api.customer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.BookingUseCases;
import tndrive.domain.RentalPeriod;
import tndrive.domain.Booking;
import tndrive.domain.HoldReceipt;
import java.util.List;
import java.math.BigDecimal;
import java.time.LocalDateTime;
@RestController @RequestMapping("/api/customer")
public class CustomerController {
    private final BookingUseCases bookings;
    public CustomerController(BookingUseCases bookings){this.bookings=bookings;}
    public record BookingResponse(long id,long vehicleId,String status,LocalDateTime from,LocalDateTime to,
                                  BigDecimal total,String fineReviewStatus) {
        static BookingResponse from(Booking b){return new BookingResponse(b.id(),b.vehicleId(),b.status(),b.start(),b.end(),b.total(),b.fineReviewStatus());}
    }
    public record HoldResponse(long bookingId,BigDecimal total,BigDecimal deposit,LocalDateTime expiresAt) {
        static HoldResponse from(HoldReceipt r){return new HoldResponse(r.bookingId(),r.total(),r.deposit(),r.expiresAt());}
    }
    @GetMapping("/bookings") public List<BookingResponse> bookings(Authentication auth){return bookings.myBookings(auth.getName()).stream().map(BookingResponse::from).toList();}
    public record HoldRequest(@Positive long vehicleId,@NotNull LocalDateTime from,@NotNull LocalDateTime to){}
    @ResponseStatus(HttpStatus.CREATED) @PostMapping("/bookings/holds")
    public HoldResponse hold(Authentication auth,@Valid @RequestBody HoldRequest r){
        return HoldResponse.from(bookings.hold(auth.getName(),r.vehicleId(),new RentalPeriod(r.from(),r.to())));
    }
}
