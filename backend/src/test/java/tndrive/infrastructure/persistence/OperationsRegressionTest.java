package tndrive.infrastructure.persistence;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import com.fasterxml.jackson.databind.ObjectMapper;
import tndrive.api.customer.CustomerController;
import tndrive.application.usecase.RentalDocuments;
import tndrive.domain.Operator;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class OperationsRegressionTest {
    final JdbcTemplate db=mock(JdbcTemplate.class);
    final OperationsCommands commands=new OperationsCommands(db,new ObjectMapper(),null);
    final Operator manager=new Operator(12,"quan_ly",1L);
    final Operator admin=new Operator(1,"quan_tri",null);

    @Test void employeeArchiveIsRemoved(){
        var ex=assertThrows(IllegalArgumentException.class,()->commands.execute(manager,"employee-archive",Map.of("id","u7")));
        assertTrue(ex.getMessage().contains("không được hỗ trợ"));
        verifyNoInteractions(db);
    }
    @Test void canReactivateLockedStaff(){
        when(db.queryForMap(anyString(),eq(7L))).thenReturn(Map.of("vai_tro","nhan_vien","trang_thai","tam_khoa"));
        when(db.queryForObject(contains("FROM chi_nhanh"),eq(Integer.class),eq(1L))).thenReturn(1);
        when(db.queryForObject(contains("nhan_su_chi_nhanh"),eq(Integer.class),eq(7L),eq(1L))).thenReturn(1);
        commands.execute(admin,"employee-update",Map.of("id","u7","active",true,"role","staff","branchId","b1","name","Hồ Quốc Thịnh"));
        verify(db).update(contains("ly_do_khoa=NULL,ma_nguoi_khoa=NULL,ngay_khoa=NULL"),eq("nhan_vien"),eq(""),eq("Hồ Quốc Thịnh"),eq(7L));
    }
    @Test void locksStaffWithReasonAndActor(){
        when(db.queryForMap(anyString(),eq(7L))).thenReturn(Map.of("vai_tro","nhan_vien","trang_thai","hoat_dong"));
        when(db.queryForObject(contains("FROM chi_nhanh"),eq(Integer.class),eq(1L))).thenReturn(1);
        when(db.queryForObject(contains("nhan_su_chi_nhanh"),eq(Integer.class),eq(7L),eq(1L))).thenReturn(1);
        when(db.queryForObject(contains("don_thue"),eq(Integer.class),eq(7L),eq(7L))).thenReturn(0);
        commands.execute(admin,"employee-update",Map.of("id","u7","active",false,"role","staff","branchId","b1","name","Hồ Quốc Thịnh","lockReason","Nghỉ việc"));
        verify(db).update(contains("ngay_khoa=NOW()"),eq("nhan_vien"),eq(""),eq("Hồ Quốc Thịnh"),eq("Nghỉ việc"),eq(admin.id()),eq(7L));
    }
    @Test void cannotDeleteVoucherOfAnotherBranch(){
        when(db.queryForMap(anyString(),eq(5L))).thenReturn(Map.of("ma_chi_nhanh",2,"so_luot_da_dung",0));
        assertThrows(SecurityException.class,()->commands.execute(manager,"voucher-delete",Map.of("id","vc5")));
    }
    @Test void cannotDeleteVoucherOnOrder(){
        when(db.queryForMap(anyString(),eq(5L))).thenReturn(Map.of("ma_chi_nhanh",1,"so_luot_da_dung",0));
        when(db.queryForObject(contains("don_thue"),eq(Integer.class),eq(5L))).thenReturn(1);
        assertThrows(IllegalArgumentException.class,()->commands.execute(manager,"voucher-delete",Map.of("id","vc5")));
    }
    @Test void twoDifferentPeopleForDrivenTrip(){
        when(db.queryForMap(anyString(),eq(9L))).thenReturn(Map.of("ma_chi_nhanh",1,"trang_thai","da_xac_nhan","hinh_thuc","co_tai_xe"));
        var error=assertThrows(IllegalArgumentException.class,()->commands.execute(manager,"assignment-save",Map.of("bookingId","o9","driverId","u2","staffId","u2")));
        assertTrue(error.getMessage().contains("khác nhau"));
    }
    @Test void cannotPayWithoutAcceptance(){
        var controller=new CustomerController(null,db,null,null,null);
        var auth=mock(Authentication.class);
        when(auth.getName()).thenReturn("test");
        when(db.queryForList(anyString(),eq(2L),eq("test"))).thenReturn(List.of(Map.of("trang_thai","cho_coc","gio_giu_cho_den",LocalDateTime.now().plusDays(2))));
        var error=assertThrows(IllegalArgumentException.class,()->controller.payDeposit(auth,2L,new CustomerController.DepositRequest(false,"draft","momo","tx")));
        assertTrue(error.getMessage().contains("đồng ý"));
        verify(db,never()).update(anyString(),any(Object[].class));
    }
    @Test void rejectDuplicateIdentityBeforeWrite(){
        String url="https://example.org/tndrive/kyc/";
        when(db.queryForList(contains("ma_tai_khoan<>"),eq(8L),eq("000000000000"),eq("ABC123"))).thenReturn(List.of(Map.of("ma_tai_khoan",1)));
        var error=assertThrows(IllegalArgumentException.class,()->RentalDocuments.submit(db,8,"000000000000","ABC123","B",LocalDate.now().plusYears(2),url+"1",url+"2",url+"3"));
        assertTrue(error.getMessage().contains("tài khoản khác"));
        verify(db,never()).update(anyString(),any(Object[].class));
    }
    @Test void contractShowsBalance(){
        when(db.queryForList(anyString(),eq(2L),eq("test"))).thenReturn(List.of(Map.of("tien_thue_xe",500000,"tien_tai_xe",350000,"tien_dich_vu",50000,"tien_giam_gia",100000,"tong_tien",800000,"tien_coc",240000)));
        assertTrue(RentalDocuments.preview(db,2L,"test").contains("560.000"));
    }
}
