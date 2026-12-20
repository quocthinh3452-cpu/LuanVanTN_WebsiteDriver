"use client";

import { useState, type FormEvent } from "react";
import type { Booking } from "@/lib/types";
import { dt, overlaps } from "@/lib/rules";
import { useScope, str, opt } from "../shared/helpers";
import {
  Panel,
  Field,
  Select,
  Notice,
  Modal,
  DataTable,
  FormActions,
} from "../shared/UI";

const grades = [
  "B", "B1", "B2", "C", "C1",
  "D", "D1", "D2", "E"
];

const today = () =>
  new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  });

export function ManagerAssignment() {
  const {
    db,
    branchId,
    bookings,
    toast,
    command,
  } = useScope("manager");

  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  // Danh sách tài xế riêng của chi nhánh
  const drivers = (db.drivers ?? []).filter(
    (d) => d.branchId === branchId
  );

  // Danh sách nhân viên của chi nhánh
  const staff = db.people.filter(
    (p) =>
      p.role === "staff" &&
      p.active &&
      p.branchId === branchId
  );

  // Tìm thông tin xe
  const car = (b: Booking) =>
    db.vehicles.find((v) => v.id === b.vehicleId);

  // Kiểm tra nhân viên có ca tại giờ nhận xe
  const onShift = (b: Booking) =>
    staff.filter((p) =>
      db.shifts.some(
        (s) =>
          s.branchId === branchId &&
          s.personId === p.id &&
          Date.parse(s.start) <= Date.parse(b.start) &&
          Date.parse(b.start) < Date.parse(s.end)
      )
    );

  // Danh sách đơn cần điều phối
  const orders = bookings
    .filter(
      (b) =>
        b.status === "kyc-approved" ||
        b.status === "rented" ||
        (
          b.service === "driver" &&
          b.status === "deposited"
        )
    )
    .sort(
      (a, b) =>
        Date.parse(a.start) - Date.parse(b.start)
    );

  // Đơn đang được quản lý lựa chọn
  const order = orders.find(
    (o) =>
      o.id === selected &&
      o.status !== "rented"
  );

  // Tìm tài xế đủ điều kiện và không trùng lịch
  const free = (b: Booking) =>
    drivers.filter(
      (d) =>
        d.active &&
        d.expiry >= b.end.slice(0, 10) &&
        d.expiry >= today() &&
        grades.includes(d.grade) &&
        (
          (car(b)?.seats ?? 100) <= 9 ||
          ["D", "D1", "D2", "E"].includes(d.grade)
        ) &&
        !bookings.some(
          (x) =>
            x.id !== b.id &&
            x.assignedDriverId === d.id &&
            [
              "deposited",
              "kyc-approved",
              "rented",
            ].includes(x.status) &&
            (
              overlaps(
                b.start,
                b.end,
                x.start,
                x.end
              ) ||
              (
                x.status === "rented" &&
                Date.parse(x.end) <= Date.now()
              )
            )
        )
    );

  // Nhân viên phù hợp cho đơn tự lái
  const availableStaff = (b: Booking) =>
    onShift(b).filter(
      (p) =>
        !bookings.some(
          (x) =>
            x.id !== b.id &&
            x.service === "self" &&
            x.assignedStaffId === p.id &&
            [
              "kyc-approved",
              "rented",
            ].includes(x.status) &&
            overlaps(
              b.start,
              b.end,
              x.start,
              x.end
            )
        )
    );

    // Tìm ca làm việc tại một thời điểm
  const shiftAt = (uid: string, time: string) =>
    db.shifts.find(
      (s) =>
        s.branchId === branchId &&
        s.personId === uid &&
        Date.parse(s.start) <= Date.parse(time) &&
        Date.parse(time) < Date.parse(s.end)
    );

  // Tìm nhân viên có đủ ca nhận và trả xe
  function staffOptions(b: Booking) {
    // Giữ nguyên nghiệp vụ đơn tự lái
    if (b.service === "self") {
      return opt(availableStaff(b));
    }

    return staff.flatMap((p) => {
      const from = shiftAt(p.id, b.start);
      const to = shiftAt(p.id, b.end);

      if (!from || !to) return [];

      const hours = (
        s: { start: string; end: string }
      ) => dt(s.start) + " – " + dt(s.end);

      return [
        {
          value: p.id,
          label:
            p.name +
            " · " +
            hours(from) +
            (
              from.id === to.id
                ? ""
                : " / " + hours(to)
            ),
        },
      ];
    });
  }

  const people = order
    ? staffOptions(order)
    : [];

  const withDriver =
    order?.service === "driver";

  // Danh sách tài xế hợp lệ
  const choices =
    order && withDriver
      ? free(order).map((d) => ({
          value: d.id,
          label:
            d.name +
            " · " +
            d.id +
            " · Hạng " +
            d.grade,
        }))
      : [];

  // Trạng thái phân công
  function state(b: Booking) {
    if (b.status === "rented") {
      return "Đang thuê";
    }

    if (
      b.service === "driver" &&
      !b.assignedDriverId
    ) {
      return "Chờ tài xế";
    }

    if (!b.assignedStaffId) {
      return "Chờ nhân viên";
    }

    if (b.status === "deposited") {
      return "Chờ duyệt KYC";
    }

    return "Chờ bàn giao";
  }

  // Lưu dữ liệu
  async function save(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (!command || saving) return;

    const f = new FormData(e.currentTarget);

    setSaving(true);

    try {
      // Thêm tài xế mới
      if (adding) {
        const ok = await command(
          "driver-add",
          {
            name: str(f, "name"),
            phone: str(f, "phone"),
            license: str(f, "license"),
            grade: str(f, "grade"),
            expiry: str(f, "expiry"),
            verified: f.has("verified"),
          }
        );

        if (ok) {
          setAdding(false);
          toast("Đã thêm tài xế cho chi nhánh.");
        }

        return;
      }

      if (!order) return;

      const staffId = str(f, "staffId");
      const driverId = str(f, "driverId");

      // Kiểm tra nhân viên và tài xế
      if (
        !people.some((p) => p.value === staffId) ||
        (
          withDriver &&
          !choices.some(
            (d) => d.value === driverId
          )
        )
      ) {
        toast(
          "Lịch đã thay đổi, hãy chọn lại người phụ trách.",
          "bad"
        );

        return;
      }

      // Gửi cả nhân viên và tài xế xuống Backend
      const ok = await command(
        "assignment-save",
        {
          bookingId: order.id,
          staffId,
          ...(withDriver ? { driverId } : {}),
        }
      );

      if (ok) {
        setSelected("");

        toast(
          "Đã phân công đơn #" + order.id
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title={`Điều phối chi nhánh (${orders.length})`}
      subtitle="Đơn có tài xế cần một nhân viên phụ trách cả giao và nhận xe."
      action={
        <button
          type="button"
          className="btn"
          onClick={() => {
            setSelected("");
            setAdding(true);
          }}
        >
          Thêm tài xế
        </button>
      }
    >
      {/* Danh sách đơn thuê */}
      <DataTable
        unit="đơn"
        headers={[
          "Đơn / khách",
          "Xe",
          "Nhận → Trả",
          "Tài xế",
          "Nhân viên giao nhận",
          "Trạng thái",
          "Thao tác",
        ]}
        rows={orders.map((b) => [
          "#" + b.id + " · " + b.name,

          car(b)?.plate || "—",

          dt(b.start) + " → " + dt(b.end),

          b.service === "driver"
            ? drivers.find(
                (d) =>
                  d.id === b.assignedDriverId
              )?.name || "Chưa phân"
            : "Tự lái",

          staff.find(
            (p) =>
              p.id === b.assignedStaffId
          )?.name || "Chưa phân",

          state(b),

          b.status === "rented" ? (
            "Đã giao"
          ) : (
            <button
              key={b.id}
              type="button"
              className="btn btn-secondary"
              onClick={() => setSelected(b.id)}
            >
              {b.assignedStaffId
                ? "Đổi phân công"
                : "Phân công"}
            </button>
          ),
        ])}
      />

      {/* Popup thêm tài xế */}
      {adding ? (
        <Modal
          key="new"
          title="Thêm tài xế"
          onClose={() =>
            !saving && setAdding(false)
          }
        >
          <form
            className="form-grid"
            onSubmit={save}
          >
            <Field
              required
              name="name"
              label="Họ tên tài xế"
              maxLength={100}
            />

            <Field
              required
              name="phone"
              type="tel"
              label="Số điện thoại"
              pattern="0[0-9]{9}"
              maxLength={10}
            />

            <Field
              required
              name="license"
              label="Số GPLX"
              pattern="[a-zA-Z0-9]{6,20}"
              maxLength={20}
            />

            <Select
              required
              name="grade"
              label="Hạng GPLX"
              placeholder="Chọn hạng"
              options={grades.map((value) => ({
                value,
                label: value,
              }))}
            />

            <Field
              required
              name="expiry"
              type="date"
              label="Ngày hết hạn GPLX"
              min={
                order &&
                order.end.slice(0, 10) > today()
                  ? order.end.slice(0, 10)
                  : today()
              }
            />

            <label>
              <input
                required
                type="checkbox"
                name="verified"
              />{" "}
              Đã đối chiếu GPLX
            </label>

            <FormActions
              label="Lưu tài xế"
              disabled={saving}
            />
          </form>
        </Modal>
      ) : order ? (
        /* Popup phân công */
        <Modal
          key={order.id}
          title={"Phân công đơn #" + order.id}
          onClose={() =>
            !saving && setSelected("")
          }
        >
          <form
            className="form-grid"
            onSubmit={save}
          >
            <Notice>
              {order.name} · {car(order)?.plate}
              {" "}· {car(order)?.seats} chỗ

              <br />

              Nhận xe lúc {dt(order.start)}

              <br />

              Trả xe lúc {dt(order.end)}
            </Notice>

            {/* Chọn tài xế */}
            {withDriver && (
              <>
                {choices.length ? (
                  <Select
                    required
                    name="driverId"
                    label="Tài xế"
                    placeholder="Chọn tài xế"
                    defaultValue={
                      choices.some(
                        (d) =>
                          d.value ===
                          order.assignedDriverId
                      )
                        ? order.assignedDriverId
                        : ""
                    }
                    options={choices}
                  />
                ) : (
                  <Notice type="warning">
                    Chưa có tài xế phù hợp.
                  </Notice>
                )}

                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={saving}
                  onClick={() => setAdding(true)}
                >
                  Thêm tài xế
                </button>
              </>
            )}

            {/* Chọn nhân viên giao nhận */}
            {people.length ? (
              <Select
                required
                name="staffId"
                label="Nhân viên giao và nhận xe"
                placeholder="Chọn nhân viên"
                options={people}
                defaultValue={
                  people.some(
                    (p) =>
                      p.value ===
                      order.assignedStaffId
                  )
                    ? order.assignedStaffId
                    : ""
                }
              />
            ) : (
              <Notice type="warning">
                {withDriver
                  ? "Chưa có ai đủ ca ở cả hai giờ hẹn."
                  : "Chưa có nhân viên rảnh vào giờ nhận xe."}
              </Notice>
            )}

            {/* Mở trang phân ca */}
            <a
              href="/manager/nhan-vien"
              target="_blank"
              rel="noreferrer"
            >
              Xem và xếp ca nhân viên
            </a>

            <FormActions
              label="Xác nhận phân công"
              disabled={
                saving ||
                !people.length ||
                (withDriver && !choices.length)
              }
            />
          </form>
        </Modal>
      ) : null}
    </Panel>
  );
}