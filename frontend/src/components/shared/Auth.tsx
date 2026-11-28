"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState,type FormEvent} from "react";
import {ArrowRight,ChevronLeft,ShieldCheck,Eye,EyeOff} from "lucide-react";
import type {Role,Person} from "@/lib/types";
import {ROLE_NAMES} from "@/lib/screens";
import {makeId,phoneValid,nowValue} from "@/lib/rules";
import {useStore} from "./Store";
import {Logo,Field,Button,Notice} from "./UI";
export function AuthPage({role,slug}:{role:Role;slug:string}){
 const {db,mutate,setSession,toast}=useStore(),router=useRouter();
 const register=role==="customer"&&slug==="dang-ky";
 const [visible,setVisible]=useState(false),[error,setError]=useState("");
 function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setError("");
  const f=new FormData(e.currentTarget),phone=String(f.get("phone")||"").trim(),password=String(f.get("password")||"");
  if(!phoneValid(phone)){setError("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");return;}
  if(register){
   const name=String(f.get("name")||"").trim(),confirm=String(f.get("confirm")||"");
   if(name.length<2||password.length<6||password!==confirm){setError("Kiểm tra họ tên, mật khẩu tối thiểu 6 ký tự và xác nhận mật khẩu.");return;}
   if(db.people.some(p=>p.phone===phone)){setError("Số điện thoại đã được đăng ký.");return;}
   const id=makeId("CUS"),p:Person={id,name,phone,email:"",password,role:"customer",branchId:"b1",active:true,createdAt:nowValue()};
   mutate(d=>({...d,people:[p,...d.people]}));setSession({personId:id,role:"customer",branchId:"b1"});
   toast("Tạo tài khoản thành công. Bạn có thể cập nhật hồ sơ KYC.");
   router.push("/customer/ho-so-kyc");return;
  }
  const p=db.people.find(p=>p.phone===phone&&p.password===password);
  if(!p){setError("Số điện thoại hoặc mật khẩu không đúng.");return;}
  if(!p.active||db.blacklist.some(x=>x.personId===p.id)){setError("Tài khoản bị khóa hoặc thuộc danh sách hạn chế.");return;}
  setSession({personId:p.id,role:p.role,branchId:p.branchId});
  toast("Đăng nhập demo thành công.");
  router.push(p.role==="customer"?"/customer/don-thue":"/"+p.role+"/tong-quan");
 }
 const accounts:{[k in Role]:string}={customer:"0901234567",staff:"0902222222",manager:"0903333333",admin:"0904444444"};
 return <div className="auth-layout"><aside className="auth-left"><Logo light/><div className="auth-visual"><span>TN DRIVE · MOBILITY PLATFORM</span><h1>{register?"Khởi đầu hành trình theo cách của bạn":"Chào mừng bạn quay lại TN DRIVE"}</h1><p>Thuê xe thuận tiện. Quản lý minh bạch. Vận hành chuyên nghiệp.</p></div><div className="auth-car"><img src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1100&q=85" alt="Ảnh xe minh họa"/></div></aside>
 <section className="auth-right"><div className="auth-back"><Link href="/"><ChevronLeft size={18}/> Về trang chủ</Link></div><div className="auth-card"><span className="eyebrow">{register?"Khách hàng":"Đăng nhập chung cho mọi vai trò"}</span><h1>{register?"Tạo tài khoản":"Đăng nhập hệ thống"}</h1><p>{register?"Chỉ cần số điện thoại, không yêu cầu email.":"Nhập thông tin tài khoản để tiếp tục."}</p>
 {error&&<Notice type="warning">{error}</Notice>}
 <form onSubmit={submit} className="auth-form">
 {register&&<Field name="name" label="Họ và tên" required/>}
 <Field name="phone" type="tel" label="Số điện thoại" placeholder="0901234567" required/>
 <div className="pass-input"><Field name="password" label="Mật khẩu" type={visible?"text":"password"} required/><button type="button" onClick={()=>setVisible(!visible)} aria-label="Ẩn hoặc hiện mật khẩu">{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
 {register&&<Field name="confirm" label="Xác nhận mật khẩu" type={visible?"text":"password"} required/>}
 {register&&<p className="muted">Bằng việc đăng ký, bạn đồng ý sử dụng dữ liệu demo để trải nghiệm giao diện.</p>}
 <button type="submit" className="btn btn-full">{register?"Đăng ký tài khoản":"Đăng nhập"} <ArrowRight size={18}/></button>
 </form>
 {!register&&<div className="demo-account"><b>Tài khoản demo {ROLE_NAMES[role]}:</b><code>{accounts[role]} / 123456</code><small>Frontend chưa có xác thực bảo mật phía server.</small></div>}
 {role==="customer"&&<p className="auth-bottom">{register?"Đã có tài khoản?":"Chưa có tài khoản?"} <Link href={register?"/customer/dang-nhap":"/customer/dang-ky"}>{register?"Đăng nhập":"Đăng ký ngay"}</Link></p>}
 </div><div className="auth-security"><ShieldCheck size={17}/> Giao diện TN DRIVE · Phiên bản thử nghiệm</div></section></div>;
}
