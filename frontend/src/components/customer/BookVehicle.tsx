"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect, type FormEvent } from "react";
import { CreditCard, UserRound, CarFront } from "lucide-react";
import type { Booking, Person } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Field, Upload, Notice } from "../shared/UI";
import { futureHours } from "../shared/time";
import { queryParam } from "../shared/helpers";
import {
  available,
  bookingTotal,
  days,
  discountFor,
  getPhoto,
  isImage,
  makeId,
  money,
  nowValue,
  phoneValid,
  validRange,
} from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";

const toLocalIso = (val: string) => (val.length === 16 ? `${val}:00` : val);

export function BookVehicle({ quick = false }: { quick?: boolean }) {
  const { db, session, authHeader, mutate, setSession, toast } = useStore(),
    router = useRouter();
  const [vehicleId, setVehicleId] = useState("v1"),
    [start, setStart] = useState(futureHours(24)),
    [end, setEnd] = useState(futureHours(72)),
    [service, setService] = useState<"self" | "driver">("self"),
    [extras, setExtras] = useState<string[]>([]),
    [voucher, setVoucher] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [realIds, setRealIds] = useState<string[]>([]),
    [loadedApi, setLoadedApi] = useState(false);

  useEffect(() => {
    const id = queryParam("xe");
    if (id && db.vehicles.some((v) => v.id === id)) setVehicleId(id);
    if (queryParam("start")) setStart(queryParam("start"));
    if (queryParam("end")) setEnd(queryParam("end"));
  }, []);

  // Dong bo danh sach xe kha dung that tu tat ca chi nhanh trong MySQL
  useEffect(() => {
    if (!validRange(start, end)) return;
    const branchIds = db.branches
      .map((b) => Number(String(b.id).replace(/\D/g, "")))
      .filter((n) => n > 0);
    const targets = branchIds.length > 0 ? branchIds : [1, 2];

    Promise.all(
      targets.map((bid) =>
        tnDriveApi.availableVehicles(bid, toLocalIso(start), toLocalIso(end)).catch(() => null)
      )
    ).then((groups) => {
      const validGroups = groups.filter((g): g is any[] => Array.isArray(g));
      if (validGroups.length === 0) return;

      const uniqueMap = new Map<number, any>();
      for (const item of validGroups.flat()) {
        if (item && item.id != null) uniqueMap.set(Number(item.id), item);
      }
      const apiCars = Array.from(uniqueMap.values());
      const ids = apiCars.map((c: any) => `v${c.id}`);

      setLoadedApi(true);
      setRealIds(ids);

      if (apiCars.length === 0) return;

      mutate((prev) => {
        const fallback = prev.vehicles[0];
        if (!fallback) return prev;
        const mapped = apiCars.map((c: any) => {
          const feId = `v${c.id}`;
          const old = prev.vehicles.find((x) => x.id === feId) || fallback;
          return {
            ...old,
            id: feId,
            name: c.model || c.name || old.name,
            plate: c.plate || old.plate,
            seats: Number(c.seats || old.seats),
            pricePerDay: Number(c.pricePerDay ?? old.pricePerDay),
            branchId: c.branchId ? `b${c.branchId}` : old.branchId,
            status: old.status,
          };
        });
        const others = prev.vehicles.filter((v) => !mapped.some((m) => m.id === v.id));
        return { ...prev, vehicles: [...mapped, ...others] };
      });

      setVehicleId((curr) => (ids.includes(curr) ? curr : ids[0]));
    });
  }, [start, end, db.branches.length]);

  const selectableVehicles =
    realIds.length > 0 ? db.vehicles.filter((v) => realIds.includes(v.id)) : db.vehicles;
  const car = selectableVehicles.find((v) => v.id === vehicleId) || selectableVehicles[0] || db.vehicles[0],
    p = db.people.find((x) => x.id === session?.personId && x.role === "customer");
  const range = validRange(start, end);
  const totals = bookingTotal(car.pricePerDay, start, end, service, extras),
    v = discountFor(db, voucher, car.branchId, totals.raw);
  const total = totals.raw - (v.error ? 0 : v.discount),
    deposit = Math.round(total * 0.3),
    balance = total - deposit;
  const free =
    range &&
    (loadedApi
      ? realIds.includes(car.id)
      : available(db, car, new Date(start).toISOString(), new Date(end).toISOString()));

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!quick && !p) {
      toast("Đăng nhập trước khi tạo đơn thuê; hoặc sử dụng Đặt xe nhanh.", "bad");
      router.push("/customer/dang-nhap");
      return;
    }
    if (!range || !free) {
      toast("Xe đã có lịch trùng hoặc không còn khả dụng. Hãy tìm xe khác.", "bad");
      return;
    }
    if (voucher.trim() && v.error) {
      toast(v.error + " Có thể bỏ mã Voucher để tiếp tục.", "bad");
      return;
    }
    const f = new FormData(form),
      phone = quick ? String(f.get("phone") || "").trim() : p!.phone,
      name = quick ? String(f.get("name") || "").trim() : p!.name;
    if (!phoneValid(phone) || !name) {
      toast("Họ tên và số điện thoại không hợp lệ.", "bad");
      return;
    }
    if (db.blacklist.some((x) => db.people.find((person) => person.id === x.personId)?.phone === phone)) {
      toast("Số điện thoại không đủ điều kiện thuê.", "bad");
      return;
    }
    if (quick && db.people.some((x) => x.phone === phone)) {
      toast("Số điện thoại đã có tài khoản. Vui lòng đăng nhập.", "bad");
      router.push("/customer/dang-nhap");
      return;
    }

    let guestPerson: Person | undefined;
    const demoPassword = quick ? Math.random().toString(36).slice(2, 10).toUpperCase() : "";
    const licensePhoto = quick ? getPhoto(f, "licensePhoto") : undefined;
    if (quick && !isImage(licensePhoto)) {
      toast("Đặt nhanh cần ảnh GPLX JPG/PNG dưới 5MB.", "bad");
      return;
    }
    if (quick) {
      guestPerson = {
        id: makeId("GUEST"),
        name,
        phone,
        email: "",
        password: demoPassword,
        role: "customer",
        branchId: car.branchId,
        active: true,
        createdAt: nowValue(),
      };
    }

    setSubmitting(true);
    try {
      let createdId = makeId("TND");
      let apiTotal = total;
      let apiDeposit = deposit;
      let apiExpiresAt = new Date(Date.now() + db.settings.holdMinutes * 60000).toISOString();

      if (!quick && authHeader) {
        const numericVehicleId = Number(String(car.id).replace(/\D/g, "")) || 1;
        const holdRes = await tnDriveApi.holdBooking(
          authHeader,
          numericVehicleId,
          toLocalIso(start),
          toLocalIso(end)
        );
        createdId = String(holdRes.bookingId);
        apiTotal = Number(holdRes.total) || total;
        apiDeposit = Number(holdRes.deposit) || deposit;
        if (holdRes.expiresAt) apiExpiresAt = holdRes.expiresAt;
      }

      const booking: Booking = {
        id: createdId,
        vehicleId: car.id,
        personId: guestPerson?.id || p!.id,
        name,
        phone,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        service,
        addons: extras,
        voucher: voucher.toUpperCase().trim(),
        base: totals.base,
        addonTotal: totals.addonTotal,
        discount: v.discount,
        total: apiTotal,
        deposit: apiDeposit,
        balance: apiTotal - apiDeposit,
        createdAt: nowValue(),
        expiresAt: apiExpiresAt,
        status: "holding",
      };

      mutate((d) => ({
        ...d,
        people: guestPerson ? [...d.people, guestPerson] : d.people,
        kycs: guestPerson
          ? [
              ...d.kycs,
              {
                id: makeId("KYC"),
                personId: guestPerson.id,
                phone,
                ccidMasked: "Chưa cung cấp",
                licenseMasked: "Đã nhận ảnh GPLX",
                licenseClass: "B",
                expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
                ccidPhoto: "Chưa cung cấp",
                licensePhoto: licensePhoto!.name,
                status: "pending" as const,
              },
            ]
          : d.kycs,
        bookings: [booking, ...d.bookings],
      }));

      if (guestPerson) {
        setSession({ personId: guestPerson.id, role: "customer", branchId: car.branchId });
        alert("Mật khẩu tài khoản vãng lai demo: " + demoPassword + "\nChưa có SMS thật. Lưu lại để đăng nhập thử.");
      }
      toast(`Đã tạo đơn giữ chỗ #${createdId} trong MySQL. Hoàn tất tiền cọc trong ${db.settings.holdMinutes} phút.`);
      router.push("/customer/thanh-toan-coc?don=" + booking.id);
    } catch (err: any) {
      toast(err?.message || "Không thể giữ chỗ xe trên hệ thống.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow={quick ? "KHÁCH VÃNG LAI" : "BƯỚC 1 / 2"}
        title={quick ? "Đặt xe nhanh không cần tài khoản" : "Đặt xe & chọn dịch vụ"}
        desc="Tạm giữ xe trong thời gian giới hạn và thanh toán 30% tiền cọc."
      />
      {quick && (
        <Notice>Đặt nhanh sẽ tạo tài khoản demo ngầm nếu số điện thoại chưa tồn tại. Hệ thống thực tế cần SMS và KYC bổ sung.</Notice>
      )}
      <form className="booking-layout" onSubmit={handle}>
        <div className="panel">
          <div className="panel-head">
            <div>
              <h2>Thông tin thuê xe</h2>
              <p>Chọn xe và khung thời gian phù hợp.</p>
            </div>
          </div>
          <label className="field">
            <span>Phương tiện</span>
            <select value={car.id} onChange={(e) => setVehicleId(e.target.value)}>
              {selectableVehicles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.plate}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label className="field">
              <span>Thời gian nhận xe</span>
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
            </label>
            <label className="field">
              <span>Thời gian trả xe</span>
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </label>
          </div>
          {free ? (
            <Notice type="success">Xe khả dụng trong khoảng thời gian này.</Notice>
          ) : (
            <Notice type="warning">Chưa đủ điều kiện giữ xe: lịch không hợp lệ, trùng đơn hoặc xe không sẵn sàng.</Notice>
          )}
          <h3>Hình thức thuê</h3>
          <div className="choice-row">
            <button
              type="button"
              className={"choice " + (service === "self" ? "active" : "")}
              onClick={() => setService("self")}
            >
              <CarFront size={20} />
              Tự lái
            </button>
            <button
              type="button"
              className={"choice " + (service === "driver" ? "active" : "")}
              onClick={() => setService("driver")}
            >
              <UserRound size={20} />
              Có tài xế (+350.000đ/ngày)
            </button>
          </div>
          <h3>Dịch vụ đi kèm</h3>
          <div className="check-row">
            {[
              ["Ghế trẻ em", 80000],
              ["Bảo hiểm bổ sung", 120000],
            ].map(([name, price]) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={extras.includes(String(name))}
                  onChange={(e) =>
                    setExtras((arr) => (e.target.checked ? [...arr, String(name)] : arr.filter((x) => x !== name)))
                  }
                />
                {name} <small>(+{money(Number(price))}/ngày)</small>
              </label>
            ))}
          </div>
          {quick ? (
            <>
              <h3>Thông tin khách vãng lai</h3>
              <div className="form-grid">
                <Field name="name" label="Họ và tên" required />
                <Field name="phone" label="Số điện thoại" required />
                <Upload name="licensePhoto" label="Ảnh GPLX" required />
              </div>
            </>
          ) : !p ? (
            <Notice type="warning">Bạn chưa đăng nhập. Có thể đăng nhập hoặc chuyển sang đặt xe nhanh.</Notice>
          ) : (
            <div className="account-summary">
              <b>Người thuê: {p.name}</b>
              <p>{p.phone} · Đơn thuê sẽ được ghi thẳng vào bảng don_thue trong MySQL.</p>
            </div>
          )}
        </div>
        <div className="panel order-summary">
          <img src={car.image} alt="Hình minh họa xe" />
          <h2>{car.name}</h2>
          <p>
            {db.branches.find((b) => b.id === car.branchId)?.name} · {car.seats} chỗ
          </p>
          <div className="summary-item">
            <span>Đơn giá/ngày</span>
            <b>{money(car.pricePerDay)}</b>
          </div>
          <div className="summary-item">
            <span>Thời gian thuê</span>
            <b>{days(start, end)} ngày</b>
          </div>
          <div className="summary-item">
            <span>Phí thuê xe</span>
            <b>{money(totals.base)}</b>
          </div>
          <div className="summary-item">
            <span>Dịch vụ & phụ kiện</span>
            <b>{money(totals.addonTotal)}</b>
          </div>
          <label className="field">
            <span>Mã Voucher</span>
            <input
              value={voucher}
              onChange={(e) => setVoucher(e.target.value.toUpperCase())}
              placeholder="TNDWELCOME / BINTAN50"
            />
          </label>
          {!!voucher && (
            <div className={"inline-feedback " + (v.error ? "error" : "success")}>
              {v.error || "Đã áp dụng ưu đãi " + money(v.discount)}
            </div>
          )}
          <div className="summary-item">
            <span>Giảm giá</span>
            <b>-{money(v.error ? 0 : v.discount)}</b>
          </div>
          <div className="summary-item total">
            <span>Tổng tiền</span>
            <b>{money(total)}</b>
          </div>
          <div className="summary-item">
            <span>Cọc 30%</span>
            <b>{money(deposit)}</b>
          </div>
          <div className="summary-item">
            <span>Thu tại bãi 70%</span>
            <b>{money(balance)}</b>
          </div>
          <button type="submit" className="btn btn-full" disabled={submitting || !free || (!!voucher && !!v.error)}>
            <CreditCard size={18} /> {submitting ? "Đang giữ chỗ..." : "Giữ chỗ & thanh toán cọc"}
          </button>
          <small className="muted">Dữ liệu sẽ được lưu xuống MySQL qua Spring Boot API.</small>
        </div>
      </form>
    </div>
  );
}