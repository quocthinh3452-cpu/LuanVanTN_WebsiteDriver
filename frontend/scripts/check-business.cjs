/* Chạy sau npm install: npm run test:rules
 * Test các quy tắc thuần của frontend, không cần backend.
 */
const fs = require("fs");
const ts = require("typescript");
const assert = require("node:assert/strict");
const path = require("node:path");
require.extensions[".ts"] = function (m, filename) {
  const raw = fs.readFileSync(filename, "utf8");
  const js = ts.transpileModule(raw, {
    fileName: filename,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  m._compile(js, filename);
};
const { seed, plusDays } = require("../src/lib/seed.ts");
const {
  available,
  validRange,
  bookingTotal,
  discountFor,
  checkoutCost,
  expireHolds,
  overlaps,
} = require("../src/lib/rules.ts");
const db = seed();
const first = db.vehicles.find((v) => v.id === "v1");
const maintenance = db.vehicles.find((v) => v.id === "v6");
assert.equal(available(db, first, plusDays(2), plusDays(4)), false, "Đơn đặt cọc chặn lịch trùng");
assert.equal(available(db, maintenance, plusDays(8), plusDays(10)), false, "Bảo dưỡng làm xe không khả dụng");
assert.equal(validRange(plusDays(3), plusDays(2)), false, "Giờ trả trước giờ nhận là sai");
assert.equal(overlaps(plusDays(1), plusDays(3), plusDays(2), plusDays(4)), true, "Xét trùng lịch");
assert.equal(bookingTotal(1000000, plusDays(1), plusDays(3), "self", []).raw, 2000000, "Tính phí theo số ngày");
const discount = discountFor(db, "TNDWELCOME", "b1", 2000000);
assert.equal(discount.discount, 200000, "Áp dụng 10% giảm giá");
assert.ok(discountFor(db, "BINTAN50", "b2", 2000000).error, "Voucher chi nhánh không áp dụng ở bãi khác");
const b = db.bookings.find((b) => b.id === "TN-1003");
const result = checkoutCost(db, b, 25000, plusDays(4), true);
assert.ok(result.extraFee > 0, "Tính phụ phí quá giờ/vượt km/hư hỏng");
const expired = expireHolds({
  ...db,
  bookings: db.bookings.map((b) => (b.id === "TN-1006" ? { ...b, expiresAt: plusDays(-1) } : b)),
});
assert.equal(expired.bookings.find((b) => b.id === "TN-1006").status, "cancelled", "Hết hạn giữ xe hủy đơn");
const text = fs.readFileSync(path.resolve(__dirname, "../src/lib/screens.ts"), "utf8");
const tree = ts.createSourceFile("screens.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
let total = 0,
  extra = 0;
function walk(n) {
  if (ts.isCallExpression(n) && n.expression.getText(tree) === "make") {
    total++;
    if (n.arguments.some((a) => a.kind === ts.SyntaxKind.FalseKeyword)) extra++;
  }
  ts.forEachChild(n, walk);
}
walk(tree);
assert.equal(total - extra, 41, "Đủ 41 chức năng bắt buộc");
assert.equal(extra, 8, "Đúng 8 màn hình bổ trợ");
console.log("PASS — 41 chức năng + 8 màn hình bổ trợ");
console.log("PASS — Kiểm tra trùng lịch, giữ chỗ, voucher, bảo trì, phí thuê, phụ phí");

const { earned, netRental } = require("../src/lib/rules.ts");
const paid = { paidDeposit: 204000, paidBalance: 476000, paidExtra: 500000, paidRefund: 680000, paidFine: 900000 };
assert.equal(netRental(paid), 500000);
assert.equal(earned({ ...paid, status: "completed" }), 500000);
assert.equal(earned({ ...paid, status: "rented" }), 0);
assert.equal(earned({ status: "cancelled", paidDeposit: 100000, paidRefund: 30000 }), 70000);
assert.equal(earned({ status: "cancelled", deposit: 300000 }), 0);
assert.equal(earned({ status: "deposited", paidDeposit: 100000 }), 0);
const quote = bookingTotal(
  1000000,
  "2026-12-18T09:00",
  "2026-12-19T10:00",
  "driver",
  ["A", "B", "C"],
  [
    { name: "A", unit: "ngay", price: 50000 },
    { name: "B", unit: "lan", price: 150000 },
    { name: "C", unit: "gio", price: 1000 },
  ],
);
assert.equal(quote.raw, 2975000);
assert.equal(
  discountFor(
    { ...db, vouchers: db.vouchers.map((v) => ({ ...v, maxDiscount: 20000 })) },
    "TNDWELCOME",
    "b1",
    2000000,
  ).discount,
  20000,
);
const { word, excel } = require("../src/lib/office.ts");
const { unzipSync, strFromU8 } = require("fflate");
const workbook = excel([
  ["Xe & chi nhánh", 500000],
  ["=1+1", 0],
]);
const document = word("Hợp đồng\nXe <A> & B");
assert.ok(strFromU8(unzipSync(document)["word/document.xml"]).includes("Xe &lt;A&gt; &amp; B"));
assert.ok(strFromU8(unzipSync(workbook)["xl/worksheets/sheet1.xml"]).includes("<v>500000</v>"));
console.log("PASS — Thu ròng, tiền cọc, hoàn tiền, phạt thu hộ, dịch vụ, trần voucher và tệp Office");
