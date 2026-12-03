package tndrive.domain.operations;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class OperatorTest {
 @Test void managerOnlyOwnBranch(){var a=new Operator(1,"quan_ly",2L);assertDoesNotThrow(()->a.checkBranch(2));assertThrows(SecurityException.class,()->a.checkBranch(3));assertThrows(SecurityException.class,a::requireAdmin);}
 @Test void adminCanAccessEveryBranch(){var a=new Operator(1,"quan_tri",null);assertDoesNotThrow(()->a.checkBranch(4));assertDoesNotThrow(a::requireAdmin);}
 @Test void managerWithoutAssignmentRejected(){assertThrows(SecurityException.class,()->new Operator(1,"quan_ly",null).branch());}
}
