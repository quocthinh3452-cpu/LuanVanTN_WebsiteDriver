"use client";

import { useEffect, useState } from "react";
import type { Settings } from "@/lib/types";
import { bookingWindow, toInputDateTime, type RentalMode } from "@/lib/bookingWindow";

export function useBookingWindow(
  settings: Settings, branchId: string, service: RentalMode, start: string, end: string,
) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  return bookingWindow(settings, branchId, service, start, end, now);
}

// Dùng cho trang chi tiết và đặt xe. Giữ nguyên thời gian khách đã chọn trên trang tìm kiếm.
export function useTripDates(settings: Settings, branchId: string, quick = false) {
  const [service, setService] = useState<RentalMode>("self");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [initialized, setInitialized] = useState(false);
  useEffect(() => {
    if (initialized || !branchId) return;
    const query = new URLSearchParams(window.location.search);
    const mode = !quick && query.get("service") === "driver" ? "driver" : "self";
    const requested = toInputDateTime(query.get("start") || "");
    // Chừa ít phút để khách hoàn tất biểu mẫu trước khi hết hạn đặt.
    const suggested = bookingWindow(settings, branchId, mode, requested, "", Date.now() + 10 * 60000);
    setService(mode);
    setStart(requested || suggested.minStart);
    setEnd(toInputDateTime(query.get("end") || "") || suggested.minEnd);
    setInitialized(true);
  }, [initialized, branchId, quick, settings]);
  const windowInfo = useBookingWindow(settings, branchId, service, start, end);
  return { service, setService, start, setStart, end, setEnd, windowInfo };
}
