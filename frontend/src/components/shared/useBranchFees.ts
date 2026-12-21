"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { FeeRule, Settings } from "@/lib/types";

type Policy = Pick<Settings, "kmPerDay" | "refundEarlyHours" | "earlyRefundPerHour"> & {
  branchId: string;
  rules: FeeRule[];
};

type Snapshot = {
  path: string;
  policy: Policy | null;
  error: string;
};

// Không dùng phí mẫu khi máy chủ chưa trả về dữ liệu của đúng chi nhánh.
export function useBranchFees(branchId: string, access: "public" | "staff", authHeader?: string | null) {
  const path = (access === "public" ? "/api/public/operations/fees" : "/api/staff/fee-policy")
    + "?branchId=" + branchId.slice(1);
  const enabled = /^b[1-9]\d*$/.test(branchId) && (access === "public" || !!authHeader);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled) return null;
    pending.current?.abort();
    const ctrl = new AbortController();
    pending.current = ctrl;
    const timer = window.setTimeout(() => ctrl.abort(), 12000);
    try {
      const data = await apiFetch<Policy>(path, {
        authHeader: access === "staff" ? authHeader ?? undefined : undefined,
        cache: "no-store", signal: ctrl.signal,
      });
      if (pending.current !== ctrl) return null;
      if (data.branchId !== branchId || !Array.isArray(data.rules) ||
          data.rules.some(r => !r.active || r.branchId !== branchId || !/^f[1-9]\d*$/.test(r.id) ||
            !Number.isSafeInteger(r.amount) || r.amount < 0 || !["late", "km", "damage"].includes(r.kind)) ||
          ![data.kmPerDay, data.refundEarlyHours, data.earlyRefundPerHour].every(n => Number.isSafeInteger(n) && n >= 0))
        throw Error("Bảng phí chi nhánh không hợp lệ.");
      setSnapshot(prev => prev?.path === path && !prev.error && JSON.stringify(prev.policy) === JSON.stringify(data)
        ? prev : { path, policy: data, error: "" });
      return data;
    } catch (err) {
      if (pending.current === ctrl) {
        const error = err instanceof Error && !ctrl.signal.aborted ? err.message : "Không tải được bảng phí.";
        setSnapshot(prev => ({ path, error, policy: prev?.path === path ? prev.policy : null }));
      }
      return null;
    } finally {
      window.clearTimeout(timer);
      if (pending.current === ctrl) pending.current = null;
    }
  }, [access, authHeader, branchId, enabled, path]);

  useEffect(() => {
    setSnapshot(null);
    if (!enabled) return;
    void refresh();
    const update = () => {
      if (!document.hidden && !pending.current) void refresh();
    };
    const timer = window.setInterval(update, 15000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [enabled, refresh]);

  const current = enabled && snapshot?.path === path ? snapshot : null;
  return { policy: current?.policy ?? null, error: current?.error ?? "", refresh };
}
