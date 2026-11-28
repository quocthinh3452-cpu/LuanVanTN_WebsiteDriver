"use client";
import {useState,type FormEvent} from "react";
import {useScope} from "../shared/helpers";
import {futureDate} from "../shared/time";
import {Panel,Field,Upload,Notice,DataTable,Empty,FormActions,FormPopup} from "../shared/UI";
import {checkoutCost,dt,getPhoto,isImage,money,nowValue} from "@/lib/rules";

export function StaffCheckout(){
 const {db,bookings,mutate,toast}=useScope("staff"),orders=bookings.filter(b=>b.status==="rented");
 const [id,setId]=useState(""),[km,setKm]=useState(""),[returnAt,setReturnAt]=useState(futureDate(0)),[damage,setDamage]=useState(false),[settled,setSettled]=useState(false),[fuel,setFuel]=useState(60);
 const b=orders.find(o=>o.id===id)||orders[0],car=db.vehicles.find(v=>v.id===b?.vehicleId);
 const safeReturnAt=Number.isFinite(new Date(returnAt).getTime())?new Date(returnAt).toISOString():new Date().toISOString();
 const calculation=b?checkoutCost(db,b,Number(km)||b.checkin?.km||0,safeReturnAt,damage):null;
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!b||!car||!calculation)return;
  const f=new FormData(e.currentTarget),photo=getPhoto(f,"photo"),newKm=Number(km);
  if(!Number.isFinite(newKm)||newKm<(b.checkin?.km||0)){toast("Km trả xe không thể nhỏ hơn km lúc bàn giao.","bad");return;}
  if(!Number.isFinite(new Date(returnAt).getTime())||new Date(returnAt).getTime()<new Date(b.checkin?.at||b.start).getTime()){toast("Thời gian trả xe phải sau lúc bàn giao xe.","bad");return;}
  if(!isImage(photo)){toast("Ảnh hiện trạng xe khi trả là bắt buộc.","bad");return;}
  if(!settled){toast("Cần xác nhận thu phí/hoàn tiền đã được quyết toán.","bad");return;}
  mutate(d=>({...d,bookings:d.bookings.map(x=>x.id===b.id?{...x,status:"completed" as const,checkout:{km:newKm,fuel,photo:photo!.name,at:new Date(returnAt).toISOString(),extraFee:calculation.extraFee,refund:calculation.refund,settled:true},fineReview:{state:"dang_theo_doi",note:"Staff đã hoàn thành Check-out; chuyển biên bản giao nhận cho Manager theo dõi phạt nguội. Khách có thể đánh giá và nhận hóa đơn tiền thuê.",staffCheckoutAt:nowValue(),startedAt:nowValue()}}:x),vehicles:d.vehicles.map(v=>v.id===car.id?{...v,status:"cleaning" as const,km:newKm,fuel}:v)}));
  toast("Đã nhận xe và hoàn thành đơn thuê. Khách có thể đánh giá; Manager theo dõi phạt nguội riêng.");setId("");setKm("");setSettled(false);
 }
 return <div className="content-grid"><Panel title={`Đơn đang thuê (${orders.length})`}><DataTable headers={["Mã đơn","Xe","Khách","Trả dự kiến"]} rows={orders.map(x=>[x.id,db.vehicles.find(v=>v.id===x.vehicleId)?.name||"",x.name,dt(x.end)])}/><Notice>Phí được tính theo quy tắc chi nhánh. Trả trước hơn 3 giờ có thể phát sinh hoàn tiền demo.</Notice></Panel>
 <Panel title="Đối chiếu hiện trạng & quyết toán"><FormPopup title="Thu hồi xe & quyết toán (Check-out)" trigger="Bắt đầu thu hồi xe" disabled={!b||!car} description="Hoàn tất kiểm tra xe và các khoản thu, sau đó đóng đơn thuê.">{b&&car?<form onSubmit={submit} className="form-grid"><label className="field">Chọn đơn thuê<select value={b.id} onChange={e=>{setId(e.target.value);setKm("");}}>{orders.map(o=><option key={o.id} value={o.id}>{o.id} · {o.name}</option>)}</select></label>
 <Field name="original" label="Km lúc nhận" defaultValue={b.checkin?.km} readOnly/><label className="field">Km khi trả<input type="number" value={km} onChange={e=>setKm(e.target.value)} placeholder={String(b.checkin?.km||0)} required/></label>
 <label className="field">Thời gian trả thực tế<input type="datetime-local" value={returnAt} onChange={e=>setReturnAt(e.target.value)} required/></label>
 <label className="field">Nhiên liệu còn lại (%)<input type="number" min={0} max={100} value={fuel} onChange={e=>setFuel(Number(e.target.value))} required/></label><Upload label="Ảnh tình trạng xe khi trả" name="photo" required/>
 <label className="check-field"><input type="checkbox" checked={damage} onChange={e=>setDamage(e.target.checked)}/> Phát hiện hư hỏng cần bồi thường</label>
 <div className="fee-result"><h3>Chi phí tự tính (demo)</h3><div>Phí trễ giờ <b>{money(calculation?.lateFee||0)}</b></div><div>Phí vượt km <b>{money(calculation?.kmFee||0)}</b></div><div>Bồi thường <b>{money(calculation?.damageFee||0)}</b></div><div>Hoàn tiền trả sớm <b>-{money(calculation?.refund||0)}</b></div><div className="fee-total">Chênh lệch cần quyết toán <b>{money((calculation?.extraFee||0)-(calculation?.refund||0))}</b></div></div>
 <label className="check-field"><input type="checkbox" checked={settled} onChange={e=>setSettled(e.target.checked)}/> Đã thu phụ phí / hoàn trả đủ theo đối soát</label><Notice>Hoàn thành Check-out sẽ đóng đơn thuê ngay. Rà soát phạt nguội do Manager quản lý riêng sau trả xe, không ngăn khách đánh giá.</Notice><FormActions label="Hoàn tất Check-out & đơn thuê"/></form>:<Empty title="Chưa có đơn đang thuê"/>}</FormPopup></Panel></div>;
}
