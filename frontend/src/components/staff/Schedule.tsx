"use client";
import { ReturnAlert, useReturnClock, isOverdue } from "../shared/ReturnAlert";

import { kycLabel, kycReady } from "@/lib/handoverKyc";

import { useState } from "react";
import { useScope } from "../shared/helpers";

import {
  Panel,
  DataTable,
  Pill,
} from "../shared/UI";

import { dt } from "@/lib/rules";
import { useDispatchFeed } from "./useDispatchFeed";

// Lấy ngày theo múi giờ Việt Nam
const vnDay = (date: Date) =>
  date.toLocaleDateString("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  });

export function StaffSchedule() {
  const now = useReturnClock();
  const {
    db,
    branchId,
    bookings,
    session,
  } = useScope("staff");

  const currentStaff =
    session?.role === "staff"
      ? session.personId
      : "";

  const [day, setDay] = useState(
    () => vnDay(new Date())
  );

  // Tự động cập nhật ca và nhiệm vụ
  const ready = useDispatchFeed(false, true);

  // Danh sách ca trực của nhân viên
  const shifts = db.shifts.filter(
    (s) =>
      ready &&
      s.branchId === branchId &&
      s.personId === currentStaff
  );

  // Mỗi đơn gồm hai nhiệm vụ
  // Giao xe theo ngày nhận
  // Thu hồi xe theo ngày trả
  const tasks = bookings
    .filter(
      (b) =>
        ready &&
        b.dispatchViewer === currentStaff &&
        [
          "deposited",
          "kyc-approved",
          "rented",
          "completed",
        ].includes(b.status)
    )
    .flatMap((b) => [
      {
        b,
        at: b.start,
        pickup: true,
      },
      {
        b,
        at: b.status === "completed" && b.checkout?.at ? b.checkout.at : b.end,
        pickup: false,
      },
    ])
    .filter(
      ({ b, at, pickup }) => {
        if (pickup) return (b.checkin?.staffId || b.assignedStaffId) === currentStaff && vnDay(new Date(at)) === day;
        if (b.status === "completed") {
          return b.checkoutStaffId === currentStaff && vnDay(new Date(b.checkout?.at || at)) === day;
        }
        // Đơn quá hạn có thể chuyển sang ca khác hoặc sang ngày hôm sau.
        if (b.canCheckOut && isOverdue(b, now) && day === vnDay(new Date(now))) return true;
        if (vnDay(new Date(at)) !== day) return false;
        if (b.returnStaffId && b.returnStaffId !== currentStaff && !b.canCheckOut) return false;
        const due = Date.parse(at);
        return shifts.some((s) => s.attendance !== "vang" && Date.parse(s.start) <= due && due < Date.parse(s.end));
      }
    )
    .sort(
      (a, b) =>
        Date.parse(a.at) - Date.parse(b.at)
    );

  return (
    <>
      {/* Chọn ngày xem công việc */}
      <div className="panel compact-toolbar">
        <label className="field">
          Xem công việc ngày

          <input
            type="date"
            value={day}
            onChange={(e) =>
              setDay(e.target.value)
            }
          />
        </label>

        <p>
          Lịch giao và thu hồi xe được sắp xếp
          theo giờ hẹn. Thu hồi là nhiệm vụ chung của ca trực. Nếu khách trả sớm hoặc trễ, xem mục Thu hồi xe.
        </p>
      </div>

      {/* Danh sách ca trực */}
      <Panel title="Ca trực của bạn">
        <DataTable
          headers={[
            "Nhân viên",
            "Bắt đầu",
            "Kết thúc",
            "Chi nhánh",
          ]}
          rows={shifts.map((s) => [
            db.people.find(
              (p) => p.id === s.personId
            )?.name || "—",

            dt(s.start),

            dt(s.end),

            db.branches.find(
              (b) => b.id === s.branchId
            )?.name || "—",
          ])}
        />
      </Panel>

      {/* Danh sách nhiệm vụ theo ngày */}
      <Panel
        title={`Lịch giao nhận ngày ${day
          .split("-")
          .reverse()
          .join("/")} (${tasks.length})`}
      >
        <DataTable
          unit="nhiệm vụ"
          headers={[
            "Mã đơn",
            "Nhiệm vụ",
            "Biển số",
            "Khách hàng",
            "Giờ hẹn",
            "Trạng thái",
          ]}
          rows={tasks.map(
            ({ b, at, pickup }) => {
              // Kiểm tra nhiệm vụ đã hoàn thành
              const done =
                b.status === "completed" ||
                (
                  pickup &&
                  b.status === "rented"
                );

              // Kiểm tra quyền thực hiện
              const allowed = pickup
                ? kycReady(b) &&
                  b.canCheckIn === true
                : b.status === "rented" &&
                  b.canCheckOut === true;

              let status = "Đã lên lịch";

              if (done) {
                status = pickup
                  ? "Đã giao xe"
                  : "Đã thu hồi";
              } else if (
                !pickup &&
                b.status !== "rented"
              ) {
                status = "Chờ bàn giao";
              } else if (
                pickup && !kycReady(b)
              ) {
                status = "KYC · " + kycLabel(b);
              } else if (allowed) {
                status = !pickup && b.returnStaffId && b.returnStaffId !== currentStaff
                  ? "Có thể nhận thay" : pickup
                  ? "Có thể giao"
                  : "Có thể thu hồi";
              }

              return [
                "#" + b.id,

                (
                  pickup
                    ? "Giao xe"
                    : "Thu hồi xe"
                ) +
                  (
                    b.driverName
                      ? " · Tài xế " + b.driverName
                      : ""
                  ),

                db.vehicles.find(
                  (v) => v.id === b.vehicleId
                )?.plate || "—",

                b.name,

                <div key={b.id + at + "-time"}>
                  {dt(at)}
                  {!pickup && <ReturnAlert booking={b} now={now} staff={currentStaff} />}
                </div>,

                <Pill
                  key={b.id + at}
                  tone={
                    done
                      ? "gray"
                      : allowed
                        ? "green"
                        : "orange"
                  }
                >
                  {status}
                </Pill>,
              ];
            }
          )}
        />
      </Panel>
    </>
  );
}