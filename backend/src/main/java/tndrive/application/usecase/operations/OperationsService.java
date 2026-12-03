package tndrive.application.usecase.operations;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tndrive.application.port.operations.OperationsPort;
@Service
public class OperationsService {
    private final OperationsPort port;
    public OperationsService(OperationsPort port){this.port=port;}
    @Transactional public Map<String,Object> snapshot(String phone){return port.snapshot(port.operator(phone));}
    @Transactional public Map<String,Object> execute(String phone,String command,Map<String,Object> payload){
        var actor=port.operator(phone);
        port.execute(actor,command,payload);
        return port.snapshot(actor);
    }
}
