"use client";
import { useState, useEffect, type FormEvent } from "react";
import { useScope } from "../shared/helpers";
import { useStore } from "../shared/Store";
import { futureDate } from "../shared/time";
import { Panel, Field, Upload, Notice, DataTable, Empty, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { checkoutCost, dt, getPhoto, isImage, money } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { apiFetch, tnDriveApi } from "@/lib/api";
import { useDispatchFeed } from "./useDispatchFeed";

const toLocalIso = (val: string) => (val.length === 16 ? `${val}:00` : val);

export function StaffCheckout() {
  const { db, bookings, session, branchId, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const currentStaff = session?.role === "staff" ? session.personId : "s1";


  const [damageId, setDamageId] = useState(""),
    [rates, setRates] = useState<typeof db.fees | null>(null);
  useEffect(() => {
    let live = true;
    setRates(null);
    if (authHeader)
      apiFetch<typeof db.fees>("/api/staff/fees?branchId=" + branchId.slice(1), { authHeader })
        .then((data) => {
          if (live) setRates(data);
        })
        .catch((e) => {
          if (live) toast(e.message, "bad");
        });
    return () => {
      live = false;
    };
  }, [authHeader, branchId]);
  const [id, setId] = useState(""),
    [km, setKm] = useState(""),
    [returnAt, setReturnAt] = useState(futureDate(0)),
    [damage, setDamage] = useState(false),
    [settled, setSettled] = useState(false),
    [fuel, setFuel] = useState(60),
    [submitting, setSubmitting] = useState(false),
    [open, setOpen] = useState(false);
    const ready = useDispatchFeed(
  open || submitting
);

// Danh sách đơn đã phân công và lịch trả xe
const plan = bookings
  .filter(
    (x) =>
      ready &&
      x.dispatchViewer === currentStaff &&
      x.assignedStaffId === currentStaff &&
      [
        "deposited",
        "kyc-approved",
        "rented",
      ].includes(x.status)
  )
  .sort(
    (a, b) =>
      Date.parse(a.end) - Date.parse(b.end)
  )
  .map((x) => {
    const vehicle = db.vehicles.find(
      (v) => v.id === x.vehicleId
    );

    let reason = "";

    if (x.status !== "rented") {
      reason = "Chờ bàn giao";
    } else if (x.canCheckOut !== true) {
      reason = "Chưa được thu hồi";
    } else if (!vehicle) {
      reason = "Thiếu thông tin xe";
    } else if (!rates) {
      reason = "Chưa tải được bảng phí";
    }

    return {
      x,
      vehicle,
      reason,
    };
  });

// Danh sách được phép quyết toán và thu hồi
const orders = plan
  .filter((row) => !row.reason)
  .map((row) => row.x);

  const b = orders.find((o) => o.id === id) || orders[0],
    car = db.vehicles.find((v) => v.id === b?.vehicleId);
  const safeReturnAt = Number.isFinite(new Date(returnAt).getTime())
    ? new Date(returnAt).toISOString()
    : new Date().toISOString();
  const calculation =
    b && rates
      ? checkoutCost({ ...db, fees: rates }, b, Number(km) || b.checkin?.km || 0, safeReturnAt, damage, damageId)
      : null;

  useEffect(() => setSettled(false), [id, km, returnAt, damage, damageId]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!b || !car || !calculation) return;
    if (damage && !damageId) {
      toast("Chọn mức bồi thường đang áp dụng.", "bad");
      return;
    }
    const f = new FormData(e.currentTarget),
      photo = getPhoto(f, "photo"),
      newKm = Number(km);
    if (!Number.isFinite(newKm) || newKm < (b.checkin?.km || 0)) {
      toast("Km trả xe không thể nhỏ hơn km lúc bàn giao.", "bad");
      return;
    }
    if (!isImage(photo)) {
      toast("Ảnh hiện trạng xe khi trả là bắt buộc.", "bad");
      return;
    }
    if (!settled) {
      toast("Cần xác nhận thu phí/hoàn tiền đã được quyết toán.", "bad");
      return;
    }

    setSubmitting(true);
    try {
      if (!authHeader || !/^\d+$/.test(b.id)) throw Error("Đơn thuê không hợp lệ hoặc chưa đăng nhập.");
      const uploaded = await uploadImage(authHeader, photo!, "condition");
      await tnDriveApi.checkOut(authHeader, Number(b.id), {
        soKm: newKm,
        nhienLieu: fuel,
        returnAt: toLocalIso(returnAt),
        damage,
        damageId: damage ? Number(damageId.slice(1)) : undefined,
        extraFee: calculation.extraFee,
        refund: calculation.refund,
        photoUrl: uploaded,
      });

      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === b.id
            ? {
                ...x,
                status: "completed" as const,
                checkout: {
                  km: newKm,
                  fuel,
                  photo: uploaded,
                  at: safeReturnAt,
                  extraFee: calculation.extraFee,
                  refund: calculation.refund,
                  settled: true,
                },
              }
            : x,
        ),
        vehicles: d.vehicles.map((v) =>
          v.id === car.id ? { ...v, status: "cleaning" as const, km: newKm, fuel } : v,
        ),
      }));
      toast("Đã hoàn tất trả xe và lưu biên bản nhận xe.");
      setId("");
      setKm("");
      setSettled(false);
      setOpen(false);
    } catch (err: any) {
      toast(err?.message || "Thu hồi xe thất bại.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel
      title={`Lịch thu hồi xe (${plan.length})`}
subtitle={`${orders.length} đơn có thể thu hồi ngay. Lịch sắp xếp theo giờ trả dự kiến.`}
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Thu hồi xe & quyết toán (Check-out)"
          trigger="Bắt đầu thu hồi xe"
          disabled={!b || !car || !rates}
        >
          {b && car ? (
            <form
  key={b.id}
  onSubmit={submit}
  className="form-grid"
>
  {b.driverName && (
    <Notice>
      Tài xế phụ trách · {b.driverName}
    </Notice>
  )}
              <label className="field">
                Chọn đơn thuê
                <select
                  value={b.id}
                  onChange={(e) => {
                    setId(e.target.value);
                    setKm("");
                  }}
                >
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} · {o.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field name="original" label="Km lúc nhận" defaultValue={b.checkin?.km} readOnly />
              <label className="field">
                Km khi trả
                <input
                  type="number"
                  value={km}
                  onChange={(e) => setKm(e.target.value)}
                  placeholder={String(b.checkin?.km || 0)}
                  required
                />
              </label>
              <label className="field">
                Thời gian trả thực tế
                <input
                  type="datetime-local"
                  value={returnAt}
                  onChange={(e) => setReturnAt(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                Nhiên liệu còn lại (%)
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={fuel}
                  onChange={(e) => setFuel(Number(e.target.value))}
                  required
                />
              </label>
              <Upload label="Ảnh tình trạng xe khi trả" name="photo" required />
              <label className="check-field">
                <input type="checkbox" checked={damage} onChange={(e) => setDamage(e.target.checked)} /> Phát hiện
                hư hỏng cần bồi thường
              </label>
              {damage && (
                <label className="field">
                  Quy định bồi thường
                  <select required value={damageId} onChange={(e) => setDamageId(e.target.value)}>
                    <option value="">Chọn khoản phí</option>
                    {rates
                      ?.filter((x) => x.kind === "damage")
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name} · {money(x.amount)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="fee-result">
                <h3>Chi phí tự tính</h3>
                <div>
                  Phí trễ giờ <b>{money(calculation?.lateFee || 0)}</b>
                </div>
                <div>
                  Phí vượt km <b>{money(calculation?.kmFee || 0)}</b>
                </div>
                <div>
                  Bồi thường <b>{money(calculation?.damageFee || 0)}</b>
                </div>
                <div>
                  Hoàn tiền trả sớm <b>-{money(calculation?.refund || 0)}</b>
                </div>
                <div className="fee-total">
                  Chênh lệch cần quyết toán{" "}
                  <b>{money((calculation?.extraFee || 0) - (calculation?.refund || 0))}</b>
                </div>
              </div>
              <label className="check-field">
                <input type="checkbox" checked={settled} onChange={(e) => setSettled(e.target.checked)} /> Đã thu
                phụ phí / hoàn trả đủ theo đối soát
              </label>
              <Notice>
                Hoàn thành Check-out sẽ đóng đơn thuê ngay (`hoan_thanh`) và chuyển xe sang trạng thái cần vệ sinh.
              </Notice>
              <FormActions
  disabled={submitting}
  label={
    submitting
      ? "Đang quyết toán..."
      : "Hoàn tất Check-out & đơn thuê"
  }
/>
            </form>
          ) : (
            <Empty title="Chưa có đơn đang thuê" />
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
    "Trả dự kiến",
    "Thao tác",
  ]}
  rows={plan.map(
    ({ x, vehicle, reason }) => [
      "#" + x.id,

      x.name,

      vehicle
        ? `${vehicle.name} · ${vehicle.plate}`
        : "—",

      dt(x.end),

      <ActionIcon
        key={x.id}
        action="check"
        label={reason || "Thu hồi xe"}
        showLabel
        disabled={!!reason || submitting}
        onClick={() => {
          if (reason || submitting) return;

          setId(x.id);
          setKm("");
          setOpen(true);
        }}
      />,
    ]
  )}
/>
    </Panel>
  );
}
