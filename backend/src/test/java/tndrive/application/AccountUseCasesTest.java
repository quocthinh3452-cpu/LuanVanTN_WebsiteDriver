package tndrive.application;
import org.junit.jupiter.api.Test;
import tndrive.application.port.AccountPort;
import tndrive.application.usecase.AccountUseCases;
import static org.junit.jupiter.api.Assertions.*;
class AccountUseCasesTest {
    @Test void registersCustomerUsingPhone(){
        AccountPort gateway=new AccountPort(){
            public long createCustomer(String name,String phone,String hash){
                assertEquals("0901234567",phone);assertEquals("HASH",hash);return 42L;
            }
            public long createEmployee(String n,String p,String h,String r,long b){throw new AssertionError();}
        };
        var service=new AccountUseCases(gateway,s->"HASH");
        assertEquals(42L,service.registerCustomer("Lan","0901234567","mypassword123"));
        assertThrows(IllegalArgumentException.class,()->service.registerCustomer("Lan","not-phone","mypassword123"));
    }
}
