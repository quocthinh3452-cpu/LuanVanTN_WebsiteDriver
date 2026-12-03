import {apiFetch} from "./api";
export type MediaKind="vehicle"|"banner"|"kyc"|"review"|"condition"|"fine"|"blacklist";
export async function uploadImage(auth:string|null,file:File,kind:MediaKind):Promise<string>{
 if(!auth)throw Error("Vui lòng đăng nhập để tải ảnh.");
 if(!["image/jpeg","image/png"].includes(file.type)||!file.size||file.size>5*1024*1024)throw Error("Chỉ nhận JPG/PNG tối đa 5MB.");
 const data=new FormData();data.append("file",file);data.append("kind",kind);
 const result=await apiFetch<{url:string}>("/api/auth/media",{method:"POST",authHeader:auth,body:data});
 if(!result.url?.startsWith("https://"))throw Error("Không nhận được URL ảnh hợp lệ.");return result.url;
}
export async function uploadForForm(auth:string|null,form:HTMLFormElement,file:File,kind:MediaKind,toast:(s:string,k?:"good"|"bad")=>void){
 const button=form.querySelector<HTMLButtonElement>('button[type="submit"]');
 if(button?.disabled)return null;if(button)button.disabled=true;
 try{return await uploadImage(auth,file,kind);}catch(e){toast(e instanceof Error?e.message:"Không tải được ảnh","bad");return null;}finally{if(button)button.disabled=false;}
}
