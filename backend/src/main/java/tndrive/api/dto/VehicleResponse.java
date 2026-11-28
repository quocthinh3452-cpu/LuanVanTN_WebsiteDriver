package tndrive.api.dto;
import tndrive.domain.Vehicle;
import java.math.BigDecimal;
public record VehicleResponse(long id,long branchId,String plate,String model,int seats,
                              BigDecimal dailyPrice,String imageUrl) {
    public static VehicleResponse from(Vehicle v) {return new VehicleResponse(v.id(),v.branchId(),v.plate(),
                             v.model(),v.seats(),v.dailyPrice(),v.imageUrl());}
}
