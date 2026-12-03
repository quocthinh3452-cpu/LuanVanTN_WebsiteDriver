package tndrive.application.port.operations;
import java.util.Map;
import tndrive.domain.operations.Operator;
public interface OperationsPort {
    Operator operator(String phone);
    Map<String,Object> snapshot(Operator actor);
    void execute(Operator actor, String command, Map<String,Object> payload);
}
