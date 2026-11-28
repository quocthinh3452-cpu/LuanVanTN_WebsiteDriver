"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState} from "react";
import type {Booking} from "@/lib/types";
import {useStore} from "../shared/Store";
import {Heading,Panel,Button,Notice,DataTable,BookingBadge,Pill,ActionIcon,Modal} from "../shared/UI";
import {downloadText} from "../shared/helpers";
import {dt,money,nowValue} from "@/lib/rules";

export function History(){
 const {db,session,toast,mutate}=useStore(),router=useRouter();
 const mine=db.bookings.filter(b=>b.personId===session?.personId);
 const [cancelId,setCancelId]=useState<string|null>(null);
 const cancelBooking=mine.find(b=>b.id===cancelId);
 const canCancel=(b:Booking)=>["deposited","kyc-approved"].includes(b.status);
 function contract(b:Booking){
  const v=db.vehicles.find(v=>v.id===b.vehicleId);
  const content=`HỢP ĐỒNG THUÊ XE - BẢN XEM THỬ TN DRIVE\nMã đơn: ${b.id}\nNgười thuê: ${b.name}\nĐiện thoại: ${b.phone}\nXe: ${v?.name} - ${v?.plate}\nNhận xe: ${dt(b.start)}\nTrả xe: ${dt(b.end)}\nTiền thuê: ${money(b.total)}\nCọc đã ghi nhận: ${money(b.deposit)}\nTrạng thái: ${b.status}\n\nĐây là tài liệu mô phỏng, không có giá trị pháp lý.`;
  downloadText("hop-dong-demo-"+b.id+".txt",content);
 }
 function confirmCancel(){
  if(!cancelBooking)return;
  mutate(d=>({...d,bookings:d.bookings.map(x=>x.id===cancelBooking.id?{...x,status:"cancelled" as const,refund:0,forfeitedDeposit:x.deposit,cancelledAt:nowValue()}:x)}));
  toast("Đã hủy đơn. Theo chính sách demo, tiền cọc bị mất 100% theo hợp đồng.","bad");
  setCancelId(null);
 }
 return <div className="container public-page"><Heading eyebrow="TÀI KHOẢN" title="Đơn thuê của tôi" desc="Theo dõi tiền cọc, số còn lại và các trạng thái của từng chuyến đi." actions={<Link className="btn" href="/customer/tim-xe">Đặt xe mới</Link>}/>
 {!session?<Panel><Notice type="warning">Đăng nhập để xem lịch sử đơn.</Notice><Link className="btn" href="/customer/dang-nhap">Đăng nhập</Link></Panel>:<><Panel title={`Lịch sử đơn thuê (${mine.length})`}>
 <Notice type="warning">Khách chỉ được hủy đơn khi đã đặt cọc nhưng chưa nhận xe. Khi xác nhận hủy, hệ thống ghi nhận <b>mất 100% tiền cọc</b> theo hợp đồng demo.</Notice>
 <DataTable headers={["Mã đơn / xe","Lịch nhận – trả","Tổng tiền","Đã cọc 30%","Còn lại 70%","Trạng thái","Thao tác"]} rows={mine.map(b=>[
 <div key={b.id}><b>{b.id}</b><div>{db.vehicles.find(v=>v.id===b.vehicleId)?.name}</div></div>,
 <div key={b.id}>{dt(b.start)}<br/>{dt(b.end)}</div>,money(b.total),money(b.status==="holding"?0:b.status==="cancelled"?(b.forfeitedDeposit||0):b.deposit),money(b.status==="cancelled"?0:b.balance),<BookingBadge key={b.id} booking={b}/>,
 <div className="row-actions" key={b.id}>
 {b.status==="completed"&&b.fineReview?.state==="dang_theo_doi"&&<Pill tone="orange">Hậu kiểm đang theo dõi</Pill>}
 {b.status==="holding"&&<ActionIcon action="check" label="Thanh toán cọc" onClick={()=>router.push("/customer/thanh-toan-coc?don="+b.id)}/>}
 {canCancel(b)&&<ActionIcon action="cancel" destructive label="Hủy đơn (mất 100% cọc theo hợp đồng)" onClick={()=>setCancelId(b.id)}/>}
 {["deposited","kyc-approved","rented","completed"].includes(b.status)&&<ActionIcon action="download" label="Tải hợp đồng demo" onClick={()=>contract(b)}/>}
 {b.status==="cancelled"&&!!b.forfeitedDeposit&&<span className="muted">Mất cọc {money(b.forfeitedDeposit)}</span>}
 {b.status==="completed"&&!b.reviewId&&<ActionIcon action="review" label="Đánh giá chuyến thuê" onClick={()=>router.push("/customer/danh-gia?don="+b.id)}/>}
 {b.status==="completed"&&b.reviewId&&<Pill tone="green">Đã đánh giá</Pill>}
 </div>])}/>
 </Panel>
 {cancelBooking&&<Modal title="Xác nhận hủy đơn thuê" onClose={()=>setCancelId(null)}><div className="modal-body"><Notice type="warning">Nếu tiếp tục hủy đơn <b>{cancelBooking.id}</b>, bạn sẽ <b>mất 100% tiền cọc {money(cancelBooking.deposit)}</b> theo điều khoản hợp đồng demo.</Notice><p>Thao tác này chỉ áp dụng khi đơn đã đặt cọc nhưng chưa nhận xe.</p><div className="form-actions"><Button secondary onClick={()=>setCancelId(null)}>Quay lại</Button><Button onClick={confirmCancel}>Xác nhận hủy đơn</Button></div></div></Modal>}</>}
 </div>;
}
