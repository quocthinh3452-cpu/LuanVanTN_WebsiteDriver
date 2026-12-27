//file này chứa danh sách các màn hình trong hệ thống, được phân loại theo vai trò người dùng.
//  Mỗi màn hình có các thuộc tính như slug, title, view, subtitle và required. 
// Các màn hình này được sử dụng để xây dựng giao diện người dùng và điều hướng trong ứng dụng.
"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api";
import type { Database, Role } from "@/lib/types";
import { useStore } from "./Store";
import { buildCommand } from "@/lib/operations";
type Operations = { db: Database; mutate: (fn: (prev: Database) => Database) => Promise<boolean>; command: (name: string, payload: object) => Promise<boolean>; busy: boolean };
const Context = createContext<Operations | null>(null);
export const useOperations = () => useContext(Context);
export function OperationsProvider({ role, children }: { role: Role; children: ReactNode }) {
    const { authHeader, session, toast } = useStore();
    const [db, setDb] = useState<Database | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [attempt, retry] = useState(0);
    const version = useRef(0), lock = useRef(false), latest = useRef<Database | null>(null);
    const base = `/api/${role}/operations`;
    useEffect(() => {
        let live = true; setDb(null); latest.current = null; setError("");
        if (!authHeader || session?.role !== role) { setError("Vui lòng đăng nhập bằng tài khoản có quyền truy cập."); return; }
        const refresh = () => { if (lock.current) return; const at = version.current; apiFetch<Database>(base, { authHeader }).then(data => { if (live && !lock.current && at === version.current) { latest.current = data; setDb(data); setError(""); } }).catch(e => { if (live && !latest.current) setError(e.message); }); };
        refresh(); const timer = setInterval(refresh, 30000); window.addEventListener("focus", refresh);
        return () => { live = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
    }, [authHeader, role, session?.role, base, attempt]);
    async function command(name: string, payload: object) { if (!authHeader || lock.current) { toast("Đang xử lý hoặc chưa đăng nhập.", "bad"); return false; } lock.current = true; version.current++; setBusy(true); try { const next = await apiFetch<Database>(`${base}/${name}`, { authHeader, method: "POST", body: JSON.stringify(payload) }); latest.current = next; setDb(next); return true; } catch (e) { toast(e instanceof Error ? e.message : "Thao tác thất bại", "bad"); return false; } finally { lock.current = false; setBusy(false); } }
    async function mutate(fn: (prev: Database) => Database) { try { if (!latest.current) return false; const c = buildCommand(latest.current, fn(latest.current)); return await command(c.name, c.payload); } catch (e) { toast(e instanceof Error ? e.message : "Thao tác không hỗ trợ", "bad"); return false; } }
    if (error) return <div className="panel"><p>{error}</p><button className="btn" onClick={() => retry(x => x + 1)}>Tải lại dữ liệu</button></div>;
    if (!db) return <div className="panel">Đang tải dữ liệu...</div>;
    return <Context.Provider value={{ db, mutate, command, busy }}>{busy && <p role="status">Đang lưu dữ liệu...</p>}{children}</Context.Provider>;
}
