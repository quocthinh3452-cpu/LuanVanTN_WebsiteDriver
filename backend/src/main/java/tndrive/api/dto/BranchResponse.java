package tndrive.api.dto;
import tndrive.domain.Branch;
public record BranchResponse(long id,String name,String address,String phone,boolean active) {
    public static BranchResponse from(Branch b){return new BranchResponse(b.id(),b.name(),b.address(),b.phone(),b.active());}
}
