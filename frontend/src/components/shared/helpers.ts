"use client";
import type {Role} from "@/lib/types";
import {useOperations} from "./OperationsProvider";
import {useStore} from "./Store";

export const str=(f:FormData,k:string)=>String(f.get(k)||"").trim();
export const num=(f:FormData,k:string)=>Number(f.get(k));
export const opt=(arr:{id:string;name:string}[])=>arr.map(x=>({value:x.id,label:x.name}));
export const queryParam=(key:string)=>typeof window==="undefined"?"":new URLSearchParams(window.location.search).get(key)||"";

export function downloadText(name:string,text:string){
 const blob=new Blob([text],{type:"text/plain;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function useScope(role:Role){
 const store=useStore();
 const operations=useOperations();
 const {session,toast}=store;
 const db=operations?.db??store.db;
 const mutate=operations?.mutate??(async(fn:(prev:typeof db)=>typeof db)=>{store.mutate(fn);return true;});
 const command=operations?.command;
 const branchId=role==="manager"&&operations?db.branches[0]?.id??"":session?.role===role?session.branchId:"b1";
 const own=(id:string)=>role==="admin"||id===branchId;
 const cars=db.vehicles.filter(v=>own(v.branchId));
 const bookings=db.bookings.filter(b=>{const v=db.vehicles.find(v=>v.id===b.vehicleId);return b.branchId?own(b.branchId):!!v&&own(v.branchId);});
 return {db,session,branchId,own,cars,bookings,mutate,toast,command};
}
