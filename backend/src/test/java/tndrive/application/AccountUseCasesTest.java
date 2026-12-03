package tndrive.application;
import org.junit.jupiter.api.Test;
import tndrive.application.port.AccountPort;
import tndrive.application.port.PasswordPort;
import tndrive.application.usecase.AccountUseCases;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class AccountUseCasesTest {
    private final AccountPort gateway = mock(AccountPort.class);
    private final PasswordPort passwords = mock(PasswordPort.class);
    private final AccountUseCases service = new AccountUseCases(gateway,passwords);
    @Test void registersCustomerUsingPhone(){
        when(passwords.encode("mypassword123")).thenReturn("HASH");
        when(gateway.createCustomer("Lan","0901234567","HASH")).thenReturn(42L);
        assertEquals(42L,service.registerCustomer("Lan","0901234567","mypassword123"));
        assertThrows(IllegalArgumentException.class,()->service.registerCustomer("Lan","not-phone","mypassword123"));
    }
    @Test void preventsNonAdminReadingInitialPassword(){
        when(gateway.profile("0901234567")).thenReturn(new AccountPort.Profile(1,"Lan","0901234567","quan_ly",1L,true));
        assertThrows(SecurityException.class,()->service.initialPassword("0901234567",2));
        verify(gateway,never()).initialCipher(anyLong());
    }
    @Test void refusesIncorrectOldPassword(){
        when(gateway.passwordHash("0901234567")).thenReturn("OLD");
        assertThrows(IllegalArgumentException.class,()->service.updateProfile("0901234567","Lan","wrong","newpassword123"));
        verify(gateway,never()).changePassword(anyString(),anyString(),anyString(),anyString());
    }
}
