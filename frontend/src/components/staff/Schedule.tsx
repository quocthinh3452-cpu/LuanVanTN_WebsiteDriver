"use client";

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
        b.assignedStaffId === currentStaff &&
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
        at: b.end,
        pickup: false,
      },
    ])
    .filter(
      (t) => vnDay(new Date(t.at)) === day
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
          theo giờ hẹn.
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
                ? b.status === "kyc-approved" &&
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
                b.status === "deposited"
              ) {
                status = "Chờ duyệt KYC";
              } else if (allowed) {
                status = pickup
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

                dt(at),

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