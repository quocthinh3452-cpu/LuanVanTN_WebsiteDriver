// Từ thư mục frontend, chạy node scripts/check-booking-hours.cjs
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync(require.resolve("../src/lib/bookingWindow.ts"), "utf8");
const api = {};
new Function("exports", ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText)(api);
const now = Date.parse("2026-12-21T14:00:00+07:00");
const settings = { branchHours: { b1: "07:00–21:00", b2: "20:00 - 08:00", b3: "24/7" } };
const check = (mode, time, back = time, config = settings) =>
  api.bookingWindow(config, "b1", mode, "2026-12-21T" + time, "2026-12-22T" + back, now);
assert.equal(check("self", "16:00").error, "");
assert.equal(check("driver", "18:00").error, "");
assert.match(check("self", "15:59").error, /2 giờ/);
assert.match(check("driver", "17:59").error, /4 giờ/);
assert.match(check("driver", "18:00", "17:59").error, /24 giờ/);
assert.equal(check("self", "21:00").error, "");
assert.match(check("self", "21:01").error, /chi nhánh/);
assert.match(check("self", "18:00", "22:00").error, /chi nhánh/);
assert.match(check("self", "16:00", "17:00", { ...settings, selfLeadHours: 3 }).error, /3 giờ/);
assert.match(check("driver", "18:00", "19:00", { ...settings, minRentalHours: 48 }).error, /48 giờ/);
assert.equal(api.bookingWindow(settings, "b1", "driver", "", "", now + 4*3600000).minStart, "2026-12-22T07:00");
assert.equal(api.bookingWindow(settings, "b1", "self", "", "", now + 1000).minStart, "2026-12-21T16:01");
assert.equal(api.bookingWindow(settings, "b2", "self", "", "", now).minStart, "2026-12-21T20:00");
assert.equal(api.bookingWindow(settings, "b3", "self", "2026-12-21T23:00", "2026-12-22T23:00", now).error, "");
assert.equal(api.toInputDateTime("2026-12-21T09:00:00Z"), "2026-12-21T16:00");
console.log("PASS — Mốc đặt xe, thời lượng, giờ chi nhánh, chuyển ngày và giờ Việt Nam");
