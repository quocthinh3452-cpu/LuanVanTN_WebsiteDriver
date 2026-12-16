"use client";
import { useState, useEffect, type FormEvent } from "react";
import type { VehicleStatus } from "@/lib/types";
import { useScope, str, num } from "../shared/helpers";
import { useStore } from "../shared/Store";
import {
  Panel,
  Field,
  Select,
  Textarea,
  Upload,
  DataTable,
  VehicleBadge,
  Empty,
  FormActions,
  FormPopup,
  ActionIcon,
} from "../shared/UI";
import { getPhoto, isImage } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";

export function VehicleCondition() {
  const { db, cars, branchId, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const [id, setId] = useState(""),
    [saving, setSaving] = useState(false),
    [open, setOpen] = useState(false);

  useEffect(() => {
    if (!authHeader) return;
    const numericBranchId = Number(String(branchId).replace(/\D/g, "")) || 1;
    const statusMap: Record<string, VehicleStatus> = {
      san_sang: "ready",
      dang_thue: "rented",
      can_ve_sinh: "cleaning",
      bao_duong: "maintenance",
    };

    tnDriveApi
      .staffVehicles(authHeader, numericBranchId)
      .then((rows) => {
        if (!Array.isArray(rows) || rows.length === 0) return;
        mutate((prev) => {
          const fallback = prev.vehicles[0];
          if (!fallback) return prev;
          const mapped = rows.map((r: any) => {
            const feId = `v${r.id}`;
            const old = prev.vehicles.find((x) => x.id === feId) || fallback;
            return {
              ...old,
              id: feId,
              name: r.name || old.name,
              plate: r.plate || old.plate,
              seats: Number(r.seats || old.seats),
              pricePerDay: Number(r.pricePerDay ?? old.pricePerDay),
              km: Number(r.km ?? old.km),
              fuel: Number(r.fuel ?? old.fuel),
              branchId: r.branchId ? `b${r.branchId}` : branchId,
              status: statusMap[r.status] || "ready",
            };
          });
          const others = prev.vehicles.filter((v) => !mapped.some((m) => m.id === v.id));
          return { ...prev, vehicles: [...mapped, ...others] };
        });
      })
      .catch(() => {});
  }, [authHeader, branchId]);

  const car = cars.find((v) => v.id === id) || cars[0];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!car) return;
    const f = new FormData(e.currentTarget),
      km = num(f, "km"),
      fuel = num(f, "fuel"),
      status = str(f, "status") as VehicleStatus,
      reason = str(f, "reason"),
      photo = getPhoto(f, "photo");

    if (!Number.isFinite(km) || km < car.km || fuel < 0 || fuel > 100) {
      toast("Km hoặc nhiên liệu không hợp lệ.", "bad");
      return;
    }
    if (car.status === "rented") {
      toast("Xe đang thuê; không thể đổi trạng thái từ màn hình bãi.", "bad");
      return;
    }
    if (
      status === "ready" &&
      db.maintenance.some(
        (m) => m.vehicleId === car.id && m.status !== "done" && new Date(m.end).getTime() > Date.now()
      )
    ) {
      toast("Xe vẫn trong lịch bảo dưỡng, chưa thể chuyển sẵn sàng.", "bad");
      return;
    }
    if (status === "maintenance" && (!reason || !isImage(photo))) {
      toast("Chuyển sang bảo trì phải có lý do và ảnh sự cố.", "bad");
      return;
    }

    const dbStatusMap: Record<string, string> = {
      ready: "san_sang",
      cleaning: "can_ve_sinh",
      maintenance: "bao_duong",
    };

    setSaving(true);
    try {
      const numericVehicleId = Number(String(car.id).replace(/\D/g, ""));
      if (!authHeader || numericVehicleId <= 0) throw Error("Xe không hợp lệ hoặc chưa đăng nhập.");
      const photoUrl =
        status === "maintenance" ? await uploadImage(authHeader, photo!, "condition") : undefined;

      await tnDriveApi.updateVehicleCondition(authHeader, numericVehicleId, {
        status: dbStatusMap[status] || "san_sang",
        soKm: km,
        nhienLieu: fuel,
        reason: reason || undefined,
        photoUrl,
      });

      mutate((d) => ({
        ...d,
        vehicles: d.vehicles.map((x) => (x.id === car.id ? { ...x, km, fuel, status } : x)),
      }));
      toast(
        status === "maintenance"
          ? "Đã chuyển xe sang bảo trì và ẩn khỏi tìm kiếm."
          : "Đã cập nhật tình trạng xe."
      );
      setOpen(false);
    } catch (err: any) {
      toast(err?.message || "Cập nhật tình trạng xe thất bại.", "bad");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Panel
        title="Cập nhật tình trạng phương tiện"
        subtitle="Nhập KM, nhiên liệu, tình trạng xe và bằng chứng nếu có."
        action={
          <FormPopup
            inline
            open={open}
            onOpenChange={setOpen}
            title="Cập nhật tình trạng xe"
            trigger="Cập nhật xe"
            disabled={!car}
          >
            {car ? (
              <form key={car.id} onSubmit={submit} className="form-grid">
                <label className="field">
                  Chọn xe
                  <select value={car.id} onChange={(e) => setId(e.target.value)}>
                    {cars.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} · {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <Field name="km" label="Km hiện tại" type="number" defaultValue={car.km} min={car.km} required />
                <Field
                  name="fuel"
                  label="Mức nhiên liệu (%)"
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={car.fuel}
                  required
                />
                <Select
                  name="status"
                  label="Tình trạng"
                  defaultValue={car.status}
                  options={[
                    ["ready", "Sẵn sàng"],
                    ["cleaning", "Cần vệ sinh"],
                    ["maintenance", "Cần bảo trì"],
                  ].map((x) => ({ value: x[0], label: x[1] }))}
                />
                <Textarea name="reason" label="Lý do nếu cần bảo trì" />
                <Upload name="photo" label="Ảnh sự cố nếu cần bảo trì" />
                <FormActions label={saving ? "Đang lưu..." : "Cập nhật tình trạng"} />
              </form>
            ) : (
              <Empty />
            )}
          </FormPopup>
        }
      >
        {null}
      </Panel>

      <Panel title={`Danh sách xe tại bãi (${cars.length})`}>
        <DataTable
          unit="xe"
          headers={["Biển số", "Xe", "Số chỗ", "Km hiện tại", "Nhiên liệu", "Trạng thái", "Thao tác"]}
          rows={cars.map((v) => [
            <b key={v.id}>{v.plate}</b>,
            v.name,
            `${v.seats} chỗ`,
            `${v.km.toLocaleString("vi-VN")} km`,
            `${v.fuel}%`,
            <VehicleBadge key={v.id} vehicle={v} />,
            <ActionIcon
              key={v.id}
              action="edit"
              label="Cập nhật"
              showLabel
              disabled={v.status === "rented"}
              onClick={() => {
                setId(v.id);
                setOpen(true);
              }}
            />,
          ])}
        />
      </Panel>
    </>
  );
}
