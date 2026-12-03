import type {Database} from "./types";
type Row={id:string};
function changed<T extends Row>(before:T[],after:T[]){return after.find(r=>JSON.stringify(r)!==JSON.stringify(before.find(x=>x.id===r.id)));}
function removed<T extends Row>(before:T[],after:T[]){return before.find(r=>!after.some(x=>x.id===r.id));}
const cmd=(name:string,payload:object)=>({name,payload});
// Translate a single existing UI action into an allow-listed API command, never send a database dump.
export function buildCommand(old:Database,next:Database){
 let row;
 if((row=changed(old.phiPhatSinh,next.phiPhatSinh))){if(!old.phiPhatSinh.some(x=>x.id===row!.id))return cmd("fine-record",{...row,evidence:row.anhMinhChungUrls[0]});if(row.trangThaiThu==="da_thu")return cmd("fine-collect",{id:row.id});throw Error("Trạng thái SMS không được lưu tự động.");}
 if((row=changed(old.blacklist,next.blacklist)))return cmd("blacklist-add",row);
 if((row=removed(old.blacklist,next.blacklist)))return cmd("blacklist-remove",row);
 if((row=changed(old.tasks,next.tasks)))return cmd("assignment-save",row);
 if((row=changed(old.maintenance,next.maintenance)))return cmd(row.status==="done"?"maintenance-done":"maintenance-create",row);
 if((row=removed(old.shifts,next.shifts)))return cmd("shift-delete",row);
 if((row=changed(old.shifts,next.shifts)))return cmd(old.shifts.some(s=>s.id===row!.id)?"shift-update":"shift-create",row);
 if((row=changed(old.branches,next.branches)))return cmd("branch-save",{...row,create:!old.branches.some(x=>x.id===row!.id)});
 if((row=changed(old.people,next.people)))return cmd(old.people.some(x=>x.id===row!.id)?"employee-update":"employee-create",row);
 if((row=removed(old.categories,next.categories)))return cmd("category-delete",row);
 if((row=changed(old.categories,next.categories)))return cmd("category-save",{...row,create:!old.categories.some(x=>x.id===row!.id),price:row.price??0,unit:row.unit??"lan"});
 if((row=changed(old.vehicles,next.vehicles)))return cmd("vehicle-save",{...row,create:!old.vehicles.some(x=>x.id===row!.id),pricePerHour:row.pricePerHour??Math.ceil(row.pricePerDay/24)});
 if((row=changed(old.vouchers,next.vouchers)))return cmd("voucher-save",{...row,create:!old.vouchers.some(x=>x.id===row!.id)});
 if((row=changed(old.fees,next.fees)))return cmd("fee-save",{...row,create:!old.fees.some(x=>x.id===row!.id)});
 if((row=changed(old.reviews,next.reviews)))return cmd("review-reply",row);
 if((row=changed(old.bookings,next.bookings))){const previous=old.bookings.find(x=>x.id===row!.id);if(row.invoiceIssued&&!previous?.invoiceIssued)return cmd("invoice-issue",{id:row.id});if(row.fineReview?.state!==previous?.fineReview?.state)return cmd("fine-stage",{id:row.id,state:row.fineReview?.state});}
 if(JSON.stringify(old.settings)!==JSON.stringify(next.settings))return cmd("settings-save",next.settings);
 if(JSON.stringify(old.ai)!==JSON.stringify(next.ai))return cmd("ai-save",next.ai);
 if(JSON.stringify(old.banner)!==JSON.stringify(next.banner))return cmd("banner-save",next.banner);
 throw Error("Không có thay đổi cần lưu.");
}
