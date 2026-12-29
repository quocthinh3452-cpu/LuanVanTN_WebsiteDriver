"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, CarFront, Clock, ShieldCheck, Megaphone, X } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useStore } from "../shared/Store";
import { customerNotices, type Trip } from "./customerNotices";
import "./customerBell.css";

const icons = { car: CarFront, time: Clock, kyc: ShieldCheck, news: Megaphone };

function readIds(key: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}

export function CustomerBell({ personId }: { personId: string }) {
  const { authHeader, db } = useStore();
  const path = usePathname();
  const key = "tndrive.bell.v1." + personId;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const [feed, setFeed] = useState<{ trips: Trip[]; kyc?: string; now: number }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sync = () => setSeen(readIds(key));
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key]);

  useEffect(() => {
    if (!authHeader) return;
    const controller = new AbortController();
    const options = { authHeader, signal: controller.signal, cache: "no-store" as const };
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const trips = await apiFetch<Trip[]>("/api/customer/bookings/detail", options);
        if (!Array.isArray(trips)) throw new Error("Invalid bookings");
        // The bookings endpoint joins the customer's KYC record, including for past trips.
        const kyc = trips.length ? trips[0].kycStatus
          : (await apiFetch<{ status?: string }>("/api/customer/kyc", options)).status;
        if (!controller.signal.aborted) {
          const summaries = trips.map(({ id, branchId, vehicleName, status, startAt, endAt, expiresAt, paymentReview }) =>
            ({ id, branchId, vehicleName, status, startAt, endAt, expiresAt, paymentReview }));
          setFeed({ trips: summaries, kyc, now: Date.now() });
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally { loading = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [authHeader, path, open]);

  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!authHeader) return null;
  const items = customerNotices(feed?.trips || [], feed?.kyc, db.branches, db.banner, feed?.now || Date.now());
  const unread = items.filter((n) => !seen.includes(n.id));
  const read = items.filter((n) => seen.includes(n.id));
  function mark(ids: string[]) {
    const next = Array.from(new Set([...seen, ...readIds(key), ...ids])).slice(-500);
    setSeen(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session only */ }
  }

  return (
    <div className="tn-cbell" ref={root}>
      <button type="button" ref={trigger} className="tn-cbell-trigger"
        aria-label={`Thông báo, ${unread.length} chưa đọc`} aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <Bell size={21} aria-hidden />
        {unread.length > 0 && <span>{unread.length > 99 ? "99+" : unread.length}</span>}
      </button>
      {open && (
        <section className="tn-cbell-panel" aria-label="Thông báo">
          <div className="tn-cbell-top">
            <strong>Thông báo</strong>
            {unread.length > 0 && <button type="button" onClick={() => mark(unread.map(n => n.id))}>Đọc tất cả</button>}
            <button type="button" aria-label="Đóng thông báo" onClick={() => { setOpen(false); trigger.current?.focus(); }}><X size={18}/></button>
          </div>
          <div className="tn-cbell-list">
            {failed ? <p role="status">Chưa cập nhật được lịch thuê. Vui lòng kiểm tra lại trong Đơn thuê.</p>
              : !feed && <p role="status">Đang cập nhật lịch thuê…</p>}
            {[unread, read].map((group, index) => group.length > 0 && (
              <div key={index}>
                <h3>{index ? "Đã đọc" : "Mới"}</h3>
                {group.map((n) => {
                  const Icon = icons[n.icon];
                  return (
                    <a key={n.id} href={n.href} className="tn-cbell-row" onClick={() => { mark([n.id]); setOpen(false); }}>
                      <span className={"tn-cbell-icon " + n.icon}><Icon size={20} aria-hidden /></span>
                      <span><b>{n.title}</b><small>{n.body}</small></span>
                      {!index && <i aria-hidden />}
                    </a>
                  );
                })}
              </div>
            ))}
          </div>
          <a className="tn-cbell-footer" href="/customer/don-thue">Xem tất cả đơn thuê</a>
        </section>
      )}
    </div>
  );
}
