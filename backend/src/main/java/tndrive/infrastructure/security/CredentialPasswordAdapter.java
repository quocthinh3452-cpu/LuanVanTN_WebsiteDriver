package tndrive.infrastructure.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import tndrive.application.port.PasswordPort;

@Component
public final class CredentialPasswordAdapter implements PasswordPort {
    private final PasswordEncoder encoder;
    private final String encodedKey;
    private final SecureRandom random = new SecureRandom();
    public CredentialPasswordAdapter(PasswordEncoder encoder,
            @Value("${TNDRIVE_INITIAL_PASSWORD_KEY:}") String encodedKey) {
        this.encoder = encoder;
        this.encodedKey = encodedKey;
    }
    public String encode(String rawPassword) { return encoder.encode(rawPassword); }
    public boolean matches(String rawPassword, String hash) { return encoder.matches(rawPassword, hash); }
    private SecretKeySpec key() {
        try {
            byte[] bytes = Base64.getDecoder().decode(encodedKey);
            if (bytes.length == 32) return new SecretKeySpec(bytes, "AES");
        } catch (IllegalArgumentException ignored) {}
        throw new IllegalArgumentException("Cần cấu hình TNDRIVE_INITIAL_PASSWORD_KEY (32 byte Base64)");
    }
    public String seal(String rawPassword) {
        SecretKeySpec key = key();
        try {
            byte[] iv = new byte[12];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
            byte[] encrypted = cipher.doFinal(rawPassword.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(ByteBuffer.allocate(iv.length + encrypted.length)
                    .put(iv).put(encrypted).array());
        } catch (Exception e) { throw new IllegalStateException("Không thể mã hóa mật khẩu tạm", e); }
    }
    public String open(String value) {
        SecretKeySpec key = key();
        try {
            ByteBuffer data = ByteBuffer.wrap(Base64.getDecoder().decode(value));
            byte[] iv = new byte[12];
            data.get(iv);
            byte[] encrypted = new byte[data.remaining()];
            data.get(encrypted);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (Exception e) { throw new IllegalArgumentException("Không thể đọc mật khẩu tạm; kiểm tra khóa mã hóa"); }
    }
}
