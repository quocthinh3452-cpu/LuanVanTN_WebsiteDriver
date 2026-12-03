package tndrive.application.usecase;
import tndrive.application.port.MediaPort;
import java.util.Set;
public final class MediaUseCases {
    private final MediaPort media;
    public MediaUseCases(MediaPort media){this.media=media;}
    public String upload(byte[] bytes,String kind,Set<String> roles){
        Set<String> allowed=switch(kind){
            case "vehicle" -> Set.of("ROLE_ADMIN","ROLE_MANAGER");
            case "banner" -> Set.of("ROLE_ADMIN");
            case "kyc" -> Set.of("ROLE_CUSTOMER","ROLE_STAFF");
            case "review" -> Set.of("ROLE_CUSTOMER");
            case "condition" -> Set.of("ROLE_STAFF");
            case "fine" -> Set.of("ROLE_MANAGER");
            case "blacklist" -> Set.of("ROLE_MANAGER","ROLE_ADMIN");
            default -> throw new IllegalArgumentException("Loại ảnh không hợp lệ");
        };
        if(roles.stream().noneMatch(allowed::contains))throw new SecurityException("Không có quyền tải ảnh này");
        if(bytes.length<8||bytes.length>5*1024*1024)throw new IllegalArgumentException("Ảnh tối đa 5 MB");
        boolean png=(bytes[0]&255)==137&&bytes[1]==80&&bytes[2]==78&&bytes[3]==71&&bytes[4]==13&&bytes[5]==10&&bytes[6]==26&&bytes[7]==10;
        boolean jpg=(bytes[0]&255)==255&&(bytes[1]&255)==216&&(bytes[2]&255)==255;
        if(!png&&!jpg)throw new IllegalArgumentException("Chỉ chấp nhận ảnh JPG/PNG");
        return media.upload(bytes,png?"png":"jpg","/tndrive/"+kind,!Set.of("vehicle","banner","review").contains(kind));
    }
    public String signedUrl(String url){return media.signedUrl(url);}
}
