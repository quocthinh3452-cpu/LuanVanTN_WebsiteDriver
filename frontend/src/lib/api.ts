const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081";

export function makeBasicAuth(phone: string, password: string) {
  return "Basic " + btoa(String.fromCharCode(...new TextEncoder().encode(`${phone}:${password}`)));
}

export async function apiFetch<T>(path: string, options: RequestInit & { authHeader?: string } = {}): Promise<T> {
  const { authHeader, headers, ...rest } = options;
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      ...(rest.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(authHeader ? { Authorization: authHeader } : {}),
      ...(headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || data?.message || `Lỗi kết nối (${res.status})`);
  }
  return data as T;
}

export interface ApiUserMe {
  id: number;
  name: string;
  phone: string;
  role: "khach_hang" | "nhan_vien" | "quan_ly" | "quan_tri";
  branchId: number | null;
  mustChangePassword?: boolean;
}

export interface ApiBranch {
  id: number;
  name: string;
  address: string;
  phone: string;
  active: boolean;
}

// [MỚI] Kiểu dữ liệu khớp với record OcrResult trả về từ FptAiOcrService ở Backend
export interface ApiOcrResult {
  type: "cccd" | "gplx";
  idNumber: string; // Số CCCD (12 số) hoặc số GPLX
  fullName: string; // Họ tên trên giấy tờ
  dob: string; // Ngày sinh (yyyy-MM-dd)
  expiryDate: string; // Ngày hết hạn (yyyy-MM-dd, dùng cho GPLX)
  licenseClass: string; // Hạng GPLX đã chuẩn hóa (B, B1, C, D)
  address: string; // Địa chỉ trên giấy tờ
  demoMode: boolean; // true nếu backend đang bật fpt.ai.demo-mode: true
}
export interface KycSlotCheck {
  slot: string;
  ok: boolean;
  detectedType: string;
  orientation: string;
  quality: string;
  issue: string;
}

export interface KycVerifyResult {
  checked: boolean;
  passed: boolean;
  summary: string;
  issues: string[];
  warnings: string[];
  slots: KycSlotCheck[];
}


export const tnDriveApi = {
  // Public
  branches: () => apiFetch<ApiBranch[]>("/api/public/branches"),
  availableVehicles: (branchId: number, from: string, to: string, driver = false, staffAuth?: string) =>
    apiFetch<any[]>(
      `/api/public/vehicles/available?branchId=${branchId}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&driver=${driver}`,
      { authHeader: staffAuth, cache: "no-store" },
    ),
  register: (name: string, phone: string, password: string) =>
    apiFetch<{ customerId: number }>("/api/public/register", {
      method: "POST",
      body: JSON.stringify({ name, phone, password }),
    }),
  quickBookingWithFile: (body: FormData) =>
    apiFetch<{ bookingId: number; total: number; deposit: number; expiresAt: string; licensePhotoUrl: string }>(
      "/api/public/quick-booking",
      { method: "POST", body },
    ),
  quickBooking: (payload: {
    name: string;
    phone: string;
    tempPassword: string;
    vehicleId: number;
    from: string;
    to: string;
    licensePhotoUrl: string;
  }) =>
    apiFetch<{ bookingId: number; total: number; deposit: number; expiresAt: string }>(
      "/api/public/quick-booking",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  // Auth & Profile (chi dung SDT)
  me: (authHeader: string) => apiFetch<ApiUserMe>("/api/auth/me", { authHeader }),
  updateProfile: (authHeader: string, payload: { name: string; oldPassword?: string; newPassword?: string }) =>
    apiFetch<{ status: string }>("/api/auth/profile", {
      method: "PUT",
      authHeader,
      body: JSON.stringify(payload),
    }),

  initialPassword: (authHeader: string, id: number) =>
    apiFetch<{ password: string }>(`/api/admin/employees/${id}/initial-password`, {
      authHeader,
      cache: "no-store",
    }),

  // Customer
  myBookings: (authHeader: string) => apiFetch<any[]>("/api/customer/bookings", { authHeader }),
  myBookingDetails: (authHeader: string) => apiFetch<any[]>("/api/customer/bookings/detail", { authHeader }),

  // [MỚI] Gửi ảnh CCCD mặt trước ("cccd") hoặc ảnh GPLX ("gplx") lên Backend để quét OCR
  scanKycDocument: (authHeader: string, type: "cccd" | "gplx", file: File) => {
    const formData = new FormData();
    formData.append("type", type);
    formData.append("file", file);
    return apiFetch<ApiOcrResult>("/api/customer/kyc/ocr", {
      method: "POST",
      authHeader,
      body: formData,
    });
  },

  verifyKycImages: (
    authHeader: string,
    payload: {
      cccdFront: File;
      cccdBack: File;
      gplx: File;
      soCccd: string;
      soGplx: string;
      hangGplx: string;
      ngayHetHanGplx: string;
    },
  ) => {
    const formData = new FormData();
    formData.append("cccdFront", payload.cccdFront);
    formData.append("cccdBack", payload.cccdBack);
    formData.append("gplx", payload.gplx);
    formData.append("soCccd", payload.soCccd);
    formData.append("soGplx", payload.soGplx);
    formData.append("hangGplx", payload.hangGplx);
    formData.append("ngayHetHanGplx", payload.ngayHetHanGplx);
    return apiFetch<KycVerifyResult>("/api/customer/kyc/verify-images", {
      method: "POST",
      authHeader,
      body: formData,
    });
  },

  myKyc: (authHeader: string) =>
    apiFetch<{
      exists: boolean;
      soCccd?: string;
      soGplx?: string;
      ngayHetHanGplx?: string;
      hangGplx?: string;
      anhCccdTruocUrl?: string;
      anhCccdSauUrl?: string;
      anhGplxUrl?: string;
      status?: "cho_duyet" | "da_duyet" | "tu_choi";
      reason?: string;
    }>("/api/customer/kyc", { authHeader, cache: "no-store" }),

  submitKyc: (
    authHeader: string,
    payload: {
      soCccd: string;
      soGplx: string;
      ngayHetHanGplx: string;
      anhCccdTruocUrl: string;
      anhCccdSauUrl: string;
      anhGplxUrl: string;
      hangGplx?: string;
    },
  ) =>
    apiFetch<{ status: string }>("/api/customer/kyc", {
      method: "POST",
      authHeader,
      body: JSON.stringify(payload),
    }),
  holdBooking: (
    authHeader: string,
    vehicleId: number,
    from: string,
    to: string,
    voucherCode?: string,
    driver = false,
    extras: string[] = [],
  ) =>
    apiFetch<{ bookingId: number; total: number; deposit: number; expiresAt: string }>(
      "/api/customer/bookings/holds",
      {
        method: "POST",
        authHeader,
        body: JSON.stringify({ vehicleId, from, to, voucherCode, driver, extras }),
      },
    ),
  payDeposit: (
    authHeader: string,
    bookingId: number,
    method: string,
    txCode: string,
    contract: string,
    agreed: boolean,
  ) =>
    apiFetch<{ bookingId: number; status: string }>(`/api/customer/bookings/${bookingId}/deposit`, {
      method: "POST",
      authHeader,
      body: JSON.stringify({ method, txCode, contract, agreed }),
    }),
  // [MỚI] Khởi tạo phiên thanh toán đặt cọc qua VNPay Sandbox
  initVnpayDeposit: (
    authHeader: string,
    bookingId: number,
    payload: { agreed: boolean; contract: string },
  ) =>
    apiFetch<{ paymentUrl: string; txnRef: string }>(
      `/api/customer/bookings/${bookingId}/deposit/vnpay`,
      {
        method: "POST",
        authHeader,
        body: JSON.stringify(payload),
      },
    ),
  cancelBooking: (authHeader: string, bookingId: number) =>
    apiFetch<{ bookingId: number; status: string }>(`/api/customer/bookings/${bookingId}/cancel`, {
      method: "POST",
      authHeader,
    }),
  reviewTrip: (
    authHeader: string,
    bookingId: number,
    payload: { rating: number; comment?: string; photoUrl?: string; photoUrls?: string[] },
  ) =>
    apiFetch<{ bookingId: number; rating: number }>(`/api/customer/bookings/${bookingId}/review`, {
      method: "POST",
      authHeader,
      body: JSON.stringify(payload),
    }),

  // Staff
  staffBookings: (authHeader: string, branchId: number) =>
    apiFetch<any[]>(`/api/staff/bookings?branchId=${branchId}`, { authHeader }),
  staffSchedule: (authHeader: string) => apiFetch<any[]>("/api/staff/schedule", { authHeader }),
  staffVehicles: (authHeader: string, branchId: number) =>
    apiFetch<any[]>(`/api/staff/vehicles?branchId=${branchId}`, { authHeader }),
  pendingKyc: (authHeader: string, branchId: number) =>
    apiFetch<any[]>(`/api/staff/kyc/pending?branchId=${branchId}`, { authHeader }),
  approveKyc: (authHeader: string, customerId: number, branchId: number) =>
    apiFetch<any>(`/api/staff/kyc/${customerId}/approve?branchId=${branchId}`, {
      method: "POST",
      authHeader,
    }),
  rejectKyc: (authHeader: string, customerId: number, branchId: number, reason: string) =>
    apiFetch<any>(`/api/staff/kyc/${customerId}/reject?branchId=${branchId}`, {
      method: "POST",
      authHeader,
      body: JSON.stringify({ reason }),
    }),
  checkIn: (
  authHeader: string,
  bookingId: number,
  payload: {
    soKm: number;
    nhienLieu: number;
    collectedBalance: number;
    conditionNote?: string;
    photoUrl: string;
    driverId?: string;
  },
) =>
  apiFetch<any>(`/api/staff/bookings/${bookingId}/checkin`, {
    method: "POST",
    authHeader,
    body: JSON.stringify(payload),
  }),
  checkOut: (
    authHeader: string,
    bookingId: number,
    payload: {
      soKm: number;
      nhienLieu: number;
      returnAt: string;
      damage: boolean;
      damageId?: number;
      extraFee: number;
      refund: number;
      photoUrl: string;
    },
  ) =>
    apiFetch<any>(`/api/staff/bookings/${bookingId}/checkout`, {
      method: "POST",
      authHeader,
      body: JSON.stringify(payload),
    }),
  updateVehicleCondition: (
    authHeader: string,
    vehicleId: number,
    payload: { status: string; soKm: number; nhienLieu: number; reason?: string; photoUrl?: string },
  ) =>
    apiFetch<any>(`/api/staff/vehicles/${vehicleId}/condition`, {
      method: "PATCH",
      authHeader,
      body: JSON.stringify(payload),
    }),
  // Chatbot (Khach vang lai & Khach da dang nhap)
  publicChatConfig: () =>
    apiFetch<{
      enabled: boolean;
      model: string;
      geminiConfigured: boolean;
      guestTopics: Array<{ question: string; answer: string }>;
    }>("/api/public/chat/config", { cache: "no-store" }),

  publicChat: (message: string) =>
    apiFetch<{ reply: string; requireLogin: boolean; mode: string }>("/api/public/chat", {
      signal: AbortSignal.timeout(13000),
      method: "POST",
      body: JSON.stringify({ message }),
    }),

  customerChat: (authHeader: string, message: string, history: Array<{ role: "user" | "bot"; text: string }>) =>
    apiFetch<{ reply: string; requireLogin: boolean; mode: string }>("/api/customer/chat", {
      signal: AbortSignal.timeout(13000),
      method: "POST",
      authHeader,
      body: JSON.stringify({ message, history }),
    }),
};
