"use client";
import {useState,type FormEvent} from "react";
import {useScope,str,num} from "../shared/helpers";
import {Panel,Field,Upload,Notice,DataTable,Empty,FormActions,FormPopup} from "../shared/UI";
import {dt,getPhoto,isImage,nowValue} from "@/lib/rules";

export function StaffCheckin(){
 const {db,bookings,session,mutate,toast}=useScope("staff");
 const currentStaff=session?.role==="staff"?session.personId:"s1";
 const orders=bookings.filter(b=>b.status==="kyc-approved"&&db.tasks.some(t=>t.bookingId===b.id&&t.staffId===currentStaff)),[id,setId]=useState("");
 const b=orders.find(b=>b.id===id)||orders[0],car=db.vehicles.find(v=>v.id===b?.vehicleId);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!b||!car)return;
  const f=new FormData(e.currentTarget),km=num(f,"km"),fuel=num(f,"fuel"),collected=num(f,"collected"),otp=str(f,"otp"),photo=getPhoto(f,"photo");
  if(!Number.isFinite(km)||km<car.km||fuel<0||fuel>100){toast("Km phải >= km hiện tại và nhiên liệu trong khoảng 0–100%.","bad");return;}
  if(!isImage(photo)){toast("Phải tải ảnh tình trạng xe trước khi giao.","bad");return;}
  if(collected<b.balance){toast("Chưa xác nhận thu đủ 70% tiền thuê còn lại.","bad");return;}
  if(otp!=="123456"){toast("Mã OTP demo không hợp lệ (dùng 123456).","bad");return;}
  mutate(d=>({...d,bookings:d.bookings.map(x=>x.id===b.id?{...x,status:"rented" as const,checkin:{km,fuel,photo:photo!.name,collected,otp,at:nowValue()}}:x),vehicles:d.vehicles.map(v=>v.id===car.id?{...v,status:"rented" as const,km,fuel}:v)}));
  toast("Bàn giao thành công, đơn chuyển sang Đang thuê.");setId("");e.currentTarget.reset();
 }
 return <div className="content-grid"><Panel title={`Đơn đủ điều kiện bàn giao (${orders.length})`}><DataTable headers={["Mã đơn","Khách hàng","Xe","Nhận xe"]} rows={orders.map(x=>[x.id,x.name,db.vehicles.find(v=>v.id===x.vehicleId)?.name||"",dt(x.start)])}/><Notice>Chỉ các đơn đã duyệt KYC và được phân công cho nhân viên mới xuất hiện tại đây.</Notice></Panel>
 <Panel title="Biên bản bàn giao điện tử"><FormPopup title="Biên bản bàn giao xe (Check-in)" trigger="Bắt đầu bàn giao" disabled={!b||!car} description="Chọn đơn đã duyệt KYC và nhập thông tin bàn giao.">{b&&car?<form key={b.id} onSubmit={submit} className="form-grid"><label className="field">Đơn thuê<select value={b.id} onChange={e=>setId(e.target.value)}>{orders.map(o=><option key={o.id} value={o.id}>{o.id} · {o.name}</option>)}</select></label>
 <Field name="plate" label="Biển số xe" defaultValue={car.plate} readOnly/><Field name="km" label="Kilomet khi bàn giao" type="number" min={car.km} defaultValue={car.km} required/><Field name="fuel" label="Mức nhiên liệu (%)" type="number" min={0} max={100} defaultValue={car.fuel} required/><Upload name="photo" label="Ảnh hiện trạng/vết xước" required/><Field name="collected" label="Số tiền 70% đã thu" type="number" defaultValue={b.balance} min={0} required/>
 <div className="notice-container"><Notice type="warning">Xác nhận mã OTP demo <b>123456</b>; phiên bản thật cần SMS/chữ ký số.</Notice></div><Field name="otp" label="Mã OTP xác nhận khách" required/><FormActions label="Xác nhận bàn giao"/></form>:<Empty title="Chưa có đơn đủ điều kiện"/>}</FormPopup></Panel></div>;
}
