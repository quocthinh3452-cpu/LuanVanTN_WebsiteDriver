"use client";
import type {FormEvent} from "react";
import type {BlacklistRecord} from "@/lib/types";
import {useScope,str,opt} from "../shared/helpers";
import {Panel,Select,Textarea,Upload,Notice,DataTable,FormActions,FormPopup} from "../shared/UI";
import {dateOnly,getPhoto,isImage,makeId,nowValue} from "@/lib/rules";

export function Blacklist(){
 const {db,mutate,toast}=useScope("admin");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),personId=str(f,"person"),branchId=str(f,"branch"),reason=str(f,"reason"),photo=getPhoto(f,"photo");
  const p=db.people.find(p=>p.id===personId);
  if(!p||p.role!=="customer"){toast("Vui lòng chọn khách hàng hợp lệ.","bad");return;}
  if(!reason||!isImage(photo)){toast("Phải có lý do và ảnh bằng chứng JPG/PNG.","bad");return;}
  if(db.blacklist.some(x=>x.personId===p.id&&x.source==="admin")){toast("Khách này đã có blacklist do Admin tạo.","bad");return;}
  if(db.bookings.some(b=>b.personId===p.id&&b.status==="rented")){toast("Khách đang có chuyến thuê chưa thu hồi. Chưa thể cấm vĩnh viễn.","bad");return;}
  const item:BlacklistRecord={id:makeId("BL"),personId:p.id,branchId,source:"admin",reason,evidence:photo!.name,createdAt:nowValue(),note:"Bản ghi do Admin tạo trực tiếp ở phạm vi toàn hệ thống."};
  mutate(d=>({...d,blacklist:[item,...d.blacklist],people:d.people.map(x=>x.id===p.id?{...x,active:false}:x)}));
  toast("Đã thêm khách vào Blacklist toàn hệ thống (demo).");e.currentTarget.reset();
 }
 return <div className="content-grid"><Panel title="Blacklist toàn hệ thống"><DataTable headers={["Khách","Số điện thoại","Chi nhánh liên quan","Nguồn","Lý do","Bằng chứng","Ngày"]} rows={db.blacklist.map(x=>[db.people.find(p=>p.id===x.personId)?.name||"—",db.people.find(p=>p.id===x.personId)?.phone||"—",db.branches.find(b=>b.id===x.branchId)?.name||"—",x.source==="manager"?"Manager gửi lên":"Admin tạo",x.reason,x.evidence,dateOnly(x.createdAt)])}/><Notice>Admin nhìn thấy blacklist được gửi lên từ <b>mọi chi nhánh</b> và cả các blacklist tạo trực tiếp ở cấp hệ thống để thao tác quản lý tập trung.</Notice></Panel>
 <Panel title="Tạo blacklist cấp Admin"><FormPopup title="Thêm blacklist toàn hệ thống" trigger="Thêm blacklist" description="Admin tạo bản ghi áp dụng toàn hệ thống và lưu bằng chứng."><form onSubmit={submit} className="form-grid"><Select name="person" label="Khách hàng" options={opt(db.people.filter(p=>p.role==="customer"&&!db.blacklist.some(x=>x.personId===p.id&&x.source==="admin")))}/><Select name="branch" label="Chi nhánh liên quan" options={opt(db.branches.filter(b=>b.active))}/><Textarea name="reason" label="Lý do vi phạm" required/><Upload name="photo" label="Ảnh bằng chứng" required/><FormActions label="Xác nhận Blacklist hệ thống"/></form><Notice type="warning">Không thể cấm khách đang trong chuyến thuê. Bản thật cần quy trình xác minh định danh, thẩm quyền phê duyệt và cơ chế gỡ blacklist khi đã xử lý xong.</Notice></FormPopup></Panel></div>;
}
