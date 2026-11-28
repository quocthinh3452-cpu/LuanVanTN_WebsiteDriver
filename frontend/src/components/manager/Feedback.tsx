"use client";
import {useState,type FormEvent} from "react";
import type {BlacklistRecord} from "@/lib/types";
import {useScope,str,opt} from "../shared/helpers";
import {Button,Panel,Select,Textarea,Upload,Notice,DataTable,Empty,FormActions,FormPopup} from "../shared/UI";
import {dateOnly,getPhoto,isImage,makeId,nowValue} from "@/lib/rules";

export function Feedback(){
 const {db,cars,branchId,mutate,toast}=useScope("manager"),[reply,setReply]=useState<Record<string,string>>({});
 const reviews=db.reviews.filter(r=>{const booking=db.bookings.find(b=>b.id===r.bookingId);return !!booking&&cars.some(v=>v.id===booking.vehicleId);});
 const customerIds=Array.from(new Set(db.bookings.filter(b=>cars.some(v=>v.id===b.vehicleId)).map(b=>b.personId)));
 const branchBlacklist=db.blacklist.filter(x=>x.branchId===branchId);
 function submitBlacklist(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),personId=str(f,"person"),reason=str(f,"reason"),photo=getPhoto(f,"photo");
  const p=db.people.find(p=>p.id===personId);
  if(!p||p.role!=="customer"){toast("Vui lòng chọn khách hàng hợp lệ.","bad");return;}
  if(!reason||!isImage(photo)){toast("Phải có lý do và ảnh bằng chứng JPG/PNG.","bad");return;}
  if(db.blacklist.some(x=>x.personId===p.id&&x.branchId===branchId)){toast("Khách này đã nằm trong blacklist của chi nhánh.","bad");return;}
  if(db.bookings.some(b=>b.personId===p.id&&b.status==="rented")){toast("Khách đang có chuyến thuê chưa thu hồi. Chưa thể thêm blacklist.","bad");return;}
  const item:BlacklistRecord={id:makeId("BL"),personId:p.id,branchId,source:"manager",reason,evidence:photo!.name,createdAt:nowValue(),note:"Đề xuất từ chi nhánh; đồng bộ để Admin quản lý tập trung."};
  mutate(d=>({...d,blacklist:[item,...d.blacklist],people:d.people.map(x=>x.id===p.id?{...x,active:false}:x)}));
  toast("Đã thêm khách vào blacklist chi nhánh và gửi lên Admin.");e.currentTarget.reset();
 }
 return <><div className="review-manage">{reviews.length===0?<Empty title="Chưa có phản hồi khách hàng" desc="Khách chỉ đánh giá được sau khi chuyến đi đã hoàn thành."/>:reviews.map(r=>{const b=db.bookings.find(x=>x.id===r.bookingId);return <Panel key={r.id} title={`Đánh giá đơn ${r.bookingId}`} subtitle={`${b?.name} · ${r.stars}/5 sao`}><div className="review-stars">{"★".repeat(r.stars)}{"☆".repeat(5-r.stars)}</div><p>{r.comment}</p><p className="muted">Ảnh đính kèm: {r.images.join(", ")||"Không có"}</p>{r.reply?<Notice type="success">Phản hồi quản lý: {r.reply}</Notice>:<FormPopup title="Trả lời đánh giá khách hàng" trigger="Phản hồi"><form onSubmit={e=>{e.preventDefault();const text=reply[r.id]?.trim();if(!text)return;mutate(d=>({...d,reviews:d.reviews.map(x=>x.id===r.id?{...x,reply:text}:x)}));toast("Đã lưu phản hồi quản lý.");}}><label className="field">Nội dung trả lời<textarea value={reply[r.id]||""} onChange={e=>setReply(a=>({...a,[r.id]:e.target.value}))} placeholder="Phản hồi khách hàng..."/></label><Button type="submit">Gửi phản hồi</Button></form></FormPopup>}</Panel>})}</div>
 <div className="content-grid"><Panel title="Blacklist của chi nhánh"><DataTable headers={["Khách hàng","SĐT","Lý do","Nguồn gửi lên Admin","Ngày"]} rows={branchBlacklist.map(x=>[db.people.find(p=>p.id===x.personId)?.name||"—",db.people.find(p=>p.id===x.personId)?.phone||"—",x.reason,"Chi nhánh → Admin",dateOnly(x.createdAt)])}/><Notice>Danh sách này là phạm vi chi nhánh hiện tại. Mỗi bản ghi được đồng bộ sang màn hình <b>Blacklist toàn hệ thống</b> của Admin để quản lý tập trung.</Notice></Panel>
 <Panel title="Thêm khách vào blacklist chi nhánh"><FormPopup title="Thêm khách vào blacklist chi nhánh" trigger="Thêm blacklist" description="Bằng chứng và lý do sẽ được chuyển cho Admin quản lý."><form onSubmit={submitBlacklist} className="form-grid"><Select name="person" label="Khách hàng" options={opt(db.people.filter(p=>p.role==="customer"&&customerIds.includes(p.id)&&!db.blacklist.some(x=>x.personId===p.id&&x.branchId===branchId)))}/><Textarea name="reason" label="Lý do vi phạm" required/><Upload name="photo" label="Ảnh bằng chứng" required/><FormActions label="Xác nhận Blacklist chi nhánh"/></form><Notice type="warning">Manager chỉ thao tác blacklist trong phạm vi chi nhánh. Admin sẽ nhìn thấy đầy đủ blacklist của toàn hệ thống để rà soát, khóa và quản trị tập trung.</Notice></FormPopup></Panel></div></>;
}
