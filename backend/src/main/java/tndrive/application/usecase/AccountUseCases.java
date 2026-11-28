package tndrive.application.usecase;
import tndrive.application.port.AccountPort;
import tndrive.application.port.PasswordPort;
import tndrive.domain.PhoneNumber;
public final class AccountUseCases {
    private final AccountPort accounts;
    private final PasswordPort passwords;
    public AccountUseCases(AccountPort accounts, PasswordPort passwords) {
        this.accounts=accounts; this.passwords=passwords;
    }
    public long registerCustomer(String name, String phone, String password) {
        validate(name,password);
        return accounts.createCustomer(name.trim(),new PhoneNumber(phone).value(),passwords.encode(password));
    }
    public long createEmployee(String name,String phone,String password,String role,long branchId) {
        validate(name,password);
        if (!"nhan_vien".equals(role) && !"quan_ly".equals(role))
            throw new IllegalArgumentException("Chỉ được tạo nhân viên hoặc quản lý");
        if (branchId<=0) throw new IllegalArgumentException("Chi nhánh không hợp lệ");
        return accounts.createEmployee(name.trim(),new PhoneNumber(phone).value(),passwords.encode(password),role,branchId);
    }
    private static void validate(String name,String password) {
        if(name==null || name.isBlank() || name.length()>100)
            throw new IllegalArgumentException("Họ tên không hợp lệ");
        if(password==null || password.length()<10 || password.length()>72)
            throw new IllegalArgumentException("Mật khẩu phải dài từ 10 đến 72 ký tự");
    }
}
