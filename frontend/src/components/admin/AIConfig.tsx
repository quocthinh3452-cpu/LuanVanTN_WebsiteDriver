"use client";
import type {FormEvent} from "react";
import {useScope,str} from "../shared/helpers";
import {Panel,Select,Textarea,Notice,FormActions,FormPopup} from "../shared/UI";

export function AIConfig(){
 const {db,mutate,toast}=useScope("admin");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),model=str(f,"model"),prompt=str(f,"prompt"),enabled=f.get("enabled")==="on";
  if(prompt.length<30){toast("System Prompt cần nội dung đủ rõ (tối thiểu 30 ký tự).","bad");return;}
  mutate(d=>({...d,ai:{model,prompt,enabled}}));toast("Đã lưu kịch bản chatbot mô phỏng.");
 }
 return <div className="content-grid"><Panel title="Kịch bản tư vấn"><FormPopup title="Cấu hình trợ lý AI" trigger="Sửa kịch bản Chatbot" description="Thay đổi model và nội dung tư vấn từ một cửa sổ riêng."><form onSubmit={submit}><Select name="model" label="Mô hình (dự kiến)" defaultValue={db.ai.model} options={[{value:"gemini-demo",label:"Gemini (chưa kết nối)"},{value:"rule-based",label:"Trả lời theo từ khóa"}]}/><Textarea name="prompt" label="System Prompt / Định hướng nội dung" required defaultValue={db.ai.prompt}/><label className="check-field"><input name="enabled" type="checkbox" defaultChecked={db.ai.enabled}/> Bật chatbot khách hàng</label><FormActions label="Lưu kịch bản demo"/></form></FormPopup></Panel>
 <Panel title="Kết nối Gemini API"><Notice type="warning">Không nhập API Key thật vào frontend hay localStorage. Khóa phải lưu ở backend dưới dạng biến môi trường.</Notice><p>Vì chưa có backend, nút kiểm tra kết nối Gemini thật chưa được bật.</p><label className="field">API Key (quản lý tại backend)<input type="password" placeholder="••••••••••••••" disabled/></label></Panel></div>;
}
