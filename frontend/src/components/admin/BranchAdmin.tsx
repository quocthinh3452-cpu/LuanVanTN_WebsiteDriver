"use client";
import { useState, type FormEvent } from "react";
import type { Branch } from "@/lib/types";
import { useScope, str, opt } from "../shared/helpers";
import { Button, Panel, Field, Select, Notice, Pill, DataTable, FormPopup, ActionIcon } from "../shared/UI";
import { makeId, phoneValid } from "@/lib/rules";

function normalizeSearch(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
}

export function BranchAdmin() {
  const { db, mutate, toast } = useScope("admin"),
    [editing, setEditing] = useState<string | null>(null),
    [branchFormOpen, setBranchFormOpen] = useState(false);
  const old = db.branches.find((b) => b.id === editing);

  const [status, setStatus] = useState<"all" | "active" | "paused">("all");
  const [assignment, setAssignment] = useState("all");
  const [query, setQuery] = useState("");
  const keyword = normalizeSearch(query);
  const names = new Map(db.people.map((person) => [person.id, person.name] as const));
  const matches = db.branches.filter((b) => {
    const manager = names.get(b.managerId) || "";
    if (assignment !== "all" && (assignment === "assigned") !== Boolean(manager)) return false;
    return !keyword || [b.name, b.address, b.phone, manager].some((value) => normalizeSearch(value || "").includes(keyword));
  });
  const active = matches.filter((b) => b.active).length;
  const filters = [
    { key: "all", label: "Tất cả", count: matches.length },
    { key: "active", label: "Hoạt động", count: active },
    { key: "paused", label: "Tạm ngưng", count: matches.length - active },
  ] as const;
  const visible = status === "all" ? matches : matches.filter((b) => b.active === (status === "active"));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      name = str(f, "name"),
      address = str(f, "address"),
      phone = str(f, "phone"),
      hours = str(f, "hours"),
      mapsUrl = str(f, "maps"),
      managerId = str(f, "manager");
    if (!name || !address || !phoneValid(phone) || !hours) {
      toast("Thiếu tên, địa chỉ hoặc số điện thoại không hợp lệ.", "bad");
      return;
    }
    if (
      db.branches.some(
        (b) =>
          b.id !== old?.id &&
          (b.name.toLowerCase() === name.toLowerCase() || b.address.toLowerCase() === address.toLowerCase())
      )
    ) {
      toast("Tên hoặc địa chỉ chi nhánh bị trùng.", "bad");
      return;
    }
    const branch: Branch = old
      ? { ...old, name, address, phone, hours, mapsUrl, managerId }
      : { id: makeId("BR"), name, address, phone, hours, mapsUrl, managerId, active: true };
    if (
      !(await mutate((d) => ({
        ...d,
        branches: old ? d.branches.map((b) => (b.id === old.id ? branch : b)) : [...d.branches, branch],
      })))
    )
      return;
    toast("Đã lưu chi nhánh.");
    setEditing(null);
    setBranchFormOpen(false);
    form.reset();
  }

  async function toggle(b: Branch) {
    if (!(await mutate((d) => ({ ...d, branches: d.branches.map((x) => (x.id === b.id ? { ...x, active: !x.active } : x)) }))))
      return;
    toast(!b.active ? "Chi nhánh đã hoạt động." : "Chi nhánh tạm ngưng; xe bị ẩn khỏi tìm kiếm.");
  }

  return (
    <Panel
      title={`Danh sách chi nhánh toàn hệ thống (${visible.length}/${db.branches.length})`}
      subtitle="Các xe ở bãi tạm ngưng sẽ tự động ẩn khỏi tìm kiếm của khách hàng."
      action={
        <FormPopup
          inline
          title={old ? "Cập nhật chi nhánh" : "Thêm chi nhánh mới"}
          trigger="Thêm chi nhánh"
          open={branchFormOpen}
          onOpenChange={(v) => {
            setBranchFormOpen(v);
            if (!v) setEditing(null);
          }}
        >
          <form key={old?.id || "new"} onSubmit={submit} className="form-grid">
            <Field name="name" label="Tên chi nhánh" required defaultValue={old?.name} />
            <Field name="address" label="Địa chỉ" required defaultValue={old?.address} />
            <Field name="phone" label="Hotline" required defaultValue={old?.phone} />
            <Field name="hours" label="Giờ hoạt động" defaultValue={old?.hours || "07:00–21:00"} required />
            <Field
              name="maps"
              label="Liên kết Google Maps"
              defaultValue={old?.mapsUrl}
              placeholder="https://maps.google.com/?q=..."
            />
            <Select
              name="manager"
              label="Quản lý phụ trách"
              defaultValue={old?.managerId}
              options={opt(db.people.filter((p) => p.role === "manager"))}
            />
            <div className="form-actions">
              {old && (
                <Button
                  secondary
                  onClick={() => {
                    setEditing(null);
                    setBranchFormOpen(false);
                  }}
                >
                  Hủy sửa
                </Button>
              )}
              <Button type="submit">{old ? "Lưu thay đổi" : "Tạo chi nhánh"}</Button>
            </div>
          </form>
          <Notice>
            Admin có thể mở/tạm ngưng bãi xe. Các xe ở bãi tạm ngưng sẽ không xuất hiện trong tìm kiếm của Customer.
          </Notice>
        </FormPopup>
      }
    >
      <div
        role="group"
        aria-label="Lọc chi nhánh"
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
          aria-label="Phân công quản lý"
          value={assignment}
          onChange={(e) => setAssignment(e.target.value)}
          style={{ height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8, background: "white" }}
        >
          <option value="all">Tất cả phân công</option>
          <option value="assigned">Đã phân quản lý</option>
          <option value="unassigned">Chưa phân quản lý</option>
        </select>
        <input
          type="search"
          aria-label="Tìm theo tên chi nhánh, địa chỉ, hotline hoặc quản lý"
          placeholder="Tên chi nhánh, địa chỉ, hotline, quản lý"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ flex: "1 1 280px", minWidth: 0, height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8 }}
        />
      </div>
      <DataTable
        key={`${status}-${assignment}-${keyword}`}
        unit="chi nhánh"
        headers={["Chi nhánh", "Địa chỉ", "Hotline", "Quản lý", "Trạng thái", "Thao tác"]}
        rows={visible.map((b) => [
          <b key={b.id}>{b.name}</b>,
          b.address,
          b.phone,
          names.get(b.managerId) || "Chưa phân",
          <Pill key={b.id} tone={b.active ? "green" : "red"}>
            {b.active ? "Hoạt động" : "Tạm ngưng"}
          </Pill>,
          <div className="row-actions" key={b.id}>
            <ActionIcon
              action="edit"
              label="Sửa chi nhánh"
              onClick={() => {
                setEditing(b.id);
                setBranchFormOpen(true);
              }}
            />
            <ActionIcon
              action={b.active ? "lock" : "unlock"}
              label={b.active ? "Tạm ngưng chi nhánh" : "Kích hoạt chi nhánh"}
              onClick={() => toggle(b)}
            />
          </div>,
        ])}
      />
    </Panel>
  );
}
