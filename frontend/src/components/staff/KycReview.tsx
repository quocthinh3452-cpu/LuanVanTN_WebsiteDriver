"use client";
import {useState,type FormEvent} from "react";
import {Check,ShieldCheck} from "lucide-react";
import type {Booking,Kyc,Person} from "@/lib/types";
import {useScope,str} from "../shared/helpers";
import {Button,Panel,Field,Select,Upload,Notice,DataTable,BookingBadge,Empty,FormPopup,ActionIcon} from "../shared/UI";
import {available,bookingTotal,dateOnly,getPhoto,isImage,makeId,money,nowValue,phoneValid} from "@/lib/rules";

export function StaffKYC(){
 const {db,bookings,cars,session,branchId,mutate,toast}=useScope("staff");
 const pending=bookings.filter(b=>b.status==="deposited");
 const [id,setId]=useState(""),[reason,setReason]=useState(""),[licenseChecked,setLicenseChecked]=useState(false);
 const [walkinCar,setWalkinCar]=useState(""),[walkinStart,setWalkinStart]=useState(()=>{
   const d=new Date(Date.now()+15*60000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 }),[walkinEnd,setWalkinEnd]=useState(()=>{
   const d=new Date(Date.now()+24*3600000+15*60000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 }),[walkinService,setWalkinService]=useState<"self"|"driver">("self");
 const b=pending.find(b=>b.id===id)||pending[0];
 const k=b?db.kycs.find(k=>k.personId===b.personId):undefined;
 const carsReady=cars.filter(v=>v.status==="ready");
 const selectedCar=carsReady.find(v=>v.id===walkinCar)||carsReady[0];
 const inRange=!!selectedCar&&new Date(walkinStart).getTime()>=Date.now()-15*60000&&new Date(walkinEnd).getTime()>new Date(walkinStart).getTime();
 const carFree=!!selectedCar&&inRange&&available(db,selectedCar,walkinStart,walkinEnd);
 const quote=selectedCar&&inRange?bookingTotal(selectedCar.pricePerDay,walkinStart,walkinEnd,walkinService,[]):null;
 function createWalkin(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!selectedCar||!carFree||!quote){toast("Xe không khả dụng hoặc thời gian thuê không hợp lệ.","bad");return;}
  const f=new FormData(e.currentTarget);
  const name=str(f,"customerName"),phone=str(f,"customerPhone");
  const ccid=str(f,"ccid"),license=str(f,"license"),licenseClass=str(f,"licenseClass"),expires=str(f,"expires");
  const ccidPhoto=getPhoto(f,"ccidPhoto"),licensePhoto=getPhoto(f,"licensePhoto");
  const depositPaid=f.get("paidDeposit")==="on",method=str(f,"depositMethod") as "tien_mat"|"chuyen_khoan";
  if(name.length<3||!phoneValid(phone)){toast("Cần họ tên và số điện thoại hợp lệ (10 chữ số).","bad");return;}
  if(!/^\d{12}$/.test(ccid)||!/^[A-Za-z0-9]{6,20}$/.test(license)){toast("CCCD phải có 12 số; GPLX từ 6–20 chữ/số.","bad");return;}
  if(!licenseClass||!expires||new Date(expires+"T23:59:59").getTime()<=Date.now()){
   toast("Cần hạng GPLX và ngày hết hạn còn hiệu lực.","bad");return;
  }
  if(!isImage(ccidPhoto)||!isImage(licensePhoto)){toast("Vui lòng tải hai ảnh CCCD và GPLX JPG/PNG dưới 5MB.","bad");return;}
  if(!depositPaid){toast("Chỉ tạo đơn chờ KYC sau khi nhân viên xác nhận đã thu cọc 30% tại quầy.","bad");return;}
  const existing=db.people.find(p=>p.phone===phone);
  if(existing&&existing.role!=="customer"){toast("Số điện thoại thuộc tài khoản nội bộ, không được tạo đơn khách hàng.","bad");return;}
  if(existing&&(!existing.active||db.blacklist.some(x=>x.personId===existing.id))){toast("Khách thuộc diện hạn chế hoặc tài khoản đã bị khóa.","bad");return;}
  if(existing&&existing.name.trim().toLocaleLowerCase("vi")!==name.trim().toLocaleLowerCase("vi")){
   toast("Số điện thoại đã đăng ký bằng tên khác. Cần đối chiếu đúng chủ tài khoản.","bad");return;
  }
  const person:Person=existing||{id:makeId("WALKIN"),name,phone,email:"",password:Math.random().toString(36).slice(2,14),role:"customer",branchId,active:true,createdAt:nowValue()};
  const total=Math.round(quote.raw),deposit=Math.round(total*.3),balance=total-deposit;
  const createdAt=nowValue();
  const booking:Booking={id:makeId("QUAY"),vehicleId:selectedCar.id,personId:person.id,name:person.name,phone:person.phone,
   start:new Date(walkinStart).toISOString(),end:new Date(walkinEnd).toISOString(),service:walkinService,
   addons:[],voucher:"",base:quote.base,addonTotal:quote.addonTotal,discount:0,total,deposit,balance,
   createdAt,expiresAt:createdAt,status:"deposited",source:"walkin",depositMethod:method};
  const mask=(value:string)=>"*".repeat(Math.max(0,value.length-4))+value.slice(-4);
  const originalKyc=db.kycs.find(x=>x.personId===person.id);
  const kyc:Kyc={id:originalKyc?.id||makeId("KYC"),personId:person.id,phone:person.phone,ccidMasked:mask(ccid),licenseMasked:mask(license.toUpperCase()),
   licenseClass,expiresAt:new Date(expires+"T23:59:59").toISOString(),ccidPhoto:ccidPhoto!.name,licensePhoto:licensePhoto!.name,status:"pending",reason:""};
  // Demo: chỉ ghi tên ảnh, không lưu CCCD/GPLX đầy đủ hay chuyển tiền thật.
  mutate(d=>{
   const car=d.vehicles.find(v=>v.id===selectedCar.id);
   if(!car||!available(d,car,booking.start,booking.end)||d.people.some(p=>p.phone===phone&&p.id!==person.id))return d;
   return {...d,people:existing?d.people:[person,...d.people],
    kycs:originalKyc?d.kycs.map(x=>x.id===originalKyc.id?kyc:x):[kyc,...d.kycs],
    bookings:[booking,...d.bookings]};
  });
  setId(booking.id);setLicenseChecked(false);setReason("");
  toast(`Đã tạo đơn thuê tại quầy ${booking.id}, ghi nhận cọc demo ${money(deposit)}. Chờ thẩm định KYC.`);
  if(!existing){alert(`TÀI KHOẢN KHÁCH TẠI QUẦY (DEMO)\nSĐT: ${phone}\nMật khẩu tạm: ${person.password}\nChỉ giao thông tin cho đúng khách đã đối chiếu CCCD. Bản thật phải gửi OTP/cho khách tự đặt mật khẩu.`);}
  e.currentTarget.reset();
 }
 function decide(approve:boolean){
  if(!b){toast("Không có đơn chờ duyệt.","bad");return;}
  if(!k){toast("Khách hàng chưa gửi đủ hồ sơ KYC.","bad");return;}
  if(approve){
   if(!licenseChecked){toast("Cần xác nhận đã đối chiếu ảnh GPLX, CCCD và hạng bằng lái.","bad");return;}
   if(!k.ccidPhoto||k.ccidPhoto==="Chưa cung cấp"||!k.licensePhoto){toast("Thiếu CCCD hoặc GPLX; không thể duyệt.","bad");return;}
   if(new Date(k.expiresAt).getTime()<=Date.now()){toast("GPLX hết hạn.","bad");return;}
   mutate(d=>({...d,bookings:d.bookings.map(x=>x.id===b.id?{...x,status:"kyc-approved" as const}:x),
    kycs:d.kycs.map(x=>x.id===k.id?{...x,status:"approved" as const,reason:""}:x),
    // Đơn tại quầy được phân công cho nhân viên tạo đơn để có thể check-in ngay.
    tasks:b.source==="walkin"&&b.service==="self"&&!d.tasks.some(t=>t.bookingId===b.id)?[...d.tasks,{id:makeId("TASK"),bookingId:b.id,staffId:session?.role==="staff"?session.personId:"s1",branchId,status:"assigned" as const}]:d.tasks}));
   toast(b.source==="walkin"&&b.service==="driver"?"Đã duyệt KYC. Đơn có tài xế cần Manager phân công tài xế trước khi bàn giao.":"Đã duyệt KYC. Đơn tại quầy tự lái được phân công cho Staff để bàn giao xe.");
  }else{
   if(!reason.trim()){toast("Từ chối cần nêu lý do.","bad");return;}
   mutate(d=>({...d,bookings:d.bookings.map(x=>x.id===b.id?{...x,status:"cancelled" as const,refund:x.deposit}:x),kycs:d.kycs.map(x=>x.id===k.id?{...x,status:"rejected" as const,reason}:x)}));
   toast("Đơn bị hủy; ghi nhận khoản hoàn cọc cần xử lý (demo).");
  }
  setId("");setReason("");setLicenseChecked(false);
 }
 return <>
 <Panel title="Tạo đơn thuê nhanh tại quầy — khách đến trực tiếp" subtitle="Nhân viên nhập thông tin và nhận giấy tờ, xác nhận thu cọc 30% tại quầy, sau đó chuyển đơn sang thẩm định KYC."><FormPopup title="Lập đơn thuê tại quầy · KYC" trigger="Thêm đơn tại quầy" description="Khách tới trực tiếp: chọn xe trống, nhập SĐT và xác thực giấy tờ.">
  <Notice>Chỉ lấy xe thuộc chi nhánh đang phụ trách, có lịch trống. Đơn này không bắt khách tự đặt online. Đây là dữ liệu demo, chưa nhận tiền hay lưu ảnh thật.</Notice>
  <form onSubmit={createWalkin} className="form-grid">
   <Field name="customerName" label="Họ tên khách hàng" required/><Field name="customerPhone" label="Số điện thoại khách (để liên hệ và gửi SMS)" required/>
   <label className="field">Xe tại chi nhánh<select value={selectedCar?.id||""} onChange={e=>setWalkinCar(e.target.value)} required>{carsReady.map(v=><option key={v.id} value={v.id}>{v.name} — {v.plate} — {money(v.pricePerDay)}/ngày</option>)}</select></label>
   <label className="field">Hình thức thuê<select value={walkinService} onChange={e=>setWalkinService(e.target.value as "self"|"driver")}><option value="self">Tự lái</option><option value="driver">Có tài xế (+350.000đ/ngày)</option></select></label>
   <label className="field">Ngày giờ nhận<input type="datetime-local" required value={walkinStart} onChange={e=>setWalkinStart(e.target.value)}/></label>
   <label className="field">Ngày giờ trả<input type="datetime-local" required value={walkinEnd} onChange={e=>setWalkinEnd(e.target.value)}/></label>
   <Field name="ccid" label="Số CCCD (12 chữ số, chỉ lưu 4 số cuối)" required/><Field name="license" label="Số GPLX (chỉ lưu 4 ký tự cuối)" required/>
   <Select name="licenseClass" label="Hạng GPLX" options={[{value:"B",label:"B"},{value:"B1",label:"B1"},{value:"C1",label:"C1"},{value:"C",label:"C"}]}/>
   <Field name="expires" label="Ngày hết hạn GPLX" type="date" required/>
   <Upload name="ccidPhoto" label="Ảnh CCCD" required/><Upload name="licensePhoto" label="Ảnh GPLX" required/>
   <Select name="depositMethod" label="Phương thức nhận cọc tại quầy" options={[{value:"tien_mat",label:"Tiền mặt"},{value:"chuyen_khoan",label:"Chuyển khoản"}]}/>
   <div className="notice-container"><Notice type={carFree?"success":"warning"}>{carFree?"Xe khả dụng trong khoảng đã chọn":"Xe không khả dụng hoặc khoảng thời gian chưa hợp lệ"} · Tổng tiền: <b>{money(quote?.raw||0)}</b> · Cọc 30%: <b>{money(Math.round((quote?.raw||0)*.3))}</b> · Còn lại 70%: <b>{money(Math.round((quote?.raw||0)*.7))}</b></Notice></div>
   <label className="check-field"><input name="paidDeposit" type="checkbox" required/> Đã kiểm tra và xác nhận thu cọc 30% tại quầy (mô phỏng)</label>
   <div className="form-actions"><Button type="submit" disabled={!carFree}>Tạo đơn tại quầy → Chờ KYC</Button></div>
  </form>
 </FormPopup></Panel>
 <div className="content-grid">
  <Panel title={`Đơn chờ KYC (${pending.length})`}><DataTable headers={["Đơn","Nguồn đơn","Khách hàng","Xe","Chọn hồ sơ"]} rows={pending.map(x=>[
   x.id,x.source==="walkin"?"Khách đến quầy":"Đặt online",x.name,db.vehicles.find(v=>v.id===x.vehicleId)?.name||"—",
   <ActionIcon key={x.id} action="view" label="Xem hồ sơ KYC" onClick={()=>{setId(x.id);setLicenseChecked(false);}}/>])}/></Panel>
  <Panel title="Kiểm tra CCCD / GPLX và duyệt đơn">{b?<><div className="status-row"><b>{b.id}</b><BookingBadge booking={b}/></div>
   <p>Khách hàng: <b>{b.name}</b> · {b.phone} · {b.source==="walkin"?"Thuê trực tiếp tại chi nhánh":"Đặt online"}</p>
   {k?<><div className="document-boxes"><div><ShieldCheck/><b>Ảnh CCCD</b><span>{k.ccidPhoto}</span></div><div><ShieldCheck/><b>Ảnh GPLX</b><span>{k.licensePhoto}</span></div></div>
   <div className="spec-grid"><div><span>CCCD</span><b>{k.ccidMasked}</b></div><div><span>GPLX</span><b>{k.licenseMasked}</b></div><div><span>Hạng bằng</span><b>{k.licenseClass}</b></div><div><span>Hạn GPLX</span><b>{dateOnly(k.expiresAt)}</b></div></div>
   <label className="check-field"><input type="checkbox" checked={licenseChecked} onChange={e=>setLicenseChecked(e.target.checked)}/> Đã đối chiếu giấy tờ bản gốc và hạng GPLX phù hợp</label>
   <Button onClick={()=>decide(true)}><Check size={16}/> Phê duyệt KYC</Button><div className="inline-field"><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Lý do từ chối bắt buộc"/><Button secondary onClick={()=>decide(false)}>Từ chối & hủy đơn</Button></div></>:<Notice type="warning">Khách chưa có hồ sơ KYC.</Notice>}</>:<Empty title="Không còn đơn chờ KYC"/>}</Panel>
 </div>
</>;
}
