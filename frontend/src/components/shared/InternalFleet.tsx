"use client";
import { useState, type FormEvent } from "react";
import type { Role, Vehicle } from "@/lib/types";
import { uploadForForm } from "@/lib/media";
import { useStore } from "./Store";
import { useScope, str, num, opt } from "./helpers";
import {
  Upload,
  Button,
  Panel,
  Field,
  Select,
  Notice,
  DataTable,
  VehicleBadge,
  Modal,
  FormPopup,
  ActionIcon,
} from "./UI";
import { makeId, money, requirePositive, vehicleStatus } from "@/lib/rules";

const fleetFilters = ["all", "ready", "rented", "cleaning", "maintenance", "inactive"] as const;

function fleetSearchKey(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/[\s.-]+/g, "");
}

const fleetControl = {
  height: 36, padding: "0 10px", border: "1px solid var(--line)", borderRadius: 8,
  background: "white", color: "var(--ink)", maxWidth: "100%",
};

export function InternalFleet({ role }: { role: Role }) {
  const { db, cars, branchId, mutate, toast } = useScope(role),
    [editing, setEditing] = useState<string | null>(null),
    [transfer, setTransfer] = useState<string | null>(null),
    [fleetFormOpen, setFleetFormOpen] = useState(false);

  const [statusFilter, setStatusFilter] = useState<(typeof fleetFilters)[number]>("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [query, setQuery] = useState("");
  const canFilter = role === "manager" || role === "admin";
  const activeFilter = canFilter ? statusFilter : "all";
  const keyword = fleetSearchKey(query);
  const matches = role === "admin" ? cars.filter((v) => {
    if (branchFilter !== "all" && v.branchId !== branchFilter) return false;
    return !keyword || [v.plate, v.name, v.brand, v.category].some((value) =>
      fleetSearchKey(value || "").includes(keyword)
    );
  }) : cars;
  const visibleCars = activeFilter === "all" ? matches : matches.filter((v) => v.status === activeFilter);

  const old = db.vehicles.find((v) => v.id === editing);
  const { authHeader } = useStore();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      plate = str(f, "plate").toUpperCase(),
      name = str(f, "name"),
      brand = str(f, "brand"),
      category = str(f, "category"),
      seats = num(f, "seats"),
      price = num(f, "price"),
      pricePerHour = num(f, "hourPrice"),
      status = str(f, "status") as Vehicle["status"],
      file = f.get("image");
    const bId = role === "admin" ? str(f, "branch") : branchId;
    if (!plate || !name || !brand || !category || !requirePositive(price) || !requirePositive(seats) || !bId) {
      toast("Thiếu thông tin xe hoặc giá/số chỗ không hợp lệ.", "bad");
      return;
    }
    if (db.vehicles.some((v) => v.plate === plate && v.id !== old?.id)) {
      toast("Biển số xe đã tồn tại trên hệ thống.", "bad");
      return;
    }
    let image = old?.image || "";
    if (file instanceof File && file.size) {
      const url = await uploadForForm(authHeader, form, file, "vehicle", toast);
      if (!url) return;
      image = url;
    }
    const vehicle: Vehicle = old
      ? {
          ...old,
          plate,
          name,
          brand,
          category,
          seats,
          pricePerDay: price,
          pricePerHour,
          branchId: bId,
          image: image || old.image,
          status,
        }
      : {
          id: makeId("CAR"),
          plate,
          name,
          brand,
          category,
          seats,
          pricePerDay: price,
          pricePerHour,
          branchId: bId,
          image: image || "",
          status: "ready",
          km: 0,
          fuel: 100,
        };
    if (
      !(await mutate((d) => ({
        ...d,
        vehicles: old ? d.vehicles.map((v) => (v.id === old.id ? vehicle : v)) : [...d.vehicles, vehicle],
      })))
    )
      return;
    toast(old ? "Đã cập nhật xe." : "Đã thêm xe vào chi nhánh.");
    setEditing(null);
    setFleetFormOpen(false);
    form.reset();
  }

  async function move(to: string) {
    const v = db.vehicles.find((x) => x.id === transfer);
    if (!v) return;
    const busy = db.bookings.some(
      (b) => b.vehicleId === v.id && ["holding", "deposited", "kyc-approved", "rented"].includes(b.status),
    );
    if (busy || v.status === "maintenance") {
      toast("Không điều chuyển xe đang có lịch thuê hoặc đang bảo dưỡng.", "bad");
      return;
    }
    if (
      !(await mutate((d) => ({
        ...d,
        vehicles: d.vehicles.map((x) => (x.id === v.id ? { ...x, branchId: to } : x)),
      })))
    )
      return;
    toast("Điều chuyển xe thành công.");
    setTransfer(null);
  }

  return (
    <>
      <div className="metric-grid">
        {[
          ["Tổng xe", cars.length],
          ["Sẵn sàng", cars.filter((v) => v.status === "ready").length],
          ["Đang thuê", cars.filter((v) => v.status === "rented").length],
          ["Cần chăm sóc", cars.filter((v) => v.status === "maintenance" || v.status === "cleaning").length],
        ].map((x) => (
          <div className="metric" key={x[0]}>
            <span>{x[0]}</span>
            <strong>{x[1]}</strong>
            <small>Phạm vi {role === "admin" ? "toàn hệ thống" : "chi nhánh"}</small>
          </div>
        ))}
      </div>

      <Panel
        title={`Danh sách phương tiện (${visibleCars.length})`}
        subtitle={
          role === "admin"
            ? "Quản lý toàn bộ xe và điều chuyển giữa các chi nhánh."
            : "Thêm và cập nhật xe tại bãi phụ trách."
        }
        action={
          <FormPopup
            inline
            title={old ? "Chỉnh sửa phương tiện" : "Thêm phương tiện mới"}
            trigger="Thêm xe mới"
            open={fleetFormOpen}
            onOpenChange={(v) => {
              setFleetFormOpen(v);
              if (!v) setEditing(null);
            }}
          >
            <form key={old?.id || "new"} onSubmit={submit} className="form-grid">
              <Field name="plate" label="Biển số" defaultValue={old?.plate} required />
              <Field name="name" label="Dòng xe" defaultValue={old?.name} required />
              <Select
                name="brand"
                label="Hãng xe"
                defaultValue={old?.brand}
                options={db.categories
                  .filter((c) => c.group === "Hãng xe")
                  .map((c) => ({ value: c.name, label: c.name }))}
              />
              <Select
                name="category"
                label="Loại xe"
                defaultValue={old?.category}
                options={db.categories
                  .filter((c) => c.group === "Loại xe")
                  .map((c) => ({ value: c.name, label: c.name }))}
              />
              <Field name="seats" label="Số chỗ" type="number" defaultValue={old?.seats || 5} required />
              <Field
                name="price"
                label="Giá thuê/ngày (VNĐ)"
                type="number"
                defaultValue={old?.pricePerDay || 700000}
                required
              />
              <Field
                name="hourPrice"
                label="Giá thuê/giờ (VNĐ)"
                type="number"
                min={1}
                defaultValue={old?.pricePerHour || 100000}
                required
              />
              {old && (
                <Select
                  name="status"
                  label="Trạng thái"
                  defaultValue={old.status}
                  options={[
                    { value: "ready", label: "Sẵn sàng" },
                    { value: "cleaning", label: "Cần vệ sinh" },
                    ...(old.status === "maintenance" ? [{ value: "maintenance", label: "Bảo dưỡng" }] : []),
                    { value: "inactive", label: "Ngừng hoạt động" },
                    ...(old.status === "rented" ? [{ value: "rented", label: "Đang thuê" }] : []),
                  ]}
                />
              )}
              {role === "admin" && (
                <Select
                  name="branch"
                  label="Chi nhánh"
                  defaultValue={old?.branchId || branchId}
                  options={opt(db.branches.filter((b) => b.active))}
                />
              )}
              <Upload name="image" label="Ảnh xe" currentUrl={old?.image} />
              <div className="form-actions">
                {old && (
                  <Button
                    secondary
                    onClick={() => {
                      setEditing(null);
                      setFleetFormOpen(false);
                    }}
                  >
                    Hủy sửa
                  </Button>
                )}
                <Button type="submit">{old ? "Lưu chỉnh sửa" : "Thêm xe"}</Button>
              </div>
            </form>
            <Notice>Chọn ảnh xe để tải lên. Xe trùng biển số bị từ chối trên toàn hệ thống.</Notice>
          </FormPopup>
        }
      >
        {canFilter && (
          <div
            role="group"
            aria-label="Lọc nhanh theo trạng thái xe"
            style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
          >
            {role === "admin" && (
              <>
                <select
                  aria-label="Lọc xe theo chi nhánh"
                  value={branchFilter}
                  style={fleetControl}
                  onChange={(e) => setBranchFilter(e.target.value)}
                >
                  <option value="all">Tất cả chi nhánh</option>
                  {db.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
                <input
                  type="search"
                  aria-label="Tìm theo biển số, tên xe, hãng hoặc loại xe"
                  placeholder="Biển số, tên xe, hãng hoặc loại xe"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ ...fleetControl, flex: "1 1 270px", minWidth: 0 }}
                />
              </>
            )}
            {fleetFilters.map((status) => {
              const selected = activeFilter === status;
              const label = status === "all" ? "Tất cả" : vehicleStatus[status];
              const count = status === "all" ? matches.length : matches.filter((v) => v.status === status).length;
              return (
                <button
                  key={status}
                  type="button"
                  aria-pressed={selected}
                  className={selected ? "btn" : "btn btn-secondary"}
                  style={{ minHeight: 36, padding: "6px 12px", fontSize: 14 }}
                  onClick={() => setStatusFilter(status)}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>
        )}
        <DataTable
          key={JSON.stringify([role, activeFilter, branchFilter, keyword])}
          unit="xe"
          headers={["Biển số", "Xe / loại", "Chi nhánh", "Đơn giá", "Trạng thái", "Thao tác"]}
          rows={visibleCars.map((v) => [
            <b key={v.id}>{v.plate}</b>,
            <div key={v.id}>
              {v.name}
              <small className="block-muted">
                {v.brand} · {v.seats} chỗ
              </small>
            </div>,
            db.branches.find((b) => b.id === v.branchId)?.name || "—",
            money(v.pricePerDay),
            <div key={v.id}>
              <VehicleBadge vehicle={v} />
              {db.maintenance
                .filter((m) => m.vehicleId === v.id && m.status === "planned")
                .sort((a, b) => a.start.localeCompare(b.start))
                .slice(0, 1)
                .map((m) => (
                  <small className="block-muted" key={m.id}>
                    {Date.parse(m.start) > Date.now() ? "Lịch bảo dưỡng" : "Đến lịch bảo dưỡng"} ·{" "}
                    {new Date(m.start).toLocaleString("vi-VN")}
                  </small>
                ))}
            </div>,
            <div key={v.id} className="row-actions">
              <ActionIcon
                action="edit"
                label="Sửa thông tin xe"
                onClick={() => {
                  setEditing(v.id);
                  setFleetFormOpen(true);
                }}
              />
              {role === "admin" && (
                <ActionIcon action="transfer" label="Điều chuyển xe" onClick={() => setTransfer(v.id)} />
              )}
            </div>,
          ])}
        />
      </Panel>

      {transfer && (
        <Modal title="Điều chuyển phương tiện" onClose={() => setTransfer(null)}>
          <p>
            Xe: {db.vehicles.find((v) => v.id === transfer)?.plate}. Chỉ điều chuyển xe không có lịch thuê hoặc lịch
            bảo trì.
          </p>
          {db.branches
            .filter((b) => b.active && b.id !== db.vehicles.find((v) => v.id === transfer)?.branchId)
            .map((b) => (
              <div className="choice-row" key={b.id}>
                <Button onClick={() => move(b.id)}>Chuyển đến {b.name}</Button>
              </div>
            ))}
        </Modal>
      )}
    </>
  );
}
