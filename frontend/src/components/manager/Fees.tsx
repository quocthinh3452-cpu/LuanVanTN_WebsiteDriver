"use client";
import { useState, type FormEvent } from "react";
import type { FeeRule } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { Panel, Field, Select, Notice, Pill, DataTable, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { makeId, money, requirePositive } from "@/lib/rules";

const KIND_META: Record<FeeRule["kind"], { label: string; unit: string }> = {
  late: { label: "Phạt trả trễ", unit: "/ giờ" },
  km: { label: "Vượt kilomet", unit: "/ km" },
  damage: { label: "Hư hỏng / vệ sinh", unit: "/ lần" },
};

export function FeeRules() {
  const { db, branchId, mutate, toast } = useScope("manager");
  const [open, setOpen] = useState(false);

  const rules = db.fees.filter((x) => x.branchId === branchId);
  const activeCount = rules.filter((x) => x.active).length;

  function hasActiveConflict(kind: FeeRule["kind"], name: string, excludeId?: string) {
    return rules.some(
      (r) =>
        r.id !== excludeId &&
        r.active &&
        r.kind === kind &&
        (kind !== "damage" || r.name.trim().toLowerCase() === name.trim().toLowerCase()),
    );
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      kind = str(f, "kind") as FeeRule["kind"],
      name = str(f, "name"),
      amount = num(f, "amount");
    if (!name || !requirePositive(amount)) {
      toast("Tên và đơn giá phụ phí phải hợp lệ.", "bad");
      return;
    }
    if (hasActiveConflict(kind, name)) {
      toast("Chi nhánh đã có quy tắc đang hiệu lực cùng loại. Hãy tắt quy tắc cũ trước.", "bad");
      return;
    }
    const fee: FeeRule = { id: makeId("FEE"), branchId, kind, name, amount, active: true };
    if (!(await mutate((d) => ({ ...d, fees: [fee, ...d.fees] })))) return;
    toast("Đã tạo quy tắc phụ phí.");
    form.reset();
    setOpen(false);
  }

  async function toggleActive(rule: FeeRule) {
    const nextActive = !rule.active;
    if (nextActive && hasActiveConflict(rule.kind, rule.name, rule.id)) {
      toast(
        `Không thể bật lại vì đã có quy tắc "${KIND_META[rule.kind].label}" khác đang hiệu lực.`,
        "bad",
      );
      return;
    }
    const ok = await mutate((d) => ({
      ...d,
      fees: d.fees.map((f) => (f.id === rule.id ? { ...f, active: nextActive } : f)),
    }));
    if (!ok) return;
    toast(nextActive ? `Đã bật lại "${rule.name}".` : `Đã ngừng áp dụng "${rule.name}".`);
  }

  return (
    <Panel
      title={`Bảng phí chi nhánh (Đang áp dụng: ${activeCount} / ${rules.length})`}
      subtitle="Phạt trả trễ và vượt km dùng để tính khi Check-out; các mục hư hỏng/vệ sinh để nhân viên chọn khi kiểm tra xe."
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
                { value: "late", label: "Phạt trả trễ (tính theo giờ)" },
                { value: "km", label: "Vượt kilomet (tính theo km)" },
                { value: "damage", label: "Hư hỏng / vệ sinh (tính theo lần)" },
              ]}
            />
            <Field name="name" label="Tên hạng mục" placeholder="VD: Trả xe trễ, Vượt giới hạn km..." required />
            <Field name="amount" label="Đơn giá (VNĐ)" type="number" min={1} required />
            <FormActions label="Lưu quy tắc" />
          </form>
          <Notice>
            Mỗi chi nhánh chỉ nên bật 1 quy tắc <b>Phạt trả trễ</b> và 1 quy tắc <b>Vượt kilomet</b> cùng lúc để
            tránh chồng chéo khi tính tiền Check-out.
          </Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="quy tắc"
        headers={["Loại phí", "Tên hạng mục", "Đơn giá", "Trạng thái", "Thao tác"]}
        rows={rules.map((x) => {
          const meta = KIND_META[x.kind] ?? { label: x.kind, unit: "" };
          return [
            meta.label,
            x.name,
            `${money(x.amount)} ${meta.unit}`.trim(),
            <Pill key={x.id} tone={x.active ? "green" : "red"}>
              {x.active ? "Hiệu lực" : "Ngừng"}
            </Pill>,
            x.active ? (
              <ActionIcon
                key={x.id}
                action="lock"
                label="Tắt quy tắc phí"
                onClick={() => toggleActive(x)}
              />
            ) : (
              <ActionIcon
                key={x.id}
                action="unlock"
                label="Bật lại quy tắc phí"
                onClick={() => toggleActive(x)}
              />
            ),
          ];
        })}
      />
    </Panel>
  );
}
