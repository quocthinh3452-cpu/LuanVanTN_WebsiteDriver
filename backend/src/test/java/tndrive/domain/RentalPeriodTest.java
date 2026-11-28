package tndrive.domain;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;
class RentalPeriodTest {
    @Test void roundsUpDays(){
        var from=LocalDateTime.of(2027,1,1,8,0);
        assertEquals(2,new RentalPeriod(from,from.plusDays(1).plusMinutes(1)).roundedDays());
        assertEquals(1,new RentalPeriod(from,from.plusHours(1)).roundedDays());
    }
    @Test void rejectsReverseRange(){
        var from=LocalDateTime.of(2027,1,1,8,0);
        assertThrows(IllegalArgumentException.class,()->new RentalPeriod(from,from));
    }
}
