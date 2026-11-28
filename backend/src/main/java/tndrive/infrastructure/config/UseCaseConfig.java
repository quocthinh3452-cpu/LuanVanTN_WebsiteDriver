package tndrive.infrastructure.config;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tndrive.application.port.*;
import tndrive.application.usecase.*;
@Configuration
public class UseCaseConfig {
    @Bean CatalogUseCases catalogUseCases(CatalogPort catalog) {return new CatalogUseCases(catalog);}
    @Bean AccountUseCases accountUseCases(AccountPort accounts,PasswordPort passwords) {return new AccountUseCases(accounts,passwords);}
    @Bean BookingUseCases bookingUseCases(BookingPort bookings) {return new BookingUseCases(bookings);}
    @Bean KycUseCases kycUseCases(KycPort kyc,BranchAssignmentPort membership){return new KycUseCases(kyc,membership);}
    @Bean FineUseCases fineUseCases(FinePort fine,BranchAssignmentPort membership){return new FineUseCases(fine,membership);}
    @Bean AdminUseCases adminUseCases(CatalogPort catalog){return new AdminUseCases(catalog);}
}
