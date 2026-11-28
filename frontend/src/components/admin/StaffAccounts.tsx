"use client";
import type {FormEvent} from "react";
import type {Person,Role} from "@/lib/types";
import {useScope,str,opt} from "../shared/helpers";
import {Panel,Field,Select,Notice,Pill,DataTable,FormActions,FormPopup,ActionIcon} from "../shared/UI";
import {emailValid,makeId,nowValue,phoneValid} from "@/lib/rules";

export function StaffAccounts(){
 const {db,mutate,toast}=useScope("admin");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),name=str(f,"name"),email=str(f,"email"),phone=str(f,"phone"),role=str(f,"role") as Role,branchId=str(f,"branch");
  if(!name||!emailValid(email)||!phoneValid(phone)){toast("Họ tên, email hoặc số điện thoại sai định dạng.","bad");return;}
  if(db.people.some(p=>p.email.toLowerCase()===email.toLowerCase()||p.phone===phone)){toast("Email hoặc số điện thoại đã tồn tại.","bad");return;}
  const password=Math.random().toString(36).slice(2,10).toUpperCase(),person:Person={id:makeId("ACC"),name,email,phone,password,role,branchId,active:true,createdAt:nowValue(),licenseClass:role==="staff"?"B":undefined};
  mutate(d=>({...d,people:[person,...d.people]}));toast("Đã cấp tài khoản demo. Không gửi email thật.");alert("MẬT KHẨU DEMO CỦA "+name+": "+password+"\nHãy lưu để đăng nhập thử. Chưa có dịch vụ email.");
  e.currentTarget.reset();
 }
 function toggle(p:Person){
  if(p.role==="admin"){toast("Không khóa Admin trong giao diện demo.","bad");return;}
  mutate(d=>({...d,people:d.people.map(x=>x.id===p.id?{...x,active:!x.active}:x)}));toast(p.active?"Đã khóa tài khoản (demo).":"Đã mở tài khoản.");
 }
 return <><Panel title="Tài khoản nội bộ"><DataTable headers={["Nhân sự","Email","SĐT","Vai trò","Chi nhánh","Trạng thái","Thao tác"]} rows={db.people.filter(p=>p.role!=="customer").map(p=>[
 <b key={p.id}>{p.name}</b>,p.email,p.phone,p.role.toUpperCase(),db.branches.find(b=>b.id===p.branchId)?.name||"—",<Pill key={p.id} tone={p.active?"green":"red"}>{p.active?"Hoạt động":"Đã khóa"}</Pill>,
 <ActionIcon key={p.id} action={p.active?"lock":"unlock"} label={p.active?"Khóa tài khoản":"Mở tài khoản"} disabled={p.role==="admin"} onClick={()=>toggle(p)}/>])}/></Panel>
 <div className="content-grid"><Panel title="Cấp phát tài khoản nhân sự"><FormPopup title="Tạo tài khoản nhân viên / quản lý" trigger="Thêm nhân sự" description="Chọn vai trò và chi nhánh cho tài khoản mới."><form onSubmit={submit} className="form-grid"><Field name="name" label="Họ và tên" required/><Field name="email" label="Email" type="email" required/><Field name="phone" label="Số điện thoại" required/><Select name="role" label="Vai trò" options={[{value:"staff",label:"Nhân viên"},{value:"manager",label:"Quản lý"}]}/><Select name="branch" label="Chi nhánh" options={opt(db.branches.filter(b=>b.active))}/><FormActions label="Cấp phát tài khoản"/></form></FormPopup></Panel>
 <Panel title="Phân quyền tài khoản"><Notice>Phân quyền demo theo vai trò và chi nhánh. Mật khẩu mới được hiển thị cho người thao tác, không gửi email thật.</Notice><p>Triển khai chính thức cần hash mật khẩu, xác thực server, quản lý phiên và vô hiệu hóa session khi khóa tài khoản.</p></Panel></div></>;
}
