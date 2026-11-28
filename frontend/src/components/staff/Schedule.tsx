"use client";
import {useState} from "react";
import {useScope} from "../shared/helpers";
import {Panel,DataTable,BookingBadge} from "../shared/UI";
import {dt} from "@/lib/rules";

export function StaffSchedule(){
 const {db,branchId,bookings,session}=useScope("staff");
 const [day,setDay]=useState(new Date().toISOString().slice(0,10));
 const shifts=db.shifts.filter(s=>s.branchId===branchId&&(session?.role==="staff"?s.personId===session.personId:true));
 const dayBookings=bookings.filter(b=>b.status!=="cancelled"&&b.start.slice(0,10)===day);
 return <><div className="panel compact-toolbar"><label className="field">Xem công việc ngày<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><p>Danh sách sắp xếp theo giờ nhận xe. Không có lịch trong ngày sẽ hiển thị rỗng.</p></div>
 <Panel title="Ca trực & nhiệm vụ"><DataTable headers={["Nhân viên","Bắt đầu","Kết thúc","Chi nhánh"]} rows={shifts.map(s=>[db.people.find(p=>p.id===s.personId)?.name||"—",dt(s.start),dt(s.end),db.branches.find(b=>b.id===s.branchId)?.name||"—"])}/></Panel>
 <Panel title={`Lịch giao nhận xe ngày ${day}`}><DataTable headers={["Mã đơn","Xe / biển số","Khách hàng","Giờ hẹn","Trạng thái"]} rows={dayBookings.sort((a,b)=>a.start.localeCompare(b.start)).map(b=>[b.id,db.vehicles.find(v=>v.id===b.vehicleId)?.plate||"",b.name,dt(b.start),<BookingBadge key={b.id} booking={b}/>])}/></Panel></>;
}
