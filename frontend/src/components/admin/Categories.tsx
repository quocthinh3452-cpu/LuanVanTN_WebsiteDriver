"use client";
import { askConfirm } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import type { Category } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { Panel, Field, Select, Notice, Pill, DataTable, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { makeId } from "@/lib/rules";

const groups: ("Tất cả" | Category["group"])[] = ["Tất cả", "Hãng xe", "Loại xe", "Dịch vụ"];

function searchText(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

const controlStyle = {
  height: 36, border: "1px solid var(--line)", borderRadius: 8, padding: "0 10px",
  color: "var(--ink)", background: "white",
};

export function Categories() {
  const { db, mutate, toast } = useScope("admin");
  const [service, setService] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null),
    [formOpen, setFormOpen] = useState(false);

  const [groupFilter, setGroupFilter] = useState<(typeof groups)[number]>("Tất cả");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const keyword = searchText(query);
  const matches = db.categories.filter((c) =>
    (status === "all" || c.active === (status === "active")) &&
    (!keyword || searchText(c.name).includes(keyword))
  );
  const visible = groupFilter === "Tất cả" ? matches : matches.filter((c) => c.group === groupFilter);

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
      title={`Danh mục dùng chung (${visible.length}/${db.categories.length})`}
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
      <div
        role="group"
        aria-label="Lọc danh mục dùng chung"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 16 }}
      >
        {groups.map((group) => {
          const selected = groupFilter === group;
          const count = group === "Tất cả" ? matches.length : matches.filter((c) => c.group === group).length;
          return (
            <button
              key={group}
              type="button"
              aria-pressed={selected}
              className={selected ? "btn" : "btn btn-secondary"}
              style={{ minHeight: 36, padding: "6px 12px", fontSize: 14 }}
              onClick={() => setGroupFilter(group)}
            >
              {group} ({count})
            </button>
          );
        })}
        <select
          aria-label="Trạng thái danh mục"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          style={controlStyle}
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="active">Đang dùng</option>
          <option value="inactive">Ngừng</option>
        </select>
        <input
          type="search"
          aria-label="Tìm theo tên danh mục"
          placeholder="Tìm theo tên danh mục"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ ...controlStyle, flex: "1 1 220px", minWidth: 0 }}
        />
      </div>
      <DataTable
        key={JSON.stringify([groupFilter, status, keyword])}
        unit="danh mục"
        headers={["Nhóm", "Tên", "Trạng thái", "Thao tác"]}
        rows={visible.map((c) => [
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
