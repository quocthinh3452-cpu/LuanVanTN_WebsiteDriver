package tndrive.domain;
import java.math.BigDecimal;
public record Vehicle(long id, long branchId, String plate, String model,
                      int seats, BigDecimal dailyPrice, String imageUrl) {}
