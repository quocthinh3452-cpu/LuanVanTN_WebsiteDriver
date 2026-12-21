// Chạy từ frontend bằng node scripts/check-fees.cjs
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (m, fileName) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(fileName, "utf-8"), {
    fileName, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  m._compile(outputText, fileName);
};
const { checkoutCost } = require("../src/lib/rules.ts");
const order = {
  start: "2026-12-20T05:00:00Z", end: "2026-12-21T05:00:00Z", total: 900000,
  vehicleId: "v1", branchId: "b1", checkin: { km: 8000 },
};
const db = {
  settings: { kmPerDay: 300, refundEarlyHours: 3, earlyRefundPerHour: 50000 },
  vehicles: [{ id: "v1", branchId: "b2" }],
  fees: [
    { id: "f8", branchId: "b2", active: true, kind: "damage", amount: 400000 },
    { id: "f1", branchId: "b1", active: true, kind: "late", amount: 100000 },
    { id: "f2", branchId: "b1", active: true, kind: "km", amount: 5000 },
    { id: "f3", branchId: "b1", active: true, kind: "damage", amount: 200000 },
    { id: "f4", branchId: "b1", active: true, kind: "damage", amount: 300000 },
  ],
};
const cost = (km, id, seconds = 0) => checkoutCost(db, order, km,
  new Date(Date.parse(order.end) + seconds * 1000).toISOString(), true, id);
assert.equal(cost(8300).extraFee, 0);
assert.equal(cost(8300, "f8").damageFee, 0);
assert.equal(cost(8300, "f1").damageFee, 0);
assert.equal(cost(8300, "f3").damageFee, 200000);
assert.equal(cost(8300, "f4").damageFee, 300000);
assert.equal(cost(8302, "f4", 1).extraFee, 410000);
assert.equal(cost(8300, "", 3601).lateFee, 200000);
assert.equal(cost(8300, "", -10800).refund, 0);
assert.equal(cost(8300, "", -14400).refund, 200000);
assert.equal(cost(8300, "", -72000).refund, order.total);
assert.equal(cost(567000, "f4").kmFee, 2793500000);
db.fees[4].amount = 350000;
assert.equal(cost(8300, "f4").extraFee, 350000);
db.fees[4].active = false;
assert.equal(cost(8300, "f4").extraFee, 0);
db.fees = [];
assert.equal(cost(9000, "f4", 3600).extraFee, 0);
assert.equal(checkoutCost(db, order, 9000, order.end, true).damageFee, 0);
console.log("PASS — Đúng chi nhánh, không tính phí ẩn, trễ giờ, vượt km, bồi thường và hoàn tiền.");
