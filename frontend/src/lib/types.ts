export type Role = "customer" | "staff" | "manager" | "admin";
export type VehicleStatus = "ready" | "rented" | "cleaning" | "maintenance" | "inactive";
export type BookingStatus = "holding" | "deposited" | "kyc-approved" | "rented" | "completed" | "cancelled";
export type KycStatus = "pending" | "approved" | "rejected";
export type View =
  | "home"
  | "auth"
  | "search"
  | "profile"
  | "chat"
  | "booking"
  | "payment"
  | "history"
  | "branches"
  | "quick"
  | "review"
  | "detail"
  | "dashboard"
  | "kyc-review"
  | "checkin"
  | "checkout"
  | "vehicle-condition"
  | "shift"
  | "assignment"
  | "maintenance"
  | "finance"
  | "voucher"
  | "fees"
  | "report"
  | "settings"
  | "ai"
  | "banner"
  | "blacklist"
  | "fleet"
  | "branch-admin"
  | "staff-admin"
  | "catalog"
  | "feedback"
  | "invoices"
  | "simple";
export type Screen = { slug: string; title: string; view: View; required: boolean; subtitle: string };
export type Branch = {
  id: string;
  name: string;
  address: string;
  phone: string;
  mapsUrl: string;
  managerId: string;
  hours: string;
  active: boolean;
};
export type Vehicle = {
  id: string;
  plate: string;
  brand: string;
  name: string;
  category: string;
  seats: number;
  pricePerDay: number;
  pricePerHour?: number;
  branchId: string;
  status: VehicleStatus;
  km: number;
  fuel: number;
  image: string;
};
// Gia tri dong bo voi tai_khoan.trang_thai (MySQL).
export type AccountStatus = "hoat_dong" | "tam_khoa" | "danh_sach_den";
export type Person = {
  id: string;
  name: string;
  phone: string;
  password: string;
  hasInitialPassword?: boolean;
  role: Role;
  branchId: string;
  active: boolean;
  status?: AccountStatus;
  lockReason?: string;
  lockedBy?: string;
  lockedByName?: string;
  lockedAt?: string;
  licenseClass?: string;
  createdAt: string;
};
export type Kyc = {
  id: string;
  personId: string;
  phone: string;
  ccidMasked: string;
  licenseMasked: string;
  licenseClass: string;
  expiresAt: string;
  ccidPhoto: string;
  licensePhoto: string;
  status: KycStatus;
  reason?: string;
};
export type Booking = {
  id: string;
  branchId?: string;
  paidDeposit?: number;
  paidBalance?: number;
  paidExtra?: number;
  paidRefund?: number;
  vehicleId: string;
  personId: string;
  name: string;
  phone: string;
  start: string;
  end: string;
  service: "self" | "driver";
  addons: string[];
  voucher: string;
  base: number;
  addonTotal: number;
  discount: number;
  total: number;
  deposit: number;
  balance: number;
  createdAt: string;
  expiresAt: string;
  status: BookingStatus;
  handoverKyc?: string;
  paymentReview?: boolean;
  reviewAmount?: number;
  returnStaffId?: string;
  assignedStaffId?: string;
  assignedDriverId?: string;
  driverName?: string;
  scheduledForMe?: boolean;
  canCheckIn?: boolean;
  returnCoverReason?: "ended" | "absent" | "off" | "unassigned";
  canCheckOut?: boolean;
  dispatchViewer?: string;
  refund?: number;
  checkoutStaffId?: string;
  checkin?: { staffId?: string; staffName?: string; note?: string; receipt?: number; km: number; fuel: number; photo: string; collected: number; otp: string; at: string };
  checkout?: {
    km: number;
    fuel: number;
    photo: string;
    at: string;
    extraFee: number;
    refund: number;
    settled: boolean;
  };
  contractBody?: string;
  invoiceNo?: string;
  invoiceTotal?: number;
  rating?: number;
  reviewComment?: string;
  managerReply?: string;
  invoiceIssued?: boolean;
  reviewId?: string;
  cancelledAt?: string;
  forfeitedDeposit?: number;
  source?: "online" | "walkin";
  depositMethod?: "tien_mat" | "chuyen_khoan";
};
export type Voucher = {
  maxDiscount?: number | null;
  id: string;
  code: string;
  scope: "global" | "branch";
  branchId: string;
  type: "percent" | "fixed";
  value: number;
  minSpend: number;
  quota: number;
  used: number;
  start: string;
  end: string;
  active: boolean;
};
export type Shift = {
  id: string;
  personId: string;
  branchId: string;
  start: string;
  end: string;
  personName?: string;
  shiftNote?: string;
  attendance?: "cho_xac_nhan" | "da_xac_nhan" | "vang";
  actualStart?: string;
  actualEnd?: string;
  breakMinutes?: number;
  attendanceNote?: string;
  confirmedBy?: string;
  confirmedById?: string;
  confirmedAt?: string;
};
export type Task = {
  id: string;
  bookingId: string;
  staffId: string;
  driverId?: string;
  branchId: string;
  status: "assigned" | "done";
};
export type Maintenance = {
  id: string;
  vehicleId: string;
  start: string;
  end: string;
  description: string;
  cost: number;
  status: "planned" | "done";
  cancelled?: boolean;
  canCancel?: boolean;
  photo?: string;
};
export type FeeRule = {
  id: string;
  branchId: string;
  kind: "late" | "km" | "damage";
  name: string;
  amount: number;
  active: boolean;
};
export type Review = {
  id: string;
  bookingId: string;
  personId: string;
  stars: number;
  comment: string;
  images: string[];
  reply: string;
};
export type BlacklistRecord = {
  id: string;
  personId: string;
  branchId: string;
  source: "manager" | "admin";
  reason: string;
  evidence: string;
  createdAt: string;
  note?: string;
};
export type Category = {
  id: string;
  group: "Hãng xe" | "Loại xe" | "Dịch vụ";
  name: string;
  active: boolean;
  price?: number;
  unit?: string;
};
export type Settings = {
  depositPercent?: number;
  holdMinutes: number;
  cleaningBufferMinutes: number;
  selfLeadHours?: number;
  driverLeadHours?: number;
  minRentalHours?: number;
  branchHours?: Record<string, string>;
  kmPerDay: number;
  refundEarlyHours: number;
  earlyRefundPerHour: number;
};
export type AISettings = { model: string; prompt: string; enabled: boolean };
export type Banner = { heading: string; subtitle: string; image: string; enabled: boolean };
export type Driver = {
  id: string;
  branchId: string;
  name: string;
  grade: string;
  expiry: string;
  active: boolean;
};

export type Database = {
  drivers?: Driver[];
  services?: Array<{ name: string; price: number; unit: string }>;
  contracts?: Array<{ booking_id: number; body: string; accepted_at: string; accepted_by: string }>;
  branches: Branch[];
  vehicles: Vehicle[];
  people: Person[];
  kycs: Kyc[];
  bookings: Booking[];
  vouchers: Voucher[];
  shifts: Shift[];
  tasks: Task[];
  maintenance: Maintenance[];
  fees: FeeRule[];
  reviews: Review[];
  blacklist: BlacklistRecord[];
  categories: Category[];
  settings: Settings;
  ai: AISettings;
  banner: Banner;
};
export type Session = { personId: string; role: Role; branchId: string };
