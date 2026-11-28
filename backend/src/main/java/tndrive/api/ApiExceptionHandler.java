package tndrive.api;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import java.util.Map;
@RestControllerAdvice
public class ApiExceptionHandler {
    @ExceptionHandler({IllegalArgumentException.class,MethodArgumentNotValidException.class,
                       HttpMessageNotReadableException.class})
    public ResponseEntity<?> badRequest(Exception e){return ResponseEntity.badRequest().body(Map.of("error",e.getMessage()==null?"Dữ liệu không hợp lệ":e.getMessage()));}
    @ExceptionHandler(DuplicateKeyException.class)
    public ResponseEntity<?> conflict(DuplicateKeyException e){return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error","Dữ liệu trùng (SĐT, biển số hoặc mã thông báo)"));}
    @ExceptionHandler(SecurityException.class)
    public ResponseEntity<?> forbidden(SecurityException e){return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error",e.getMessage()));}
    @ExceptionHandler(EmptyResultDataAccessException.class)
    public ResponseEntity<?> missing(EmptyResultDataAccessException e){return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error","Không tìm thấy dữ liệu"));}
}
