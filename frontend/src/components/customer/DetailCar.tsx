"use client";
import {useState,useEffect} from "react";
import {useRouter} from "next/navigation";
import {ArrowRight} from "lucide-react";
import Link from "next/link";
import {useStore} from "../shared/Store";
import {Heading,Panel,Button,Pill} from "../shared/UI";
import {futureHours} from "../shared/time";
import {queryParam} from "../shared/helpers";
import {available,money,validRange} from "@/lib/rules";

export function DetailCar(){
 const {db}=useStore(),router=useRouter(),[id,setId]=useState("v7");
 useEffect(()=>{setId(queryParam("xe")||"v7");},[]);
 const v=db.vehicles.find(v=>v.id===id)||db.vehicles[0],branch=db.branches.find(b=>b.id===v.branchId);
 const [start,setStart]=useState(futureHours(24)),[end,setEnd]=useState(futureHours(72));
 useEffect(()=>{if(queryParam("start"))setStart(queryParam("start"));if(queryParam("end"))setEnd(queryParam("end"));},[]);
 const avail=validRange(start,end)&&available(db,v,new Date(start).toISOString(),new Date(end).toISOString());
 return <div className="container public-page"><Heading eyebrow="THÔNG TIN PHƯƠNG TIỆN" title={v.name} desc={`${v.brand} · ${v.category} · ${v.seats} chỗ · ${v.plate}`}/>
 <div className="detail-grid"><div><div className="detail-photo"><img src={v.image} alt={"Ảnh minh họa "+v.name}/></div><Panel title="Thông số và dịch vụ"><div className="spec-grid"><div><span>Biển số</span><b>{v.plate}</b></div><div><span>Số chỗ</span><b>{v.seats} chỗ</b></div><div><span>Km hiện tại</span><b>{v.km.toLocaleString("vi-VN")} km</b></div><div><span>Bãi nhận</span><b>{branch?.name}</b></div></div></Panel></div>
 <Panel title="Đặt xe này"><div className="big-price">{money(v.pricePerDay)} <small>/ ngày</small></div><p>Kiểm tra ngày giờ trước khi giữ xe.</p><label className="field">Nhận xe<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)}/></label><label className="field">Trả xe<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)}/></label>{avail?<Pill tone="green">Xe trống trong khoảng đã chọn</Pill>:<Pill tone="orange">Không khả dụng trong khoảng đã chọn</Pill>}
 <div style={{marginTop:24}}><Button disabled={!avail} onClick={()=>router.push(`/customer/dat-xe?xe=${v.id}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)}>Tiếp tục đặt xe <ArrowRight size={16}/></Button></div><div className="spacer-sm"/><Link className="text-link" href={`/customer/dat-xe-nhanh?xe=${v.id}`}>Đặt nhanh (không cần tài khoản) →</Link></Panel></div></div>;
}
