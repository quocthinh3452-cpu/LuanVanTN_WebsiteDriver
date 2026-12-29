"use client";
import { ReturnAlert, useReturnClock } from "../shared/ReturnAlert";
import { useState, useEffect, type FormEvent } from "react";
import { useScope } from "../shared/helpers";
import { useStore } from "../shared/Store";
import { futureDate } from "../shared/time";
import { Panel, Field, Upload, Notice, DataTable, Empty, FormActions, FormPopup, ActionIcon } from "../shared/UI";
import { checkoutCost, dt, getPhoto, isImage, money } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { useBranchFees } from "../shared/useBranchFees";
import { tnDriveApi } from "@/lib/api";
import { useDispatchFeed } from "./useDispatchFeed";

const toLocalIso = (val: string) => (val.length === 16 ? `${val}:00` : val);

export function StaffCheckout() {
  const now = useReturnClock();
  const { db, bookings, session, branchId, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const currentStaff = session?.role === "staff" ? session.personId : "";


  const { policy, error: feeError, refresh } = useBranchFees(branchId, "staff", authHeader);
  const [damageId, setDamageId] = useState("");
  const [shownPolicy, setShownPolicy] = useState("");
  const revision = JSON.stringify(policy);
  const damageRules = policy?.rules.filter(r => r.kind === "damage") ?? [];
  const selected = damageRules.find(r => r.id === damageId);
  const lateRule = policy?.rules.find(r => r.kind === "late");
  const kmRule = policy?.rules.find(r => r.kind === "km");
  const [id, setId] = useState(""),
    [km, setKm] = useState(""),
    [returnAt, setReturnAt] = useState(futureDate(0)),
    [damage, setDamage] = useState(false),
    [settled, setSettled] = useState(false),
    [fuel, setFuel] = useState(60),
    [submitting, setSubmitting] = useState(false),
    [open, setOpen] = useState(false);
  const ready = useDispatchFeed(open || submitting);

// Danh sách đơn đã phân công và lịch trả xe
const plan = bookings
  .filter(
    (x) =>
      ready && !!currentStaff &&
      x.dispatchViewer === currentStaff &&
      (x.canCheckOut === true || x.returnStaffId === currentStaff) &&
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
    } else if (!x.canCheckOut) {
      reason = "Chưa đủ điều kiện thu xe";
    } else if (!vehicle) {
      reason = "Thiếu thông tin xe";
    } else if (!x.checkin?.at || !Number.isSafeInteger(x.checkin.km)) {
      reason = "Thiếu thông tin bàn giao";
    } else if (!policy || (feeError && !open)) {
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

  const b = open ? orders.find((o) => o.id === id) : orders[0],
    car = db.vehicles.find((v) => v.id === b?.vehicleId);
  const safeReturnAt = Number.isFinite(new Date(returnAt).getTime())
    ? new Date(returnAt).toISOString()
    : new Date().toISOString();
  const original = b?.checkin?.km ?? 0;
  const validKm = km !== "" && Number.isSafeInteger(Number(km)) && Number(km) >= original && Number(km) <= 2147483647;
  const calculation = b && policy ? checkoutCost({
    ...db,
    fees: policy.rules,
    settings: {
      ...db.settings,
      kmPerDay: policy.kmPerDay,
      refundEarlyHours: policy.refundEarlyHours,
      earlyRefundPerHour: policy.earlyRefundPerHour,
    },
  }, b, validKm ? Number(km) : original, safeReturnAt, damage, damageId) : null;
  const invalidTotal = !!calculation && (!Number.isSafeInteger(calculation.extraFee) || calculation.extraFee > 999999999999);
  const blocked = !!feeError || !policy || invalidTotal || (damage && !selected);

  function chooseOrder(orderId: string) {
    setId(orderId);
    setKm("");
    setReturnAt(futureDate(0));
    setDamage(false);
    setDamageId("");
    setSettled(false);
    setShownPolicy(revision);
    setFuel(60);
    setOpen(true);
    void refresh();
  }

  useEffect(() => {
    setSettled(false);
    if (damageId && !selected) setDamageId("");
  }, [id, km, returnAt, damage, damageId, revision, feeError, selected?.id]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || !b || !car || !calculation || !policy || feeError || invalidTotal) return;
    if (damage && !selected) {
      toast("Chọn mức bồi thường đang áp dụng.", "bad");
      return;
    }
    const f = new FormData(e.currentTarget),
      photo = getPhoto(f, "photo"),
      newKm = Number(km);
    if (!validKm) {
      toast("Nhập số km nguyên trên đồng hồ xe, không thấp hơn lúc bàn giao.", "bad");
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
      const latest = await refresh();
      if (!latest || JSON.stringify(latest) !== revision) {
        setSettled(false);
        toast("Chưa xác nhận được mức phí hiện tại. Hãy kiểm tra lại bảng phí và quyết toán.", "bad");
        return;
      }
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
                checkoutStaffId: currentStaff,
                canCheckOut: false,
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
      setSettled(false);
      void refresh();
      toast(err?.message || "Thu hồi xe thất bại.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Panel
      title={`Lịch thu hồi xe (${plan.length})`}
      subtitle={`${orders.length} đơn có thể thu hồi ngay. Chỉ nhận thay khi người phụ trách không trực hoặc đơn cũ chưa phân người thu.`}
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={(next) => {
            if (submitting) return;
            if (next && b) chooseOrder(b.id);
            else setOpen(false);
          }}
          title="Thu hồi xe & quyết toán (Check-out)"
          trigger="Bắt đầu thu hồi xe"
          disabled={!b || !car || !policy || !!feeError || submitting}
        >
          {b && car ? (
            <form
  key={b.id}
  onSubmit={submit}
  className="form-grid"
>
  <ReturnAlert booking={b} now={now} staff={currentStaff} />
  {b.driverName && (
    <Notice>
      Tài xế phụ trách · {b.driverName}
    </Notice>
  )}
              <label className="field">
                Chọn đơn thuê
                <select
                  value={b.id}
                  disabled={submitting}
                  onChange={(e) => chooseOrder(e.target.value)}
                >
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.id} · {o.name}
                    </option>
                  ))}
                </select>
              </label>
              {b.checkin && (
                <section style={{ gridColumn: "1 / -1", padding: 16, border: "1px solid #cfdef1", borderRadius: 12, background: "#f5f9ff" }}>
                  <strong>Biên bản giao xe · Đơn #{b.id}</strong>
                  <div style={{ marginTop: 8, display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 240px", lineHeight: 1.75, overflowWrap: "anywhere" }}>
                      <b>{car.name} · {car.plate}</b>
                      <div>Người giao: {b.checkin.staffName || b.checkin.staffId || "Chưa có thông tin"}</div>
                      <div>Giờ giao thực tế: {b.checkin.at ? dt(b.checkin.at) : "Chưa ghi nhận"}</div>
                      <div>Đồng hồ: <b>{b.checkin.km.toLocaleString("vi-VN")} km</b> · Nhiên liệu: <b>{Number.isFinite(b.checkin.fuel) ? b.checkin.fuel + "%" : "Chưa ghi nhận"}</b></div>
                      <div>Thu khi giao: {b.checkin.receipt != null ? money(b.checkin.receipt) : "Không có giao dịch ghi nhận"}</div>
                      <div>Ghi chú: {b.checkin.note || "Không có ghi chú"}</div>
                    </div>
                    {b.checkin.photo.startsWith("https://") ? (
                      <a href={b.checkin.photo} target="_blank" rel="noopener noreferrer" style={{ color: "var(--blue)" }}>
                        <img src={b.checkin.photo} alt="Hiện trạng khi giao" referrerPolicy="no-referrer"
                          style={{ display: "block", width: 170, height: 116, objectFit: "contain", borderRadius: 8 }} />
                        Xem ảnh gốc ↗
                      </a>
                    ) : <span>Không có ảnh bàn giao khả dụng</span>}
                  </div>
                </section>
              )}
              <label className="field">
                Km khi trả
                <input
                  type="number"
                  min={original}
                  max={2147483647}
                  step={1}
                  disabled={submitting}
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
                  disabled={submitting}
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
                  disabled={submitting}
                  value={fuel}
                  onChange={(e) => setFuel(Number(e.target.value))}
                  required
                />
              </label>
              <Upload label="Ảnh tình trạng xe khi trả" name="photo" required />
              <label className="check-field">
                <input type="checkbox" checked={damage} disabled={submitting}
                  onChange={(e) => { setDamage(e.target.checked); setDamageId(""); }} />
                Có hư hỏng hoặc phí vệ sinh
              </label>
              {damage && (
                <label className="field">
                  Quy định bồi thường
                  <select required disabled={submitting} value={selected?.id ?? ""} onChange={(e) => setDamageId(e.target.value)}>
                    <option value="">Chọn khoản phí</option>
                    {damageRules.map(x => (
                      <option key={x.id} value={x.id}>{x.name} · {money(x.amount)}</option>
                    ))}
                  </select>
                </label>
              )}
              {damage && !damageRules.length && (
                <Notice type="warning">Chưa có mức bồi thường đang áp dụng. Hãy liên hệ quản lý chi nhánh.</Notice>
              )}
              {feeError ? (
                <Notice type="error">Không thể xác minh bảng phí mới nhất.{" "}
                  <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Tải lại</button>
                </Notice>
              ) : shownPolicy !== revision && (
                <Notice type="warning">Bảng phí đã thay đổi. Hãy kiểm tra lại số tiền trước khi xác nhận.</Notice>
              )}
              {invalidTotal ? (
                <Notice type="error">Tổng phụ phí vượt giới hạn lưu trữ. Hãy kiểm tra lại km và giờ trả.</Notice>
              ) : calculation && calculation.kmFee > b.total && (
                <Notice type="warning">Phí vượt km cao hơn tiền thuê. Kiểm tra số km trên đồng hồ xe khi trả.</Notice>
              )}
              <div className="fee-result">
                <h3>Chi phí tự tính</h3>
                <div>
                  <span>{lateRule
                    ? `${lateRule.name} · ${calculation?.lateHours} giờ × ${money(lateRule.amount)}`
                    : "Trả trễ · Không áp dụng"}</span>
                  <b>{money(calculation?.lateFee || 0)}</b>
                </div>
                <div>
                  <span>Đã đi {validKm ? calculation?.travelled : "—"} km
                    {kmRule && ` · Định mức ${calculation?.maxKm} km`}</span>
                </div>
                <div>
                  <span>{kmRule
                    ? `${kmRule.name} · ${calculation?.excessKm} km × ${money(kmRule.amount)}`
                    : "Vượt km · Không áp dụng"}</span>
                  <b>{money(calculation?.kmFee || 0)}</b>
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
                <input type="checkbox" disabled={blocked || !validKm || submitting} checked={settled}
                  onChange={(e) => { setShownPolicy(revision); setSettled(e.target.checked); }} /> Đã thu
                phụ phí / hoàn trả đủ theo đối soát
              </label>
              <Notice>
                Hoàn thành Check-out sẽ đóng đơn thuê ngay (`hoan_thanh`) và chuyển xe sang trạng thái cần vệ sinh.
              </Notice>
              <FormActions
  disabled={submitting || blocked || !validKm || !settled}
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
      {feeError && !open && (
        <Notice type="error">Không tải được bảng phí. {feeError}{" "}
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Tải lại</button>
        </Notice>
      )}
      <DataTable
  unit="đơn"
  headers={[
    "Mã đơn",
    "Khách hàng",
    "Xe / biển số",
    "Người giao xe",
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

      x.checkin?.staffName || x.checkin?.staffId || "—",
      <div key={x.id + "-due"}>{dt(x.end)}<ReturnAlert booking={x} now={now} staff={currentStaff} /></div>,

      <ActionIcon
        key={x.id}
        action="check"
        label={reason || (x.returnStaffId && x.returnStaffId !== currentStaff ? "Nhận thay" : "Thu hồi xe")}
        showLabel
        disabled={!!reason || submitting}
        onClick={() => {
          if (reason || submitting) return;

          chooseOrder(x.id);
        }}
      />,
    ]
  )}
/>
    </Panel>
  );
}
