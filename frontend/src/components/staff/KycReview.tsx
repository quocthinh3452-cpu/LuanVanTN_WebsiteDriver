"use client";
import { useState, useEffect, type FormEvent } from "react";
import { Check } from "lucide-react";
import type { Booking, Kyc, Database } from "@/lib/types";
import { useScope, str } from "../shared/helpers";
import { useStore } from "../shared/Store";
import {
  Button,
  Panel,
  Field,
  Select,
  Upload,
  Notice,
  DataTable,
  BookingBadge,
  Empty,
  FormPopup,
  ActionIcon,
  Pill,
} from "../shared/UI";
import { dt, bookingTotal, dateOnly, getPhoto, isImage, makeId, money, nowValue, phoneValid } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { stamp } from "@/lib/shiftAttendance";
import { apiFetch, tnDriveApi } from "@/lib/api";

export function mergeStaffApiBookings(
  prev: Database,
  rows: any[],
  currentStaffId: string,
  branchId: string,
): Database {
  const statusMap: Record<string, Booking["status"]> = {
    cho_coc: "holding",
    da_coc: "deposited",
    da_xac_nhan: "kyc-approved",
    dang_thue: "rented",
    hoan_thanh: "completed",
    da_huy: "cancelled",
  };
  const kycMap: Record<string, Kyc["status"]> = {
    cho_duyet: "pending",
    da_duyet: "approved",
    tu_choi: "rejected",
  };

  let nextPeople = [...prev.people];
  let nextVehicles = [...prev.vehicles];
  // A second order can hide the same customer's documents from this shift.
  const refreshedCustomers = new Set(rows.map((r) => "u" + r.customerId));
  let nextKycs = prev.kycs.filter((k) => !refreshedCustomers.has(k.personId));
  let nextTasks = prev.tasks.filter((t) => t.branchId !== branchId);
  const apiBookings: Booking[] = [];

  for (const r of rows) {
    const personId = `u${r.customerId}`;
    const vehicleId = `v${r.vehicleId}`;
    const bookingId = String(r.id);

    if (!nextPeople.some((p) => p.id === personId)) {
      nextPeople.unshift({
        id: personId,
        name: r.customerName || "Khách hàng",
        phone: r.customerPhone || "",
        password: "",
        role: "customer",
        branchId,
        active: true,
        createdAt: nowValue(),
      });
    }

    const fallbackCar = nextVehicles[0];
    if (fallbackCar) {
      const existingCar = nextVehicles.find((v) => v.id === vehicleId);
      const carStatus =
        r.vehicleStatus === "dang_thue"
          ? ("rented" as const)
          : r.vehicleStatus === "can_ve_sinh"
            ? ("cleaning" as const)
            : ("ready" as const);
      if (existingCar) {
        nextVehicles = nextVehicles.map((v) =>
          v.id === vehicleId
            ? {
                ...v,
                name: r.vehicleName || v.name,
                plate: r.plate || v.plate,
                km: Number(r.vehicleKm ?? v.km),
                fuel: Number(r.vehicleFuel ?? v.fuel),
                status: carStatus,
              }
            : v,
        );
      } else {
        nextVehicles.unshift({
          ...fallbackCar,
          id: vehicleId,
          name: r.vehicleName || fallbackCar.name,
          plate: r.plate || fallbackCar.plate,
          km: Number(r.vehicleKm ?? fallbackCar.km),
          fuel: Number(r.vehicleFuel ?? fallbackCar.fuel),
          branchId,
          status: carStatus,
        });
      }
    }

    if (r.kycStatus && kycMap[r.kycStatus]) {
      const cccd = String(r.soCccd || "");
      const gplx = String(r.soGplx || "");
      const kycItem: Kyc = {
        id: `KYC-${r.customerId}`,
        personId,
        phone: r.customerPhone || "",
        ccidMasked: cccd ? "********" + cccd.slice(-4) : "Đã nộp",
        licenseMasked: gplx ? "******" + gplx.slice(-4) : "Đã nộp",
        licenseClass: r.licenseClass || "Chưa khai báo",
        expiresAt: r.gplxExpiry ? String(r.gplxExpiry) : "",
        ccidPhoto: r.cccdPhoto || "",
        licensePhoto: r.gplxPhoto || "",
        status: kycMap[r.kycStatus],
        reason: r.kycReason || "",
      };
      nextKycs = [kycItem, ...nextKycs.filter((x) => x.personId !== personId)];
    }

    const mappedStatus = statusMap[r.status] || "holding";
    const total = Number(r.total || 0);
    const deposit = Number(r.deposit || 0);
    const oldBooking = prev.bookings.find((b) => b.id === bookingId);

    const end = String(r.endAt || "");
    const returnDay = /Z$|[+-]\d\d:?\d\d$/.test(end)
      ? new Date(end).toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })
      : end.slice(0, 10);
    const insufficient = !returnDay || !r.gplxExpiry || String(r.gplxExpiry).slice(0, 10) < returnDay;
    apiBookings.push({
      handoverKyc: r.kycStatus === "da_duyet" && insufficient ? "expired" : r.kycStatus,
      driverName: r.driverName || undefined,

scheduledForMe: r.scheduledForMe === true,

canCheckIn: r.canCheckIn === true,

returnCoverReason: r.canCheckOut === true ? r.returnCoverReason : undefined,
canCheckOut: r.canCheckOut === true,

dispatchViewer: currentStaffId,

returnStaffId: r.returnStaffId ? "u" + r.returnStaffId : undefined,
assignedStaffId: r.staffId
  ? "u" + r.staffId
  : undefined,

assignedDriverId: r.driverId
  ? "tx" + r.driverId
  : undefined,
      id: bookingId,
      branchId,
      vehicleId,
      personId,
      name: r.customerName || "Khách hàng",
      phone: r.customerPhone || "",
      start: r.startAt ? new Date(r.startAt).toISOString() : nowValue(),
      end: r.endAt ? new Date(stamp(String(r.endAt))).toISOString() : nowValue(),
      service: r.service === "co_tai_xe" ? "driver" : "self",
      addons: oldBooking?.addons || [],
      voucher: oldBooking?.voucher || "",
      base: Number(r.baseAmount || total),
      addonTotal: Number(r.addonAmount || 0),
      discount: Number(r.discountAmount || 0),
      total,
      deposit,
      balance: Math.max(0, total - deposit),
      createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : nowValue(),
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : nowValue(),
      status: mappedStatus,
      checkoutStaffId: r.checkoutStaffId ? "u" + r.checkoutStaffId : undefined,
      checkin:
        r.checkinKm != null
          ? {
              km: Number(r.checkinKm),
              fuel: r.checkinFuel == null ? NaN : Number(r.checkinFuel),
              staffId: r.checkinStaffId ? "u" + r.checkinStaffId : undefined,
              staffName: r.checkinStaffName || "",
              note: r.checkinNote || "",
              receipt: r.checkinCollected == null ? undefined : Number(r.checkinCollected),
              photo: r.checkinPhoto || "",
              collected: Math.max(0, total - deposit),
              otp: "",
              at: r.checkinAt ? new Date(r.checkinAt).toISOString() : "",
            }
          : undefined,
      checkout:
        r.checkoutKm != null
          ? {
              km: Number(r.checkoutKm),
              fuel: Number(r.checkoutFuel ?? 60),
              photo: "checkout.jpg",
              at: r.checkoutAt ? new Date(r.checkoutAt).toISOString() : nowValue(),
              extraFee: oldBooking?.checkout?.extraFee || 0,
              refund: oldBooking?.checkout?.refund || 0,
              settled: true,
            }
          : oldBooking?.checkout,
    });

    if (r.staffId && ["deposited", "kyc-approved", "rented"].includes(mappedStatus)) {
      nextTasks.push({
        id: makeId("TASK"),
        bookingId,
        staffId: "u" + r.staffId,
        driverId: r.driverId ? "tx" + r.driverId : undefined,
        branchId,
        status: "assigned",
      });
    }
  }

  const localOnly = prev.bookings.filter(
    (b) => b.branchId && b.branchId !== branchId && !apiBookings.some((a) => a.id === b.id),
  );
  return {
    ...prev,
    people: nextPeople,
    vehicles: nextVehicles,
    kycs: nextKycs,
    tasks: nextTasks,
    bookings: [...apiBookings, ...localOnly],
  };
}

export function StaffKYC() {
  const { db, bookings, cars, session, branchId, mutate, toast } = useScope("staff");
  const { authHeader, publicVehicles } = useStore();
  const pending = bookings.filter((b) => b.status === "deposited" && /^\d+$/.test(b.id));
  const [id, setId] = useState(""),
    [reason, setReason] = useState(""),
    [licenseChecked, setLicenseChecked] = useState(false),
    [busy, setBusy] = useState(false),
    [openWalkin, setOpenWalkin] = useState(false);

  const [walkinCar, setWalkinCar] = useState(""),
    [walkinStart, setWalkinStart] = useState(() => {
      const d = new Date(Date.now() + 15 * 60000);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }),
    [walkinEnd, setWalkinEnd] = useState(() => {
      const d = new Date(Date.now() + 24 * 3600000 + 15 * 60000);
      return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }),
    [walkinService, setWalkinService] = useState<"self" | "driver">("self");

  useEffect(() => {
    if (!authHeader) return;
    const numericBranchId = Number(String(branchId).replace(/\D/g, "")) || 1;
    const currentStaff = session?.role === "staff" ? session.personId : "s1";
    tnDriveApi
      .staffBookings(authHeader, numericBranchId)
      .then((rows) => {
        if (Array.isArray(rows)) {
          mutate((prev) => mergeStaffApiBookings(prev, rows, currentStaff, branchId));
        }
      })
      .catch(() => {});
  }, [authHeader, branchId]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("don");
    if (requested) setId(requested);
  }, []);
  const b = id ? pending.find((b) => b.id === id) : pending[0];
  const k = b ? db.kycs.find((k) => k.personId === b.personId) : undefined;
  const [docs, setDocs] = useState<Record<string, string>>({}),
    [docsError, setDocsError] = useState(""),
    [docsLoading, setDocsLoading] = useState(false),
    [docVersion, setDocVersion] = useState(0),
    [loadedDocs, setLoadedDocs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let live = true;
    setDocs({});
    setLoadedDocs({});
    setLicenseChecked(false);
    setDocsError("");
    if (!authHeader || !b || !/^\d+$/.test(b.id)) return;
    setDocsLoading(true);
    apiFetch<Record<string, string>>(`/api/staff/kyc/booking/${b.id}/images`, {
      authHeader,
      cache: "no-store",
    })
      .then((data) => {
        if (live) setDocs(data);
      })
      .catch((e) => {
        if (live) setDocsError(e.message);
      })
      .finally(() => {
        if (live) setDocsLoading(false);
      });
    return () => {
      live = false;
    };
  }, [authHeader, b?.id, docVersion]);

  const documentsReady = ["front", "back", "license"].every((key) => loadedDocs[key]);
  const [terms,setTerms]=useState("");
  const [attempt,reloadTerms]=useState(0);
  useEffect(()=>{
    setTerms("");
    if(!openWalkin || !authHeader)return;
    const ctrl=new AbortController();
    apiFetch<{terms:string}>("/api/staff/terms?branchId="+Number(branchId.slice(1)),{authHeader,signal:ctrl.signal,cache:"no-store"})
      .then(r=>{if(!ctrl.signal.aborted)setTerms(r.terms)})
      .catch(()=>{if(!ctrl.signal.aborted)toast("Chưa tải được hợp đồng.","bad")});
    return ()=>ctrl.abort();
  },[attempt,openWalkin,branchId,authHeader]);
  const carsReady = (publicVehicles || []).filter((v) => v.branchId === branchId && v.status === "ready");
  const selectedCar = carsReady.find((v) => v.id === walkinCar) || carsReady[0];
  const inRange =
    !!selectedCar &&
    new Date(walkinStart).getTime() > Date.now() &&
    new Date(walkinEnd).getTime() > new Date(walkinStart).getTime();
  const [availableIds, setAvailableIds] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    setAvailableIds(null);
    if (openWalkin && inRange && authHeader)
      tnDriveApi
        .availableVehicles(Number(branchId.slice(1)), walkinStart, walkinEnd, false, authHeader)
        .then((rows) => {
          if (live) setAvailableIds(rows.map((x) => "v" + x.id));
        })
        .catch((e) => {
          if (live) {
            setAvailableIds([]);
            toast(e.message, "bad");
          }
        });
    return () => {
      live = false;
    };
  }, [openWalkin, inRange, branchId, walkinStart, walkinEnd, authHeader]);
  const carFree = !!selectedCar && inRange && !!availableIds?.includes(selectedCar.id);
  const quote =
    selectedCar && inRange
      ? bookingTotal(selectedCar.pricePerDay, walkinStart, walkinEnd, walkinService, [])
      : null;

  async function createWalkin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedCar || !carFree || !quote) {
      toast("Xe không khả dụng hoặc thời gian thuê không hợp lệ.", "bad");
      return;
    }
    const form = e.currentTarget;
    const f = new FormData(form);
    const name = str(f, "customerName"),
      phone = str(f, "customerPhone");
    const ccid = str(f, "ccid"),
      license = str(f, "license"),
      licenseClass = str(f, "licenseClass"),
      expires = str(f, "expires");
    const ccidPhoto = getPhoto(f, "ccidPhoto"),
      licensePhoto = getPhoto(f, "licensePhoto"),
      backPhoto = getPhoto(f, "backPhoto");
    const depositPaid = f.get("paidDeposit") === "on",
      method = str(f, "depositMethod") as "tien_mat" | "chuyen_khoan";
    if (name.length < 3 || !phoneValid(phone)) {
      toast("Cần họ tên và số điện thoại hợp lệ (10 chữ số).", "bad");
      return;
    }
    if (!/^\d{12}$/.test(ccid) || !/^[A-Za-z0-9]{6,20}$/.test(license)) {
      toast("CCCD phải có 12 số; GPLX từ 6–20 chữ/số.", "bad");
      return;
    }
    if (!licenseClass || !expires || expires < walkinEnd.slice(0, 10)) {
      toast("GPLX phải còn hiệu lực đến ngày trả xe.", "bad");
      return;
    }
    if (!isImage(ccidPhoto) || !isImage(licensePhoto) || !isImage(backPhoto)) {
      toast("Vui lòng tải hai ảnh CCCD và GPLX JPG/PNG dưới 5MB.", "bad");
      return;
    }
    if (!depositPaid) {
      toast("Chỉ tạo đơn chờ KYC sau khi nhân viên xác nhận đã thu cọc tại quầy.", "bad");
      return;
    }
    if (!authHeader || busy || !terms) return;
    setBusy(true);
    try {
      const [front, back, licenseUrl] = await Promise.all([
        uploadImage(authHeader, ccidPhoto!, "kyc"),
        uploadImage(authHeader, backPhoto!, "kyc"),
        uploadImage(authHeader, licensePhoto!, "kyc"),
      ]);
      const result = await apiFetch<{ bookingId: number; total: number; deposit: number }>("/api/staff/walk-in", {
        method: "POST",
        authHeader,
        body: JSON.stringify({
          name,
          phone,
          vehicleId: Number(selectedCar.id.slice(1)),
          from: walkinStart,
          to: walkinEnd,
          service: walkinService,
          ccid,
          license,
          licenseClass,
          expiry: expires,
          front,
          back,
          licensePhoto: licenseUrl,
          method,
          terms,
          agreed: f.get("agreed") === "on",
          depositPaid,
          confirmedDeposit: Math.round((quote.raw * (db.settings.depositPercent ?? 30)) / 100),
        }),
      });
      const rows = await tnDriveApi.staffBookings(authHeader, Number(branchId.slice(1)));
      mutate((d) => mergeStaffApiBookings(d, rows, session?.personId || "", branchId));
      setId(String(result.bookingId));
      setLicenseChecked(false);
      setReason("");
      toast(`Đã lập đơn tại quầy #${result.bookingId}, ghi nhận cọc ${money(result.deposit)}.`);
      form.reset();
      setOpenWalkin(false);
    } catch (err) {
      reloadTerms(x=>x+1);
      toast(err instanceof Error ? err.message : "Không lập được đơn tại quầy", "bad");
    } finally {
      setBusy(false);
    }
  }

  async function decide(approve: boolean) {
    if (!b) {
      toast("Không có đơn chờ duyệt.", "bad");
      return;
    }
    if (!k) {
      toast("Khách hàng chưa gửi đủ hồ sơ KYC.", "bad");
      return;
    }

    if (approve && k.status === "rejected") {
      toast("Hồ sơ đã bị từ chối. Vui lòng chờ khách hàng cập nhật lại giấy tờ.", "bad");
      return;
    }
    if (approve && !documentsReady) {
      toast("Cần xem đủ ảnh giấy tờ hợp lệ trước khi duyệt.", "bad");
      return;
    }
    const numericCustomerId = Number(String(b.personId).replace(/\D/g, ""));
    const numericBranchId = Number(String(branchId).replace(/\D/g, "")) || 1;
    const currentStaff = session?.role === "staff" ? session.personId : "s1";

    async function refreshAfterReview() {
      try {
        const rows = await tnDriveApi.staffBookings(authHeader!, numericBranchId);
        mutate((prev) => mergeStaffApiBookings(prev, rows, currentStaff, branchId));
      } catch {
        toast("Đã lưu kết quả. Hãy tải lại trang để cập nhật danh sách.", "bad");
      }
    }

    if (approve) {
      if (!licenseChecked) {
        toast("Cần xác nhận đã đối chiếu ảnh GPLX, CCCD và hạng bằng lái.", "bad");
        return;
      }
      if (!k.ccidPhoto || k.ccidPhoto === "Chưa cung cấp" || !k.licensePhoto) {
        toast("Thiếu CCCD hoặc GPLX; không thể duyệt.", "bad");
        return;
      }
      if (!k.expiresAt || new Date(k.expiresAt).getTime() < new Date(b.end).setHours(0, 0, 0, 0)) {
        toast("GPLX phải còn hiệu lực đến ngày trả xe.", "bad");
        return;
      }

      setBusy(true);
      try {
        if (!authHeader || numericCustomerId <= 0) throw Error("Phiên đăng nhập hoặc hồ sơ không hợp lệ");
        await tnDriveApi.approveKyc(authHeader, numericCustomerId, numericBranchId);
        toast("Đã duyệt KYC. Kiểm tra lịch và điều kiện bàn giao xe.");
        await refreshAfterReview();
        setId("");
      } catch (err: any) {
        toast(err?.message || "Phê duyệt KYC thất bại.", "bad");
      } finally {
        setBusy(false);
      }
    } else {
      if (!reason.trim()) {
        toast("Từ chối cần nêu lý do.", "bad");
        return;
      }
      setBusy(true);
      try {
        if (!authHeader || numericCustomerId <= 0) throw Error("Phiên đăng nhập hoặc hồ sơ không hợp lệ");
        await tnDriveApi.rejectKyc(authHeader, numericCustomerId, numericBranchId, reason.trim());
        await refreshAfterReview();
        toast("Đã từ chối hồ sơ KYC. Đơn thuê được giữ cọc để chờ khách bổ sung giấy tờ.");
      } catch (err: any) {
        toast(err?.message || "Từ chối KYC thất bại.", "bad");
      } finally {
        setBusy(false);
      }
    }
    setReason("");
    setLicenseChecked(false);
  }

  return (
    <>
      <Panel
        title="Tạo đơn thuê nhanh tại quầy — khách đến trực tiếp"
        subtitle="Nhân viên nhập thông tin, nhận giấy tờ và xác nhận thu cọc tại quầy để chuyển sang thẩm định KYC."
        action={
          <FormPopup
            inline
            open={openWalkin}
            onOpenChange={setOpenWalkin}
            title="Lập đơn thuê tại quầy · KYC"
            trigger="Thêm đơn tại quầy"
          >
            <Notice>
              Khách cần có tài khoản đang hoạt động. Đối chiếu tên, điện thoại và giấy tờ trước khi xác nhận cọc.
            </Notice>
            <form onSubmit={createWalkin} className="form-grid">
              <Field name="customerName" label="Họ tên khách hàng" required />
              <Field name="customerPhone" label="Số điện thoại đã đăng ký" required />
              <label className="field">
                Xe tại chi nhánh
                <select value={selectedCar?.id || ""} onChange={(e) => setWalkinCar(e.target.value)} required>
                  {carsReady.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.plate} — {money(v.pricePerDay)}/ngày
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Hình thức thuê
                <select
                  value={walkinService}
                  onChange={(e) => setWalkinService(e.target.value as "self" | "driver")}
                >
                  <option value="self">Tự lái</option>
                  <option value="driver">Có tài xế (+350.000đ/ngày)</option>
                </select>
              </label>
              <label className="field">
                Ngày giờ nhận
                <input
                  type="datetime-local"
                  required
                  value={walkinStart}
                  onChange={(e) => setWalkinStart(e.target.value)}
                />
              </label>
              <label className="field">
                Ngày giờ trả
                <input
                  type="datetime-local"
                  required
                  value={walkinEnd}
                  onChange={(e) => setWalkinEnd(e.target.value)}
                />
              </label>
              <Field name="ccid" label="Số CCCD (12 chữ số)" required />
              <Field name="license" label="Số GPLX" required />
              <Select
                name="licenseClass"
                label="Hạng GPLX"
                options={[
                  { value: "B", label: "B" },
                  { value: "B1", label: "B1" },
                  { value: "B2", label: "B2" },
                  { value: "D", label: "D" },
                  { value: "D1", label: "D1" },
                  { value: "D2", label: "D2" },
                  { value: "E", label: "E" },
                  { value: "C1", label: "C1" },
                  { value: "C", label: "C" },
                ]}
              />
              <Field name="expires" label="Ngày hết hạn GPLX" type="date" required />
              <Upload name="ccidPhoto" label="Ảnh CCCD mặt trước" required />
              <Upload name="backPhoto" label="Ảnh CCCD mặt sau" required />
              <Upload name="licensePhoto" label="Ảnh GPLX" required />
              <Select
                name="depositMethod"
                label="Phương thức nhận cọc tại quầy"
                options={[
                  { value: "tien_mat", label: "Tiền mặt" },
                  { value: "chuyen_khoan", label: "Chuyển khoản" },
                ]}
              />
              <div className="notice-container">
                <Notice type={carFree ? "success" : "warning"}>
                  {carFree
                    ? "Xe khả dụng trong khoảng đã chọn"
                    : "Xe không khả dụng hoặc khoảng thời gian chưa hợp lệ"}{" "}
                  · Tổng tiền: <b>{money(quote?.raw || 0)}</b> · Cọc {db.settings.depositPercent ?? 30}%:{" "}
                  <b>{money(Math.round(((quote?.raw || 0) * (db.settings.depositPercent ?? 30)) / 100))}</b> · Còn
                  lại:{" "}
                  <b>
                    {money(
                      (quote?.raw || 0) -
                        Math.round(((quote?.raw || 0) * (db.settings.depositPercent ?? 30)) / 100),
                    )}
                  </b>
                </Notice>
              </div>
              <details open className="contract-body" style={{ gridColumn: "1 / -1" }}>
                <summary>Hợp đồng tại quầy · Bản xem trước</summary>
                <p>
                  TN Drive · {db.branches.find((x) => x.id === branchId)?.name} · {selectedCar?.name}{" "}
                  {selectedCar?.plate} · {walkinService === "driver" ? "Có tài xế" : "Tự lái"}
                </p>
                <p>
                  Nhận {dt(walkinStart)} · Trả {dt(walkinEnd)} · Tổng {money(quote?.raw || 0)}
                </p>
                {terms?<p style={{whiteSpace:"pre-wrap"}}>{terms}</p>:
                  <button type="button" onClick={()=>reloadTerms(x=>x+1)}>Tải lại điều khoản</button>}
              </details>
              <label
                key={[terms,selectedCar?.id, walkinStart, walkinEnd, walkinService, quote?.raw].join("-")}
                className="check-field"
              >
                <input name="agreed" type="checkbox" required /> Tôi xác nhận khách đã xem và đồng ý hợp đồng.
              </label>
              <label className="check-field">
                <input name="paidDeposit" type="checkbox" required /> Đã kiểm tra giấy tờ, tài khoản khách và xác
                nhận thực thu tiền cọc tại quầy
              </label>
              <div className="form-actions">
                <Button type="submit" disabled={!carFree || busy}>
                  Tạo đơn tại quầy → Chờ KYC
                </Button>
              </div>
            </form>
          </FormPopup>
        }
      >
        {null}
      </Panel>

      <div className="content-grid">
        <Panel title={`Đơn chờ KYC (${pending.length})`}>
          <DataTable
            unit="đơn"
            headers={["Đơn", "Nguồn đơn", "Khách hàng", "Xe", "Thao tác"]}
            rows={pending.map((x) => [
              <b key={x.id}>#{x.id}</b>,
              x.source === "walkin" ? "Khách đến quầy" : "Đặt online",
              x.name,
              db.vehicles.find((v) => v.id === x.vehicleId)?.name || "—",
              b?.id === x.id ? (
                <Pill key={x.id} tone="blue">
                  Đang xem
                </Pill>
              ) : (
                <ActionIcon
                  key={x.id}
                  action="view"
                  label="Xem hồ sơ KYC"
                  onClick={() => {
                    setId(x.id);
                    setLicenseChecked(false);
                  }}
                />
              ),
            ])}
          />
        </Panel>
        <Panel title="Kiểm tra CCCD / GPLX và duyệt đơn">
          {b ? (
            <>
              <div className="status-row">
                <b>#{b.id}</b>
                <BookingBadge booking={b} />
              </div>
              <p>
                Khách hàng: <b>{b.name}</b> · {b.phone} ·{" "}
                {b.source === "walkin" ? "Thuê trực tiếp tại chi nhánh" : "Đặt online"}
              </p>
              {k ? (
                <>
                  {k.status === "rejected" && (
                    <Notice type="warning">
                      Hồ sơ KYC đã từ chối ({k.reason || "Không đạt yêu cầu"}). Đang chờ khách hàng tải lại giấy tờ
                      mới.
                    </Notice>
                  )}
                  {docsLoading && <p role="status">Đang tải ảnh hồ sơ...</p>}
                  {docsError && <Notice type="warning">{docsError}</Notice>}
                  <div className="document-boxes">
                    {[
                      ["front", "CCCD mặt trước"],
                      ["back", "CCCD mặt sau"],
                      ["license", "GPLX"],
                    ].map(([key, label]) => (
                      <div key={key}>
                        <b>{label}</b>
                        {docs[key] ? (
                          <>
                            <a
                              href={docs[key]}
                              target="_blank"
                              rel="noopener noreferrer"
                              referrerPolicy="no-referrer"
                            >
                              <img
                                src={docs[key]}
                                alt={label}
                                referrerPolicy="no-referrer"
                                onLoad={() => setLoadedDocs((old) => ({ ...old, [key]: true }))}
                                onError={() => setLoadedDocs((old) => ({ ...old, [key]: false }))}
                                style={{ width: "100%", maxHeight: 160, objectFit: "contain" }}
                              />
                            </a>
                            <small>Bấm ảnh để xem lớn</small>
                          </>
                        ) : (
                          <span>Chưa có ảnh hợp lệ. Yêu cầu khách gửi lại.</span>
                        )}
                      </div>
                    ))}
                  </div>
                  <Button secondary onClick={() => setDocVersion((v) => v + 1)}>
                    Tải lại ảnh
                  </Button>
                  <div className="spec-grid">
                    <div>
                      <span>CCCD</span>
                      <b>{k.ccidMasked}</b>
                    </div>
                    <div>
                      <span>GPLX</span>
                      <b>{k.licenseMasked}</b>
                    </div>
                    <div>
                      <span>Hạng bằng</span>
                      <b>{k.licenseClass}</b>
                    </div>
                    <div>
                      <span>Hạn GPLX</span>
                      <b>{dateOnly(k.expiresAt)}</b>
                    </div>
                  </div>
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={licenseChecked}
                      disabled={k.status === "rejected"}
                      onChange={(e) => setLicenseChecked(e.target.checked)}
                    />{" "}
                    Đã đối chiếu giấy tờ bản gốc và hạng GPLX phù hợp
                  </label>
                  <Button disabled={busy || k.status === "rejected"} onClick={() => decide(true)}>
                    <Check size={16} /> {busy ? "Đang xử lý..." : "Phê duyệt KYC"}
                  </Button>
                  <div className="inline-field">
                    <input
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Lý do từ chối bắt buộc"
                    />
                    <Button secondary disabled={busy} onClick={() => decide(false)}>
                      Từ chối hồ sơ
                    </Button>
                  </div>
                </>
              ) : (
                <Notice type="warning">Khách chưa gửi hồ sơ KYC.</Notice>
              )}
            </>
          ) : (
            <Empty title="Không còn đơn chờ KYC" />
          )}
        </Panel>
      </div>
    </>
  );
}
