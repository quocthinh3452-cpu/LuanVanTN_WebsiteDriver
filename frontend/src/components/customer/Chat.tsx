"use client";
import {useState} from "react";
import {ArrowRight,Send,MessageCircle} from "lucide-react";
import {useStore} from "../shared/Store";
import {Heading,Panel,Pill} from "../shared/UI";
import {money} from "@/lib/rules";

export function Chat(){
 const {db}=useStore(),[text,setText]=useState(""),[messages,setMessages]=useState<{who:"bot"|"me";message:string}[]>([{who:"bot",message:"Xin chào! Mình có thể gợi ý xe theo số chỗ, ngân sách và chi nhánh. Đây là trợ lý mô phỏng, chưa kết nối Gemini."}]);
 const reply=(q:string)=>{
  const norm=q.toLowerCase();
  if(!db.ai.enabled)return "Chatbot đang tạm ngưng. Bạn vui lòng liên hệ chi nhánh.";
  if(!/xe|thuê|7 chỗ|5 chỗ|sedan|suv|giá|cọc|giấy tờ|gplx|cccd|chuyến|chi nhánh|đặt/.test(norm))return "Mình chỉ tư vấn về thuê xe TN DRIVE. Bạn có thể hỏi loại xe, giá hoặc thủ tục đặt xe.";
  if(/cọc|thanh toán/.test(norm))return "TN DRIVE yêu cầu cọc trước 30% trong thời gian giữ chỗ, 70% còn lại được thu khi bàn giao xe.";
  if(/giấy tờ|gplx|cccd/.test(norm))return "Bạn cần hồ sơ CCCD và GPLX để nhân viên duyệt KYC trước khi nhận xe.";
  let candidates=db.vehicles.filter(v=>v.status==="ready"&&db.branches.find(b=>b.id===v.branchId)?.active);
  if(norm.includes("7 chỗ"))candidates=candidates.filter(v=>v.seats===7);
  if(norm.includes("5 chỗ"))candidates=candidates.filter(v=>v.seats===5);
  if(norm.includes("dưới 1 triệu"))candidates=candidates.filter(v=>v.pricePerDay<1000000);
  return candidates.length?"Gợi ý tham khảo: "+candidates.slice(0,3).map(v=>v.name+" ("+money(v.pricePerDay)+"/ngày)").join("; ")+". Hãy vào 'Tìm xe' để kiểm tra lịch trống trước khi đặt.":"Chưa có xe phù hợp bộ lọc. Hãy thử ngân sách hoặc số chỗ khác.";
 };
 function send(q=text){if(!q.trim())return;setMessages(a=>[...a,{who:"me",message:q},{who:"bot",message:reply(q)}]);setText("");}
 return <div className="container public-page"><Heading eyebrow="HỖ TRỢ KHÁCH HÀNG" title="Trợ lý tư vấn TN DRIVE" desc="Mô phỏng tư vấn xe theo từ khóa; bản thực tế sẽ gọi Gemini API từ backend."/>
 <div className="content-grid"><Panel className="chat-panel"><div className="chat-head"><MessageCircle size={20}/><b>TN DRIVE Assistant</b><Pill tone="blue">Bản demo</Pill></div><div className="chat-messages">{messages.map((m,i)=><div key={i} className={"chat-bubble "+m.who}>{m.message}</div>)}</div><form className="chat-input" onSubmit={e=>{e.preventDefault();send();}}><input value={text} onChange={e=>setText(e.target.value)} placeholder="Ví dụ: Tôi cần xe 7 chỗ dưới 1 triệu"/><button className="btn" type="submit"><Send size={17}/></button></form></Panel>
 <Panel title="Gợi ý câu hỏi"><div className="faq-buttons">{["Có xe 7 chỗ dưới 1 triệu không?","Cọc bao nhiêu phần trăm?","Cần giấy tờ gì để thuê xe?","Tôi muốn thuê xe 5 chỗ"].map(x=><button key={x} onClick={()=>send(x)}>{x}<ArrowRight size={16}/></button>)}</div></Panel></div></div>;
}
