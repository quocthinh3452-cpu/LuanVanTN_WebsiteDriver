package tndrive.application.usecase;
import tndrive.application.port.CatalogPort;
import tndrive.domain.Branch;
import tndrive.domain.PhoneNumber;
import java.util.List;
public final class AdminUseCases {
    private final CatalogPort catalog;
    public AdminUseCases(CatalogPort catalog){this.catalog=catalog;}
    public List<Branch> branches(){return catalog.allBranches();}
    public long createBranch(String name,String address,String phone){
        new PhoneNumber(phone);
        if(name==null || name.isBlank() || name.length()>100 || address==null || address.isBlank()
           || address.length()>255) throw new IllegalArgumentException("Thông tin chi nhánh không hợp lệ");
        return catalog.createBranch(name.trim(),address.trim(),phone);
    }
}
