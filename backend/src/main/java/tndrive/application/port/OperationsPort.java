package tndrive.application.port;
import java.util.Map;
import tndrive.domain.Operator;
//file Đây là giao diện để tầng nghiệp vụ không phải gọi SQL trực tiếp.
public interface OperationsPort {
    Operator operator(String phone);
    Map<String,Object> snapshot(Operator actor);
    void execute(Operator actor, String command, Map<String,Object> payload);
}
