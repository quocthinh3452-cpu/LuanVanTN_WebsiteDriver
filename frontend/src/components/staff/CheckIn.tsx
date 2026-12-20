"use client";

import { useState, type FormEvent } from "react";

import {
  useScope,
  str,
  num,
} from "../shared/helpers";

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

import {
  dt,
  getPhoto,
  isImage,
  nowValue,
} from "@/lib/rules";

import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";
import { useDispatchFeed } from "./useDispatchFeed";

export function StaffCheckin() {
  const {
    db,
    bookings,
    session,
    mutate,
    toast,
  } = useScope("staff");

  const { authHeader } = useStore();

  const currentStaff =
    session?.role === "staff"
      ? session.personId
      : "";

  const [id, setId] = useState("");

  const [submitting, setSubmitting] =
    useState(false);

  const [open, setOpen] = useState(false);

  // Tự động cập nhật khi chưa mở biên bản
  const ready = useDispatchFeed(
    open || submitting
  );
// Danh sách toàn bộ đơn đã phân công
const plan = bookings
  .filter(
    (x) =>
      ready &&
      x.dispatchViewer === currentStaff &&
      x.assignedStaffId === currentStaff &&
      (
        x.status === "deposited" ||
        x.status === "kyc-approved"
      )
  )
  .sort(
    (a, b) =>
      Date.parse(a.start) - Date.parse(b.start)
  )
  .map((x) => {
    const vehicle = db.vehicles.find(
      (v) => v.id === x.vehicleId
    );

    let reason = "";

    if (x.status === "deposited") {
      reason = "Chờ duyệt KYC";
    } else if (
      x.service === "driver" &&
      !x.assignedDriverId
    ) {
      reason = "Chờ phân tài xế";
    } else if (!vehicle) {
      reason = "Thiếu thông tin xe";
    } else if (x.canCheckIn !== true) {
      if (!x.scheduledForMe) {
        reason = "Chưa có ca phù hợp";
      } else if (
        Date.now() < Date.parse(x.start)
      ) {
        reason = "Chưa đến ca";
      } else {
        reason = "Chưa đủ điều kiện";
      }
    }

    return {
      x,
      vehicle,
      reason,
    };
  });

// Chỉ đưa đơn đủ điều kiện vào biểu mẫu bàn giao
const orders = plan
  .filter((row) => !row.reason)
  .map((row) => row.x);

  const b = orders.find((b) => b.id === id) || orders[0],
    car = db.vehicles.find((v) => v.id === b?.vehicleId);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!b || !car) return;
    const form = e.currentTarget;
    const f = new FormData(form),
      km = num(f, "km"),
      fuel = num(f, "fuel"),
      collected = num(f, "collected"),
      photo = getPhoto(f, "photo");
    if (!Number.isFinite(km) || km < car.km || fuel < 0 || fuel > 100) {
      toast("Km phải >= km hiện tại và nhiên liệu trong khoảng 0–100%.", "bad");
      return;
    }
    if (!isImage(photo)) {
      toast("Phải tải ảnh tình trạng xe trước khi giao.", "bad");
      return;
    }
    if (collected !== b.balance) {
      toast("Cần thu đúng tiền thuê còn lại.", "bad");
      return;
    }
    if (otp !== "123456") {
      toast("Mã OTP xác nhận không hợp lệ (dùng 123456).", "bad");
      return;
    }

    setSubmitting(true);
    try {
      if (!authHeader || !/^\d+$/.test(b.id)) throw Error("Đơn thuê không hợp lệ hoặc chưa đăng nhập.");
      const uploaded = await uploadImage(authHeader, photo!, "condition");
      await tnDriveApi.checkIn(
  authHeader,
  Number(b.id),
  {
    soKm: km,
    nhienLieu: fuel,
    collectedBalance: collected,

    driverId:
      b.service === "driver"
        ? b.assignedDriverId
        : undefined,

    photoUrl: uploaded,
  }
);

      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === b.id
            ? {
                ...x,
                status: "rented" as const,
                assignedStaffId: currentStaff,
canCheckIn: false,
                checkin: { km, fuel, photo: uploaded, collected, otp, at: nowValue() },
              }
            : x,
        ),
        vehicles: d.vehicles.map((v) => (v.id === car.id ? { ...v, status: "rented" as const, km, fuel } : v)),
      }));
      toast("Bàn giao thành công. Đơn chuyển sang trạng thái Đang thuê.");
      setId("");
      form.reset();
      setOpen(false);
    } catch (err: any) {
      toast(err?.message || "Bàn giao xe thất bại.", "bad");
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
          disabled={!b || !car}
        >
          {b && car ? (
            <form key={b.id} onSubmit={submit} className="form-grid">
              <label className="field">
                Đơn thuê
                <select value={b.id} onChange={(e) => setId(e.target.value)}>
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} · {o.name}
                    </option>
                  ))}
                </select>
              </label>
              {b.driverName && (
  <Notice>
    Tài xế phụ trách · {b.driverName}
    {" "}({b.assignedDriverId})
  </Notice>
)}
              <Field name="plate" label="Biển số xe" defaultValue={car.plate} readOnly />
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
              <Upload name="photo" label="Ảnh hiện trạng/vết xước" required />
              <Field
                name="collected"
                label="Số tiền còn lại đã thu"
                type="number"
                defaultValue={b.balance}
                min={0}
                required
              />
              <div className="notice-container">
                <Notice type="warning">
                  Chế độ xác nhận nội bộ dùng mã cố định <b>123456</b>; không phải OTP gửi cho khách hàng.
                </Notice>
              </div>
              <Field name="otp" label="Mã OTP xác nhận khách" required />
              <FormActions
  disabled={submitting}
  label={
    submitting
      ? "Đang bàn giao..."
      : "Xác nhận bàn giao"
  }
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
    "Thao tác",
  ]}
  rows={plan.map(
    ({ x, vehicle, reason }) => [
      "#" + x.id,

      x.name,

      vehicle
        ? `${vehicle.name} · ${vehicle.plate}`
        : "—",

      x.service === "driver"
        ? x.driverName ||
          x.assignedDriverId ||
          "Chưa phân"
        : "Tự lái",

      dt(x.start),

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
    ]
  )}
/>
    </Panel>
  );
}
