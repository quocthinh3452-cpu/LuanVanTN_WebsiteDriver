"use client";
import { askConfirm } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import type { Shift } from "@/lib/types";
import { useScope, str, opt } from "../shared/helpers";
import { futureDate, localDT } from "../shared/time";
import { ActionIcon, Panel, Field, Select, Notice, DataTable, FormActions, FormPopup } from "../shared/UI";
import { dt, makeId, overlaps } from "@/lib/rules";

export function ManagerShifts() {
  const { db, branchId, mutate, toast } = useScope("manager");
  const [editing, setEditing] = useState<Shift | null>(null),
    [open, setOpen] = useState(false);

  const staff = db.people.filter((p) => p.role === "staff" && p.active && p.branchId === branchId);
  const shifts = db.shifts.filter((x) => x.branchId === branchId).sort((a, b) => a.start.localeCompare(b.start));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      personId = str(f, "personId"),
      start = str(f, "start"),
      end = str(f, "end");
    if (new Date(start).getTime() < Date.now() || new Date(end) <= new Date(start)) {
      toast("Ca trực phải ở tương lai và thời gian kết thúc phải sau bắt đầu.", "bad");
      return;
    }
    if (new Date(end).getTime() - new Date(start).getTime() > 16 * 3600000) {
      toast("Ca trực không được vượt quá 16 giờ.", "bad");
      return;
    }
    if (
      db.shifts.some((s) => s.id !== editing?.id && s.personId === personId && overlaps(start, end, s.start, s.end))
    ) {
      toast("Nhân viên đã có ca trùng thời gian.", "bad");
      return;
    }
    const shift: Shift = {
      id: editing?.id || makeId("SHIFT"),
      personId,
      branchId,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
    };
    if (
      !(await mutate((d) => ({
        ...d,
        shifts: editing ? d.shifts.map((x) => (x.id === editing.id ? shift : x)) : [...d.shifts, shift],
      })))
    )
      return;
    toast(editing ? "Đã cập nhật ca trực." : "Đã tạo ca trực.");
    setEditing(null);
    setOpen(false);
    form.reset();
  }

  return (
    <Panel
      title={`Lịch ca đã phân (${shifts.length})`}
      subtitle="Hệ thống tự động kiểm tra ca quá khứ, ca trùng và thời lượng ca làm việc tối đa 16 giờ."
      action={
        <FormPopup
          inline
          title={editing ? "Sửa ca trực" : "Tạo ca trực nhân viên"}
          trigger="Thêm ca trực"
          open={open}
          onOpenChange={(v) => {
            setOpen(v);
            if (!v) setEditing(null);
          }}
        >
          <form key={editing?.id || "new"} onSubmit={submit} className="form-grid">
            <Select
              name="personId"
              label="Nhân viên chi nhánh"
              options={opt(staff)}
              defaultValue={editing?.personId}
              required
            />
            <Field
              name="start"
              label="Bắt đầu ca"
              type="datetime-local"
              defaultValue={editing ? localDT(editing.start) : futureDate(1).slice(0, 11) + "08:00"}
              required
            />
            <Field
              name="end"
              label="Kết thúc ca"
              type="datetime-local"
              defaultValue={editing ? localDT(editing.end) : futureDate(1).slice(0, 11) + "17:00"}
              required
            />
            <FormActions label={editing ? "Lưu ca trực" : "Phân ca trực"} />
          </form>
          <Notice>Hệ thống kiểm tra ca quá khứ, ca trùng và thời lượng ca làm việc.</Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="ca trực"
        headers={["Nhân viên", "Bắt đầu", "Kết thúc", "Thao tác"]}
        rows={shifts.map((x) => [
          db.people.find((p) => p.id === x.personId)?.name || "—",
          dt(x.start),
          dt(x.end),
          new Date(x.start).getTime() > Date.now() ? (
            <div key={x.id} className="row-actions">
              <ActionIcon
                action="edit"
                label="Sửa ca"
                onClick={() => {
                  setEditing(x);
                  setOpen(true);
                }}
              />
              <ActionIcon
                action="delete"
                label="Xóa ca chưa bắt đầu"
                destructive
                onClick={async () => {
                  if (
                    (await askConfirm("Xóa ca trực chưa bắt đầu?")) &&
                    (await mutate((d) => ({ ...d, shifts: d.shifts.filter((s) => s.id !== x.id) })))
                  )
                    toast("Đã xóa ca trực.");
                }}
              />
            </div>
          ) : (
            "Đã bắt đầu"
          ),
        ])}
      />
    </Panel>
  );
}
