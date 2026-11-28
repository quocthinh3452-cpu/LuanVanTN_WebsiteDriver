"use client";
import type {FormEvent} from "react";
import {useScope,num} from "../shared/helpers";
import {Panel,Field,Notice,FormActions,FormPopup} from "../shared/UI";

export function Settings(){
 const {db,mutate,toast}=useScope("admin");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),hold=num(f,"hold"),buffer=num(f,"buffer"),km=num(f,"km"),refundHours=num(f,"refundHours"),earlyRate=num(f,"earlyRate");
  if(![hold,buffer,km,refundHours,earlyRate].every(n=>Number.isFinite(n)&&n>0)){toast("Các tham số phải là số dương.","bad");return;}
  if(hold<5||hold>30||buffer>240||km<50||km>1000||refundHours>24){toast("Giá trị vượt ngưỡng an toàn vận hành demo.","bad");return;}
  mutate(d=>({...d,settings:{holdMinutes:hold,cleaningBufferMinutes:buffer,kmPerDay:km,refundEarlyHours:refundHours,earlyRefundPerHour:earlyRate}}));toast("Đã cập nhật tham số vận hành.");
 }
 return <div className="content-grid"><Panel title="Cấu hình lõi vận hành"><FormPopup title="Cập nhật tham số vận hành" trigger="Chỉnh sửa cấu hình" description="Điều chỉnh thời gian giữ chỗ, đệm vệ sinh và chính sách hoàn tiền."><form key={JSON.stringify(db.settings)} onSubmit={submit} className="form-grid">
 <Field name="hold" label="Giữ chỗ thanh toán (phút)" type="number" min={5} max={30} defaultValue={db.settings.holdMinutes} required/>
 <Field name="buffer" label="Đệm vệ sinh sau chuyến (phút)" type="number" min={1} max={240} defaultValue={db.settings.cleaningBufferMinutes} required/>
 <Field name="km" label="Kilomet tiêu chuẩn/ngày" type="number" min={50} max={1000} defaultValue={db.settings.kmPerDay} required/>
 <Field name="refundHours" label="Ngưỡng trả sớm để hoàn (giờ)" type="number" min={1} max={24} defaultValue={db.settings.refundEarlyHours} required/>
 <Field name="earlyRate" label="Mức hoàn demo mỗi giờ (VNĐ)" type="number" min={1} defaultValue={db.settings.earlyRefundPerHour} required/>
 <FormActions label="Lưu cấu hình"/></form></FormPopup></Panel>
 <Panel title="Ảnh hưởng đến các phân hệ"><Notice>Giữ cọc 5–30 phút, mặc định 10 phút theo nghiệp vụ. Các đơn mới áp dụng thời gian giữ cấu hình hiện hành.</Notice><p>Thời gian đệm được dùng để lọc xe trống. Giới hạn km và điều kiện hoàn tiền được dùng khi Check-out.</p><p>Mức cọc 30% và số tiền còn lại 70% được giữ cố định trong demo theo tài liệu.</p></Panel></div>;
}
