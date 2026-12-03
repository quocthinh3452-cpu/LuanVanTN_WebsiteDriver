package tndrive.infrastructure.config;
import jakarta.servlet.MultipartConfigElement;
import org.springframework.boot.web.servlet.MultipartConfigFactory;
import org.springframework.context.annotation.*;
import org.springframework.util.unit.DataSize;
@Configuration
public class MediaMultipartConfig {
    @Bean MultipartConfigElement multipartConfigElement(){
        var f=new MultipartConfigFactory();f.setMaxFileSize(DataSize.ofMegabytes(5));f.setMaxRequestSize(DataSize.ofMegabytes(6));return f.createMultipartConfig();
    }
}
