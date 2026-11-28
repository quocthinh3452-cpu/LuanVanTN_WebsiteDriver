"use client";
import {useState,useEffect,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {Star} from "lucide-react";
import type {Review} from "@/lib/types";
import {useStore} from "../shared/Store";
import {Heading,Panel,Notice,Textarea,Upload,FormActions,Empty} from "../shared/UI";
import {queryParam} from "../shared/helpers";
import {isImage,makeId} from "@/lib/rules";

export function ReviewTrip(){
 const {db,session,mutate,toast}=useStore(),router=useRouter();
 const [bookingId,setBookingId]=useState(""),[rating,setRating]=useState(5);
 useEffect(()=>{setBookingId(queryParam("don"));},[]);
 const eligible=db.bookings.filter(b=>b.personId===session?.personId&&b.status==="completed"&&!b.reviewId);
 const b=eligible.find(b=>b.id===bookingId)||eligible[0];
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!b){toast("Đơn không đủ điều kiện đánh giá.","bad");return;}
  const f=new FormData(e.currentTarget),comment=String(f.get("comment")||"").trim();
  const attachments=f.getAll("images").filter(x=>x instanceof File&&x.size>0) as File[];
  if(!comment){toast("Vui lòng nhập nội dung đánh giá.","bad");return;}
  if(attachments.length>5||attachments.some(x=>!isImage(x))){toast("Chỉ nhận tối đa 5 ảnh JPG/PNG dưới 5MB mỗi ảnh.","bad");return;}
  const review:Review={id:makeId("RV"),bookingId:b.id,personId:b.personId,stars:rating,comment,images:attachments.map(f=>f.name),reply:""};
  mutate(d=>({...d,reviews:[review,...d.reviews],bookings:d.bookings.map(x=>x.id===b.id?{...x,reviewId:review.id}:x)}));
  toast("Cảm ơn bạn đã đánh giá chuyến đi.");router.push("/customer/don-thue");
 }
 return <div className="container public-page"><Heading eyebrow="CHẤT LƯỢNG DỊCH VỤ" title="Đánh giá & phản hồi chuyến đi" desc="Chỉ những đơn đã hoàn thành và chưa có đánh giá mới được gửi phản hồi."/>
 <div className="content-grid"><Panel title="Gửi đánh giá">{!b?<Empty title="Chưa có chuyến đi đủ điều kiện" desc="Hoàn thành thủ tục trả xe trước khi đánh giá."/>:<form onSubmit={submit}><label className="field"><span>Chuyến đi</span><select value={b.id} onChange={e=>setBookingId(e.target.value)}>{eligible.map(x=><option value={x.id} key={x.id}>{x.id} · {db.vehicles.find(v=>v.id===x.vehicleId)?.name}</option>)}</select></label>
 <div className="field"><span>Mức độ hài lòng</span><div className="stars">{[1,2,3,4,5].map(n=><button type="button" key={n} onClick={()=>setRating(n)} aria-label={`${n} sao`}><Star size={30} color="#E8A72D" fill={n<=rating?"#E8A72D":"none"}/></button>)}</div></div>
 <Textarea name="comment" label="Nội dung nhận xét" required/><Upload name="images" label="Ảnh trải nghiệm (tối đa 5)" multiple/><FormActions label="Gửi đánh giá"/></form>}</Panel>
 <Panel title="Quy định phản hồi"><Notice>Đánh giá được gửi đến Quản lý chi nhánh. Không thể đánh giá lại cùng một đơn thuê.</Notice><p>Số sao từ 1–5. Hình ảnh hỗ trợ JPG/PNG, tối đa 5 ảnh.</p></Panel></div></div>;
}
