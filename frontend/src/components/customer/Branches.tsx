"use client";
import {useStore} from "../shared/Store";
import {Heading,Panel,Button} from "../shared/UI";
import {useRouter} from "next/navigation";
import {MapPin,Phone} from "lucide-react";

export function Branches(){
 const {db}=useStore(),router=useRouter();
 return <div className="container public-page"><Heading eyebrow="MẠNG LƯỚI TN DRIVE" title="Hệ thống chi nhánh" desc="Thông tin địa chỉ và số xe tại từng bãi xe."/>
 <div className="branch-grid">{db.branches.filter(b=>b.active).map((b,i)=><Panel key={b.id}><div className="branch-visual"><MapPin size={32}/><span>{(i+1).toString().padStart(2,"0")}</span></div><h2>{b.name}</h2><p><MapPin size={16}/> {b.address}</p><p><Phone size={16}/> {b.phone} · {b.hours}</p><p>{db.vehicles.filter(v=>v.branchId===b.id&&v.status==="ready").length} xe đang sẵn sàng tại bãi (chưa xét lịch thuê).</p><div className="button-row"><a className="btn btn-secondary" href={b.mapsUrl} target="_blank" rel="noreferrer">Xem Google Maps</a><Button onClick={()=>router.push("/customer/tim-xe?branch="+b.id)}>Tìm xe ở đây</Button></div></Panel>)}</div></div>;
}
