export const localDT=(iso:string)=>{const d=new Date(iso);const shifted=new Date(d.getTime()-d.getTimezoneOffset()*60000);return shifted.toISOString().slice(0,16);};
export const futureHours=(hours:number)=>localDT(new Date(Date.now()+hours*3600000).toISOString());
export function futureDate(days=1){
 const d=new Date();d.setDate(d.getDate()+days);
 const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
 return local.toISOString().slice(0,16);
}
