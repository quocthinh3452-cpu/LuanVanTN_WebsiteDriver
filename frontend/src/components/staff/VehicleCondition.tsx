"use client";
import {useState,type FormEvent} from "react";
import type {VehicleStatus} from "@/lib/types";
import {useScope,str,num} from "../shared/helpers";
import {Panel,Field,Select,Textarea,Upload,DataTable,VehicleBadge,Empty,FormActions,FormPopup} from "../shared/UI";
import {getPhoto,isImage} from "@/lib/rules";

export function VehicleCondition(){
 const {db,cars,mutate,toast}=useScope("staff"),[id,setId]=useState(""),car=cars.find(v=>v.id===id)||cars[0];
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!car)return;const f=new FormData(e.currentTarget),km=num(f,"km"),fuel=num(f,"fuel"),status=str(f,"status") as VehicleStatus,reason=str(f,"reason"),photo=getPhoto(f,"photo");
  if(!Number.isFinite(km)||km<car.km||fuel<0||fuel>100){toast("Km hoặc nhiên liệu không hợp lệ.","bad");return;}
  if(car.status==="rented"){toast("Xe đang thuê; không thể đổi trạng thái từ màn hình bãi.","bad");return;}
  if(status==="ready"&&db.maintenance.some(m=>m.vehicleId===car.id&&m.status!=="done"&&new Date(m.end).getTime()>Date.now())){toast("Xe vẫn trong lịch bảo dưỡng, chưa thể chuyển sẵn sàng.","bad");return;}
  if(status==="maintenance"&&(!reason||!isImage(photo))){toast("Chuyển sang bảo trì phải có lý do và ảnh sự cố.","bad");return;}
  mutate(d=>({...d,vehicles:d.vehicles.map(x=>x.id===car.id?{...x,km,fuel,status}:x)}));
  toast(status==="maintenance"?"Đã ẩn xe cần bảo trì khỏi tìm kiếm.":"Đã cập nhật tình trạng xe.");
 }
 return <div className="content-grid"><Panel title="Cập nhật tình trạng phương tiện"><FormPopup title="Cập nhật tình trạng xe" trigger="Cập nhật xe" description="Nhập KM, nhiên liệu, tình trạng xe và bằng chứng nếu có.">{car?<form key={car.id} onSubmit={submit} className="form-grid"><label className="field">Chọn xe<select value={car.id} onChange={e=>setId(e.target.value)}>{cars.map(v=><option key={v.id} value={v.id}>{v.plate} · {v.name}</option>)}</select></label>
 <Field name="km" label="Km hiện tại" type="number" defaultValue={car.km} min={car.km} required/><Field name="fuel" label="Mức nhiên liệu (%)" type="number" min={0} max={100} defaultValue={car.fuel} required/><Select name="status" label="Tình trạng" defaultValue={car.status} options={[["ready","Sẵn sàng"],["cleaning","Cần vệ sinh"],["maintenance","Cần bảo trì"]].map(x=>({value:x[0],label:x[1]}))}/>
 <Textarea name="reason" label="Lý do nếu cần bảo trì"/><Upload name="photo" label="Ảnh sự cố nếu cần bảo trì"/><FormActions label="Cập nhật tình trạng"/></form>:<Empty/>}</FormPopup></Panel>
 <Panel title="Danh sách xe tại bãi"><DataTable headers={["Biển số","Xe","Km","Trạng thái"]} rows={cars.map(v=>[v.plate,v.name,v.km.toLocaleString("vi-VN"),<VehicleBadge key={v.id} vehicle={v}/>])}/></Panel></div>;
}
