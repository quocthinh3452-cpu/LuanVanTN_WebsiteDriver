"use client";
import type {FormEvent} from "react";
import {useScope,str} from "../shared/helpers";
import {Panel,Field,Empty,FormActions,FormPopup} from "../shared/UI";
import {phoneValid} from "@/lib/rules";

export function ManagerBranch(){
 const {db,branchId,mutate,toast}=useScope("manager");
 const branch=db.branches.find(b=>b.id===branchId);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const form=e.currentTarget;
  const f=new FormData(e.currentTarget);
  const name=str(f,"name"),hours=str(f,"hours"),phone=str(f,"phone"),address=str(f,"address");
  if(!name||!hours||!phoneValid(phone)||!address){
   toast("Thiếu tên, địa chỉ, giờ mở cửa hoặc điện thoại sai định dạng.","bad");
   return;
  }
  // Dùng ID thuộc phạm vi Manager (string), không giữ tham chiếu branch có thể undefined trong callback.
  if(!await mutate(d=>({
   ...d,
   branches:d.branches.map(b=>
    b.id===branchId?{...b,name,phone,address,hours}:b
   )
  })))return;
  toast("Đã cập nhật thông tin chi nhánh.");
 }
 // Đặt kiểm tra tồn tại ngay trước khi render để TypeScript thu hẹp kiểu đúng.
 if(!branch)return <Empty title="Không tìm thấy chi nhánh"/>;
 return <div className="content-grid">
  <Panel title="Thông tin chi nhánh phụ trách"><FormPopup title="Chỉnh sửa thông tin chi nhánh" trigger="Chỉnh sửa chi nhánh" description="Thông tin chi nhánh được chỉnh sửa trong popup.">
   <form key={branch.id} onSubmit={submit} className="form-grid">
    <Field name="name" label="Tên chi nhánh" defaultValue={branch.name} required/>
    <Field name="phone" label="Hotline" defaultValue={branch.phone} required/>
    <Field name="address" label="Địa chỉ" defaultValue={branch.address} required/>
    <Field name="hours" label="Giờ hoạt động" defaultValue={branch.hours} required/>
    <FormActions label="Cập nhật chi nhánh"/>
   </form>
  </FormPopup></Panel>
  <Panel title="Phạm vi quản lý">
   <p>Quản lý chỉ chỉnh sửa thông tin bãi được phân công. Việc mở/tạm ngừng bãi do Admin thực hiện.</p>
   <div className="spec-grid">
    <div><span>Mã bãi</span><b>{branch.id}</b></div>
    <div><span>Trạng thái</span><b>{branch.active?"Hoạt động":"Tạm ngưng"}</b></div>
   </div>
  </Panel>
 </div>;
}
