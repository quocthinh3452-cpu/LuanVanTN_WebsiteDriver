package tndrive.application.port;
public interface MediaPort {
    String upload(byte[] content, String extension, String folder, boolean privateFile);
    String signedUrl(String url);
}
