"use client";
import type {Booking,Role} from "@/lib/types";
import {useScope} from "./helpers";
import {Panel,DataTable,MetricGrid} from "./UI";
import {bookingStatus,money} from "@/lib/rules";

export function InternalReport({role}:{role:Role}){
 const {db,cars,bookings}=useScope(role);
 const branches=role==="admin"?db.branches:db.branches.filter(b=>cars.some(v=>v.branchId===b.id));
 const rows=branches.map(branch=>{
  const vs=db.vehicles.filter(v=>v.branchId===branch.id),bs=db.bookings.filter(b=>vs.some(v=>v.id===b.vehicleId));
  const revenue=bs.filter(b=>b.status!=="holding").reduce((n,b)=>n+(b.status==="cancelled"?(b.forfeitedDeposit||0):b.deposit)+(["rented","completed"].includes(b.status)?b.balance:0)+(b.checkout?.extraFee||0)-(b.checkout?.refund||0),0);
  return {branch,vehicles:vs.length,bookings:bs.length,revenue};
 });
 const max=Math.max(1,...rows.map(r=>r.revenue));
 return <><MetricGrid items={[
  {label:"Số chi nhánh",value:String(branches.length)},
  {label:"Tổng phương tiện",value:String(cars.length)},
  {label:"Tổng đơn thuê",value:String(bookings.length)},
  {label:"Thu tạm tính",value:money(rows.reduce((n,r)=>n+r.revenue,0))}
 ]}/><div className="content-grid"><Panel title="So sánh doanh thu theo chi nhánh"><div className="revenue-bars">{rows.map(r=><div className="revenue-bar" key={r.branch.id}><div className="revenue-name"><b>{r.branch.name}</b><span>{money(r.revenue)}</span></div><div className="bar-track"><div style={{width:(r.revenue/max*100)+"%"}}/></div></div>)}</div></Panel>
 <Panel title="Cơ cấu trạng thái đơn">{(["holding","deposited","kyc-approved","rented","completed","cancelled"] as Booking["status"][]).map(status=><div className="report-row" key={status}><span>{bookingStatus[status]}</span><b>{bookings.filter(b=>b.status===status).length}</b></div>)}</Panel></div>
 <Panel title="Dữ liệu chi tiết theo chi nhánh"><DataTable headers={["Chi nhánh","Số xe","Số đơn","Doanh thu tạm tính"]} rows={rows.map(r=>[r.branch.name,String(r.vehicles),String(r.bookings),money(r.revenue)])}/></Panel></>;
}
