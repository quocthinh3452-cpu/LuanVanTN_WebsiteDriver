const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.join(__dirname, "..");
function loadTS(rel, mocks={}) {
  const file = path.join(root, rel);
  const code = ts.transpileModule(fs.readFileSync(file,"utf8"), {
    fileName:file, compilerOptions:{jsx:ts.JsxEmit.ReactJSX, module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  }).outputText;
  const module={exports:{}};
  new Function("require","module","exports",code)((name)=>{
    if(Object.hasOwn(mocks,name))return mocks[name];
    throw new Error("Missing mocked dependency: "+name);
  },module,module.exports);
  return module.exports;
}
const seeds = loadTS("src/lib/seed.ts");
const data = seeds.seed();
const b5 = data.bookings.find(x=>x.id==="TN-1005");
assert.equal(b5?.status,"completed","Booking returns completed after Check-out");
assert.equal(b5.fineReview.state,"dang_theo_doi","Fine review can remain open");
assert.equal(data.bookings.find(x=>x.id==="TN-1004").fineReview.state,"ket_thuc_theo_doi");
assert(Array.isArray(data.phiPhatSinh));
const old=structuredClone(data);
const legacy=old.bookings.find(x=>x.id==="TN-1005");
legacy.status="pending-fine-review";
legacy.fineReview={source:"staff-checkout",state:"waiting-police",note:"Dữ liệu V3 cũ"};
delete old.phiPhatSinh;
const store=loadTS("src/components/shared/Store.tsx",{
  react:{createContext:()=>null},"react/jsx-runtime":{},"@/lib/seed":seeds,"@/lib/rules":{expireHolds:x=>x}
});
const migrated=store.migrateDemoDatabase(old);
assert.equal(migrated.bookings.find(x=>x.id==="TN-1005").status,"completed");
assert.equal(migrated.bookings.find(x=>x.id==="TN-1005").fineReview.state,"dang_theo_doi");
assert(Array.isArray(migrated.phiPhatSinh));
const checkout=fs.readFileSync(path.join(root,"src/components/staff/CheckOut.tsx"),"utf8");
const invoices=fs.readFileSync(path.join(root,"src/components/manager/Invoices.tsx"),"utf8");
const history=fs.readFileSync(path.join(root,"src/components/customer/History.tsx"),"utf8");
assert.match(checkout,/status:"completed" as const,checkout:/);
assert.match(invoices,/loaiPhi:"phat_nguoi"/);
assert.match(invoices,/Mã thông báo \/ quyết định/);
assert.match(history,/b\.status==="completed"&&!b\.reviewId/);
assert.doesNotMatch(checkout,/status:"pending-fine-review"/);
console.log("PASS — Staff Check-out: completed + fineReview.dang_theo_doi");
console.log("PASS — Customer can review completed rental before fine review ends");
console.log("PASS — Manager records actual fine separately; legacy demo data migrates");
