package tndrive.api;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.usecase.OperationsService;
//file này hận POST, lấy người đăng nhập từ Authentication, tên lệnh từ URL và dữ liệu từ JSON.
@RestController
@RequestMapping({"/api/manager/operations","/api/admin/operations"})
public class OperationsController {
    private final OperationsService service;
    public OperationsController(OperationsService service){this.service=service;}
    @GetMapping public Map<String,Object> snapshot(Authentication auth){return service.snapshot(auth.getName());}
    @PostMapping("/{command}") public Map<String,Object> execute(Authentication auth,@PathVariable String command,@RequestBody Map<String,Object> payload){return service.execute(auth.getName(),command,payload);}
}
