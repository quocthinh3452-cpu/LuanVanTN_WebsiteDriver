"use client";
import React,{createContext,useContext,useEffect,useState} from "react";
import type { Database,Session,FineReviewStatus,Booking } from "@/lib/types";
import { seed } from "@/lib/seed";
import { expireHolds } from "@/lib/rules";
const KEY="TNDRIVE_BUSINESS_V3_DATA";
const SESSION="TNDRIVE_BUSINESS_V3_SESSION";
// Chuyen du lieu localStorage V3/V3.3 sang V3.5 ma khong xoa don, tai khoan va blacklist.
export function migrateDemoDatabase(original:Database):Database {
 const db={...original,phiPhatSinh:original.phiPhatSinh||[]};
 const states:Record<string,FineReviewStatus>={
  "awaiting-manager":"dang_theo_doi","waiting-police":"dang_theo_doi",
  "violation-detected":"phat_hien_vi_pham","cleared":"ket_thuc_theo_doi",
  "chua_ra_soat":"chua_ra_soat","dang_theo_doi":"dang_theo_doi",
  "phat_hien_vi_pham":"phat_hien_vi_pham","da_xu_ly":"da_xu_ly",
  "ket_thuc_theo_doi":"ket_thuc_theo_doi"
 };
 return {...db,bookings:db.bookings.map(b=>{
  const oldStatus=String(b.status);
  // Don cu chua hoan thanh Check-out van dang thue, khong tu gan hoan thanh.
  const status=(oldStatus==="pending-fine-review"?(b.checkout?.settled?"completed":"rented"):b.status) as Booking["status"];
  const oldReview=b.fineReview;
  const oldState=oldReview?.state ? String(oldReview.state):"";
  const state=states[oldState]||(status==="completed"?"ket_thuc_theo_doi":"chua_ra_soat");
  const startedAt=oldReview?.startedAt||(oldReview as unknown as {checkedAt?:string})?.checkedAt||b.checkout?.at;
  const fineReview=status==="completed"?{
    state,note:oldReview?.note||"Hồ sơ kế thừa từ bản V3 trước.",
    staffCheckoutAt:oldReview?.staffCheckoutAt||b.checkout?.at,
    startedAt,
    managerId:oldReview?.managerId,
    resolvedAt:oldReview?.resolvedAt
  }:oldReview;
  return {...b,status,fineReview};
 })};
}
type Store={
 db:Database;session:Session|null;
 mutate:(fn:(prev:Database)=>Database)=>void;
 setSession:(s:Session|null)=>void;
 reset:()=>void;
 toast:(text:string,kind?:"good"|"bad")=>void;
};
const C=createContext<Store|null>(null);
export function StoreProvider({children}:{children:React.ReactNode}){
 const [db,setDb]=useState<Database|null>(null);
 const [session,setS]=useState<Session|null>(null);
 const [message,setMessage]=useState<{text:string;kind:"good"|"bad"}|null>(null);
 useEffect(()=>{
  try{
   const old=localStorage.getItem(KEY);
   setDb(old?expireHolds(migrateDemoDatabase(JSON.parse(old) as Database)):seed());
   const s=localStorage.getItem(SESSION);
   if(s)setS(JSON.parse(s) as Session);
  }catch{setDb(seed());}
 },[]);
 useEffect(()=>{
  if(!db)return;
  localStorage.setItem(KEY,JSON.stringify(db));
 },[db]);
 useEffect(()=>{
  const timer=setInterval(()=>setDb(d=>d?expireHolds(d):d),10000);
  return ()=>clearInterval(timer);
 },[]);
 function mutate(fn:(prev:Database)=>Database){setDb(prev=>prev?fn(expireHolds(prev)):prev);}
 function setSession(next:Session|null){setS(next);if(next)localStorage.setItem(SESSION,JSON.stringify(next));else localStorage.removeItem(SESSION);}
 function reset(){const fresh=seed();setDb(fresh);setSession(null);toast("Đã khôi phục dữ liệu demo.");}
 function toast(text:string,kind:"good"|"bad"="good"){
  setMessage({text,kind});
  if(kind==="good"&&typeof window!=="undefined")window.dispatchEvent(new Event("tndrive:form-success"));
  setTimeout(()=>setMessage(null),4200);
 }
 if(!db)return <div style={{display:"grid",placeItems:"center",minHeight:"100vh",fontFamily:"Arial",color:"#1765d8"}}>Đang khởi tạo TN DRIVE...</div>;
 return <C.Provider value={{db,session,mutate,setSession,reset,toast}}>{children}{message&&<div className={"toast "+message.kind}><span>{message.kind==="good"?"✓":"!"}</span>{message.text}<button onClick={()=>setMessage(null)}>×</button></div>}</C.Provider>;
}
export function useStore(){const c=useContext(C);if(!c)throw Error("StoreProvider missing");return c;}
