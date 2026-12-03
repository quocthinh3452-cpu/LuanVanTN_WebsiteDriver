package tndrive.application.port;

public interface AccountPort {
    record Profile(long id, String name, String phone, String role,
                   Long branchId, boolean mustChangePassword) {}
    long createCustomer(String name, String phone, String passwordHash);
    long createEmployee(String name, String phone, String passwordHash,
                        String initialCipher, String dbRole, long branchId);
    Profile profile(String phone);
    String passwordHash(String phone);
    String initialCipher(long id);
    void updateName(String phone, String name);
    boolean changePassword(String phone, String name, String oldHash, String newHash);
}
