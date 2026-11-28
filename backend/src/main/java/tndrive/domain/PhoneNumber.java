package tndrive.domain;
public record PhoneNumber(String value) {
    public PhoneNumber {
        if (value == null || !value.matches("0[0-9]{9}"))
            throw new IllegalArgumentException("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0");
    }
}
