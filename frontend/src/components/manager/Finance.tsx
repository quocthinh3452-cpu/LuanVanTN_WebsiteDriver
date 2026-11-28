"use client";
import {useScope} from "../shared/helpers";
import {Panel,DataTable,BookingBadge,MetricGrid} from "../shared/UI";
import {money} from "@/lib/rules";

export function Finance(){
 const {bookings}=useScope("manager");
 const income=bookings.map(b=>{
  const active=!["holding","cancelled"].includes(b.status);
  const dep=active?b.deposit:(b.forfeitedDeposit||0),bal=["rented","completed"].includes(b.status)?b.balance:0;
  return {b,dep,bal,extra:b.checkout?.extraFee||0,refund:b.checkout?.refund||0};
 });
 const agg=(key:"dep"|"bal"|"extra"|"refund")=>income.reduce((n,x)=>n+x[key],0);
 return <><MetricGrid items={[
  {label:"Cọc trực tuyến 30%",value:money(agg("dep"))},
  {label:"Tiền thuê tại bãi 70%",value:money(agg("bal"))},
  {label:"Phụ phí & bồi thường",value:money(agg("extra"))},
  {label:"Hoàn/giảm sau Check-out",value:money(agg("refund"))}
 ]}/><Panel title="Đối soát từng đơn thuê" subtitle="Phân biệt khoản thu theo từng giai đoạn để không cộng ảo doanh thu."><DataTable headers={["Đơn","Khách","Cọc 30%","Thu 70%","Phụ phí","Hoàn tiền","Trạng thái"]} rows={income.map(x=>[x.b.id,x.b.name,money(x.dep),money(x.bal),money(x.extra),money(x.refund),<BookingBadge key={x.b.id} booking={x.b}/>])}/></Panel></>;
}
