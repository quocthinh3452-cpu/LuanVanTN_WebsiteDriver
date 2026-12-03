"use client";
import type {FormEvent} from "react";
import {useScope,str} from "../shared/helpers";
import {Panel,Select,Textarea,Notice,FormActions,FormPopup} from "../shared/UI";

export function AIConfig(){
 const {db,mutate,toast}=useScope("admin");
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;const f=new FormData(e.currentTarget),model=str(f,"model"),prompt=str(f,"prompt"),enabled=f.get("enabled")==="on";
  if(prompt.length<30){toast("System Prompt cần nội dung đủ rõ (tối thiểu 30 ký tự).","bad");return;}
  if(!await mutate(d=>({...d,ai:{model,prompt,enabled}})))return;toast("Đã lưu cấu hình trợ lý tư vấn.");
 }
 return <div className="content-grid"><Panel title="Kịch bản tư vấn"><FormPopup title="Cấu hình trợ lý AI" trigger="Sửa kịch bản Chatbot" description="Thay đổi model và nội dung tư vấn từ một cửa sổ riêng."><form onSubmit={submit}><Select name="model" label="Chế độ tư vấn" defaultValue={db.ai.model} options={[{value:"gemini-demo",label:"Gemini (chưa khả dụng)"},{value:"rule-based",label:"Trả lời theo từ khóa"}]}/><Textarea name="prompt" label="System Prompt / Định hướng nội dung" required defaultValue={db.ai.prompt}/><label className="check-field"><input name="enabled" type="checkbox" defaultChecked={db.ai.enabled}/> Bật chatbot khách hàng</label><FormActions label="Lưu cấu hình"/></form></FormPopup></Panel>
 <Panel title="Trạng thái trợ lý tư vấn"><Notice>Hiện hỗ trợ tư vấn theo từ khóa. Kết nối Gemini chưa khả dụng.</Notice></Panel></div>;
}
