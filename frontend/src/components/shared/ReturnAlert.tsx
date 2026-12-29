"use client";

import { useEffect, useState } from "react";
import { stamp } from "@/lib/shiftAttendance";
import type { Booking } from "@/lib/types";
import { Pill } from "./UI";

const reasons = {
  ended: "Nhận thay – Nhân viên phụ trách đã hết ca",
  absent: "Nhận thay – Nhân viên phụ trách vắng mặt",
  off: "Nhận thay – Nhân viên phụ trách không trong ca trực",
  unassigned: "Đơn chưa phân người thu – Ca trực tiếp nhận",
};

export function useReturnClock() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return now;
}

export function isOverdue(b: Booking, now: number) {
  return b.status === "rented" && !b.checkout?.at && now > stamp(b.end);
}

export function ReturnAlert({ booking: b, now, staff }: {
  booking: Booking;
  now: number;
  staff?: string;
}) {
  if (b.status !== "rented" || b.checkout?.at) return null;
  const late = isOverdue(b, now);
  const note = staff && b.canCheckOut && b.returnStaffId !== staff && b.returnCoverReason
    ? reasons[b.returnCoverReason] : "";
  if (!late && !note) return null;
  const mins = Math.floor((now - stamp(b.end)) / 60000);
  const elapsed = mins < 1 ? "dưới 1 phút"
    : (mins >= 60 ? Math.floor(mins / 60) + " giờ " : "") + mins % 60 + " phút";
  return (
    <div style={{ display: "grid", justifyItems: "start", gap: 5, marginTop: 6, whiteSpace: "normal" }}>
      {late && <Pill tone="red">Quá hạn trả xe · {elapsed}</Pill>}
      {note && <strong style={{ color: "#92400e", lineHeight: 1.4 }}>{note}</strong>}
    </div>
  );
}
