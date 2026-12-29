"use client";
import { isOverdue, ReturnAlert, useReturnClock } from "../shared/ReturnAlert";

import { kycLabel, kycReady } from "@/lib/handoverKyc";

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

const normalizeSearch = (text: string) => text.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
const initialFilters = { query: "", stage: "all", kyc: "", service: "", pickup: "", dropoff: "" };

function appointments(b: Booking) {
  const pickup = { task: "giao xe", time: b.start, owner: b.assignedStaffId };
  const dropoff = { task: "thu xe", time: b.end, owner: b.returnStaffId };
  return b.status === "rented" ? [dropoff] : [pickup, dropoff];
}

export function ManagerAssignment() {
  const now = useReturnClock();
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
        b.status === "deposited"
    )
    .sort(
      (a, b) =>
        stamp(a.start) - stamp(b.start)
    );

  // Chỉ lọc bảng hiển thị. Kiểm tra trùng ca vẫn dùng tất cả đơn.
  const [filters, setFilters] = useState(initialFilters);
  function changeFilter(field: keyof typeof initialFilters, value: string) {
    setFilters((prev) => ({ ...prev, [field]: value }));
  }
  const query = filters.query.trim();
  const exactCode = /^#\d+$/.test(query);
  const term = normalizeSearch(query);
  const matches = orders.filter((b) => {
    if (filters.service && b.service !== filters.service) return false;
    if (filters.kyc && (b.status === "rented" || kycLabel(b) !== filters.kyc)) return false;
    if (filters.pickup && localMinute(stamp(b.start)).slice(0, 10) !== filters.pickup) return false;
    if (filters.dropoff && localMinute(stamp(b.end)).slice(0, 10) !== filters.dropoff) return false;
    if (exactCode) return bookingCode(b.id) === query;
    if (!term) return true;
    const vehicle = car(b);
    return [bookingCode(b.id), b.name, b.phone, vehicle?.plate, vehicle?.name,
      staff.find((p) => p.id === b.assignedStaffId)?.name,
      staff.find((p) => p.id === b.returnStaffId)?.name,
      drivers.find((d) => d.id === b.assignedDriverId)?.name,
    ].some((value) => value && normalizeSearch(value).includes(term));
  });
  const stages: { key: string; label: string; test: (b: Booking) => boolean }[] = [
    { key: "all", label: "Tất cả", test: () => true },
    { key: "give", label: "Chưa phân giao", test: b => b.status !== "rented" && !b.assignedStaffId },
    { key: "take", label: "Chưa phân thu", test: b => !b.returnStaffId },
    { key: "driver", label: "Chờ tài xế", test: b => b.status !== "rented" && b.service === "driver" && !b.assignedDriverId },
    { key: "assigned", label: "Đã phân công", test: b => b.status !== "rented" && !!b.assignedStaffId &&
      !!b.returnStaffId && (b.service !== "driver" || !!b.assignedDriverId) },
    { key: "ready", label: "Chờ bàn giao", test: b => state(b) === "Chờ bàn giao" },
    { key: "rented", label: "Đang thuê", test: b => b.status === "rented" },
    { key: "late", label: "Quá hạn trả xe", test: b => isOverdue(b, now) },
  ];
  const visible = matches.filter((stages.find((item) => item.key === filters.stage) ?? stages[0]).test);

  // Đơn đang được quản lý lựa chọn
  const order = orders.find(
    (o) =>
      o.id === selected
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

  // Mốc đúng lúc bắt đầu ca được nhận, đúng lúc kết thúc ca thì không.
  function staffOptions(b: Booking, returning: boolean) {
    const people: { value: string; label: string }[] = [];
    const blocked: { id: string; name: string; reasons: string[] }[] = [];
    const tasks = appointments(b).filter((a) => (a.task === "thu xe") === returning);
    const otherOrders = bookings.filter(
      (x) =>
        x.id !== b.id &&
        (!x.branchId || x.branchId === branchId) &&
        ["deposited", "kyc-approved", "rented"].includes(x.status)
    );

    for (const p of staff) {
      const reasons: string[] = [];
      const shifts = db.shifts.filter(
        (s) => s.branchId === branchId && s.personId === p.id && s.attendance !== "vang"
      );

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

        // So sánh với cả giờ giao và giờ thu.
        for (const x of otherOrders) {
          const conflict = appointments(x).find(
            (other) => other.owner === p.id && Math.abs(stamp(other.time) - at) < HANDOVER_MS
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

  const returnOnly = order?.status === "rented";
  const pickup = order && !returnOnly ? staffOptions(order, false) : { people: [], blocked: [] };
  const dropoff = order ? staffOptions(order, true) : { people: [], blocked: [] };
  const people = pickup.people;
  const blocked = [...pickup.blocked, ...dropoff.blocked].map((item, i) => ({
    ...item, id: item.id + "-" + i,
    name: (i < pickup.blocked.length ? "Giao · " : "Thu · ") + item.name,
  }));
  const withDriver = !returnOnly && order?.service === "driver";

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

    if (!b.returnStaffId) return "Chưa phân thu";
    if (!kycReady(b)) {
      return "Đã phân công";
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

      const returnStaffId = str(f, "returnStaffId");
      const staffId = str(f, "staffId");
      const driverId = str(f, "driverId");

      // Kiểm tra nhân viên và tài xế
      if (
        !dropoff.people.some((p) => p.value === returnStaffId) ||
        (!returnOnly && !people.some((p) => p.value === staffId)) ||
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
          returnStaffId,
          ...(!returnOnly ? { staffId } : {}),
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
      title={`Điều phối chi nhánh (${visible.length}/${orders.length})`}
      subtitle={`Có thể phân công ngay khi đã cọc. Chỉ giao xe sau khi duyệt KYC. Chọn người giao và thu theo từng ca. Các nhiệm vụ của cùng một người phải cách nhau ít nhất ${HANDOVER_MINUTES} phút.`}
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
      <div role="search" aria-label="Tìm đơn điều phối">
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 12, marginBottom: 14 }}>
          <label className="field" style={{ flex: "2 1 240px", margin: 0 }}>
            Tìm nhanh
            <input type="search" placeholder="Mã đơn, khách, SĐT, xe, nhân viên, tài xế…"
              value={filters.query} onChange={e => changeFilter("query", e.target.value)} />
          </label>
          <label className="field" style={{ flex: "1 1 135px", margin: 0 }}>
            Hình thức
            <select value={filters.service} onChange={e => changeFilter("service", e.target.value)}>
              <option value="">Tất cả</option>
              <option value="self">Tự lái</option>
              <option value="driver">Có tài xế</option>
            </select>
          </label>
          <label className="field" style={{ flex: "1 1 155px", minWidth: 0, margin: 0 }}>
            Hồ sơ KYC
            <select value={filters.kyc} onChange={e => changeFilter("kyc", e.target.value)}>
              <option value="">Tất cả</option>
              {["Chưa nộp", "Chờ duyệt", "Cần nộp lại", "GPLX chưa đủ hạn đến ngày trả",
                "Chờ xác nhận đơn", "Đã duyệt"].map(label => <option key={label}>{label}</option>)}
            </select>
          </label>
          {(["pickup", "dropoff"] as const).map(field => (
            <label key={field} className="field" style={{ flex: "1 1 145px", margin: 0 }}>
              {field === "pickup" ? "Ngày giao xe" : "Ngày thu xe"}
              <input type="date" value={filters[field]} onChange={e => changeFilter(field, e.target.value)} />
            </label>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => setFilters(initialFilters)}>Xóa bộ lọc</button>
        </div>
        <div role="group" aria-label="Lọc nhanh nhiệm vụ" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 18 }}>
          {stages.map(({ key, label, test }) => {
            const active = key === filters.stage;
            const count = matches.filter(test).length;
            return (
              <button key={key} type="button" aria-pressed={active}
                className={active ? "btn" : "btn btn-secondary"}
                style={{ minHeight: 36, padding: "6px 12px", fontSize: 14,
                  ...(key === "late" && count && !active ? { background: "#fff1f2", color: "#b42336" } : {}) }}
                onClick={() => changeFilter("stage", key)}>
                {label} ({count})
              </button>
            );
          })}
        </div>
      </div>
      <DataTable
        key={JSON.stringify(filters)}
        unit="đơn"
        headers={[
          "Đơn / khách",
          "Xe",
          "Nhận → Trả",
          "Tài xế",
          "Giao xe",
          "Thu xe",
          "KYC",
          "Trạng thái",
          "Thao tác",
        ]}
        rows={visible.map((b) => [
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

          staff.find((p) => p.id === b.returnStaffId)?.name || "Chưa phân",
          b.status === "rented" ? "—" : kycLabel(b),
          <div key={b.id + "-state"}>{state(b)}<ReturnAlert booking={b} now={now} /></div>,

          (
            <button
              key={b.id}
              type="button"
              className="btn btn-secondary"
              onClick={() => setSelected(b.id)}
            >
              {b.status === "rented" ? "Phân thu xe" : b.assignedStaffId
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
              <ReturnAlert booking={order} now={now} />
              {returnOnly && <><br />Đã bàn giao xe. Chỉ được đổi người thu xe.</>}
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
            {returnOnly ? null : people.length ? (
              <Select
                required
                name="staffId"
                label="Nhân viên giao xe"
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
                  ? "Chưa có nhân viên có thể giao xe vào giờ hẹn. Xem lý do bên dưới."
                  : "Chi nhánh chưa có nhân viên đang hoạt động."}
              </Notice>
            )}

            {dropoff.people.length ? (
              <Select required name="returnStaffId" label="Nhân viên thu hồi xe"
                placeholder="Chọn nhân viên thu xe" options={dropoff.people}
                defaultValue={dropoff.people.some((p) => p.value === order.returnStaffId)
                  ? order.returnStaffId : ""} />
            ) : (
              <Notice type="warning">Chưa có nhân viên phù hợp vào giờ trả xe. Hãy kiểm tra ca và nhiệm vụ.</Notice>
            )}

            {blocked.length > 0 && (
              <details
                key={people.length ? "some-ready" : "none-ready"}
                open={(!returnOnly && !people.length) || !dropoff.people.length}
                style={{ gridColumn: "1 / -1", margin: "8px 0 16px" }}
              >
                <summary style={{ cursor: "pointer", fontWeight: 600 }}>
                  Lý do không thể phân công ({blocked.length})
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
                (!returnOnly && !people.length) ||
                !dropoff.people.length ||
                (withDriver && !choices.length)
              }
            />
          </form>
        </Modal>
      ) : null}
    </Panel>
  );
}
