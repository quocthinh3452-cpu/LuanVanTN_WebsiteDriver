package tndrive.api;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tndrive.application.usecase.MediaUseCases;
import java.io.IOException;
import java.util.Map;
import java.util.stream.Collectors;
@RestController
@RequestMapping("/api/auth/media")
public class MediaController {
    private final MediaUseCases media;
    public MediaController(MediaUseCases media){this.media=media;}
    @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String,String> upload(Authentication auth,@RequestParam String kind,@RequestParam MultipartFile file) throws IOException {
        if(file.isEmpty()||file.getSize()>5*1024*1024)throw new IllegalArgumentException("Ảnh tối đa 5 MB");
        return Map.of("url",media.upload(file.getBytes(),kind,auth.getAuthorities().stream().map(a->a.getAuthority()).collect(Collectors.toSet())));
    }
}
