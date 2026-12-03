package tndrive.infrastructure.config;
import org.springframework.context.annotation.*;
import tndrive.application.port.MediaPort;
import tndrive.application.usecase.MediaUseCases;
@Configuration
public class MediaConfig {
    @Bean MediaUseCases mediaUseCases(MediaPort port){return new MediaUseCases(port);}
}
