"use client";
import { useState, type FormEvent } from "react";
import type { FeeRule } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { Panel, Field, Select, Notice, Pill, DataTable, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { askConfirm } from "../shared/dialog";
import { money } from "@/lib/rules";

const KIND_META: Record<FeeRule["kind"], { label: string; unit: string }> = {
  late: { label: "Phạt trả trễ", unit: "/ giờ" },
  km: { label: "Vượt kilomet", unit: "/ km" },
  damage: { label: "Hư hỏng / vệ sinh", unit: "/ lần" },
};

export function FeeRules() {
  const { db, branchId, command, toast } = useScope("manager");
  const [open, setOpen] = useState(false);

  const [editing, setEditing] = useState<FeeRule | null>(null);
  const [busy, setBusy] = useState(false);
  const rules = db.fees.filter((x) => x.branchId === branchId);
  const activeCount = rules.filter((x) => x.active).length;

  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [kindFilter, setKindFilter] = useState("all");
  const byKind = kindFilter === "all" ? rules : rules.filter((r) => r.kind === kindFilter);
  const enabled = byKind.filter((r) => r.active).length;
  const filters = [
    { key: "all", label: "Tất cả", count: byKind.length },
    { key: "active", label: "Hiệu lực", count: enabled },
    { key: "inactive", label: "Ngừng", count: byKind.length - enabled },
  ] as const;
  const visibleRules = status === "all" ? byKind : byKind.filter((r) => r.active === (status === "active"));

  function hasActiveConflict(kind: FeeRule["kind"], name: string, excludeId?: string) {
    return rules.some(
      (r) =>
        r.id !== excludeId &&
        r.active &&
        r.kind === kind &&
        (kind !== "damage" || r.name.trim().toLowerCase() === name.trim().toLowerCase()),
    );
  }

  async function save(action: "fee-save" | "fee-delete", data: object, old: FeeRule | null) {
    if (busy || !command || (old && old.branchId !== branchId)) return false;
    setBusy(true);
    try {
      return await command(action, {
        ...data, branchId, create: !old, id: old?.id,
        oldName: old?.name, oldKind: old?.kind, oldActive: old?.active, oldAmount: old?.amount,
      });
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      kind = str(f, "kind") as FeeRule["kind"],
      name = str(f, "name"),
      amount = num(f, "amount");
    if (!name || !Number.isSafeInteger(amount) || amount < 1 || amount > 999999999999) {
      toast("Tên và đơn giá phụ phí phải hợp lệ.", "bad");
      return;
    }
    const active = editing?.active ?? true;
    if (active && hasActiveConflict(kind, name, editing?.id)) {
      toast(kind === "damage" ? "Tên hạng mục đã được áp dụng." : "Hãy tắt mức phí cùng loại đang áp dụng trước.", "bad");
      return;
    }
    if (!await save("fee-save", { kind, name, amount, active }, editing)) return;
    toast(editing ? "Đã cập nhật quy tắc phí." : "Đã tạo quy tắc phí.");
    setOpen(false);
    setEditing(null);
  }

  async function toggleActive(rule: FeeRule) {
    if (!rule.active && hasActiveConflict(rule.kind, rule.name, rule.id)) {
      toast("Đã có quy tắc cùng loại hoặc cùng tên đang áp dụng.", "bad");
      return;
    }
    if (await save("fee-save", { active: !rule.active }, rule))
      toast(rule.active ? "Đã ngừng áp dụng quy tắc." : "Đã bật lại quy tắc.");
  }

  async function remove(rule: FeeRule) {
    if (!await askConfirm(`Xóa “${rule.name}” (${money(rule.amount)})? Các khoản đã quyết toán vẫn được giữ. Nếu muốn dùng lại, hãy chọn Tắt.`)) return;
    if (await save("fee-delete", {}, rule)) toast("Đã xóa quy tắc phí.");
  }

  return (
    <Panel
      title={`Bảng phí chi nhánh (Đang áp dụng: ${activeCount} / ${rules.length})`}
      subtitle="Trả trễ và vượt km được tính tự động. Nhân viên chọn khoản hư hỏng hoặc vệ sinh khi thu hồi xe."
      action={
        <FormPopup
          inline
          open={open}
          disabled={busy}
          onOpenChange={(next) => {
            if (busy) return;
            setEditing(null);
            setOpen(next);
          }}
          title={editing ? "Sửa quy tắc phí" : "Thêm quy tắc phí"}
          trigger="Thêm quy tắc phí"
        >
          <form key={editing?.id ?? "new"} onSubmit={submit} className="form-grid">
            <Select
              name="kind"
              label="Loại phí"
              defaultValue={editing?.kind ?? "damage"}
              options={[
                { value: "late", label: "Phạt trả trễ (tính theo giờ)" },
                { value: "km", label: "Vượt kilomet (tính theo km)" },
                { value: "damage", label: "Hư hỏng / vệ sinh (tính theo lần)" },
              ]}
            />
            <Field name="name" label="Tên hạng mục" maxLength={100} defaultValue={editing?.name} placeholder="VD: Trả xe trễ, Vượt giới hạn km..." required />
            <Field name="amount" label="Đơn giá (VNĐ)" type="number" defaultValue={editing?.amount} min={1} step="1" max={999999999999} required />
            <FormActions disabled={busy} label={busy ? "Đang lưu..." : editing ? "Lưu thay đổi" : "Lưu quy tắc"} />
          </form>
          <Notice>
            Mỗi chi nhánh được bật một mức trả trễ và một mức vượt km. Có thể bật nhiều hạng mục hư hỏng, vệ sinh khác tên.
            {editing && !editing.active && " Hạng mục này vẫn tắt sau khi sửa."}
          </Notice>
        </FormPopup>
      }
    >
      <div
        role="group"
        aria-label="Lọc quy tắc phí"
        style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 16 }}
      >
        {filters.map(({ key, label, count }) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            className={status === key ? "btn" : "btn btn-secondary"}
            style={{ minHeight: 36, padding: "6px 12px", fontSize: 14 }}
            onClick={() => setStatus(key)}
          >
            {label} ({count})
          </button>
        ))}
        <select
          aria-label="Lọc theo loại phí"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          style={{ height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8, background: "white", color: "var(--ink)" }}
        >
          <option value="all">Tất cả loại phí</option>
          {Object.entries(KIND_META).map(([key, meta]) => (
            <option key={key} value={key}>{meta.label}</option>
          ))}
        </select>
      </div>
      <DataTable
        key={`${status}-${kindFilter}`}
        unit="quy tắc"
        headers={["Loại phí", "Tên hạng mục", "Đơn giá", "Trạng thái", "Thao tác"]}
        rows={visibleRules.map((x) => {
          const meta = KIND_META[x.kind] ?? { label: x.kind, unit: "" };
          return [
            meta.label,
            x.name,
            `${money(x.amount)} ${meta.unit}`.trim(),
            <Pill key={x.id} tone={x.active ? "green" : "red"}>
              {x.active ? "Hiệu lực" : "Ngừng"}
            </Pill>,
            <div className="row-actions" key={x.id}>
              <ActionIcon action="edit" label="Sửa" showLabel disabled={busy}
                onClick={() => { setEditing(x); setOpen(true); }} />
              <ActionIcon action={x.active ? "lock" : "unlock"} label={x.active ? "Tắt" : "Bật"}
                showLabel disabled={busy} onClick={() => toggleActive(x)} />
              <ActionIcon action="delete" label="Xóa" destructive showLabel disabled={busy}
                onClick={() => remove(x)} />
            </div>,
          ];
        })}
      />
    </Panel>
  );
}
