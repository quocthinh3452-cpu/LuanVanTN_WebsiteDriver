"use client";
import { useState, type FormEvent } from "react";
import { askConfirm } from "./dialog";
import type { Role, Voucher } from "@/lib/types";
import { useScope, str, num, opt } from "./helpers";
import { futureDate } from "./time";
import { Button, Panel, Field, Select, Notice, Pill, DataTable, FormActions, FormPopup } from "./UI";
import { makeId, money, requirePositive } from "@/lib/rules";

export function InternalVoucher({ role }: { role: Role }) {
  const { db, branchId, mutate, toast, command } = useScope(role),
    [scope, setScope] = useState<"global" | "branch">(role === "admin" ? "global" : "branch"),
    [open, setOpen] = useState(false);

  const vouchers = db.vouchers.filter((v) => role === "admin" || v.branchId === branchId);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      code = str(f, "code").toUpperCase(),
      type = str(f, "type") as "percent" | "fixed",
      value = num(f, "value"),
      minSpend = num(f, "minimum"),
      quota = num(f, "quota"),
      start = str(f, "start"),
      end = str(f, "end");
    const target = role === "manager" ? "branch" : scope,
      bid = target === "global" ? "" : role === "manager" ? branchId : str(f, "branch");
    if (!/^[A-Z0-9_-]{4,24}$/.test(code) || !requirePositive(value) || quota <= 0 || minSpend < 0) {
      toast("Voucher cần mã hợp lệ, mức giảm > 0, số lượt phát hành > 0.", "bad");
      return;
    }
    if (type === "percent" && value > 100) {
      toast("Giảm theo phần trăm không được quá 100%.", "bad");
      return;
    }
    if (new Date(end) <= new Date(start) || new Date(end) < new Date()) {
      toast("Thời hạn Voucher không hợp lệ.", "bad");
      return;
    }
    if (db.vouchers.some((v) => v.code === code)) {
      toast("Voucher bị trùng mã trên toàn hệ thống.", "bad");
      return;
    }
    const voucher: Voucher = {
      id: makeId("VC"),
      code,
      scope: target,
      branchId: bid,
      type,
      value,
      minSpend,
      quota,
      used: 0,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      active: true,
    };
    if (!(await mutate((d) => ({ ...d, vouchers: [voucher, ...d.vouchers] })))) return;
    toast("Đã phát hành Voucher.");
    form.reset();
    setOpen(false);
  }

  return (
    <Panel
      title={`Danh sách chương trình khuyến mãi (${vouchers.length})`}
      subtitle="Mã Voucher duy nhất giữa toàn hệ thống và từng chi nhánh; phạm vi và thời hạn được kiểm tra trước khi giữ chỗ."
      action={
        <FormPopup inline open={open} onOpenChange={setOpen} title="Tạo voucher mới" trigger="Thêm Voucher">
          <form onSubmit={submit} className="form-grid">
            <Field name="code" label="Mã Voucher" placeholder="TND2026" required />
            <Select
              name="type"
              label="Kiểu giảm"
              options={[
                { value: "percent", label: "Theo %" },
                { value: "fixed", label: "Số tiền cố định" },
              ]}
            />
            <Field name="value" label="Giá trị giảm" type="number" min={1} required />
            <Field name="minimum" label="Đơn tối thiểu (VNĐ)" type="number" defaultValue={0} required />
            <Field name="quota" label="Số lượt phát hành" type="number" min={1} defaultValue={50} required />
            {role === "admin" && (
              <>
                <label className="field">
                  Phạm vi
                  <select value={scope} onChange={(e) => setScope(e.target.value as "global" | "branch")}>
                    <option value="global">Toàn hệ thống</option>
                    <option value="branch">Theo chi nhánh</option>
                  </select>
                </label>
                {scope === "branch" && (
                  <Select name="branch" label="Chi nhánh áp dụng" options={opt(db.branches)} />
                )}
              </>
            )}
            <Field name="start" label="Bắt đầu" type="datetime-local" defaultValue={futureDate(0)} required />
            <Field name="end" label="Kết thúc" type="datetime-local" defaultValue={futureDate(30)} required />
            <FormActions label="Phát hành Voucher" />
          </form>
          <Notice type="warning">Mã Voucher phải duy nhất giữa khuyến mãi toàn hệ thống và từng chi nhánh.</Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="voucher"
        headers={["Mã giảm giá", "Phạm vi", "Giảm", "Đơn tối thiểu", "Lượt dùng", "Trạng thái", "Thao tác"]}
        rows={vouchers.map((v) => [
          <b key={v.id}>{v.code}</b>,
          v.scope === "global"
            ? "Toàn hệ thống"
            : db.branches.find((b) => b.id === v.branchId)?.name || "Chi nhánh",
          v.type === "percent" ? v.value + "%" : money(v.value),
          money(v.minSpend),
          v.used + "/" + v.quota,
          <Pill key={v.id} tone={v.active ? "green" : "gray"}>
            {!v.active
              ? "Tắt"
              : Date.parse(v.start) > Date.now()
                ? "Sắp mở"
                : Date.parse(v.end) < Date.now()
                  ? "Hết hạn"
                  : v.used >= v.quota
                    ? "Hết lượt"
                    : "Đang chạy"}
          </Pill>,
          <div className="row-actions" key={v.id}>
            <Button
              secondary
              onClick={async () => {
                if (
                  await mutate((d) => ({
                    ...d,
                    vouchers: d.vouchers.map((x) => (x.id === v.id ? { ...x, active: !x.active } : x)),
                  }))
                )
                  toast("Đã cập nhật voucher.");
              }}
            >
              {v.active ? "Tắt" : "Bật"}
            </Button>
            <Button
              secondary
              onClick={async () => {
                if (
                  (await askConfirm("Xóa voucher " + v.code + "?")) &&
                  (await command?.("voucher-delete", { id: v.id }))
                )
                  toast("Đã xóa voucher.");
              }}
            >
              Xóa
            </Button>
          </div>,
        ])}
      />
    </Panel>
  );
}
