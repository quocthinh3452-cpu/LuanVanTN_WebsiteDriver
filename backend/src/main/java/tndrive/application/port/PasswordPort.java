package tndrive.application.port;
public interface PasswordPort {
    String encode(String rawPassword);
    boolean matches(String rawPassword, String hash);
    String seal(String rawPassword);
    String open(String cipher);
}
