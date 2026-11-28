"use client";
import type {FormEvent} from "react";
import type {Shift} from "@/lib/types";
import {useScope,str,opt} from "../shared/helpers";
import {futureDate} from "../shared/time";
import {Panel,Field,Select,Notice,DataTable,FormActions,FormPopup} from "../shared/UI";
import {dt,makeId,overlaps} from "@/lib/rules";

export function ManagerShifts(){
 const {db,branchId,mutate,toast}=useScope("manager");
 const staff=db.people.filter(p=>p.role==="staff"&&p.active&&p.branchId===branchId);
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),personId=str(f,"personId"),start=str(f,"start"),end=str(f,"end");
  if(new Date(start).getTime()<Date.now()||new Date(end)<=new Date(start)){toast("Ca trực phải ở tương lai và thời gian kết thúc phải sau bắt đầu.","bad");return;}
  if((new Date(end).getTime()-new Date(start).getTime())>16*3600000){toast("Ca trực demo không quá 16 giờ.","bad");return;}
  if(db.shifts.some(s=>s.personId===personId&&overlaps(start,end,s.start,s.end))){toast("Nhân viên đã có ca trùng thời gian.","bad");return;}
  const shift:Shift={id:makeId("SHIFT"),personId,branchId,start:new Date(start).toISOString(),end:new Date(end).toISOString()};
  mutate(d=>({...d,shifts:[...d.shifts,shift]}));toast("Đã tạo ca trực.");e.currentTarget.reset();
 }
 return <div className="content-grid"><Panel title="Tạo ca trực cho nhân viên"><FormPopup title="Tạo ca trực nhân viên" trigger="Thêm ca trực" description="Lập ca cho nhân viên mà không phải mở form dài ngay trên bảng."><form onSubmit={submit} className="form-grid"><Select name="personId" label="Nhân viên chi nhánh" options={opt(staff)} required/><Field name="start" label="Bắt đầu ca" type="datetime-local" defaultValue={futureDate(1).slice(0,11)+"08:00"} required/><Field name="end" label="Kết thúc ca" type="datetime-local" defaultValue={futureDate(1).slice(0,11)+"17:00"} required/><FormActions label="Phân ca trực"/></form><Notice>Hệ thống kiểm tra ca quá khứ, ca trùng và thời lượng ca làm việc.</Notice></FormPopup></Panel>
 <Panel title="Lịch ca đã phân"><DataTable headers={["Nhân viên","Bắt đầu","Kết thúc"]} rows={db.shifts.filter(x=>x.branchId===branchId).sort((a,b)=>a.start.localeCompare(b.start)).map(x=>[db.people.find(p=>p.id===x.personId)?.name||"—",dt(x.start),dt(x.end)])}/></Panel></div>;
}
