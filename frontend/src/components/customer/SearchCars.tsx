"use client";
import {useState,useEffect,type FormEvent} from "react";
import {useRouter} from "next/navigation";
import {Search} from "lucide-react";
import {useStore} from "../shared/Store";
import {VehicleCard,Heading,Panel,Notice,Empty} from "../shared/UI";
import {futureHours} from "../shared/time";
import {available,days,validRange} from "@/lib/rules";

export function SearchCars(){
 const {db,toast}=useStore(),router=useRouter();
 const [branch,setBranch]=useState("b1"),[start,setStart]=useState(futureHours(24)),[end,setEnd]=useState(futureHours(72)),[brand,setBrand]=useState(""),[category,setCategory]=useState(""),[maxPrice,setMaxPrice]=useState(""),[searched,setSearched]=useState(false);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.get("branch"))setBranch(params.get("branch")!);if(params.get("start"))setStart(params.get("start")!);if(params.get("end"))setEnd(params.get("end")!);},[]);
 const okay=validRange(start,end);
 const cars=db.vehicles.filter(v=>v.branchId===branch&&(!brand||v.brand===brand)&&(!category||v.category===category)&&(!maxPrice||v.pricePerDay<=Number(maxPrice))&&okay&&available(db,v,new Date(start).toISOString(),new Date(end).toISOString()));
 function find(e:FormEvent){e.preventDefault();if(!validRange(start,end)){toast("Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.","bad");return;}setSearched(true);}
 function pick(id:string){router.push(`/customer/chi-tiet-xe?xe=${id}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);}
 return <div className="container public-page"><Heading eyebrow="DANH SÁCH XE KHẢ DỤNG" title="Tìm xe trống theo lịch" desc="Hệ thống loại trừ xe trùng lịch, đang bảo trì và đang chờ vệ sinh."/>
 <div className="search-layout"><Panel title="Tìm kiếm & bộ lọc"><form onSubmit={find} className="filter-form"><label className="field">Chi nhánh nhận xe<select value={branch} onChange={e=>setBranch(e.target.value)}>{db.branches.filter(b=>b.active).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
 <label className="field">Ngày giờ nhận<input type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} required/></label>
 <label className="field">Ngày giờ trả<input type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)} required/></label>
 <label className="field">Loại xe<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Tất cả</option>{Array.from(new Set(db.vehicles.map(v=>v.category))).map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="field">Hãng xe<select value={brand} onChange={e=>setBrand(e.target.value)}><option value="">Tất cả</option>{Array.from(new Set(db.vehicles.map(v=>v.brand))).map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="field">Giá tối đa/ngày<select value={maxPrice} onChange={e=>setMaxPrice(e.target.value)}><option value="">Không giới hạn</option><option value="800000">800.000 ₫</option><option value="1000000">1.000.000 ₫</option><option value="1400000">1.400.000 ₫</option></select></label><button className="btn btn-full" type="submit"><Search size={17}/>Kiểm tra xe trống</button></form>
 <Notice>Kiểm tra lịch trong bản frontend bằng dữ liệu cục bộ; bản thực tế cần API và khóa giữ xe trên server.</Notice></Panel>
 <div><div className="result-line"><b>{okay?`${cars.length} xe phù hợp`:"Chọn lại khoảng thời gian"}</b><span>{db.branches.find(b=>b.id===branch)?.name} · {days(start,end)} ngày thuê</span></div>
 {cars.length?<div className="car-grid compact">{cars.map(v=><VehicleCard key={v.id} vehicle={v} onPick={pick}/>)}</div>:<Empty title="Chưa có xe trống" desc="Thử thay đổi thời gian, bộ lọc hoặc chi nhánh khác."/>}
 </div></div></div>;
}
