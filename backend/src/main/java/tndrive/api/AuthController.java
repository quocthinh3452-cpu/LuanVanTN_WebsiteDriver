package tndrive.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import tndrive.application.port.AccountPort;
import tndrive.application.usecase.AccountUseCases;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AccountUseCases accounts;
    public AuthController(AccountUseCases accounts) { this.accounts = accounts; }
    public record ProfileUpdateRequest(@NotBlank String name, String oldPassword, String newPassword) {}
    public record StatusResponse(String status) {}
    @GetMapping("/me")
    public AccountPort.Profile me(Authentication auth) { return accounts.profile(auth.getName()); }
    @PutMapping("/profile")
    public StatusResponse updateProfile(Authentication auth, @Valid @RequestBody ProfileUpdateRequest r) {
        accounts.updateProfile(auth.getName(), r.name(), r.oldPassword(), r.newPassword());
        return new StatusResponse("updated");
    }
}
