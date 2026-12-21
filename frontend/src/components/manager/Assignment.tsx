"use client";

import { useState, type FormEvent } from "react";
import type { Booking } from "@/lib/types";
import { localMinute, showTime as dt, stamp } from "@/lib/shiftAttendance";
import { useScope, str } from "../shared/helpers";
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

// Đồng bộ với HANDOVER_MINUTES trong OperationsCommands.java.
const HANDOVER_MINUTES = 30;
const HANDOVER_MS = HANDOVER_MINUTES * 60_000;
const today = () => localMinute(Date.now()).slice(0, 10);
const bookingCode = (id: string) => "#" + id.replace(/^o(?=[0-9]+$)/, "");

function appointments(b: Booking) {
  const pickup = { task: "giao xe", time: b.start };
  const dropoff = { task: "thu xe", time: b.end };
  return b.status === "rented" ? [dropoff] : [pickup, dropoff];
}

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
        stamp(a.start) - stamp(b.start)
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
        d.expiry >= localMinute(stamp(b.end)).slice(0, 10) &&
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
              (stamp(b.start) < stamp(x.end) &&
                stamp(x.start) < stamp(b.end)) ||
              (
                x.status === "rented" &&
                stamp(x.end) <= Date.now()
              )
            )
        )
    );

  // Cùng một người làm cả hai mốc. Có thể dùng hai ca khác nhau.
  // Mốc đúng lúc bắt đầu ca được nhận, đúng lúc kết thúc ca thì không.
  function staffOptions(b: Booking) {
    const people: { value: string; label: string }[] = [];
    const blocked: { id: string; name: string; reasons: string[] }[] = [];
    const tasks = appointments(b);
    const otherOrders = bookings.filter(
      (x) =>
        x.id !== b.id &&
        (!x.branchId || x.branchId === branchId) &&
        ["deposited", "kyc-approved", "rented"].includes(x.status)
    );

    for (const p of staff) {
      const reasons: string[] = [];
      const shifts = db.shifts.filter(
        (s) => s.branchId === branchId && s.personId === p.id
      );
      const assigned = otherOrders.filter((x) => x.assignedStaffId === p.id);
      const name = `${p.name} · ${p.id}`;
      if (stamp(b.end) - stamp(b.start) < HANDOVER_MS) {
        reasons.push(`Giờ giao và thu xe phải cách nhau ít nhất ${HANDOVER_MINUTES} phút.`);
      }

      for (const { task, time } of tasks) {
        const at = stamp(time);
        const covered = shifts.some(
          (s) => stamp(s.start) <= at && at < stamp(s.end)
        );
        if (!covered) {
          reasons.push(`Chưa có ca ${task} lúc ${dt(time)}.`);
          continue;
        }

        // So từng nhiệm vụ, gồm cả giao với thu giữa hai loại đơn.
        for (const x of assigned) {
          const conflict = appointments(x).find(
            (other) => Math.abs(stamp(other.time) - at) < HANDOVER_MS
          );
          if (conflict) {
            reasons.push(
              `Lịch ${task} lúc ${dt(time)} trùng lịch ${conflict.task} ` +
              `đơn ${bookingCode(x.id)} lúc ${dt(conflict.time)}.`
            );
            break;
          }
        }
      }

      if (reasons.length) {
        blocked.push({ id: p.id, name, reasons });
      } else {
        people.push({ value: p.id, label: name });
      }
    }
    return { people, blocked };
  }

  const { people, blocked } = order
    ? staffOptions(order)
    : { people: [], blocked: [] };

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
          "Đã phân công đơn " + bookingCode(order.id)
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title={`Điều phối chi nhánh (${orders.length})`}
      subtitle={`Mỗi đơn do một nhân viên giao và thu xe. Các lần giao hoặc thu của cùng một người phải cách nhau ít nhất ${HANDOVER_MINUTES} phút.`}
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
          bookingCode(b.id) + " · " + b.name,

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
                localMinute(stamp(order.end)).slice(0, 10) > today()
                  ? localMinute(stamp(order.end)).slice(0, 10)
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
          title={"Phân công đơn " + bookingCode(order.id)}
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

              Giao xe cho khách lúc {dt(order.start)}

              <br />

              Thu xe từ khách lúc {dt(order.end)}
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
                {staff.length
                  ? "Chưa có nhân viên đáp ứng cả hai giờ hẹn. Xem lý do bên dưới."
                  : "Chi nhánh chưa có nhân viên đang hoạt động."}
              </Notice>
            )}

            {blocked.length > 0 && (
              <details
                key={people.length ? "some-ready" : "none-ready"}
                open={!people.length}
                style={{ gridColumn: "1 / -1", margin: "8px 0 16px" }}
              >
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  Nhân viên chưa thể phân công ({blocked.length})
                </summary>
                <div style={{ maxHeight: 210, overflowY: "auto", paddingTop: 8 }}>
                  {blocked.map((item) => (
                    <p key={item.id} style={{ marginBottom: 8 }}>
                      <strong>{item.name}</strong>
                      {item.reasons.map((reason) => (
                        <span key={reason} style={{ display: "block" }}>
                          {reason}
                        </span>
                      ))}
                    </p>
                  ))}
                </div>
              </details>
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
