package tndrive.api.admin;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.AdminUseCases;
import tndrive.application.usecase.AccountUseCases;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import java.util.List;
import tndrive.api.dto.BranchResponse;
@RestController @RequestMapping("/api/admin")
public class AdminController {
    private final AdminUseCases branches;
    private final AccountUseCases accounts;
    public AdminController(AdminUseCases branches,AccountUseCases accounts){this.branches=branches;this.accounts=accounts;}
    @GetMapping("/branches") public List<BranchResponse> branches(){return branches.branches().stream().map(BranchResponse::from).toList();}
    public record BranchRequest(@NotBlank String name,@NotBlank String address,@NotBlank String phone){}
    @ResponseStatus(HttpStatus.CREATED) @PostMapping("/branches")
    public Object create(@Valid @RequestBody BranchRequest b){
        return Map.of("branchId",branches.createBranch(b.name(),b.address(),b.phone()));
    }
    @GetMapping("/employees/{id}/initial-password")
    public ResponseEntity<Map<String,String>> initialPassword(Authentication auth, @PathVariable long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("password", accounts.initialPassword(auth.getName(), id)));
    }
    public record EmployeeRequest(@NotBlank String name,@NotBlank String phone,
                                  @NotBlank String password,@NotBlank String role,@Positive long branchId){}
    @ResponseStatus(HttpStatus.CREATED) @PostMapping("/employees")
    public Object employee(@Valid @RequestBody EmployeeRequest e){
        return Map.of("employeeId",accounts.createEmployee(e.name(),e.phone(),e.password(),e.role(),e.branchId()));
    }
}
