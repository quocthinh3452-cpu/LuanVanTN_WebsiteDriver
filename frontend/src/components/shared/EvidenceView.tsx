"use client";
import {useState} from "react";
import {apiFetch} from "@/lib/api";
import {useStore} from "./Store";
import {Button,Modal} from "./UI";
export function EvidenceView({id,kind,role}:{id:string;kind:"blacklist"|"fine"|"maintenance";role:"admin"|"manager"}){
 const {authHeader,toast}=useStore();const [url,setUrl]=useState(""),[busy,setBusy]=useState(false);
 async function view(){if(!authHeader||busy)return;setBusy(true);try{const res=await apiFetch<{url:string}>(`/api/${role}/evidence?kind=${kind}&id=${encodeURIComponent(id)}`,{authHeader,cache:"no-store"});setUrl(res.url);}catch(e){toast(e instanceof Error?e.message:"Không tải được ảnh","bad");}finally{setBusy(false);}}
 return <><Button secondary onClick={view} disabled={busy}>{busy?"Đang tải":"Xem ảnh"}</Button>{url&&<Modal title="Ảnh bằng chứng" onClose={()=>setUrl("")}><a href={url} target="_blank" rel="noopener noreferrer"><img src={url} alt="Ảnh bằng chứng" referrerPolicy="no-referrer" style={{width:"100%",maxHeight:"65vh",objectFit:"contain"}}/></a></Modal>}</>;
}
