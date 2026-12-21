import type { Booking, Database, Vehicle, Voucher, FeeRule } from "./types";
export const money = (n: number) => new Intl.NumberFormat("vi-VN").format(Math.round(n)) + " ₫";
export const dt = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",  
      })
    : "—";
export const dateOnly = (iso: string) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");
export const days = (start: string, end: string) =>
  Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000));
export const overlaps = (s1: string, e1: string, s2: string, e2: string) =>
  new Date(s1).getTime() < new Date(e2).getTime() && new Date(e1).getTime() > new Date(s2).getTime();
export const nowValue = () => new Date().toISOString();
export const makeId = (prefix: string) =>
  prefix + "-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 5).toUpperCase();
export const phoneValid = (s: string) => /^0\d{9}$/.test(s);
export const requirePositive = (v: number) => Number.isFinite(v) && v > 0;
export const isImage = (f: File | undefined) =>
  !!f && ["image/jpeg", "image/png"].includes(f.type) && f.size <= 5 * 1024 * 1024;
export const getPhoto = (form: FormData, key: string) => {
  const value = form.get(key);
  return value instanceof File && value.name ? value : undefined;
};
export const isLiveHold = (b: Booking, now = Date.now()) =>
  b.status === "holding" && new Date(b.expiresAt).getTime() > now;
export const isBlocker = (b: Booking, now = Date.now()) =>
  ["deposited", "kyc-approved", "rented"].includes(b.status) || isLiveHold(b, now);
export function expireHolds(db: Database): Database {
  const time = Date.now();
  const expired = db.bookings.some((b) => b.status === "holding" && new Date(b.expiresAt).getTime() <= time);
  if (!expired) return db;
  return {
    ...db,
    bookings: db.bookings.map((b) =>
      b.status === "holding" && new Date(b.expiresAt).getTime() <= time
        ? { ...b, status: "cancelled" as const }
        : b,
    ),
  };
}
export function available(db: Database, car: Vehicle, start: string, end: string, ignoreBookingId = "") {
  const branch = db.branches.find((b) => b.id === car.branchId);
  if (!branch?.active || car.status !== "ready") return false;
  if (!start || !end || new Date(end) <= new Date(start)) return false;
  const buffer = db.settings.cleaningBufferMinutes * 60000;
  const bs = new Date(start).getTime(),
    be = new Date(end).getTime();
  if (
    db.maintenance.some(
      (m) => m.vehicleId === car.id && m.status !== "done" && overlaps(start, end, m.start, m.end),
    )
  )
    return false;
  return !db.bookings.some((b) => {
    if (b.id === ignoreBookingId || b.vehicleId !== car.id || !isBlocker(b)) return false;
    const as = new Date(b.start).getTime() - buffer;
    const ae = new Date(b.end).getTime() + buffer;
    return bs < ae && be > as;
  });
}
export function validRange(start: string, end: string) {
  const a = new Date(start).getTime(),
    b = new Date(end).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && a > Date.now() && b > a;
}
export function discountFor(db: Database, code: string, branchId: string, amount: number, now = Date.now()) {
  if (!code.trim()) return { discount: 0, voucher: undefined as Voucher | undefined, error: "" };
  const v = db.vouchers.find((x) => x.code.toUpperCase() === code.trim().toUpperCase());
  if (!v || !v.active) return { discount: 0, voucher: undefined, error: "Không tìm thấy Voucher đang hoạt động." };
  if (v.scope === "branch" && v.branchId !== branchId)
    return { discount: 0, voucher: undefined, error: "Voucher không áp dụng tại chi nhánh này." };
  if (new Date(v.start).getTime() > now || new Date(v.end).getTime() < now)
    return { discount: 0, voucher: undefined, error: "Voucher đã hết hạn hoặc chưa có hiệu lực." };
  if (v.quota <= v.used) return { discount: 0, voucher: undefined, error: "Voucher đã hết số lượt sử dụng." };
  if (amount < v.minSpend)
    return { discount: 0, voucher: undefined, error: "Đơn chưa đạt giá trị tối thiểu: " + money(v.minSpend) };
  const discount = Math.min(
    amount,
    v.maxDiscount ?? amount,
    v.type === "percent" ? (amount * v.value) / 100 : v.value,
  );
  return { discount: Math.round(discount), voucher: v, error: "" };
}
export const bookingTotal = (
  price: number,
  start: string,
  end: string,
  service: "self" | "driver",
  extras: string[],
  services: Database["services"] = [],
) => {
  const n = days(start, end);
  const base = price * n;
  const addonTotal =
    (service === "driver" ? 350000 * n : 0) +
    services
      .filter((s) => extras.includes(s.name))
      .reduce(
        (sum, s) =>
          sum +
          s.price *
            (s.unit === "ngay"
              ? n
              : s.unit === "gio"
                ? Math.ceil((Date.parse(end) - Date.parse(start)) / 3600000)
                : 1),
        0,
      );
  return { base, addonTotal, raw: base + addonTotal };
};
export function checkoutCost(
  db: Database,
  booking: Booking,
  newKm: number,
  returnedAt: string,
  damage: boolean,
  damageId?: string,
) {
  const init = booking.checkin?.km;
  const travelled = init == null ? 0 : Math.max(0, newKm - init);
  const maxKm = days(booking.start, booking.end) * db.settings.kmPerDay;
  const car = db.vehicles.find((v) => v.id === booking.vehicleId);
  const branchId = booking.branchId || car?.branchId;
  const rules = db.fees.filter((f) => f.branchId === branchId && f.active);
  const getRule = (kind: FeeRule["kind"]) =>
    rules.find((x) => x.kind === kind && (kind !== "damage" || x.id === damageId))?.amount ?? 0;
  const lateRate = getRule("late");
  const kmRate = getRule("km");
  const lateHours = Math.max(
    0,
    Math.ceil((new Date(returnedAt).getTime() - new Date(booking.end).getTime()) / 3600000),
  );
  const earlyHours = Math.max(
    0,
    Math.floor((new Date(booking.end).getTime() - new Date(returnedAt).getTime()) / 3600000),
  );
  const lateFee = lateHours * lateRate;
  const excessKm = Math.max(0, travelled - maxKm);
  const kmFee = excessKm * kmRate;
  const damageFee = damage ? getRule("damage") : 0;
  const refund =
    earlyHours > db.settings.refundEarlyHours
      ? Math.min(booking.total, earlyHours * db.settings.earlyRefundPerHour)
      : 0;
  return {
    travelled,
    maxKm,
    lateHours,
    lateFee,
    excessKm,
    kmFee,
    damageFee,
    refund,
    extraFee: lateFee + kmFee + damageFee,
  };
}
export const bookingStatus: Record<Booking["status"], string> = {
  holding: "Chờ thanh toán cọc",
  deposited: "Đã đặt cọc · Chờ KYC",
  "kyc-approved": "Đã duyệt KYC",
  rented: "Đang thuê",
  completed: "Hoàn thành",
  cancelled: "Đã hủy",
};
export const vehicleStatus: Record<Vehicle["status"], string> = {
  inactive: "Ngừng hoạt động",
  ready: "Sẵn sàng",
  rented: "Đang thuê",
  cleaning: "Chờ vệ sinh",
  maintenance: "Đang bảo trì",
};
export const kycStatus: Record<string, string> = {
  pending: "Chờ thẩm định",
  approved: "Đã duyệt",
  rejected: "Từ chối",
};

export function netRental(b: Booking) {
  return (b.paidDeposit ?? 0) + (b.paidBalance ?? 0) + (b.paidExtra ?? 0) - (b.paidRefund ?? 0);
}
export function earned(b: Booking) {
  return b.status === "completed"
    ? netRental(b)
    : b.status === "cancelled"
      ? Math.max(0, (b.paidDeposit ?? 0) - (b.paidRefund ?? 0))
      : 0;
}
