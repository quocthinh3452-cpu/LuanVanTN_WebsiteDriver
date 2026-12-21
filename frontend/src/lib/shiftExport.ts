import { attendanceWorkbook } from "./office";
import { showTime, summarize, type MonthLine } from "./shiftAttendance";

export function exportMonth(branch: string, month: string, lines: MonthLine[]) {
  return attendanceWorkbook([
    ["Chi nhánh","Tháng","Mã NV","Nhân viên","Ca bắt đầu","Ca đã duyệt (theo ngày bắt đầu)","Ca vắng (theo ngày bắt đầu)","Chờ duyệt",
     "Giờ theo lịch","Ngày có làm","Phút thực làm","Giờ thực làm","Công quy đổi (8 giờ)"],
    ...summarize(lines).map(r => [branch,month,r.id,r.name,r.scheduled,r.confirmed,r.absent,r.pending,
      r.planned/60,r.dates,r.paid,r.paid/60,r.paid/480]),
  ], [
    ["Chi nhánh","Tháng","Mã NV","Nhân viên","Mã ca","Bắt đầu ca","Kết thúc ca","Trạng thái",
     "Vào thực tế","Ra thực tế","Nghỉ cả ca (phút)","Nghỉ trong tháng (phút)","Phút theo lịch trong tháng",
     "Phút thực làm trong tháng","Giờ thực làm","Công quy đổi (8 giờ)","Lý do xếp ca","Ghi chú công",
     "Mã quản lý","Người xác nhận","Lúc xác nhận"],
    ...lines.map(({s,status,planned,paid,rest}) => [
      branch,month,s.personId,s.personName || s.personId,s.id,showTime(s.start),showTime(s.end),status,
      showTime(s.actualStart),showTime(s.actualEnd),s.breakMinutes ?? 0,rest,planned,paid,paid/60,paid/480,
      s.shiftNote || "",s.attendanceNote || "",s.confirmedById || "",s.confirmedBy || "",showTime(s.confirmedAt),
    ]),
  ]);
}
