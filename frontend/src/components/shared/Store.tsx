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
  const [publicVehicles, setPublicVehicles] = useState<Database["vehicles"] | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [session, setS] = useState<Session | null>(null);
  const [authHeader, setAuthHeader] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: "good" | "bad" } | null>(null);

  useEffect(() => {
    try {
      const old = localStorage.getItem(KEY);
      setDb({
        ...(old ? expireHolds(migrateDemoDatabase(JSON.parse(old) as Database)) : seed()),
        vouchers: [],
        services: [],
      });

      const storedAuth = localStorage.getItem(AUTH_KEY) || sessionStorage.getItem(AUTH_KEY);
      sessionStorage.removeItem(AUTH_KEY);
      const storedSession = localStorage.getItem(SESSION);

      if (storedAuth) {
        localStorage.setItem(AUTH_KEY, storedAuth);
        setAuthHeader(storedAuth);
        if (storedSession) {
          setS(JSON.parse(storedSession) as Session);
        }
        // Xác thực lại danh tính thật từ Backend để đảm bảo session luôn khớp 100% với authHeader
        tnDriveApi
          .me(storedAuth)
          .then((me) => {
            const mappedRole = ROLE_MAP[me.role] || "customer";
            const branchId = me.branchId ? `b${me.branchId}` : "b1";
            const personId = `u${me.id}`;
            setDb((prev) => {
              if (!prev) return prev;
              const exists = prev.people.some((p) => p.id === personId);
              const nextPeople = exists
                ? prev.people.map((p) =>
                    p.id === personId
                      ? { ...p, name: me.name, phone: me.phone, role: mappedRole, branchId, active: true }
                      : p,
                  )
                : [
                    {
                      id: personId,
                      name: me.name,
                      phone: me.phone,
                      password: "",
                      role: mappedRole,
                      branchId,
                      active: true,
                      createdAt: nowValue(),
                    },
                    ...prev.people.filter((p) => p.phone !== me.phone),
                  ];
              return { ...prev, people: nextPeople };
            });
            const verifiedSession: Session = { personId, role: mappedRole, branchId };
            setS(verifiedSession);
            localStorage.setItem(SESSION, JSON.stringify(verifiedSession));
          })
          .catch(() => {
            localStorage.removeItem(SESSION);
            localStorage.removeItem(AUTH_KEY);
            setS(null);
            setAuthHeader(null);
          });
      } else {
        localStorage.removeItem(SESSION);
        setS(null);
        setAuthHeader(null);
      }
    } catch {
      setDb({ ...seed(), services: [], vouchers: [] });
    }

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
      .catch(() => {});
  }, []);

  // Đồng bộ tự động nếu người dùng đăng nhập/đăng xuất ở tab khác
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === SESSION || e.key === AUTH_KEY) {
        const nextSessionRaw = localStorage.getItem(SESSION);
        const nextAuth = localStorage.getItem(AUTH_KEY);
        if (nextSessionRaw && nextAuth) {
          setS(JSON.parse(nextSessionRaw) as Session);
          setAuthHeader(nextAuth);
        } else {
          setS(null);
          setAuthHeader(null);
        }
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    let live = true;
    const refresh = () =>
      apiFetch<Database["vehicles"]>("/api/public/vehicles", { cache: "no-store" })
        .then((rows) => {
          if (!live) return;
          const vehicles = rows.map((v) => ({ ...v, image: v.image || "" }));
          setPublicVehicles(vehicles);
          setCatalogError("");
          setDb((prev) =>
            prev
              ? {
                  ...prev,
                  vehicles: [...vehicles, ...prev.vehicles.filter((v) => !vehicles.some((x) => x.id === v.id))],
                }
              : prev,
          );
        })
        .catch(() => {
          if (live) {
            setCatalogError("Không tải được danh sách xe. Vui lòng thử lại.");
            setPublicVehicles(null);
          }
        });
    void refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const refresh = () =>
      apiFetch<Pick<Database, "services" | "settings" | "banner" | "vouchers" | "ai">>("/api/public/operations")
        .then((data) => {
          if (live)
            setDb((prev) =>
              prev
                ? {
                    ...prev,
                    services: data.services,
                    settings: data.settings,
                    banner: data.banner,
                    vouchers: data.vouchers,
                    ai: { ...prev.ai, ...data.ai },
                  }
                : prev,
            );
        })
        .catch(() => {});
    void refresh();
    const timer = setInterval(refresh, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!db) return;
    localStorage.setItem(
      KEY,
      JSON.stringify(db, (key, value) => (key === "contractBody" ? undefined : value)),
    );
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
        if (auth) localStorage.setItem(AUTH_KEY, auth);
        else localStorage.removeItem(AUTH_KEY);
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
    const resolvedPersonId = `u${user.id}`;

    mutate((prev) => {
      const existing = prev.people.find((p) => p.id === resolvedPersonId || p.phone === user.phone);
      if (existing) {
        return {
          ...prev,
          people: prev.people.map((p) =>
            p.id === existing.id
              ? {
                  ...p,
                  id: resolvedPersonId,
                  name: user.name,
                  phone: user.phone,
                  role: mappedRole,
                  branchId,
                  active: true,
                  password: "",
                }
              : p,
          ),
        };
      }
      const newPerson: Person = {
        id: resolvedPersonId,
        name: user.name,
        phone: user.phone,
        password: "",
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
      <div
        style={{ display: "grid", placeItems: "center", minHeight: "100vh", fontFamily: "Arial", color: "#1765d8" }}
      >
        Đang khởi tạo TN DRIVE...
      </div>
    );

  return (
    <C.Provider
      value={{
        db,
        publicVehicles,
        catalogError,
        session,
        authHeader,
        mutate,
        setSession,
        loginFromApi,
        reset,
        toast,
      }}
    >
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
