package tndrive.application;
import org.junit.jupiter.api.Test;
import tndrive.application.port.FinePort;
import tndrive.application.usecase.FineUseCases;
import tndrive.domain.Fine;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;
class FineUseCasesTest {
    @Test void rejectsMissingEvidenceBeforePort(){
        FinePort port=new FinePort(){
            public List<Fine> list(long branch){return List.of();}
            public long registerVerifiedFine(long b,long id,String mgr,String code,LocalDateTime dt,
                   BigDecimal amt,String reason,String url){throw new AssertionError();}
        };
        var usecase=new FineUseCases(port,(phone,branchId)->{});
        assertThrows(IllegalArgumentException.class,()->usecase.record("0901234567",1,2,"PHAT-A",
             LocalDateTime.now().minusDays(1),BigDecimal.TEN,"Vi phạm", ""));
    }
}
