"use client";
import { AccountProfile } from "../shared/AccountProfile";
import { OperationsProvider } from "../shared/OperationsProvider";
import type { Screen } from "@/lib/types";
import { ManagerDashboard } from "./Dashboard";
import { ManagerShifts } from "./StaffShift";
import { ManagerAssignment } from "./Assignment";
import { ManagerBranch } from "./BranchInfo";
import { ManagerFleet } from "./Fleet";
import { MaintenanceView } from "./Maintenance";
import { Invoices } from "./Invoices";
import { Finance } from "./Finance";
import { ManagerVoucher } from "./Voucher";
import { FeeRules } from "./Fees";
import { Feedback } from "./Feedback";
import { ManagerReport } from "./Report";
//file này chứa các thành phần giao diện người dùng cho vai trò quản lý chi nhánh trong hệ thống.
// Nó định nghĩa các màn hình khác nhau mà quản lý có thể truy cập, bao gồm tổng quan chi nhánh, quản lý nhân viên, 
// phân công nhiệm vụ, thông tin chi nhánh, quản lý xe, lịch bảo dưỡng, hợp đồng và hóa đơn, doanh thu, voucher, 
// phụ phí và bồi thường, phản hồi từ khách hàng và báo cáo. 
// Mỗi màn hình được hiển thị dựa trên thuộc tính view của đối tượng Screen được truyền vào.
export function ManagerPage({ screen }: { screen: Screen }) { if (screen.view === "profile") return <AccountProfile role="manager" />; return <OperationsProvider role="manager"><ManagerContent screen={screen} /></OperationsProvider>; }
function ManagerContent({ screen }: { screen: Screen }) {
    switch (screen.view) {
        case "dashboard": return <ManagerDashboard />;
        case "shift": return <ManagerShifts />;
        case "assignment": return <ManagerAssignment />;
        case "simple": return <ManagerBranch />;
        case "fleet": return <ManagerFleet />;
        case "maintenance": return <MaintenanceView />;
        case "invoices": return <Invoices />;
        case "finance": return <Finance />;
        case "voucher": return <ManagerVoucher />;
        case "fees": return <FeeRules />;
        case "feedback": return <Feedback />;
        case "report": return <ManagerReport />;
        default: return <ManagerDashboard />;
    }
}
