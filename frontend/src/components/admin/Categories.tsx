"use client";
import { askConfirm } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import type { Category } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { Panel, Field, Select, Notice, Pill, DataTable, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { makeId } from "@/lib/rules";

export function Categories() {
  const { db, mutate, toast } = useScope("admin");
  const [service, setService] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null),
    [formOpen, setFormOpen] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      group = str(f, "group") as Category["group"],
      name = str(f, "name");
    if (!name) {
      toast("Tên danh mục không được trống.", "bad");
      return;
    }
    if (
      db.categories.some(
        (c) => c.id !== editing?.id && c.group === group && c.name.toLowerCase() === name.toLowerCase(),
      )
    ) {
      toast("Danh mục đã tồn tại.", "bad");
      return;
    }
    if (
      editing &&
      db.vehicles.some((v) =>
        editing.group === "Hãng xe"
          ? v.brand === editing.name
          : editing.group === "Loại xe"
            ? v.category === editing.name
            : false,
      )
    ) {
      toast("Không sửa tên danh mục đang được xe sử dụng; cần cập nhật xe trước.", "bad");
      return;
    }
    if (
      !(await mutate((d) => ({
        ...d,
        categories: editing
          ? d.categories.map((c) =>
              c.id === editing.id ? { ...c, group, name, price: num(f, "price"), unit: str(f, "unit") } : c,
            )
          : [
              ...d.categories,
              { id: makeId("CAT"), group, name, active: true, price: num(f, "price"), unit: str(f, "unit") },
            ],
      })))
    )
      return;
    toast(editing ? "Đã cập nhật danh mục." : "Đã thêm danh mục.");
    setFormOpen(false);
    setService(false);
    setEditing(null);
    form.reset();
  }

  async function remove(c: Category) {
    const used =
      c.group === "Hãng xe"
        ? db.vehicles.some((v) => v.brand === c.name)
        : c.group === "Loại xe"
          ? db.vehicles.some((v) => v.category === c.name)
          : db.bookings.some((b) => b.addons.includes(c.name));
    if (used) {
      toast("Danh mục đang được sử dụng, không thể xóa.", "bad");
      return;
    }
    if (!(await askConfirm(`Xóa danh mục “${c.name}”? Thao tác này không thể hoàn tác.`))) return;
    if (!(await mutate((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id) })))) return;
    toast("Đã xóa danh mục không còn sử dụng.");
  }

  return (
    <Panel
      title={`Danh mục dùng chung (${db.categories.length})`}
      subtitle="Dùng icon bút chì để sửa, thùng rác để xóa danh mục chưa có dữ liệu phụ thuộc."
      action={
        <FormPopup
          inline
          title={editing ? "Chỉnh sửa danh mục" : "Thêm danh mục dùng chung"}
          trigger="Thêm danh mục"
          open={formOpen}
          onOpenChange={(v) => {
            setFormOpen(v);
            if (!v) {
              setEditing(null);
              setService(false);
            }
          }}
        >
          <form
            onChange={(e) => {
              const x = e.target;
              if (x instanceof HTMLSelectElement && x.name === "group") setService(x.value === "Dịch vụ");
            }}
            key={editing?.id || "new"}
            onSubmit={submit}
            className="form-grid"
          >
            <Select
              name="group"
              label="Nhóm danh mục"
              defaultValue={editing?.group}
              options={["Hãng xe", "Loại xe", "Dịch vụ"].map((x) => ({ value: x, label: x }))}
            />
            {service && (
              <>
                <Field
                  name="price"
                  label="Đơn giá dịch vụ (VNĐ, chỉ dùng cho Dịch vụ)"
                  type="number"
                  min={0}
                  defaultValue={editing?.price ?? 0}
                />
                <Select
                  name="unit"
                  label="Đơn vị dịch vụ"
                  defaultValue={editing?.unit ?? "lan"}
                  options={[
                    { value: "lan", label: "Lần" },
                    { value: "ngay", label: "Ngày" },
                    { value: "gio", label: "Giờ" },
                  ]}
                />
              </>
            )}
            <Field name="name" label="Tên danh mục" defaultValue={editing?.name} required />
            <FormActions label={editing ? "Lưu chỉnh sửa" : "Thêm danh mục"} />
          </form>
          <Notice>Hệ thống chặn xóa các danh mục đang được xe hoặc đơn thuê sử dụng.</Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="danh mục"
        headers={["Nhóm", "Tên", "Trạng thái", "Thao tác"]}
        rows={db.categories.map((c) => [
          c.group,
          c.group === "Dịch vụ" && c.price ? (
            <div key={c.id}>
              <b>{c.name}</b>
              <small className="block-muted">
                {c.price.toLocaleString("vi-VN")} đ /{" "}
                {c.unit === "ngay" ? "ngày" : c.unit === "gio" ? "giờ" : "lần"}
              </small>
            </div>
          ) : (
            <b key={c.id}>{c.name}</b>
          ),
          <Pill key={c.id} tone={c.active ? "green" : "gray"}>
            {c.active ? "Đang dùng" : "Ngừng"}
          </Pill>,
          <div className="row-actions" key={c.id}>
            <ActionIcon
              action="edit"
              label={`Chỉnh sửa ${c.name}`}
              onClick={() => {
                setEditing(c);
                setService(c.group === "Dịch vụ");
                setFormOpen(true);
              }}
            />
            <ActionIcon action="delete" destructive label={`Xóa ${c.name}`} onClick={() => remove(c)} />
          </div>,
        ])}
      />
    </Panel>
  );
}
