"use client";
import Link from "next/link";
import {useState,type FormEvent} from "react";
import {UserRound} from "lucide-react";
import type {Kyc} from "@/lib/types";
import {useStore} from "../shared/Store";
import {Heading,Panel,Notice,Pill,Field,Select,Upload,FormActions,FormPopup} from "../shared/UI";
import {getPhoto,isImage,makeId,kycStatus} from "@/lib/rules";

export function KycProfile(){
 const {db,session,mutate,toast}=useStore(),person=db.people.find(p=>p.id===session?.personId&&p.role==="customer");
 const kyc=db.kycs.find(x=>x.personId===person?.id);
 if(!person)return <div className="container public-page"><Heading title="Hồ sơ & KYC"/><Panel><Notice type="warning">Bạn cần đăng nhập để cập nhật và gửi hồ sơ xác minh.</Notice><Link className="btn" href="/customer/dang-nhap">Đăng nhập</Link></Panel></div>;
 const currentPersonId=person.id,currentPhone=person.phone;
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),ccid=String(f.get("ccid")||""),license=String(f.get("license")||""),className=String(f.get("class")||""),expiry=String(f.get("expiry")||"");
  const ccPhoto=getPhoto(f,"ccPhoto"),gpPhoto=getPhoto(f,"gpPhoto");
  if(!/^\d{12}$/.test(ccid)||!license.trim()||!className||new Date(expiry).getTime()<Date.now()){toast("CCCD phải đủ 12 số, GPLX và ngày hết hạn phải hợp lệ.","bad");return;}
  if(!isImage(ccPhoto)||!isImage(gpPhoto)){toast("Ảnh CCCD/GPLX phải là JPG/PNG và dưới 5MB.","bad");return;}
  const item:Kyc={id:kyc?.id||makeId("KYC"),personId:currentPersonId,phone:currentPhone,ccidMasked:"********"+ccid.slice(-4),licenseMasked:"******"+license.slice(-4),licenseClass:className,expiresAt:expiry,ccidPhoto:ccPhoto!.name,licensePhoto:gpPhoto!.name,status:"pending"};
  mutate(d=>({...d,kycs:[...d.kycs.filter(x=>x.personId!==currentPersonId),item]}));toast("Đã gửi hồ sơ KYC, chờ nhân viên thẩm định.");
  e.currentTarget.reset();
 }
 return <div className="container public-page"><Heading eyebrow="TÀI KHOẢN KHÁCH HÀNG" title="Thông tin cá nhân & KYC" desc="Tải giấy tờ thật khi dùng hệ thống chính thức. Bản demo chỉ ghi nhận tên tệp và số giấy tờ đã che."/>
 <div className="content-grid"><Panel title="Gửi hồ sơ xác minh"><div className="status-row"><span>Trạng thái hồ sơ:</span><Pill tone={kyc?.status==="approved"?"green":kyc?.status==="rejected"?"red":"orange"}>{kyc?kycStatus[kyc.status]:"Chưa gửi"}</Pill></div>{kyc?.reason&&<Notice type="warning">Lý do từ chối: {kyc.reason}</Notice>}
 <FormPopup title="Gửi hồ sơ xác minh KYC" trigger={kyc?"Cập nhật hồ sơ KYC":"Tải hồ sơ KYC"} description="Nhập CCCD, GPLX và hai ảnh giấy tờ để nhân viên thẩm định."><form onSubmit={submit} className="form-grid"><Field label="Họ và tên" name="name" defaultValue={person.name} readOnly/><Field label="Số điện thoại" name="phone" defaultValue={person.phone} readOnly/><Field name="ccid" label="Số CCCD" required/><Field name="license" label="Số GPLX" required/><Select name="class" label="Hạng GPLX" required options={["B","B1","C","D"].map(x=>({value:x,label:"Hạng "+x}))}/><Field name="expiry" label="Ngày hết hạn GPLX" type="date" required/><Upload name="ccPhoto" label="Ảnh CCCD" required/><Upload name="gpPhoto" label="Ảnh GPLX" required/><FormActions label="Gửi thẩm định KYC"/></form></FormPopup></Panel>
 <div><Panel title="Thông tin tài khoản"><div className="account-info"><div className="big-avatar"><UserRound size={35}/></div><h3>{person.name}</h3><p>{person.phone}</p>{person.email&&<p>{person.email}</p>}</div>{kyc&&<div className="spec-grid slim"><div><span>CCCD</span><b>{kyc.ccidMasked}</b></div><div><span>GPLX</span><b>{kyc.licenseMasked}</b></div></div>}</Panel><Notice>Khách hàng chỉ được nhận xe sau khi nhân viên duyệt KYC. File ảnh không được lưu thật trong localStorage demo.</Notice></div></div></div>;
}
