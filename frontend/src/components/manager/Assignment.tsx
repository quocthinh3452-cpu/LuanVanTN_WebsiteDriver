"use client";
import { useState, type FormEvent } from "react";
import type { Task } from "@/lib/types";
import { useScope, str, opt } from "../shared/helpers";
import { Panel, Select, Notice, DataTable, FormActions, FormPopup } from "../shared/UI";
import { makeId, overlaps } from "@/lib/rules";

export function ManagerAssignment() {
  const { db, branchId, bookings, mutate, toast } = useScope("manager");
  const [open, setOpen] = useState(false);

  const orders = bookings.filter((b) => b.status === "kyc-approved");
  const staff = db.people.filter((p) => p.role === "staff" && p.branchId === branchId && p.active);
  const tasks = db.tasks.filter((t) => t.branchId === branchId);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      bookingId = str(f, "booking"),
      staffId = str(f, "staff"),
      driverId = str(f, "driver");
    const b = db.bookings.find((x) => x.id === bookingId),
      person = db.people.find((p) => p.id === staffId);
    if (!b || b.status !== "kyc-approved" || !person) {
      toast("Đơn hoặc nhân sự chưa hợp lệ.", "bad");
      return;
    }
    const at = new Date(b.start).getTime();
    function onShift(id: string) {
      return db.shifts.some(
        (s) => s.personId === id && new Date(s.start).getTime() <= at && new Date(s.end).getTime() >= at
      );
    }
    if (!onShift(staffId)) {
      toast("Nhân viên chưa có ca trực tại thời điểm giao xe.", "bad");
      return;
    }
    const conflicting = (id: string) =>
      db.tasks.some(
        (t) =>
          t.bookingId !== b.id &&
          (t.staffId === id || t.driverId === id) &&
          (() => {
            const x = db.bookings.find((b) => b.id === t.bookingId);
            return !!x && x.status !== "cancelled" && overlaps(b.start, b.end, x.start, x.end);
          })()
      );
    if (conflicting(staffId)) {
      toast("Nhân viên đang được phân công đơn trùng lịch.", "bad");
      return;
    }
    if (b.service === "driver") {
      const d = db.people.find((p) => p.id === driverId && p.active);
      if (!d || !onShift(driverId) || !d.licenseClass) {
        toast("Chọn tài xế có bằng lái phù hợp và đang trong ca trực.", "bad");
        return;
      }
      if (conflicting(driverId)) {
        toast("Tài xế đang thực hiện chuyến khác.", "bad");
        return;
      }
    }
    const task: Task = {
      id: makeId("TASK"),
      bookingId: b.id,
      staffId,
      driverId: b.service === "driver" ? driverId : undefined,
      branchId,
      status: "assigned",
    };
    if (
      !(await mutate((d) => ({
        ...d,
        tasks: [...d.tasks.filter((t) => t.bookingId !== b.id), task],
        bookings: d.bookings.map((x) =>
          x.id === b.id ? { ...x, assignedStaffId: staffId, assignedDriverId: task.driverId } : x
        ),
      })))
    )
      return;
    toast("Phân công thành công.");
    form.reset();
    setOpen(false);
  }

  return (
    <Panel
      title={`Danh sách điều phối (${tasks.length})`}
      subtitle="Chỉ phân công các đơn đã duyệt KYC và nhân sự đúng ca."
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Phân công nhiệm vụ / tài xế"
          trigger="Phân công mới"
          disabled={!orders.length}
        >
          <form onSubmit={submit} className="form-grid">
            <Select
              name="booking"
              label="Đơn cần phân công"
              options={orders.map((b) => ({
                value: b.id,
                label: b.id + " · " + b.name + " · " + db.vehicles.find((v) => v.id === b.vehicleId)?.name,
              }))}
            />
            <Select name="staff" label="Nhân viên giao/nhận xe" options={opt(staff)} required />
            <Select
              name="driver"
              label="Tài xế (nếu thuê có tài xế)"
              options={[{ value: "", label: "Không yêu cầu" }, ...opt(staff)]}
            />
            <FormActions label="Xác nhận phân công" />
          </form>
          <Notice type="warning">Kiểm tra nhân sự trong ca, không trùng chuyến và tài xế có GPLX phù hợp.</Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="nhiệm vụ"
        headers={["Đơn", "Khách hàng", "Xe", "Nhân viên giao/nhận", "Tài xế"]}
        rows={tasks.map((t) => {
          const bk = db.bookings.find((b) => b.id === t.bookingId);
          const car = db.vehicles.find((v) => v.id === bk?.vehicleId);
          return [
            <b key={t.id}>#{t.bookingId}</b>,
            bk?.name || "—",
            car ? `${car.name} (${car.plate})` : "—",
            db.people.find((p) => p.id === t.staffId)?.name || "—",
            db.people.find((p) => p.id === t.driverId)?.name || "Không có",
          ];
        })}
      />
    </Panel>
  );
}
