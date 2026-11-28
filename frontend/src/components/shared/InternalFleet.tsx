"use client";
import {useState,type FormEvent} from "react";
import type {Role,Vehicle} from "@/lib/types";
import {useScope,str,num,opt} from "./helpers";
import {Button,Panel,Field,Select,Notice,DataTable,VehicleBadge,Modal,FormPopup,ActionIcon} from "./UI";
import {makeId,money,requirePositive} from "@/lib/rules";

export function InternalFleet({role}:{role:Role}){
 const {db,cars,branchId,mutate,toast}=useScope(role),[editing,setEditing]=useState<string|null>(null),[transfer,setTransfer]=useState<string|null>(null),[fleetFormOpen,setFleetFormOpen]=useState(false);
 const old=db.vehicles.find(v=>v.id===editing);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),plate=str(f,"plate").toUpperCase(),name=str(f,"name"),brand=str(f,"brand"),category=str(f,"category"),seats=num(f,"seats"),price=num(f,"price"),image=str(f,"image");
  const bId=role==="admin"?str(f,"branch"):branchId;
  if(!plate||!name||!brand||!category||!requirePositive(price)||!requirePositive(seats)||!bId){toast("Thiếu thông tin xe hoặc giá/số chỗ không hợp lệ.","bad");return;}
  if(db.vehicles.some(v=>v.plate===plate&&v.id!==old?.id)){toast("Biển số xe đã tồn tại trên hệ thống.","bad");return;}
  const vehicle:Vehicle=old?{...old,plate,name,brand,category,seats,pricePerDay:price,branchId:bId,image:image||old.image}:{id:makeId("CAR"),plate,name,brand,category,seats,pricePerDay:price,branchId:bId,image:image||db.vehicles[0].image,status:"ready",km:0,fuel:100};
  mutate(d=>({...d,vehicles:old?d.vehicles.map(v=>v.id===old.id?vehicle:v):[...d.vehicles,vehicle]}));
  toast(old?"Đã cập nhật xe.":"Đã thêm xe vào chi nhánh.");setEditing(null);setFleetFormOpen(false);e.currentTarget.reset();
 }
 function move(to:string){
  const v=db.vehicles.find(x=>x.id===transfer);if(!v)return;
  const busy=db.bookings.some(b=>b.vehicleId===v.id&&["holding","deposited","kyc-approved","rented"].includes(b.status));
  if(busy||v.status==="maintenance"){toast("Không điều chuyển xe đang có lịch thuê hoặc đang bảo dưỡng.","bad");return;}
  mutate(d=>({...d,vehicles:d.vehicles.map(x=>x.id===v.id?{...x,branchId:to}:x)}));toast("Điều chuyển xe thành công.");setTransfer(null);
 }
 return <><div className="metric-grid">{[["Tổng xe",cars.length],["Sẵn sàng",cars.filter(v=>v.status==="ready").length],["Đang thuê",cars.filter(v=>v.status==="rented").length],["Cần chăm sóc",cars.filter(v=>v.status==="maintenance"||v.status==="cleaning").length]].map(x=><div className="metric" key={x[0]}><span>{x[0]}</span><strong>{x[1]}</strong><small>Phạm vi {role==="admin"?"toàn hệ thống":"chi nhánh"}</small></div>)}</div>
 <Panel title={`Danh sách phương tiện (${cars.length})`} subtitle={role==="admin"?"Quản lý toàn bộ xe và điều chuyển giữa các chi nhánh.":"Thêm và cập nhật xe tại bãi phụ trách."}>
 <DataTable headers={["Biển số","Xe / loại","Chi nhánh","Đơn giá","Trạng thái","Thao tác"]} rows={cars.map(v=>[
 <b key={v.id}>{v.plate}</b>,<div key={v.id}>{v.name}<small className="block-muted">{v.brand} · {v.seats} chỗ</small></div>,
 db.branches.find(b=>b.id===v.branchId)?.name||"—",money(v.pricePerDay),<VehicleBadge key={v.id} vehicle={v}/>,
 <div key={v.id} className="row-actions"><ActionIcon action="edit" label="Sửa thông tin xe" onClick={()=>{setEditing(v.id);setFleetFormOpen(true);}}/>{role==="admin"&&<ActionIcon action="transfer" label="Điều chuyển xe" onClick={()=>setTransfer(v.id)}/>}</div>])}/>
 </Panel>
 <Panel title="Thêm hoặc chỉnh sửa phương tiện"><FormPopup title={old?"Chỉnh sửa phương tiện":"Thêm phương tiện mới"} trigger="Thêm xe mới" description="Biển số, giá thuê và các thông tin xe được lưu tại biểu mẫu." open={fleetFormOpen} onOpenChange={v=>{setFleetFormOpen(v);if(!v)setEditing(null);}}><form key={old?.id||"new"} onSubmit={submit} className="form-grid"><Field name="plate" label="Biển số" defaultValue={old?.plate} required/><Field name="name" label="Dòng xe" defaultValue={old?.name} required/><Field name="brand" label="Hãng xe" defaultValue={old?.brand} required/><Field name="category" label="Loại xe" defaultValue={old?.category} required/><Field name="seats" label="Số chỗ" type="number" defaultValue={old?.seats||5} required/><Field name="price" label="Giá thuê/ngày (VNĐ)" type="number" defaultValue={old?.pricePerDay||700000} required/>
 {role==="admin"&&<Select name="branch" label="Chi nhánh" defaultValue={old?.branchId||branchId} options={opt(db.branches.filter(b=>b.active))}/>}
 <Field name="image" label="URL ảnh xe (ImageKit/HTTPS)" defaultValue={old?.image} placeholder="https://..."/><div className="form-actions">{old&&<Button secondary onClick={()=>{setEditing(null);setFleetFormOpen(false);}}>Hủy sửa</Button>}<Button type="submit">{old?"Lưu chỉnh sửa":"Thêm xe"}</Button></div></form><Notice>Hình xe lưu bằng URL. Xe trùng biển số bị từ chối trên toàn hệ thống.</Notice></FormPopup></Panel>
 {transfer&&<Modal title="Điều chuyển phương tiện" onClose={()=>setTransfer(null)}><p>Xe: {db.vehicles.find(v=>v.id===transfer)?.plate}. Chỉ điều chuyển xe không có lịch thuê hoặc lịch bảo trì.</p>{db.branches.filter(b=>b.active&&b.id!==db.vehicles.find(v=>v.id===transfer)?.branchId).map(b=><div className="choice-row" key={b.id}><Button onClick={()=>move(b.id)}>Chuyển đến {b.name}</Button></div>)}</Modal>}
 </>;
}
