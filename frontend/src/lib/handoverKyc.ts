import type { Booking } from "./types";

export function kycReady(b: Booking) {
  return b.status === "kyc-approved" && b.handoverKyc === "da_duyet";
}

export function kycLabel(b: Booking) {
  switch (b.handoverKyc) {
    case "cho_duyet": return "Chờ duyệt";
    case "tu_choi": return "Cần nộp lại";
    case "expired": return "GPLX chưa đủ hạn đến ngày trả";
    case "da_duyet": return b.status === "deposited" ? "Chờ xác nhận đơn" : "Đã duyệt";
    default: return "Chưa nộp";
  }
}
