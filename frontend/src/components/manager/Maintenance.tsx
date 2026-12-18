"use client";
import { askConfirm } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import { EvidenceView } from "../shared/EvidenceView";
import type { Maintenance } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { futureDate } from "../shared/time";
import { Button, Panel, Field, Select, Textarea, Notice, DataTable, FormActions, FormPopup } from "../shared/UI";
import { dt, makeId, money, overlaps } from "@/lib/rules";

export function MaintenanceView() {
  const { db, cars, bookings, mutate, toast, command } = useScope("manager");
  const [open, setOpen] = useState(false);

  const [history, setHistory] = useState(false);
  const list = db.maintenance.filter(
    (m) => (m.status === "done") === history && cars.some((v) => v.id === m.vehicleId),
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      vehicleId = str(f, "vehicle"),
      start = str(f, "start"),
      end = str(f, "end"),
      desc = str(f, "description"),
      cost = num(f, "cost");
    if (new Date(start).getTime() < Date.now() || new Date(end) <= new Date(start) || cost < 0 || !desc) {
      toast("Thời gian bảo dưỡng hoặc chi phí không hợp lệ.", "bad");
      return;
    }
    if (
      db.maintenance.some(
        (m) => m.vehicleId === vehicleId && m.status !== "done" && overlaps(start, end, m.start, m.end),
      )
    ) {
      toast("Xe đã có lịch bảo dưỡng trùng thời gian.", "bad");
      return;
    }
    if (
      bookings.some(
        (b) =>
          b.vehicleId === vehicleId &&
          ["deposited", "kyc-approved", "rented"].includes(b.status) &&
          overlaps(start, end, b.start, b.end),
      )
    ) {
      toast("Xe có đơn đã đặt cọc trùng lịch bảo trì.", "bad");
      return;
    }
    const m: Maintenance = {
      id: makeId("MT"),
      vehicleId,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      description: desc,
      cost,
      status: "planned",
    };
    if (
      !(await mutate((d) => ({
        ...d,
        maintenance: [...d.maintenance, m],
        vehicles: d.vehicles.map((v) => (v.id === vehicleId ? { ...v, status: "maintenance" as const } : v)),
      })))
    )
      return;
    toast("Đã giữ lịch bảo dưỡng. Xe chuyển trạng thái khi đến giờ.");
    form.reset();
    setOpen(false);
  }

  return (
    <Panel
      title={`${history ? "Lịch sử bảo dưỡng" : "Lịch bảo dưỡng phương tiện"} (${list.length})`}
      subtitle="Xe chuyển sang bảo dưỡng khi đến lịch. Hoàn tất xong, nhân viên cần xác nhận vệ sinh để đưa xe về sẵn sàng."
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Tạo lịch bảo dưỡng"
          trigger="Lập lịch bảo dưỡng"
          disabled={!cars.length}
        >
          <form onSubmit={submit} className="form-grid">
            <Select
              name="vehicle"
              label="Xe cần bảo dưỡng"
              options={cars
                .filter((v) => v.status !== "rented" && v.status !== "inactive")
                .map((v) => ({ value: v.id, label: v.plate + " · " + v.name }))}
            />
            <Field name="start" label="Bắt đầu" type="datetime-local" defaultValue={futureDate(1)} required />
            <Field
              name="end"
              label="Dự kiến hoàn thành"
              type="datetime-local"
              defaultValue={futureDate(3)}
              required
            />
            <Field name="cost" label="Chi phí dự trù (VNĐ)" type="number" defaultValue={1000000} required />
            <Textarea name="description" label="Hạng mục bảo dưỡng" required />
            <FormActions label="Lập lịch bảo dưỡng" />
          </form>
          <Notice type="warning">
            Xe chuyển sang bảo dưỡng khi đến lịch. Hoàn tất xong, nhân viên cần xác nhận vệ sinh để đưa xe về sẵn
            sàng.
          </Notice>
        </FormPopup>
      }
    >
      <Button secondary onClick={() => setHistory(!history)}>
        {history ? "Về lịch đang xử lý" : "Lịch sử bảo dưỡng"}
      </Button>
      <DataTable
        unit="lịch"
        headers={["Xe", "Thời gian", "Nội dung", "Chi phí", "Bằng chứng", "Trạng thái"]}
        rows={list.map((m) => [
          db.vehicles.find((v) => v.id === m.vehicleId)?.plate || "",
          <span key={m.id}>
            {dt(m.start)}
            <br />
            {dt(m.end)}
          </span>,
          m.description,
          money(m.cost),
          m.photo ? <EvidenceView key={m.id} role="manager" kind="maintenance" id={m.id} /> : "—",
          m.status === "done" ? (
            m.cancelled ? (
              "Đã hủy"
            ) : (
              "Hoàn tất"
            )
          ) : (
            <div key={m.id} className="row-actions">
              <Button
                disabled={new Date(m.start).getTime() > Date.now()}
                secondary
                onClick={async () => {
                  if (command && (await command("maintenance-done", { id: m.id })))
                    toast("Đã hoàn tất bảo dưỡng; xe cần vệ sinh.");
                }}
              >
                {new Date(m.start).getTime() > Date.now() ? "Chưa bắt đầu" : "Hoàn tất"}
              </Button>
              {m.canCancel && new Date(m.start).getTime() > Date.now() && (
                <Button
                  secondary
                  onClick={async () => {
                    if (
                      (await askConfirm("Hủy lịch bảo dưỡng chưa bắt đầu?")) &&
                      command &&
                      (await command("maintenance-cancel", { id: m.id }))
                    )
                      toast("Đã hủy lịch bảo dưỡng.");
                  }}
                >
                  Hủy lịch
                </Button>
              )}
            </div>
          ),
        ])}
      />
    </Panel>
  );
}
