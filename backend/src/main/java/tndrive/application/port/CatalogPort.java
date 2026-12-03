package tndrive.application.port;
import tndrive.domain.Branch;
import tndrive.domain.Vehicle;
import tndrive.domain.RentalPeriod;
import java.util.List;
public interface CatalogPort {
    List<tndrive.domain.CatalogVehicle> publicVehicles();
    List<Branch> activeBranches();
    List<Branch> allBranches();
    List<Vehicle> availableVehicles(long branchId, RentalPeriod period);
    long createBranch(String name, String address, String phone);
}
