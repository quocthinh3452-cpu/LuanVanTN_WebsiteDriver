package tndrive.domain;
//file Giữ mã tài khoản, vai trò, chi nhánh. branch() từ chối quản lý chưa có chi nhánh;
// checkBranch() chặn thao tác ngoài phạm vi.
public record Operator(long id, String role, Long branchId) {
    public boolean admin(){ return "quan_tri".equals(role); }
    public long branch(){ if(branchId==null) throw new SecurityException("Chưa được phân chi nhánh"); return branchId; }
    public void checkBranch(long id){ if(!admin() && branch()!=id) throw new SecurityException("Ngoài phạm vi chi nhánh"); }
    public void requireAdmin(){ if(!admin()) throw new SecurityException("Chỉ quản trị viên được thao tác"); }
}
