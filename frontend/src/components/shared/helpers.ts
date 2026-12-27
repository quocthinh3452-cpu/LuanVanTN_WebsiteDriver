"use client";
import type { Role } from "@/lib/types";
import { useOperations } from "./OperationsProvider";
import { useStore } from "./Store";
//file này chứa các hàm tiện ích được sử dụng trong các thành phần giao diện người dùng của ứng dụng. 
// Các hàm này bao gồm việc trích xuất giá trị từ FormData, chuyển đổi dữ liệu thành các tùy chọn cho các trường chọn, 
// lấy tham số truy vấn từ URL, tải xuống văn bản dưới dạng tệp và quản lý phạm vi dữ liệu dựa trên vai trò người dùng. 
// Các hàm này giúp giảm thiểu sự lặp lại mã và cải thiện khả năng tái sử dụng trong toàn bộ ứng dụng.
export const str = (f: FormData, k: string) => String(f.get(k) || "").trim();
export const num = (f: FormData, k: string) => Number(f.get(k));
export const opt = (arr: { id: string; name: string }[]) => arr.map((x) => ({ value: x.id, label: x.name }));
export const queryParam = (key: string) =>
  typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get(key) || "";

import { word, saveOffice } from "@/lib/office";
export function downloadText(name: string, text: string) {
  saveOffice(name, word(text));
}

export function useScope(role: Role) {
  const store = useStore();
  const operations = useOperations();
  const { session, toast } = store;
  const db = operations?.db ?? store.db;
  const mutate =
    operations?.mutate ??
    (async (fn: (prev: typeof db) => typeof db) => {
      store.mutate(fn);
      return true;
    });
  const command = operations?.command;
  const branchId =
    role === "manager" && operations
      ? (db.branches[0]?.id ?? "")
      : session?.role === role
        ? session.branchId
        : "b1";
  const own = (id: string) => role === "admin" || id === branchId;
  const cars = db.vehicles.filter((v) => own(v.branchId));
  const bookings = db.bookings.filter((b) => {
    const v = db.vehicles.find((v) => v.id === b.vehicleId);
    return b.branchId ? own(b.branchId) : !!v && own(v.branchId);
  });
  return { db, session, branchId, own, cars, bookings, mutate, toast, command };
}
