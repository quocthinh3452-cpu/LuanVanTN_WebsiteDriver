package tndrive.infrastructure.persistence;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import tndrive.application.port.CatalogPort;
import tndrive.domain.Branch;
import tndrive.domain.Vehicle;
import tndrive.domain.RentalPeriod;
import java.util.List;
import java.sql.Statement;
@Repository
public final class JdbcCatalogAdapter implements CatalogPort {
    private final JdbcTemplate jdbc;
    public JdbcCatalogAdapter(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final String BRANCH_SQL = "SELECT ma_chi_nhanh, ten_chi_nhanh, dia_chi, so_dien_thoai, trang_thai FROM chi_nhanh ";
    private List<Branch> branches(String where) {
        return jdbc.query(BRANCH_SQL+where+" ORDER BY ma_chi_nhanh",(rs,i)->new Branch(
            rs.getLong("ma_chi_nhanh"),rs.getString("ten_chi_nhanh"),
            rs.getString("dia_chi"),rs.getString("so_dien_thoai"),"hoat_dong".equals(rs.getString("trang_thai"))));
    }
    @Override public List<tndrive.domain.CatalogVehicle> publicVehicles(){
        return jdbc.query("""
            SELECT x.*,h.ten_hang_xe,l.ten_loai_xe FROM xe x
            JOIN hang_xe h USING(ma_hang_xe) JOIN loai_xe l USING(ma_loai_xe)
            JOIN chi_nhanh cn ON cn.ma_chi_nhanh=x.ma_chi_nhanh
            WHERE cn.trang_thai='hoat_dong' AND x.trang_thai <> 'ngung_hoat_dong'
            ORDER BY x.ma_xe
            """, (rs,i)->new tndrive.domain.CatalogVehicle("v"+rs.getLong("ma_xe"),"b"+rs.getLong("ma_chi_nhanh"),
            rs.getString("bien_so"),rs.getString("dong_xe"),rs.getString("ten_hang_xe"),rs.getString("ten_loai_xe"),
            rs.getInt("so_cho"),rs.getBigDecimal("gia_theo_ngay"),rs.getBigDecimal("gia_theo_gio"),rs.getInt("so_km"),rs.getInt("nhien_lieu_phan_tram"),
            rs.getString("anh_dai_dien_url"),switch(rs.getString("trang_thai")){case "san_sang"->"ready";case "dang_thue"->"rented";case "can_ve_sinh"->"cleaning";default->"maintenance";}));
    }
    @Override public List<Branch> activeBranches(){return branches("WHERE trang_thai='hoat_dong'");}
    @Override public List<Branch> allBranches(){return branches("");}
    @Override public List<Vehicle> availableVehicles(long branchId,RentalPeriod p){
        return jdbc.query("""
            SELECT x.ma_xe,x.ma_chi_nhanh,x.bien_so,x.dong_xe,x.so_cho,x.gia_theo_ngay,x.anh_dai_dien_url
            FROM xe x JOIN chi_nhanh cn ON cn.ma_chi_nhanh=x.ma_chi_nhanh
            WHERE x.ma_chi_nhanh=? AND x.trang_thai='san_sang' AND cn.trang_thai='hoat_dong'
              AND NOT EXISTS (SELECT 1 FROM lich_bao_duong l WHERE l.ma_xe=x.ma_xe
                AND l.trang_thai IN ('du_kien','dang_lam') AND l.bat_dau<? AND l.ket_thuc>?)
              AND NOT EXISTS (SELECT 1 FROM don_thue d CROSS JOIN cau_hinh_he_thong c
                WHERE c.ma_cau_hinh=1 AND d.ma_xe=x.ma_xe
                AND (d.trang_thai IN ('da_coc','da_xac_nhan','dang_thue')
                   OR (d.trang_thai='cho_coc' AND d.gio_giu_cho_den>NOW()))
                AND ? < DATE_ADD(d.ngay_tra,INTERVAL c.dem_ve_sinh_phut MINUTE)
                AND ? > DATE_SUB(d.ngay_nhan,INTERVAL c.dem_ve_sinh_phut MINUTE))
            ORDER BY x.ma_xe
            """,(rs,i)->new Vehicle(rs.getLong("ma_xe"),rs.getLong("ma_chi_nhanh"),
                     rs.getString("bien_so"),rs.getString("dong_xe"),rs.getInt("so_cho"),
                     rs.getBigDecimal("gia_theo_ngay"),rs.getString("anh_dai_dien_url")),
                     branchId,p.end(),p.start(),p.start(),p.end());
    }
    @Override public long createBranch(String name,String address,String phone){
        var keys=new GeneratedKeyHolder();
        jdbc.update(c->{var ps=c.prepareStatement("INSERT INTO chi_nhanh (ten_chi_nhanh,dia_chi,so_dien_thoai) VALUES (?,?,?)",Statement.RETURN_GENERATED_KEYS);
            ps.setString(1,name);ps.setString(2,address);ps.setString(3,phone);return ps;},keys);
        return keys.getKey().longValue();
    }
}
