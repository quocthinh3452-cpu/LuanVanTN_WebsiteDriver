package tndrive.infrastructure.media;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tndrive.application.port.MediaPort;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
@Component
public class ImageKitAdapter implements MediaPort {
    private final String key, endpoint;
    private final RestClient client;
    public ImageKitAdapter(@Value("${IMAGEKIT_PRIVATE_KEY:}") String key,@Value("${IMAGEKIT_URL_ENDPOINT:}") String endpoint){
        this.key=key.trim();this.endpoint=endpoint.trim().replaceAll("/+$", "");
        var factory=new SimpleClientHttpRequestFactory();factory.setConnectTimeout(10000);factory.setReadTimeout(30000);
        this.client=RestClient.builder().requestFactory(factory).build();
    }
    private void configured(){if(key.isBlank()||!endpoint.matches("https://ik\\.imagekit\\.io/[A-Za-z0-9_-]+"))throw new IllegalArgumentException("Cần cấu hình IMAGEKIT_PRIVATE_KEY và IMAGEKIT_URL_ENDPOINT");}
    @Override public String upload(byte[] content,String extension,String folder,boolean privateFile){
        configured();String name=UUID.randomUUID()+"."+extension;
        var parts=new LinkedMultiValueMap<String,Object>();
        parts.add("file",new ByteArrayResource(content){@Override public String getFilename(){return name;}});
        parts.add("fileName",name);parts.add("folder",folder);parts.add("useUniqueFileName","false");parts.add("isPrivateFile",Boolean.toString(privateFile));
        try{
            JsonNode result=client.post().uri("https://upload.imagekit.io/api/v1/files/upload")
                .headers(h->h.setBasicAuth(key,"",StandardCharsets.UTF_8)).contentType(MediaType.MULTIPART_FORM_DATA)
                .body(parts).retrieve().body(JsonNode.class);
            String url=result==null?"":result.path("url").asText();
            if(!url.startsWith(endpoint+folder+"/")||url.length()>500)throw new IllegalArgumentException("ImageKit trả URL không đúng cấu hình");
            return url;
        }catch(RestClientException e){throw new IllegalArgumentException("Không tải được ảnh lên ImageKit. Kiểm tra khóa API và kết nối mạng.");}
    }
    @Override public String signedUrl(String url){
        configured();
        if(url==null||!url.startsWith(endpoint+"/tndrive/")||!url.matches("https://[A-Za-z0-9./_-]+"))throw new IllegalArgumentException("Ảnh cũ chưa được tải lên ImageKit");
        long expires=Instant.now().getEpochSecond()+300;
        try{Mac mac=Mac.getInstance("HmacSHA1");mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8),"HmacSHA1"));
            String sig=HexFormat.of().formatHex(mac.doFinal((url.substring(endpoint.length()+1)+expires).getBytes(StandardCharsets.UTF_8)));
            return url+"?ik-t="+expires+"&ik-s="+sig;
        }catch(java.security.GeneralSecurityException e){throw new IllegalStateException("Không tạo được liên kết ảnh");}
    }
}
