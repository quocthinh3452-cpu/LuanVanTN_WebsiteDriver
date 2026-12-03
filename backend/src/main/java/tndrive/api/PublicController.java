package tndrive.api;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.AccountUseCases;
import tndrive.application.usecase.CatalogUseCases;
import tndrive.domain.RentalPeriod;
import tndrive.api.dto.BranchResponse;
import tndrive.api.dto.VehicleResponse;
import java.util.List;
import java.time.LocalDateTime;
import java.util.Map;
@RestController @RequestMapping("/api/public")
public class PublicController {
    private final CatalogUseCases catalog;
    private final AccountUseCases accounts;
    public PublicController(CatalogUseCases catalog,AccountUseCases accounts){this.catalog=catalog;this.accounts=accounts;}
    @GetMapping("/vehicles") public List<tndrive.domain.CatalogVehicle> vehicles(){return catalog.publicVehicles();}
    @GetMapping("/branches") public List<BranchResponse> branches(){return catalog.branches().stream().map(BranchResponse::from).toList();}
    @GetMapping("/vehicles/available") public List<VehicleResponse> available(
            @RequestParam long branchId,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam @DateTimeFormat(iso=DateTimeFormat.ISO.DATE_TIME) LocalDateTime to){
        return catalog.search(branchId,new RentalPeriod(from,to)).stream().map(VehicleResponse::from).toList();
    }
    public record RegisterRequest(@NotBlank String name,@NotBlank String phone,@NotBlank String password){}
    @ResponseStatus(HttpStatus.CREATED) @PostMapping("/register")
    public Object register(@Valid @RequestBody RegisterRequest r){
        return Map.of("customerId",accounts.registerCustomer(r.name(),r.phone(),r.password()));
    }
}
