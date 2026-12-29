"use client";
import { isOverdue, ReturnAlert, useReturnClock } from "./ReturnAlert";
import { localMinute, stamp } from "@/lib/shiftAttendance";
import { useState } from "react";
import type { Booking, Role } from "@/lib/types";
import { useScope } from "./helpers";
import { Panel, Notice, DataTable, BookingBadge, MetricGrid } from "./UI";
import { bookingStatus, dt, money, earned } from "@/lib/rules";

const normalize = (value: string) => value.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");

type BookingFilter = "all" | "late" | Booking["status"];
const bookingFilters: BookingFilter[] = ["all", ...(Object.keys(bookingStatus) as Booking["status"][])];

export function InternalDashboard({ role }: { role: Role }) {
  const { db, cars, bookings } = useScope(role);
  const paid = bookings;
  const income = paid.reduce((s, b) => s + earned(b), 0);
  const metrics = [
    { label: "Đơn thuê tại phạm vi", value: String(bookings.length), detail: "Tất cả trạng thái" },
    {
      label: "Xe sẵn sàng",
      value: String(cars.filter((v) => v.status === "ready").length),
      detail: `/ ${cars.length} phương tiện`,
    },
    {
      label: "Chờ xử lý KYC",
      value: String(bookings.filter((b) => b.status === "deposited").length),
      detail: "Cần nhân viên duyệt",
    },
    role === "staff"
      ? {
          label: "Đang thuê",
          value: String(bookings.filter((b) => b.status === "rented").length),
          detail: "Đã giao xe",
        }
      : { label: "Doanh thu thuê xe", value: money(income), detail: "Đơn hoàn thành và cọc giữ lại" },
  ];
  const [statusFilter, setStatusFilter] = useState<BookingFilter>("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const manager = role === "manager";
  const canFilter = role === "staff" || role === "admin" || manager;
  const [query, setQuery] = useState("");
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const now = useReturnClock();
  const filters: BookingFilter[] = manager ? [...bookingFilters, "late"] : bookingFilters;
  const scopedBookings = role === "admin" && branchFilter !== "all"
    ? bookings.filter((b) => {
        const branch = b.branchId || db.vehicles.find((v) => v.id === b.vehicleId)?.branchId;
        return branch === branchFilter;
      })
    : bookings;
  const term = normalize(query);
  const vehicles = new Map(db.vehicles.map(v => [v.id, v]));
  const matches = !manager ? scopedBookings : scopedBookings.filter(b => {
    if (pickup && localMinute(stamp(b.start)).slice(0, 10) !== pickup) return false;
    if (dropoff && localMinute(stamp(b.end)).slice(0, 10) !== dropoff) return false;
    if (/^#\d+$/.test(query.trim())) return b.id.replace(/^o/, "") === query.trim().slice(1);
    const car = vehicles.get(b.vehicleId);
    return !term || [b.id, b.name, b.phone, car?.name, car?.plate]
      .some(value => value && normalize(value).includes(term));
  });
  const ordered = [...matches].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const includes = (b: Booking, status: BookingFilter) =>
    status === "late" ? isOverdue(b, now) : status === "all" || b.status === status;
  const visibleBookings = canFilter ? ordered.filter(b => includes(b, statusFilter)) : ordered.slice(0, 6);
  return (
    <>
      <MetricGrid items={metrics} />
      {(manager || role === "admin") && bookings.some(b => Number(b.reviewAmount) > 0) && (
        <Notice type="warning">
          <b>VNPay · Khoản cần đối soát trước khi hoàn tiền</b>
          {bookings.filter(b => Number(b.reviewAmount) > 0).map(b =>
            <div key={b.id}>Đơn #{b.id.replace(/^o/, "")} · {b.name} · {money(Number(b.reviewAmount))}</div>
          )}
        </Notice>
      )}
      <div className="content-grid">
        <Panel
          title={manager ? `Đơn thuê gần đây (${visibleBookings.length}/${bookings.length})` : "Đơn thuê gần đây"}
          subtitle={canFilter ? "Đơn mới nhất hiển thị trước, mỗi trang tối đa 6 đơn." : "Các đơn thuê mới nhất."}
        >
          {manager && (
            <div role="search" aria-label="Tìm đơn thuê chi nhánh"
              style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "end", marginBottom: 14 }}>
              <label className="field" style={{ flex: "2 1 210px", margin: 0 }}>
                Tìm nhanh
                <input type="search" value={query} placeholder="Mã đơn, khách, SĐT, xe, biển số…"
                  onChange={e => setQuery(e.target.value)} />
              </label>
              <label className="field" style={{ flex: "1 1 145px", margin: 0 }}>
                Ngày nhận
                <input type="date" value={pickup} onChange={e => setPickup(e.target.value)} />
              </label>
              <label className="field" style={{ flex: "1 1 145px", margin: 0 }}>
                Ngày trả
                <input type="date" value={dropoff} onChange={e => setDropoff(e.target.value)} />
              </label>
              <button type="button" className="btn btn-secondary" onClick={() => {
                setQuery(""); setPickup(""); setDropoff(""); setStatusFilter("all");
              }}>Xóa bộ lọc</button>
            </div>
          )}
          {canFilter && (
            <div
              role="group"
              aria-label="Lọc nhanh theo trạng thái đơn thuê"
              style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
            >
              {role === "admin" && (
                <select
                  aria-label="Lọc đơn thuê theo chi nhánh"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  style={{ height: 36, maxWidth: "100%", padding: "0 10px", border: "1px solid var(--line)",
                    borderRadius: 8, background: "white", color: "var(--ink)" }}
                >
                  <option value="all">Tất cả chi nhánh</option>
                  {db.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
                </select>
              )}
              {filters.map((status) => {
                const selected = statusFilter === status;
                const label = status === "all" ? "Tất cả" : status === "late" ? "Quá hạn trả xe" : bookingStatus[status];
                const count = matches.filter(b => includes(b, status)).length;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={selected}
                    className={selected ? "btn" : "btn btn-secondary"}
                    style={{ minHeight: 36, padding: "6px 12px", fontSize: 14,
                      ...(status === "late" && count > 0 && !selected ? { background: "#fff1f2", color: "#b42336" } : {}) }}
                    onClick={() => setStatusFilter(status)}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>
          )}
          <DataTable
            key={JSON.stringify([role, branchFilter, statusFilter, query, pickup, dropoff])}
            unit={canFilter ? "đơn" : undefined}
            headers={["Đơn thuê", "Xe", "Ngày nhận", "Trạng thái"]}
            rows={visibleBookings.map((b) => [
              manager ? <div key={b.id}><b>#{b.id.replace(/^o/, "")}</b><div>{b.name}</div></div>
                : <b key={b.id}>{b.id}</b>,
              vehicles.get(b.vehicleId)?.name || "—",
              dt(b.start),
              manager ? <div key={b.id + "-status"}><BookingBadge booking={b} />
                <ReturnAlert booking={b} now={now} /></div> : <BookingBadge key={b.id} booking={b} />,
            ])}
          />
        </Panel>
        <Panel title="Quy trình cần xử lý">
          <div className="workflow-list">
            {[
              ["Đã đặt cọc", bookings.filter((b) => b.status === "deposited").length, "Thẩm định KYC"],
              ["Đã duyệt KYC", bookings.filter((b) => b.status === "kyc-approved").length, "Chuẩn bị bàn giao xe"],
              ["Đang thuê", bookings.filter((b) => b.status === "rented").length, "Chờ thu hồi xe"],
            ].map(([a, n, label]) => (
              <div key={String(a)}>
                <div>
                  <b>{a}</b>
                  <span>{label}</span>
                </div>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <Notice>Phạm vi thống kê: {role === "admin" ? "toàn hệ thống" : "chi nhánh"}.</Notice>
        </Panel>
      </div>
    </>
  );
}
