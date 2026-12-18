"use client";
import { useState, useEffect } from "react";
import { useScope } from "../shared/helpers";
import { useStore } from "../shared/Store";
import { Panel, DataTable, BookingBadge } from "../shared/UI";
import { dt } from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";
import { mergeStaffApiBookings } from "./KycReview";

export function StaffSchedule() {
  const { db, branchId, bookings, session, mutate } = useScope("staff");
  const { authHeader } = useStore();
  const [day, setDay] = useState(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }));
  const currentStaff = session?.role === "staff" ? session.personId : "s1";

  useEffect(() => {
    if (!authHeader) return;
    const numericBranchId = Number(String(branchId).replace(/\D/g, "")) || 1;

    tnDriveApi
      .staffSchedule(authHeader)
      .then((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return;
        mutate((prev) => {
          const apiShifts = rows.map((r: any) => ({
            id: `SHIFT-${r.id}`,
            personId: currentStaff,
            branchId: r.branchId ? `b${r.branchId}` : branchId,
            start: r.startAt ? new Date(r.startAt).toISOString() : new Date().toISOString(),
            end: r.endAt ? new Date(r.endAt).toISOString() : new Date().toISOString(),
          }));
          const localOnly = prev.shifts.filter((s) => !apiShifts.some((a) => a.id === s.id));
          return { ...prev, shifts: [...apiShifts, ...localOnly] };
        });
      })
      .catch(() => {});

    tnDriveApi
      .staffBookings(authHeader, numericBranchId)
      .then((rows) => {
        if (Array.isArray(rows)) {
          mutate((prev) => mergeStaffApiBookings(prev, rows, currentStaff, branchId));
        }
      })
      .catch(() => {});
  }, [authHeader, branchId]);

  const shifts = db.shifts.filter(
    (s) => s.branchId === branchId && (session?.role === "staff" ? s.personId === session.personId : true),
  );
  const dayBookings = bookings.filter(
    (b) =>
      (b.assignedStaffId === currentStaff || b.assignedDriverId === currentStaff) &&
      b.status !== "cancelled" &&
      new Date(b.start).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }) === day,
  );

  return (
    <>
      <div className="panel compact-toolbar">
        <label className="field">
          Xem công việc ngày
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <p>Danh sách được sắp xếp theo giờ nhận xe.</p>
      </div>
      <Panel title="Ca trực & nhiệm vụ">
        <DataTable
          headers={["Nhân viên", "Bắt đầu", "Kết thúc", "Chi nhánh"]}
          rows={shifts.map((s) => [
            db.people.find((p) => p.id === s.personId)?.name || "—",
            dt(s.start),
            dt(s.end),
            db.branches.find((b) => b.id === s.branchId)?.name || "—",
          ])}
        />
      </Panel>
      <Panel title={`Lịch giao nhận xe ngày ${day}`}>
        <DataTable
          headers={["Mã đơn", "Nhiệm vụ", "Xe / biển số", "Khách hàng", "Giờ hẹn", "Trạng thái"]}
          rows={dayBookings
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((b) => [
              `#${b.id}`,
              b.assignedDriverId === currentStaff ? "Tài xế" : "Giao nhận",
              db.vehicles.find((v) => v.id === b.vehicleId)?.plate || "",
              b.name,
              dt(b.start),
              <BookingBadge key={b.id} booking={b} />,
            ])}
        />
      </Panel>
    </>
  );
}
