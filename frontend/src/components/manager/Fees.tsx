"use client";
import { useState, type FormEvent } from "react";
import type { FeeRule } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { Panel, Field, Select, Notice, DataTable, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { makeId, money, requirePositive } from "@/lib/rules";

export function FeeRules() {
  const { db, branchId, mutate, toast } = useScope("manager");
  const [open, setOpen] = useState(false);

  const rules = db.fees.filter((x) => x.branchId === branchId);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      kind = str(f, "kind") as FeeRule["kind"],
      name = str(f, "name"),
      amount = num(f, "amount");
    if (!name || !requirePositive(amount)) {
      toast("Tên và đơn giá phụ phí phải hợp lệ.", "bad");
      return;
    }
    if (
      rules.some(
        (r) => r.kind === kind && r.active && (kind !== "damage" || r.name.toLowerCase() === name.toLowerCase()),
      )
    ) {
      toast("Chi nhánh đã có quy tắc đang hiệu lực cùng loại; tránh chồng chéo.", "bad");
      return;
    }
    const fee: FeeRule = { id: makeId("FEE"), branchId, kind, name, amount, active: true };
    if (!(await mutate((d) => ({ ...d, fees: [fee, ...d.fees] })))) return;
    toast("Đã tạo quy tắc phụ phí.");
    form.reset();
    setOpen(false);
  }

  async function disable(id: string) {
    if (!(await mutate((d) => ({ ...d, fees: d.fees.map((f) => (f.id === id ? { ...f, active: false } : f)) }))))
      return;
    toast("Đã tắt quy tắc.");
  }

  return (
    <Panel
      title={`Bảng phí đang áp dụng (${rules.length})`}
      subtitle="Các mức phí này được áp dụng tự động khi nhân viên Check-out xe tại chi nhánh."
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Thiết lập quy định phụ phí"
          trigger="Thêm quy tắc phí"
        >
          <form onSubmit={submit} className="form-grid">
            <Select
              name="kind"
              label="Loại phí"
              options={[
                { value: "late", label: "Phạt trả trễ / giờ" },
                { value: "km", label: "Vượt km / km" },
                { value: "damage", label: "Hư hỏng" },
              ]}
            />
            <Field name="name" label="Tên hạng mục" required />
            <Field name="amount" label="Đơn giá (VNĐ)" type="number" min={1} required />
            <FormActions label="Lưu quy tắc" />
          </form>
          <Notice>Các mức phí này được dùng khi nhân viên Check-out xe tại chi nhánh.</Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="quy tắc"
        headers={["Loại", "Tên hạng mục", "Đơn giá", "Trạng thái", "Thao tác"]}
        rows={rules.map((x) => [
          x.kind,
          x.name,
          money(x.amount),
          x.active ? "Hiệu lực" : "Ngừng",
          x.active ? (
            <ActionIcon key={x.id} action="lock" label="Tắt quy tắc phí" onClick={() => disable(x.id)} />
          ) : (
            "—"
          ),
        ])}
      />
    </Panel>
  );
}
