package tndrive.application.usecase;

import tndrive.application.port.CatalogPort;
import tndrive.domain.Branch;
import tndrive.domain.RentalPeriod;
import tndrive.domain.Vehicle;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

public final class CatalogUseCases {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final CatalogPort catalog;

    public CatalogUseCases(CatalogPort catalog) { this.catalog = catalog; }
    public List<tndrive.domain.CatalogVehicle> publicVehicles() { return catalog.publicVehicles(); }
    public List<Branch> branches() { return catalog.activeBranches(); }

    public List<Vehicle> search(long branchId, RentalPeriod period) {
        if (branchId <= 0 || !period.start().isAfter(LocalDateTime.now(VN_ZONE)))
            throw new IllegalArgumentException("Chi nhánh hoặc ngày nhận không hợp lệ");
        return catalog.availableVehicles(branchId, period);
    }
}
