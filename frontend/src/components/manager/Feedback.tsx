"use client";
import {useState,type FormEvent} from "react";
import type {BlacklistRecord} from "@/lib/types";
import {EvidenceView} from "../shared/EvidenceView";
import {uploadForForm} from "@/lib/media";
import {useStore} from "../shared/Store";
import {useScope,str,opt} from "../shared/helpers";
import {Upload,Button,Panel,Select,Textarea,Field,Notice,DataTable,Empty,FormActions,FormPopup} from "../shared/UI";
import {dateOnly,getPhoto,isImage,makeId,nowValue} from "@/lib/rules";

export function Feedback(){
 const {db,cars,branchId,mutate,toast,command}=useScope("manager"),[reply,setReply]=useState<Record<string,string>>({});
 const reviews=db.reviews;
 const customerIds=Array.from(new Set(db.bookings.map(b=>b.personId)));
 const branchBlacklist=db.blacklist.filter(x=>x.branchId===branchId);
 const {authHeader}=useStore();
 async function submitBlacklist(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;const f=new FormData(e.currentTarget),personId=str(f,"person"),reason=str(f,"reason"),file=f.get("photo");
  const p=db.people.find(p=>p.id===personId);
  if(!p||p.role!=="customer"){toast("Vui lòng chọn khách hàng hợp lệ.","bad");return;}
  if(!reason||!(file instanceof File)||!file.size){toast("Phải có lý do và ảnh bằng chứng.","bad");return;}
  if(db.blacklist.some(x=>x.personId===p.id&&x.branchId===branchId)){toast("Khách này đã nằm trong blacklist của chi nhánh.","bad");return;}
  if(db.bookings.some(b=>b.personId===p.id&&b.status==="rented")){toast("Khách đang có chuyến thuê chưa thu hồi. Chưa thể thêm blacklist.","bad");return;}
  const photo=await uploadForForm(authHeader,form,file,"blacklist",toast);if(!photo)return;
  const item:BlacklistRecord={id:makeId("BL"),personId:p.id,branchId,source:"manager",reason,evidence:photo,createdAt:nowValue(),note:"Đề xuất từ chi nhánh; đồng bộ để Admin quản lý tập trung."};
  if(!await mutate(d=>({...d,blacklist:[item,...d.blacklist]})))return;
  toast("Đã thêm khách vào blacklist chi nhánh và gửi lên Admin.");form.reset();
 }
 return <><div className="review-manage">{reviews.length===0?<Empty title="Chưa có phản hồi khách hàng" desc="Khách chỉ đánh giá được sau khi chuyến đi đã hoàn thành."/>:reviews.map(r=>{const b=db.bookings.find(x=>x.id===r.bookingId);return <Panel key={r.id} title={`Đánh giá đơn ${r.bookingId}`} subtitle={`${b?.name} · ${r.stars}/5 sao`}><div className="review-stars">{"★".repeat(r.stars)}{"☆".repeat(5-r.stars)}</div><p>{r.comment}</p><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{r.images.filter(url=>url.startsWith("https://")).map(url=><a key={url} href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Ảnh đánh giá" style={{width:100,height:80,objectFit:"cover"}}/></a>)}</div>{r.reply&&<Notice type="success">Phản hồi quản lý: {r.reply}</Notice>}<FormPopup title="Trả lời đánh giá khách hàng" trigger={r.reply?"Sửa phản hồi":"Phản hồi"}><form onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const text=(reply[r.id]??r.reply)?.trim();if(!text)return;if(!await mutate(d=>({...d,reviews:d.reviews.map(x=>x.id===r.id?{...x,reply:text}:x)})))return;toast("Đã lưu phản hồi quản lý.");}}><label className="field">Nội dung trả lời<textarea value={reply[r.id]??r.reply??""} onChange={e=>setReply(a=>({...a,[r.id]:e.target.value}))} placeholder="Phản hồi khách hàng..."/></label><Button type="submit">Gửi phản hồi</Button></form></FormPopup></Panel>})}</div>
 <div className="content-grid"><Panel title="Blacklist của chi nhánh"><DataTable headers={["Khách hàng","SĐT","Lý do","Nguồn gửi lên Admin","Bằng chứng","Ngày","Thao tác"]} rows={branchBlacklist.map(x=>[db.people.find(p=>p.id===x.personId)?.name||"—",db.people.find(p=>p.id===x.personId)?.phone||"—",x.reason,"Chi nhánh → Admin",x.evidence?<EvidenceView key={x.id} role="manager" kind="blacklist" id={x.id}/>:"—",dateOnly(x.createdAt),<Button key={x.id} secondary onClick={async()=>{const reason=prompt("Lý do gỡ blacklist?");if(reason&&command&&await command("blacklist-remove",{...x,reason}))toast("Đã gỡ blacklist chi nhánh.");}}>Gỡ</Button>])}/><Notice>Danh sách này là phạm vi chi nhánh hiện tại. Mỗi bản ghi được đồng bộ sang màn hình <b>Blacklist toàn hệ thống</b> của Admin để quản lý tập trung.</Notice></Panel>
 <Panel title="Thêm khách vào blacklist chi nhánh"><FormPopup title="Thêm khách vào blacklist chi nhánh" trigger="Thêm blacklist" description="Bằng chứng và lý do sẽ được chuyển cho Admin quản lý."><form onSubmit={submitBlacklist} className="form-grid"><Select name="person" label="Khách hàng" options={opt(db.people.filter(p=>p.role==="customer"&&customerIds.includes(p.id)&&!db.blacklist.some(x=>x.personId===p.id&&x.branchId===branchId)))}/><Textarea name="reason" label="Lý do vi phạm" required/><Upload name="photo" label="Ảnh bằng chứng" required/><FormActions label="Xác nhận Blacklist chi nhánh"/></form><Notice type="warning">Manager chỉ thao tác blacklist trong phạm vi chi nhánh. Admin sẽ nhìn thấy đầy đủ blacklist của toàn hệ thống để rà soát, khóa và quản trị tập trung.</Notice></FormPopup></Panel></div></>;
}
