package tndrive.application.port;
public interface AccountPort {
    long createCustomer(String name, String phone, String passwordHash);
    long createEmployee(String name, String phone, String passwordHash, String dbRole, long branchId);
}
