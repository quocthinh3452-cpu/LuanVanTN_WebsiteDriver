"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { CreditCard, UserRound, CarFront } from "lucide-react";
import type { Booking, Person } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Field, Upload, Notice } from "../shared/UI";
import { futureHours } from "../shared/time";
import { queryParam } from "../shared/helpers";
import {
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
import { uploadImage } from "@/lib/media";
import { makeBasicAuth, tnDriveApi } from "@/lib/api";

const toLocalIso = (val: string) => (val.length === 16 ? `${val}:00` : val);

export function BookVehicle({ quick = false }: { quick?: boolean }) {
  const { publicVehicles, catalogError } = useStore();
  if (!publicVehicles?.length)
    return (
      <div className="container public-page">
        <Panel>
          <p>{catalogError || (publicVehicles ? "Chưa có phương tiện" : "Đang tải phương tiện...")}</p>
        </Panel>
      </div>
    );
  return <BookingForm quick={quick} />;
}

function BookingForm({ quick }: { quick: boolean }) {
  const { db, publicVehicles, session, authHeader, mutate, loginFromApi, toast } = useStore(),
    router = useRouter();
  const formPanelRef = useRef<HTMLDivElement>(null);
  const [vehicleId, setVehicleId] = useState(queryParam("xe") || ""),
    [start, setStart] = useState(futureHours(24)),
    [end, setEnd] = useState(futureHours(72)),
    [service, setService] = useState<"self" | "driver">("self"),
    [extras, setExtras] = useState<string[]>([]),
    [voucher, setVoucher] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [realIds, setRealIds] = useState<string[]>([]),
    [loadedApi, setLoadedApi] = useState(false),
    [formError, setFormError] = useState("");

  function showFormError(msg: string) {
    setFormError(msg);
    formPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    const id = queryParam("xe");
    if (id && db.vehicles.some((v) => v.id === id)) setVehicleId(id);
    if (queryParam("start")) setStart(queryParam("start"));
    if (queryParam("end")) setEnd(queryParam("end"));
  }, []);

  useEffect(() => {
    let live = true;
    setLoadedApi(false);
    setRealIds([]);
    if (!validRange(start, end)) return;
    const targets = db.branches.filter((b) => b.active && /^b\d+$/.test(b.id)).map((b) => Number(b.id.slice(1)));
    Promise.all(targets.map((bid) => tnDriveApi.availableVehicles(bid, toLocalIso(start), toLocalIso(end))))
      .then((groups) => {
        if (!live) return;
        const ids = groups.flat().map((c) => `v${c.id}`);
        setRealIds(ids);
        setLoadedApi(true);
        setVehicleId((curr) => (ids.includes(curr) ? curr : ids[0] || curr));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [start, end, db.branches]);

  const selectableVehicles = (publicVehicles || []).filter((v) => realIds.includes(v.id));
  const car = selectableVehicles.find((v) => v.id === vehicleId) || selectableVehicles[0] || (publicVehicles || [])[0];
  const p = db.people.find((x) => x.id === session?.personId && x.role === "customer");
  const range = validRange(start, end);
  const totals = bookingTotal(car.pricePerDay, start, end, service, extras),
    v = discountFor(db, voucher, car.branchId, totals.raw);
  const total = totals.raw - (v.error ? 0 : v.discount),
    deposit = Math.round((total * (db.settings.depositPercent ?? 30)) / 100),
    balance = total - deposit;
  const free = range && loadedApi && realIds.includes(car.id);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");
    const form = e.currentTarget;
    if (!quick && (!p || !authHeader)) {
      toast("Đăng nhập trước khi tạo đơn thuê; hoặc sử dụng Đặt xe nhanh.", "bad");
      router.push("/customer/dang-nhap");
      return;
    }
    if (!range || !free) {
      showFormError("Xe đã có lịch trùng hoặc không còn khả dụng. Hãy tìm xe khác.");
      return;
    }
    if (voucher.trim() && v.error) {
      showFormError(v.error + " Có thể bỏ mã Voucher để tiếp tục.");
      return;
    }
    const f = new FormData(form),
      phone = quick ? String(f.get("phone") || "").trim() : p!.phone,
      name = quick ? String(f.get("name") || "").trim() : p!.name;
    if (!phoneValid(phone) || !name) {
      showFormError("Họ tên và số điện thoại không hợp lệ.");
      return;
    }
    if (db.blacklist.some((x) => db.people.find((person) => person.id === x.personId)?.phone === phone)) {
      showFormError("Số điện thoại không đủ điều kiện thuê.");
      return;
    }
    if (quick && db.people.some((x) => x.phone === phone)) {
      showFormError("Số điện thoại đã có tài khoản. Vui lòng đăng nhập.");
      return;
    }

    let guestPerson: Person | undefined;
    const demoPassword = quick
      ? Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join("")
      : "";
    const licensePhoto = quick ? getPhoto(f, "licensePhoto") : undefined;
    if (quick && !isImage(licensePhoto)) {
      showFormError("Đặt nhanh cần ảnh GPLX JPG/PNG dưới 5MB.");
      return;
    }
    if (quick) {
      guestPerson = {
        id: makeId("GUEST"),
        name,
        phone,
        email: "",
        password: "",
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

      let guestLicenseUrl = "";
      if (quick) {
        if (service !== "self" || extras.length || voucher.trim())
          throw Error("Đặt nhanh chỉ hỗ trợ tự lái không kèm dịch vụ hoặc voucher. Đăng nhập để đặt gói khác.");
        const payload = new FormData();
        payload.append("name", name);
        payload.append("phone", phone);
        payload.append("tempPassword", demoPassword);
        payload.append("vehicleId", car.id.slice(1));
        payload.append("from", toLocalIso(start));
        payload.append("to", toLocalIso(end));
        payload.append("file", licensePhoto!);
        const result = await tnDriveApi.quickBookingWithFile(payload);
        createdId = String(result.bookingId);
        apiTotal = Number(result.total);
        apiDeposit = Number(result.deposit);
        apiExpiresAt = result.expiresAt;
        guestLicenseUrl = result.licensePhotoUrl;
        const auth = makeBasicAuth(phone, demoPassword),
          user = await tnDriveApi.me(auth);
        loginFromApi(user, demoPassword, auth);
        guestPerson = { ...guestPerson!, id: `u${user.id}` };
      } else if (authHeader) {
        const numericVehicleId = Number(String(car.id).replace(/\D/g, "")) || 1;
        const holdRes = await tnDriveApi.holdBooking(
          authHeader,
          numericVehicleId,
          toLocalIso(start),
          toLocalIso(end),
          voucher.trim()
        );
        createdId = String(holdRes.bookingId);
        apiTotal = Number(holdRes.total ?? total);
        apiDeposit = Number(holdRes.deposit ?? deposit);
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
        people: guestPerson ? [...d.people.filter((x) => x.id !== guestPerson!.id), guestPerson] : d.people,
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
                licensePhoto: guestLicenseUrl,
                status: "pending" as const,
              },
            ]
          : d.kycs,
        bookings: [booking, ...d.bookings],
      }));

      if (guestPerson) {
        alert(
          "Mật khẩu tài khoản mới: " +
            demoPassword +
            "\nVui lòng lưu mật khẩu để đăng nhập và đổi mật khẩu sau khi đăng nhập."
        );
      }
      toast(`Đã tạo đơn giữ chỗ #${createdId}. Hoàn tất tiền cọc trong ${db.settings.holdMinutes} phút.`);
      router.push("/customer/thanh-toan-coc?don=" + booking.id);
    } catch (err: any) {
      showFormError(err?.message || "Không thể giữ chỗ xe trên hệ thống.");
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
        <Notice>
          Đặt nhanh sẽ tạo tài khoản nếu số điện thoại chưa đăng ký. Vui lòng lưu mật khẩu được cấp và hoàn tất xác minh hồ sơ.
        </Notice>
      )}
      <form className="booking-layout" onSubmit={handle} onChange={() => formError && setFormError("")} noValidate>
        <div className="panel" ref={formPanelRef}>
          <div className="panel-head">
            <div>
              <h2>Thông tin thuê xe</h2>
              <p>Chọn xe và khung thời gian phù hợp.</p>
            </div>
          </div>
          {formError && <Notice type="error">{formError}</Notice>}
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
              disabled={quick}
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
                  disabled={quick}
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
              <p>{p.phone}</p>
            </div>
          )}
        </div>
        <div className="panel order-summary">
          {car.image?.trim() ? (
            <img src={car.image} alt="Ảnh xe" />
          ) : (
            <div className="vehicle-photo-empty">Chưa có ảnh xe</div>
          )}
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
        </div>
      </form>
    </div>
  );
}