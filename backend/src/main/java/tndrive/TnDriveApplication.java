package tndrive;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
@SpringBootApplication
@org.springframework.scheduling.annotation.EnableScheduling
public class TnDriveApplication {
    public static void main(String[] args) { SpringApplication.run(TnDriveApplication.class,args); }
}
