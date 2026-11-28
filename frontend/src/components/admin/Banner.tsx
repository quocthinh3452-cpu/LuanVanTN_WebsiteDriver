"use client";
import Link from "next/link";
import type {FormEvent} from "react";
import {ArrowRight} from "lucide-react";
import {useScope,str} from "../shared/helpers";
import {Panel,Field,Textarea,FormActions,FormPopup} from "../shared/UI";

export function BannerView(){
 const {db,mutate,toast}=useScope("admin");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget),heading=str(f,"heading"),subtitle=str(f,"subtitle"),image=str(f,"image"),enabled=f.get("enabled")==="on";
  if(!heading||!subtitle||!/^https?:\/\//.test(image)){toast("Banner cần tiêu đề, mô tả và URL ảnh HTTP(S).","bad");return;}
  mutate(d=>({...d,banner:{heading,subtitle,image,enabled}}));toast("Banner trang chủ đã thay đổi.");
 }
 return <div className="content-grid"><Panel title="Chỉnh sửa banner trang chủ"><FormPopup title="Chỉnh sửa banner trang chủ" trigger="Chỉnh sửa banner" description="Quản trị hình ảnh và nội dung hiển thị trên website."><form onSubmit={submit}><Field name="heading" label="Tiêu đề banner" defaultValue={db.banner.heading} required/><Textarea name="subtitle" label="Thông điệp quảng cáo" defaultValue={db.banner.subtitle} required/><Field name="image" label="URL hình banner" defaultValue={db.banner.image} required/><label className="check-field"><input type="checkbox" name="enabled" defaultChecked={db.banner.enabled}/> Hiển thị chiến dịch trên trang chủ</label><FormActions label="Cập nhật trang chủ"/></form></FormPopup></Panel>
 <Panel title="Xem trước nội dung"><div className="banner-preview" style={{backgroundImage:`linear-gradient(115deg,#0d2e58c9,#1765d5ac),url('${db.banner.image}')`}}><span className="eyebrow">TN DRIVE</span><h2>{db.banner.heading}</h2><p>{db.banner.subtitle}</p></div><Link className="btn btn-secondary" href="/">Xem trang chủ <ArrowRight size={17}/></Link></Panel></div>;
}
