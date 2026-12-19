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
// Gia tri dong bo voi don_thue.trang_thai_ra_soat_phat_nguoi (MySQL).
export type FineReviewStatus =
  | "chua_ra_soat"
  | "dang_theo_doi"
  | "phat_hien_vi_pham"
  | "da_xu_ly"
  | "ket_thuc_theo_doi";
export type FineReview = {
  state: FineReviewStatus;
  staffCheckoutAt?: string;
  managerId?: string;
  note: string;
  startedAt?: string;
  resolvedAt?: string;
};
// Ban ghi phat nguoi duoc luu riêng tai bang phi_phat_sinh (loai_phi = phat_nguoi).
export type PhiPhatSinh = {
  id: string;
  bookingId: string;
  branchId: string;
  loai: "thu_them";
  loaiPhi: "phat_nguoi";
  soTien: number;
  lyDo: string;
  anhMinhChungUrls: string[];
  maThongBaoPhat: string;
  thoiGianViPham: string;
  maQuanLyDuyet: string;
  daDuyet: boolean;
  trangThaiThu: "chua_thu" | "da_thu";
  createdAt: string;
  ngayThu?: string;
  smsNotification?: { phone: string; message: string; status: "opened" | "manually-confirmed"; at: string };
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
  assignedStaffId?: string;
  assignedDriverId?: string;
  refund?: number;
  checkin?: { km: number; fuel: number; photo: string; collected: number; otp: string; at: string };
  checkout?: {
    km: number;
    fuel: number;
    photo: string;
    at: string;
    extraFee: number;
    refund: number;
    settled: boolean;
  };
  fineReview?: FineReview;
  contractBody?: string;
  invoiceNo?: string;
  invoiceTotal?: number;
  rating?: number;
  reviewComment?: string;
  managerReply?: string;
  paidFine?: number;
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
export type Shift = { id: string; personId: string; branchId: string; start: string; end: string };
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
  fineDays?: number;
  holdMinutes: number;
  cleaningBufferMinutes: number;
  kmPerDay: number;
  refundEarlyHours: number;
  earlyRefundPerHour: number;
};
export type AISettings = { model: string; prompt: string; enabled: boolean };
export type Banner = { heading: string; subtitle: string; image: string; enabled: boolean };
export type Database = {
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
  phiPhatSinh: PhiPhatSinh[];
  categories: Category[];
  settings: Settings;
  ai: AISettings;
  banner: Banner;
};
export type Session = { personId: string; role: Role; branchId: string };
