"use client";
import type {FormEvent} from "react";
import {useScope,str} from "../shared/helpers";
import {Panel,Field,FormActions,FormPopup} from "../shared/UI";
import {emailValid,phoneValid} from "@/lib/rules";

export function StaffProfile(){
 const {db,session,mutate,toast}=useScope("staff");
 const person=db.people.find(p=>p.id===session?.personId&&p.role==="staff")||db.people.find(p=>p.id==="s1")!;
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),phone=str(f,"phone"),email=str(f,"email"),oldPass=str(f,"oldPass"),newPass=str(f,"newPass");
  if(!phoneValid(phone)||!emailValid(email)){toast("Email hoặc điện thoại sai định dạng.","bad");return;}
  if(db.people.some(p=>p.id!==person.id&&(p.phone===phone||p.email===email))){toast("Trùng email hoặc số điện thoại.","bad");return;}
  if(newPass&&(oldPass!==person.password||newPass.length<6)){toast("Mật khẩu cũ sai hoặc mật khẩu mới dưới 6 ký tự.","bad");return;}
  mutate(d=>({...d,people:d.people.map(p=>p.id===person.id?{...p,phone,email,password:newPass||p.password}:p)}));toast("Đã cập nhật hồ sơ nhân viên.");
 }
 return <div className="content-grid"><Panel title="Hồ sơ nhân viên"><FormPopup title="Chỉnh sửa hồ sơ nhân viên" trigger="Chỉnh sửa hồ sơ" description="Thông tin liên lạc và mật khẩu được cập nhật trong popup."><form onSubmit={submit} className="form-grid"><Field name="name" label="Họ tên" defaultValue={person.name} readOnly/><Field name="phone" label="Số điện thoại" defaultValue={person.phone} required/><Field name="email" label="Email" type="email" defaultValue={person.email} required/><Field name="oldPass" label="Mật khẩu cũ" type="password"/><Field name="newPass" label="Mật khẩu mới (nếu đổi)" type="password"/><FormActions label="Lưu hồ sơ"/></form></FormPopup></Panel><Panel title="Thông tin công việc"><div className="spec-grid"><div><span>Chi nhánh</span><b>{db.branches.find(b=>b.id===person.branchId)?.name}</b></div><div><span>Vai trò</span><b>Nhân viên vận hành</b></div></div></Panel></div>;
}
