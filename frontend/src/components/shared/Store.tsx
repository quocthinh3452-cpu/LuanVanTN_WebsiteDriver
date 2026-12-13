"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import type { Database, Session, FineReviewStatus, Booking, Person, Role } from "@/lib/types";
import { seed } from "@/lib/seed";
import { expireHolds, nowValue } from "@/lib/rules";
import { apiFetch, tnDriveApi, type ApiUserMe } from "@/lib/api";

const KEY = "TNDRIVE_BUSINESS_V3_DATA";
const SESSION = "TNDRIVE_BUSINESS_V3_SESSION";
const AUTH_KEY = "TNDRIVE_BUSINESS_V3_AUTH";

const ROLE_MAP: Record<ApiUserMe["role"], Role> = {
  khach_hang: "customer",
  nhan_vien: "staff",
  quan_ly: "manager",
  quan_tri: "admin",
};

export function migrateDemoDatabase(original: Database): Database {
  const db = { ...original, phiPhatSinh: original.phiPhatSinh || [] };
  const states: Record<string, FineReviewStatus> = {
    "awaiting-manager": "dang_theo_doi",
    "waiting-police": "dang_theo_doi",
    "violation-detected": "phat_hien_vi_pham",
    cleared: "ket_thuc_theo_doi",
    chua_ra_soat: "chua_ra_soat",
    dang_theo_doi: "dang_theo_doi",
    phat_hien_vi_pham: "phat_hien_vi_pham",
    da_xu_ly: "da_xu_ly",
    ket_thuc_theo_doi: "ket_thuc_theo_doi",
  };
  return {
    ...db,
    bookings: db.bookings.map((b) => {
      const oldStatus = String(b.status);
      const status = (
        oldStatus === "pending-fine-review" ? (b.checkout?.settled ? "completed" : "rented") : b.status
      ) as Booking["status"];
      const oldReview = b.fineReview;
      const oldState = oldReview?.state ? String(oldReview.state) : "";
      const state = states[oldState] || (status === "completed" ? "ket_thuc_theo_doi" : "chua_ra_soat");
      const startedAt =
        oldReview?.startedAt || (oldReview as unknown as { checkedAt?: string })?.checkedAt || b.checkout?.at;
      const fineReview =
        status === "completed"
          ? {
              state,
              note: oldReview?.note || "Hồ sơ kế thừa từ bản V3 trước.",
              staffCheckoutAt: oldReview?.staffCheckoutAt || b.checkout?.at,
              startedAt,
              managerId: oldReview?.managerId,
              resolvedAt: oldReview?.resolvedAt,
            }
          : oldReview;
      return { ...b, status, fineReview };
    }),
  };
}

type Store = {
  db: Database;
  publicVehicles: Database["vehicles"] | null;
  catalogError: string;
  session: Session | null;
  authHeader: string | null;
  mutate: (fn: (prev: Database) => Database) => void;
  setSession: (s: Session | null, auth?: string | null) => void;
  loginFromApi: (user: ApiUserMe, password: string, auth: string) => Role;
  reset: () => void;
  toast: (text: string, kind?: "good" | "bad") => void;
};

const C = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<Database | null>(null);
  const [publicVehicles,setPublicVehicles]=useState<Database["vehicles"]|null>(null);
  const [catalogError,setCatalogError]=useState("");
  const [session, setS] = useState<Session | null>(null);
  const [authHeader, setAuthHeader] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: "good" | "bad" } | null>(null);

  useEffect(() => {
    try {
      const old = localStorage.getItem(KEY);
      setDb(old ? expireHolds(migrateDemoDatabase(JSON.parse(old) as Database)) : seed());
      const s = localStorage.getItem(SESSION);
      if (s) setS(JSON.parse(s) as Session);
      const a = sessionStorage.getItem(AUTH_KEY);
      localStorage.removeItem(AUTH_KEY);
      if (a) setAuthHeader(a);
    } catch {
      setDb(seed());
    }

    // Tai danh sach chi nhanh that tu Backend MySQL
    tnDriveApi
      .branches()
      .then((apiBranches) => {
        if (!Array.isArray(apiBranches) || apiBranches.length === 0) return;
        setDb((prev) => {
          if (!prev) return prev;
          const fallback = prev.branches[0];
          if (!fallback) return prev;
          const mapped = apiBranches.map((ab) => {
            const feId = `b${ab.id}`;
            const existing = prev.branches.find((x) => x.id === feId) || fallback;
            return {
              ...existing,
              id: feId,
              name: ab.name,
              address: ab.address,
              phone: ab.phone,
              active: ab.active,
            };
          });
          return { ...prev, branches: mapped };
        });
      })
      .catch(() => {
        // Giu nguyen du lieu fallback neu Backend tam tat
      });
  }, []);

  useEffect(()=>{
    let live=true;
    const refresh=()=>apiFetch<Database["vehicles"]>("/api/public/vehicles",{cache:"no-store"}).then(rows=>{
      if(!live)return;const vehicles=rows.map(v=>({...v,image:v.image||""}));setPublicVehicles(vehicles);setCatalogError("");
      setDb(prev=>prev?{...prev,vehicles:[...vehicles,...prev.vehicles.filter(v=>!vehicles.some(x=>x.id===v.id))]}:prev);
    }).catch(()=>{if(live){setCatalogError("Không tải được danh sách xe. Vui lòng thử lại.");setPublicVehicles(null);}});
    void refresh();const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);return()=>{live=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[]);
  useEffect(()=>{
    let live=true;
    const refresh=()=>apiFetch<Pick<Database,"settings"|"banner"|"vouchers"|"ai">>("/api/public/operations").then(data=>{
      if(live)setDb(prev=>prev?{...prev,settings:data.settings,banner:data.banner,vouchers:data.vouchers,ai:{...prev.ai,...data.ai}}:prev);
    }).catch(()=>{});
    void refresh();const timer=setInterval(refresh,30000);return()=>{live=false;clearInterval(timer);};
  },[]);

  useEffect(() => {
    if (!db) return;
    localStorage.setItem(KEY, JSON.stringify(db));
  }, [db]);

  useEffect(() => {
    const timer = setInterval(() => setDb((d) => (d ? expireHolds(d) : d)), 10000);
    return () => clearInterval(timer);
  }, []);

  function mutate(fn: (prev: Database) => Database) {
    setDb((prev) => (prev ? fn(expireHolds(prev)) : prev));
  }

  function setSession(next: Session | null, auth?: string | null) {
    setS(next);
    if (next) {
      localStorage.setItem(SESSION, JSON.stringify(next));
      if (auth !== undefined) {
        setAuthHeader(auth);
        if (auth) sessionStorage.setItem(AUTH_KEY, auth);
        else sessionStorage.removeItem(AUTH_KEY);
      }
    } else {
      localStorage.removeItem(SESSION);
      setAuthHeader(null);
      sessionStorage.removeItem(AUTH_KEY);
      localStorage.removeItem(AUTH_KEY);
    }
  }

  function loginFromApi(user: ApiUserMe, password: string, auth: string): Role {
    const mappedRole = ROLE_MAP[user.role] || "customer";
    const branchId = user.branchId ? `b${user.branchId}` : "b1";
    let resolvedPersonId = `u${user.id}`;

    mutate((prev) => {
      const existing = prev.people.find((p) => p.phone === user.phone);
      if (existing) {
        resolvedPersonId = existing.id;
        return {
          ...prev,
          people: prev.people.map((p) =>
            p.id === existing.id
              ? { ...p, name: user.name, email: user.email || p.email, role: mappedRole, branchId, active: true, password: "" }
              : p
          ),
        };
      }
      const newPerson: Person = {
        id: resolvedPersonId,
        name: user.name,
        phone: user.phone,
        email: user.email || "",
        password:"",
        role: mappedRole,
        branchId,
        active: true,
        createdAt: nowValue(),
      };
      return { ...prev, people: [newPerson, ...prev.people] };
    });

    setSession({ personId: resolvedPersonId, role: mappedRole, branchId }, auth);
    return mappedRole;
  }

  function reset() {
    const fresh = seed();
    setDb(fresh);
    setSession(null);
    toast("Đã khôi phục dữ liệu demo.");
  }

  function toast(text: string, kind: "good" | "bad" = "good") {
    if (kind === "bad" && typeof window !== "undefined" && document.querySelector(".modal-content")) {
      window.dispatchEvent(new CustomEvent("tndrive:modal-error", { detail: text }));
      return;
    }
    setMessage({ text, kind });
    if (kind === "good" && typeof window !== "undefined") window.dispatchEvent(new Event("tndrive:form-success"));
    setTimeout(() => setMessage(null), 4200);
  }
  
  if (!db)
    return (
      <div style={{ display: "grid", placeItems: "center", minHeight: "100vh", fontFamily: "Arial", color: "#1765d8" }}>
        Đang khởi tạo TN DRIVE...
      </div>
    );

  return (
    <C.Provider value={{ db, publicVehicles, catalogError, session, authHeader, mutate, setSession, loginFromApi, reset, toast }}>
      {children}
      {message && (
        <div className={"toast " + message.kind}>
          <span>{message.kind === "good" ? "✓" : "!"}</span>
          {message.text}
          <button onClick={() => setMessage(null)}>×</button>
        </div>
      )}
    </C.Provider>
  );
}

export function useStore() {
  const c = useContext(C);
  if (!c) throw Error("StoreProvider missing");
  return c;
}