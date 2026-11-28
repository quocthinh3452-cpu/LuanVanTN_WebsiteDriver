"use client";
import Link from "next/link";
import {usePathname,useRouter} from "next/navigation";
import { Bell, ChevronDown, ChevronRight, Menu, LogOut, UserRound, MapPin, ShieldCheck, BarChart3, CarFront, CalendarDays, ClipboardList, Settings2, Users, BadgePercent, AlertTriangle, PanelLeftClose, Receipt, Car, Wrench, CalendarCheck, ListChecks, ClipboardCheck, MessageSquareText, Building2, CircleDollarSign, Tags, ClipboardSignature, ListFilter, Bot, Image, FolderKanban, ShieldAlert, MailCheck, GalleryVerticalEnd, FileBarChart2, Phone, UserRoundCog, type LucideIcon } from "lucide-react";
import {SCREENS,ROLE_NAMES} from "@/lib/screens";
import type {Role,Screen} from "@/lib/types";
import {StoreProvider,useStore} from "./Store";
import {Logo} from "./UI";
import {CustomerPage} from "../customer";
import {StaffPage} from "../staff";
import {ManagerPage} from "../manager";
import {AdminPage} from "../admin";
import {AuthPage} from "./Auth";
import {useState} from "react";
const sidebarIcons:Record<string,LucideIcon>={
 "tong-quan":BarChart3,"ho-so":UserRound,"lich-lam-viec":CalendarDays,
 "tham-dinh-kyc":ShieldCheck,"ban-giao":ClipboardSignature,"thu-hoi":ClipboardCheck,"cap-nhat-xe":CarFront,
 "nhan-vien":Users,"phan-cong":ListChecks,"thong-tin-chi-nhanh":Building2,"xe-chi-nhanh":Car,
 "bao-duong":Wrench,"hoa-don":Receipt,"doanh-thu":CircleDollarSign,"voucher":BadgePercent,
 "phu-phi":Settings2,"danh-gia":MessageSquareText,"bao-cao":FileBarChart2,
 "chi-nhanh":MapPin,"tai-khoan":UserRoundCog,"danh-muc":Tags,"doi-xe":CarFront,
 "blacklist":ShieldAlert,"cau-hinh":Settings2,"chatbot":Bot,"banner":Image,
};
export const href=(role:Role,slug:string)=>role==="customer"&&slug==="trang-chu"?"/":"/"+role+"/"+slug;
function RouteApp(){
 const pathname=usePathname(),router=useRouter();
 const parts=pathname.split("/").filter(Boolean);
 const role:Role=parts[0]&&["customer","staff","manager","admin"].includes(parts[0])?parts[0] as Role:"customer";
 const slug=parts[1]||(role==="customer"?"trang-chu":"tong-quan");
 const screen=SCREENS[role].find(s=>s.slug===slug)||SCREENS[role][0];
 const {db,session,setSession,reset}=useStore();
 const [menu,setMenu]=useState(false);
 const [mini,setMini]=useState(false);
 const user=db.people.find(p=>p.id===session?.personId);
 const switcher=<div className="demo-switch"><span>DEMO · 41 NGHIỆP VỤ</span><Link href="/">Customer</Link><Link href="/staff/tong-quan">Staff</Link><Link href="/manager/tong-quan">Manager</Link><Link href="/admin/tong-quan">Admin</Link><button title="Xóa dữ liệu thử và tạo lại" onClick={()=>{if(confirm("Khôi phục dữ liệu mẫu TN DRIVE?"))reset()}}>Đặt lại demo</button></div>;
 if(screen.view==="auth")return <>{switcher}<AuthPage role={role} slug={slug}/></>;
 if(role==="customer")return <>{switcher}<div className="public-root"><header className="public-header"><div className="container header-inner"><Logo/><button className="mobile-menu" aria-label="Mở menu" onClick={()=>setMenu(!menu)}><Menu/></button><nav className={menu?"open":""}><Link href="/">Trang chủ</Link><Link href="/customer/tim-xe">Thuê xe</Link><Link href="/customer/chi-nhanh">Chi nhánh</Link><Link href="/customer/tro-ly-ai">Tư vấn</Link><Link href="/customer/don-thue">Đơn thuê</Link></nav><div className="header-actions">{user?.role==="customer"?<><Link href="/customer/ho-so-kyc" className="header-user"><UserRound size={18}/>{user.name}</Link><button className="btn ghost" onClick={()=>setSession(null)}>Đăng xuất</button></>:<><Link className="login-link" href="/customer/dang-nhap">Đăng nhập</Link><Link className="btn" href="/customer/dang-ky">Đăng ký</Link></>}</div></div></header><CustomerPage screen={screen}/><footer className="public-footer"><div className="container footer-inner"><div><Logo light/><p>Nền tảng thuê xe tự lái và có tài xế.</p></div><div><strong>Khám phá</strong><Link href="/customer/tim-xe">Tìm xe</Link><Link href="/customer/chi-nhanh">Chi nhánh</Link></div><div><strong>Hỗ trợ</strong><Link href="/customer/tro-ly-ai">Trợ lý tư vấn</Link><Link href="/customer/ho-so-kyc">Xác minh KYC</Link></div><div><strong>Lưu ý</strong><span>Frontend demo – không xử lý tiền thật</span><span>Ảnh và dữ liệu minh họa</span></div></div></footer></div></>;
 const roleScreens=SCREENS[role].filter(s=>s.view!=="auth");
 
 return <>{switcher}<div className={"internal-shell "+(mini?"mini":"")}>
 <aside className="sidebar">
  <div className="sidebar-brand"><Logo light/><button onClick={()=>setMini(!mini)} title="Thu gọn sidebar"><PanelLeftClose size={19}/></button></div>
  <div className="sidebar-role">{ROLE_NAMES[role].toUpperCase()}</div>
  <div className="sidebar-items">{roleScreens.map(s=>{const Icon=sidebarIcons[s.slug]||FolderKanban;return <Link key={s.slug} title={s.title} href={href(role,s.slug)} className={"sidebar-link "+(screen.slug===s.slug?"active":"")}><Icon size={18}/><span>{s.title}</span></Link>})}</div>
  <div className="sidebar-bottom"><div className="avatar">TN</div><div><b>{user?.role===role?user.name:ROLE_NAMES[role]}</b><small>Không gian demo</small></div><button type="button" className="sidebar-logout" title="Đăng xuất" aria-label="Đăng xuất" onClick={()=>{setSession(null);router.push("/customer/dang-nhap");}}><LogOut size={18}/></button></div>
 </aside><div className="internal-main"><div className="internal-topbar"><div className="breadcrumbs"><span>TN DRIVE</span><ChevronRight size={15}/><span>{ROLE_NAMES[role]}</span><ChevronRight size={15}/><b>{screen.title}</b></div><div className="top-actions"><Bell size={19}/><div className="avatar light">TN</div><span>{user?.role===role?user.name:ROLE_NAMES[role]}</span><ChevronDown size={15}/></div></div>
 <main className="internal-body"><div className="screen-heading"><div><span className="eyebrow">{ROLE_NAMES[role].toUpperCase()}</span><h1>{screen.title}</h1><p>{screen.subtitle}</p></div><span className="screen-date"><CalendarDays size={17}/> TN DRIVE · Bản demo</span></div>{role==="staff"?<StaffPage screen={screen}/>:role==="manager"?<ManagerPage screen={screen}/>:<AdminPage screen={screen}/>}</main>
 </div></div></>;
}
export default function App(){return <StoreProvider><RouteApp/></StoreProvider>;}
