"use client";
import {useState,type FormEvent} from "react";
import {tnDriveApi} from "@/lib/api";
import {useStore} from "../shared/Store";
import type {Person,Role} from "@/lib/types";
import {useScope,str,opt} from "../shared/helpers";
import {Button,Modal,Panel,Field,Select,Notice,Pill,DataTable,FormActions,FormPopup,ActionIcon} from "../shared/UI";
import {emailValid,makeId,nowValue,phoneValid} from "@/lib/rules";

export function StaffAccounts(){
 const {db,mutate,toast}=useScope("admin");
 const [editing,setEditing]=useState<Person|null>(null);
 const {authHeader}=useStore();
 const [revealed,setRevealed]=useState<{name:string;password:string}|null>(null);
 const [revealBusy,setRevealBusy]=useState(false);
 async function reveal(p:Person){
  if(!authHeader||revealBusy)return;
  setRevealBusy(true);setRevealed(null);
  try{
   const value=await tnDriveApi.initialPassword(authHeader,Number(p.id.replace(/^u/,"")));
   setRevealed({name:p.name,password:value.password});
  }catch(e){toast(e instanceof Error?e.message:"Không thể xem mật khẩu tạm","bad");}
  finally{setRevealBusy(false);}
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;const f=new FormData(e.currentTarget),name=str(f,"name"),email="",phone=str(f,"phone"),role=str(f,"role") as Role,branchId=str(f,"branch");
  if(!name||!phoneValid(phone)){toast("Họ tên hoặc số điện thoại sai định dạng.","bad");return;}
  if(db.people.some(p=>p.phone===phone)){toast("Số điện thoại đã tồn tại.","bad");return;}
  const password=Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,"0")).join(""),person:Person={id:makeId("ACC"),name,email,phone,password,role,branchId,active:true,createdAt:nowValue(),licenseClass:role==="staff"?str(f,"licenseClass"):undefined};
  if(!await mutate(d=>({...d,people:[person,...d.people]})))return;toast("Đã cấp tài khoản nội bộ.");alert("MẬT KHẨU TẠM CỦA "+name+": "+password+"\nGửi riêng cho nhân sự và yêu cầu đổi mật khẩu.");
  form.reset();
 }
 async function toggle(p:Person){
  if(p.role==="admin"){toast("Không thể khóa tài khoản quản trị tại đây.","bad");return;}
  if(!await mutate(d=>({...d,people:d.people.map(x=>x.id===p.id?{...x,active:!x.active}:x)})))return;toast(p.active?"Đã khóa tài khoản.":"Đã mở tài khoản.");
 }
 async function edit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!editing)return;const f=new FormData(e.currentTarget);const next={...editing,name:str(f,"name"),role:str(f,"role") as Role,branchId:str(f,"branch"),licenseClass:str(f,"licenseClass")};if(await mutate(d=>({...d,people:d.people.map(x=>x.id===next.id?next:x)}))){toast("Đã cập nhật nhân sự.");setEditing(null);}}
 return <><Panel title="Tài khoản nội bộ"><DataTable headers={["Nhân sự","Email","SĐT","Vai trò","Chi nhánh","Trạng thái","Mật khẩu cấp ban đầu","Thao tác"]} rows={db.people.filter(p=>p.role!=="customer").map(p=>[
 <b key={p.id}>{p.name}</b>,p.email,p.phone,p.role.toUpperCase(),db.branches.find(b=>b.id===p.branchId)?.name||"—",<Pill key={p.id} tone={p.active?"green":"red"}>{p.active?"Hoạt động":"Đã khóa"}</Pill>,
 p.role==="admin"?"—":p.hasInitialPassword?"Có thể xem":"Không khả dụng",
 <div key={p.id} className="row-actions">{p.hasInitialPassword&&<ActionIcon action="view" label="Xem mật khẩu cấp ban đầu" disabled={revealBusy} onClick={()=>reveal(p)}/>}<ActionIcon action="edit" label="Sửa nhân sự" disabled={p.role==="admin"} onClick={()=>setEditing(p)}/><ActionIcon action={p.active?"lock":"unlock"} label={p.active?"Khóa tài khoản":"Mở tài khoản"} disabled={p.role==="admin"} onClick={()=>toggle(p)}/></div>])}/></Panel>
 <div className="content-grid"><Panel title="Cấp phát tài khoản nhân sự"><FormPopup title="Tạo tài khoản nhân viên / quản lý" trigger="Thêm nhân sự" description="Chọn vai trò và chi nhánh cho tài khoản mới."><form onSubmit={submit} className="form-grid"><Field name="name" label="Họ và tên" required/><Field name="licenseClass" label="Hạng GPLX đã xác minh (nếu là tài xế)"/><Field name="phone" label="Số điện thoại" required/><Select name="role" label="Vai trò" options={[{value:"staff",label:"Nhân viên"},{value:"manager",label:"Quản lý"}]}/><Select name="branch" label="Chi nhánh" options={opt(db.branches.filter(b=>b.active))}/><FormActions label="Cấp phát tài khoản"/></form></FormPopup></Panel>
 <Panel title="Phân quyền tài khoản"><Notice>Admin chỉ xem được mật khẩu cấp ban đầu nếu nhân sự chưa đổi. Mật khẩu cá nhân không thể xem lại.</Notice><p>Tài khoản bị khóa không thể đăng nhập.</p></Panel></div>{revealed&&<Modal title={"Mật khẩu cấp ban đầu: "+revealed.name} onClose={()=>setRevealed(null)}><p><code>{revealed.password}</code></p><Notice type="warning">Chỉ gửi riêng cho nhân sự, không chia sẻ công khai.</Notice><Button onClick={()=>setRevealed(null)}>Đóng</Button></Modal>}{editing&&<Modal title="Cập nhật tài khoản nội bộ" onClose={()=>setEditing(null)}><form onSubmit={edit} className="form-grid"><Field name="name" label="Họ tên" defaultValue={editing.name} required/><Select name="role" label="Vai trò" defaultValue={editing.role} options={[{value:"staff",label:"Nhân viên"},{value:"manager",label:"Quản lý"}]}/><Select name="branch" label="Chi nhánh" defaultValue={editing.branchId} options={opt(db.branches)}/><Field name="licenseClass" label="GPLX đã xác minh" defaultValue={editing.licenseClass}/><Button type="submit">Lưu thay đổi</Button></form></Modal>}</>;
}
