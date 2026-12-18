"use client";
import { useState, useEffect, type FormEvent } from "react";
import { useScope, str, num } from "../shared/helpers";
import { useStore } from "../shared/Store";
import { Panel, Field, Upload, Notice, DataTable, Empty, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { dt, getPhoto, isImage, nowValue } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";
import { mergeStaffApiBookings } from "./KycReview";

export function StaffCheckin() {
  const { db, bookings, session, branchId, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const currentStaff = session?.role === "staff" ? session.personId : "s1";
  const [id, setId] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [open, setOpen] = useState(false);

  useEffect(() => {
    if (!authHeader) return;
    const numericBranchId = Number(String(branchId).replace(/\D/g, "")) || 1;
    tnDriveApi
      .staffBookings(authHeader, numericBranchId)
      .then((rows) => {
        if (Array.isArray(rows)) {
          mutate((prev) => mergeStaffApiBookings(prev, rows, currentStaff, branchId));
        }
      })
      .catch(() => {});
  }, [authHeader, branchId]);

  const orders = bookings.filter((b) => b.status === "kyc-approved" && b.assignedStaffId === currentStaff);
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
      otp = str(f, "otp"),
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
      await tnDriveApi.checkIn(authHeader, Number(b.id), {
        soKm: km,
        nhienLieu: fuel,
        collectedBalance: collected,
        photoUrl: uploaded,
      });

      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === b.id
            ? {
                ...x,
                status: "rented" as const,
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
      title={`Đơn đủ điều kiện bàn giao (${orders.length})`}
      subtitle="Các đơn đã được duyệt KYC tại chi nhánh sẽ tự động hiển thị tại đây."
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
              <FormActions label={submitting ? "Đang bàn giao..." : "Xác nhận bàn giao"} />
            </form>
          ) : (
            <Empty title="Chưa có đơn đủ điều kiện" />
          )}
        </FormPopup>
      }
    >
      <DataTable
        unit="đơn"
        headers={["Mã đơn", "Khách hàng", "Xe", "Nhận xe", "Thao tác"]}
        rows={orders.map((x) => [
          <b key={x.id}>#{x.id}</b>,
          x.name,
          db.vehicles.find((v) => v.id === x.vehicleId)?.name || "",
          dt(x.start),
          <ActionIcon
            key={x.id}
            action="approve"
            label="Bàn giao"
            showLabel
            onClick={() => {
              setId(x.id);
              setOpen(true);
            }}
          />,
        ])}
      />
    </Panel>
  );
}
