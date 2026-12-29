"use client";

import { kycLabel, kycReady } from "@/lib/handoverKyc";

import { useState, type FormEvent } from "react";
import { useScope, num } from "../shared/helpers";
import { useStore } from "../shared/Store";
import {
  Panel,
  Field,
  Upload,
  Notice,
  DataTable,
  Empty,
  FormActions,
  FormPopup,
  ActionIcon,
} from "../shared/UI";
import { dt, getPhoto, isImage, nowValue } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";
import { useDispatchFeed } from "./useDispatchFeed";

export function StaffCheckin() {
  const { db, bookings, session, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const currentStaff = session?.role === "staff" ? session.personId : "";

  const [id, setId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [open, setOpen] = useState(false);

  // Tạm dừng cập nhật lịch trong lúc nhân viên đang lập biên bản.
  const ready = useDispatchFeed(open || submitting);

  // Hiển thị cả đơn tương lai được giao cho nhân viên đang đăng nhập.
  const plan = bookings
    .filter(
      (x) =>
        ready &&
        x.dispatchViewer === currentStaff &&
        x.assignedStaffId === currentStaff &&
        (x.status === "deposited" || x.status === "kyc-approved"),
    )
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((x) => {
      const vehicle = db.vehicles.find((v) => v.id === x.vehicleId);
      let reason = "";

      if (!kycReady(x)) {
        reason = "Chưa thể giao";
      } else if (x.service === "driver" && !x.assignedDriverId) {
        reason = "Chờ phân tài xế";
      } else if (!vehicle) {
        reason = "Thiếu thông tin xe";
      } else if (x.canCheckIn !== true) {
        if (!x.scheduledForMe) {
          reason = "Chưa có ca phù hợp";
        } else if (Date.now() < Date.parse(x.start)) {
          reason = "Chưa đến ca";
        } else {
          reason = "Chưa đủ điều kiện";
        }
      }

      return { x, vehicle, reason };
    });

  // Chỉ các đơn đủ điều kiện mới xuất hiện trong danh sách chọn của biểu mẫu.
  const orders = plan.filter((row) => !row.reason).map((row) => row.x);
  const b = orders.find((order) => order.id === id) ?? orders[0];
  const car = db.vehicles.find((v) => v.id === b?.vehicleId);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!b || !car || submitting) return;

    const form = e.currentTarget;
    const f = new FormData(form);
    const km = num(f, "km");
    const fuel = num(f, "fuel");
    const collected = num(f, "collected");
    const photo = getPhoto(f, "photo");
    const conditionNote = String(f.get("conditionNote") || "").trim();

    if (!Number.isFinite(km) || km < car.km) {
      toast("Số km khi bàn giao phải lớn hơn hoặc bằng số km hiện tại.", "bad");
      return;
    }
    if (!Number.isFinite(fuel) || fuel < 0 || fuel > 100) {
      toast("Mức nhiên liệu phải nằm trong khoảng 0–100%.", "bad");
      return;
    }
    if (!photo || !isImage(photo)) {
      toast("Hãy tải ảnh tình trạng xe dạng JPG hoặc PNG, tối đa 5 MB.", "bad");
      return;
    }
    if (!Number.isFinite(collected) || collected !== b.balance) {
      toast("Cần thu đúng tiền thuê còn lại.", "bad");
      return;
    }
    if (!authHeader || !/^\d+$/.test(b.id)) {
      toast("Đơn thuê không hợp lệ hoặc chưa đăng nhập.", "bad");
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadImage(authHeader, photo, "condition");

      await tnDriveApi.checkIn(authHeader, Number(b.id), {
        soKm: km,
        nhienLieu: fuel,
        collectedBalance: collected,
        conditionNote,
        driverId: b.service === "driver" ? b.assignedDriverId : undefined,
        photoUrl: uploaded,
      });

      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === b.id
            ? {
                ...x,
                status: "rented" as const,
                assignedStaffId: currentStaff,
                canCheckIn: false,
                checkin: {
                  km,
                  fuel,
                  photo: uploaded,
                  staffId: currentStaff,
                  note: conditionNote,
                  receipt: collected,
                  collected,
                  otp: "", // Giữ trường bắt buộc của kiểu Booking hiện tại.
                  at: nowValue(),
                },
              }
            : x,
        ),
        vehicles: d.vehicles.map((v) =>
          v.id === car.id ? { ...v, status: "rented" as const, km, fuel } : v,
        ),
      }));

      toast("Bàn giao thành công. Đơn chuyển sang trạng thái Đang thuê.");
      form.reset();
      setId("");
      setOpen(false);
    } catch (err: unknown) {
      toast(
        err instanceof Error && err.message ? err.message : "Bàn giao xe thất bại.",
        "bad",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel
      title={`Lịch bàn giao (${plan.length})`}
      subtitle={`${orders.length} đơn có thể bàn giao ngay. Các đơn còn lại hiển thị lý do chờ.`}
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Biên bản bàn giao xe (Check-in)"
          trigger="Bắt đầu bàn giao"
          disabled={!b || !car || submitting}
        >
          {b && car ? (
            <form key={b.id} onSubmit={submit} className="form-grid">
              <label className="field">
                Đơn thuê
                <select
                  value={b.id}
                  onChange={(e) => setId(e.target.value)}
                  disabled={submitting}
                >
                  {orders.map((order) => (
                    <option key={order.id} value={order.id}>
                      #{order.id} · {order.name}
                    </option>
                  ))}
                </select>
              </label>

              {b.service === "driver" && b.driverName && (
                <Notice>
                  Tài xế phụ trách · {b.driverName} ({b.assignedDriverId})
                </Notice>
              )}

              <Field
                name="plate"
                label="Biển số xe"
                defaultValue={car.plate}
                readOnly
              />
              <Field
                name="km"
                label="Kilomet khi bàn giao"
                type="number"
                min={car.km}
                defaultValue={car.km}
                required
              />
              <Field
                name="fuel"
                label="Mức nhiên liệu (%)"
                type="number"
                min={0}
                max={100}
                defaultValue={car.fuel}
                required
              />
              <Field name="conditionNote" label="Ghi chú khi giao xe (nếu có)" maxLength={255}
                placeholder="Ví dụ: Có vết xước nhỏ ở cửa sau bên trái" />
              <Upload name="photo" label="Ảnh hiện trạng/vết xước" required />
              <Field
                name="collected"
                label="Số tiền còn lại đã thu"
                type="number"
                defaultValue={b.balance}
                min={0}
                required
              />

              <FormActions
                disabled={submitting}
                label={submitting ? "Đang bàn giao..." : "Xác nhận bàn giao"}
              />
            </form>
          ) : (
            <Empty title="Chưa có đơn đủ điều kiện" />
          )}
        </FormPopup>
      }
    >
      <DataTable
        unit="đơn"
        headers={[
          "Mã đơn",
          "Khách hàng",
          "Xe / biển số",
          "Tài xế",
          "Giờ nhận",
          "KYC",
          "Thao tác",
        ]}
        rows={plan.map(({ x, vehicle, reason }) => [
          "#" + x.id,
          x.name,
          vehicle ? `${vehicle.name} · ${vehicle.plate}` : "—",
          x.service === "driver"
            ? x.driverName || x.assignedDriverId || "Chưa phân"
            : "Tự lái",
          dt(x.start),
          <div key={"kyc-" + x.id}>
            <strong>{kycLabel(x)}</strong>
            {x.status === "deposited" && x.handoverKyc === "cho_duyet" ? (
              <div><a className="btn btn-secondary" href={"/staff/tham-dinh-kyc?don=" + encodeURIComponent(x.id)}>Thẩm định KYC</a></div>
            ) : !kycReady(x) && (
              <div><small>{x.handoverKyc === "da_duyet" || x.handoverKyc === "cho_duyet"
                ? "Kiểm tra lại xác nhận đơn và hồ sơ."
                : "Nhắc khách mở Hồ sơ KYC và bổ sung giấy tờ."}</small></div>
            )}
          </div>,
          <ActionIcon
            key={x.id}
            action="approve"
            label={reason || "Bàn giao"}
            showLabel
            disabled={!!reason || submitting}
            onClick={() => {
              if (reason || submitting) return;
              setId(x.id);
              setOpen(true);
            }}
          />,
        ])}
      />
    </Panel>
  );
}
