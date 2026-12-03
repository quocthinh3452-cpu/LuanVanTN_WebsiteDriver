package tndrive.application.usecase;
import tndrive.application.port.CatalogPort;
import tndrive.domain.Branch;
import tndrive.domain.Vehicle;
import tndrive.domain.RentalPeriod;
import java.util.List;
import java.time.LocalDateTime;
public final class CatalogUseCases {
    private final CatalogPort catalog;
    public CatalogUseCases(CatalogPort catalog) { this.catalog = catalog; }
    public List<tndrive.domain.CatalogVehicle> publicVehicles() { return catalog.publicVehicles(); }
    public List<Branch> branches() { return catalog.activeBranches(); }
    public List<Vehicle> search(long branchId, RentalPeriod period) {
        if (branchId <= 0 || !period.start().isAfter(LocalDateTime.now()))
            throw new IllegalArgumentException("Chi nhánh hoặc ngày nhận không hợp lệ");
        return catalog.availableVehicles(branchId, period);
    }
}
