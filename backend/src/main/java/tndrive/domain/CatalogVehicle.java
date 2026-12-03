package tndrive.domain;
import java.math.BigDecimal;
public record CatalogVehicle(String id, String branchId, String plate, String name, String brand,
 String category, int seats, BigDecimal pricePerDay, BigDecimal pricePerHour, int km, int fuel,
 String image, String status) {}
