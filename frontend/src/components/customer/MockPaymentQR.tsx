"use client";
import { QRCodeSVG } from "qrcode.react";

type MockPaymentQRProps = {
  method: string;
  bookingId: string | number;
  amount: number;
};

export function MockPaymentQR({ method, bookingId, amount }: MockPaymentQRProps) {
  const isMoMo = method.toLowerCase().includes("momo");
  const label = isMoMo ? "MoMo" : "VNPay";
  const accent = isMoMo ? "#a50064" : "#005baa";
  const roundedAmount = Math.round(Number(amount) || 0);

  const qrPayload = [
    "TNDRIVE-DEMO",
    `METHOD=${label.toUpperCase()}`,
    `ORDER=${bookingId}`,
    `AMOUNT=${roundedAmount}`,
    `REF=TND-${bookingId}-${label.toUpperCase()}`,
  ].join("|");

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        textAlign: "center",
      }}
    >
      <div
        style={{
          background: "#fff",
          padding: 12,
          borderRadius: 12,
          border: `2px solid ${accent}`,
          lineHeight: 0,
        }}
      >
        <QRCodeSVG
          value={qrPayload}
          size={180}
          level="M"
          fgColor={accent}
          bgColor="#ffffff"
        />
      </div>

      <b style={{ color: accent }}>
        {label} · Giao dịch cọc 30% ({roundedAmount.toLocaleString("vi-VN")} ₫)
      </b>
      <span style={{ fontSize: 13, color: "#64748b" }}>
        Mã QR mô phỏng để kiểm thử — không chuyển tiền qua cổng thanh toán.
      </span>
      <small style={{ fontSize: 12, color: "#94a3b8" }}>
        Nội dung chuyển: TND-{bookingId} ({label})
      </small>
    </div>
  );
}
