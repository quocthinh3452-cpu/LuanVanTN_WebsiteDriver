"use client";
import {useState,useEffect} from "react";
import {useRouter} from "next/navigation";
import {ArrowRight} from "lucide-react";
import Link from "next/link";
import {useStore} from "../shared/Store";
import {Heading,Panel,Button,Pill} from "../shared/UI";
import {futureHours} from "../shared/time";
import {queryParam} from "../shared/helpers";
import {tnDriveApi} from "@/lib/api";
import {available,money,validRange} from "@/lib/rules";

export function DetailCar(){
 const {db,publicVehicles,catalogError}=useStore(),router=useRouter(),[id,setId]=useState("");
 useEffect(()=>{setId(queryParam("xe"));},[]);
 const v=publicVehicles?.find(v=>v.id===id),branch=db.branches.find(b=>b.id===v?.branchId);
 const [start,setStart]=useState(futureHours(24)),[end,setEnd]=useState(futureHours(72));
 useEffect(()=>{if(queryParam("start"))setStart(queryParam("start"));if(queryParam("end"))setEnd(queryParam("end"));},[]);
 const [avail,setAvail]=useState(false),[checking,setChecking]=useState(false);
 useEffect(()=>{let live=true;setAvail(false);setChecking(false);if(!v||!validRange(start,end))return;setChecking(true);tnDriveApi.availableVehicles(Number(v.branchId.slice(1)),start,end).then(rows=>{if(live)setAvail(rows.some(r=>`v${r.id}`===id));}).catch(()=>{}).finally(()=>{if(live)setChecking(false);});return()=>{live=false;};},[id,v?.branchId,start,end]);
 if(!v)return <div className="container public-page"><Panel><p>{catalogError||(!publicVehicles?"Đang tải phương tiện...":"Không tìm thấy phương tiện này.")}</p><Link href="/customer/tim-xe">Quay lại tìm xe</Link></Panel></div>;

 return <div className="container public-page"><Heading eyebrow="THÔNG TIN PHƯƠNG TIỆN" title={v.name} desc={`${v.brand} · ${v.category} · ${v.seats} chỗ · ${v.plate}`}/>
 <div className="detail-grid"><div><div className="detail-photo">{v.image?.trim()?<img src={v.image} alt={"Ảnh xe "+v.name}/>:<div className="vehicle-photo-empty">Chưa có ảnh xe</div>}</div><Panel title="Thông số và dịch vụ"><div className="spec-grid"><div><span>Biển số</span><b>{v.plate}</b></div><div><span>Số chỗ</span><b>{v.seats} chỗ</b></div><div><span>Km hiện tại</span><b>{v.km.toLocaleString("vi-VN")} km</b></div><div><span>Bãi nhận</span><b>{branch?.name}</b></div></div></Panel></div>
 <Panel title="Đặt xe này"><div className="big-price">{money(v.pricePerDay)} <small>/ ngày</small></div><p>Kiểm tra ngày giờ trước khi giữ xe.</p><label className="field">Nhận xe<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label><label className="field">Trả xe<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></label>{checking?<Pill>Đang kiểm tra lịch...</Pill>:avail?<Pill tone="green">Xe trống trong khoảng đã chọn</Pill>:<Pill tone="orange">Không khả dụng trong khoảng đã chọn</Pill>}
 <div style={{marginTop:24}}><Button disabled={!avail} onClick={()=>router.push(`/customer/dat-xe?xe=${v.id}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)}>Tiếp tục đặt xe <ArrowRight size={16}/></Button></div><div className="spacer-sm"/><Link className="text-link" href={`/customer/dat-xe-nhanh?xe=${v.id}`}>Đặt nhanh (không cần tài khoản) →</Link></Panel></div></div>;
}
