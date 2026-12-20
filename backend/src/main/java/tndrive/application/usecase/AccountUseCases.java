package tndrive.application.usecase;

import java.nio.charset.StandardCharsets;
import tndrive.application.port.AccountPort;
import tndrive.application.port.PasswordPort;
import tndrive.domain.PhoneNumber;

public final class AccountUseCases {
    private final AccountPort accounts;
    private final PasswordPort passwords;

    public AccountUseCases(AccountPort accounts, PasswordPort passwords) {
        this.accounts = accounts;
        this.passwords = passwords;
    }

    public long registerCustomer(String name, String phone, String password) {
        validateName(name);
        validatePassword(password);
        return accounts.createCustomer(name.trim(), new PhoneNumber(phone).value(), passwords.encode(password));
    }

    public long createEmployee(String name, String phone, String password, String role, long branchId) {
        validateName(name);
        validatePassword(password);
        if (!"nhan_vien".equals(role) && !"quan_ly".equals(role))
            throw new IllegalArgumentException("Chỉ được tạo nhân viên hoặc quản lý");
        if (branchId <= 0) throw new IllegalArgumentException("Chi nhánh không hợp lệ");
        return accounts.createEmployee(name.trim(), new PhoneNumber(phone).value(),
                passwords.encode(password), passwords.seal(password), role, branchId);
    }

    public String[] prepareTempPassword(String password) {
        validatePassword(password);
        return new String[] { passwords.encode(password), passwords.seal(password) };
    }

    public AccountPort.Profile profile(String phone) { return accounts.profile(phone); }

    public String initialPassword(String adminPhone, long id) {
        if (!"quan_tri".equals(accounts.profile(adminPhone).role()))
            throw new SecurityException("Chỉ Admin được xem mật khẩu cấp ban đầu");
        String cipher = accounts.initialCipher(id);
        if (cipher == null) throw new IllegalArgumentException("Không còn mật khẩu cấp ban đầu để xem");
        return passwords.open(cipher);
    }

    public void updateProfile(String phone, String name, String oldPassword, String newPassword) {
        validateName(name);
        if (newPassword == null || newPassword.isEmpty()) {
            accounts.updateName(phone, name.trim());
            return;
        }
        validatePassword(newPassword);
        String oldHash = accounts.passwordHash(phone);
        if (oldPassword == null || !passwords.matches(oldPassword, oldHash))
            throw new IllegalArgumentException("Mật khẩu hiện tại không đúng");
        if (passwords.matches(newPassword, oldHash))
            throw new IllegalArgumentException("Mật khẩu mới phải khác mật khẩu hiện tại");
        if (!accounts.changePassword(phone, name.trim(), oldHash, passwords.encode(newPassword)))
            throw new IllegalArgumentException("Tài khoản đã thay đổi, vui lòng đăng nhập lại");
    }

    private static void validateName(String name) {
        if (name == null || name.trim().isEmpty() || name.trim().length() > 100)
            throw new IllegalArgumentException("Họ tên không hợp lệ");
    }

    private static void validatePassword(String password) {
        if (password == null || password.isBlank() || password.length() < 10 ||
                password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new IllegalArgumentException("Mật khẩu tối thiểu 10 ký tự, tối đa 72 byte UTF-8");
    }
}
