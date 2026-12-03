package tndrive.application.port;
import java.util.Map;
import tndrive.domain.Operator;
public interface OperationsPort {
    Operator operator(String phone);
    Map<String,Object> snapshot(Operator actor);
    void execute(Operator actor, String command, Map<String,Object> payload);
}
