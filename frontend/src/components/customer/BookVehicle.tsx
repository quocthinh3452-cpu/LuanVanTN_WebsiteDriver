"use client";
import { stamp } from "@/lib/shiftAttendance";
import { inform } from "../shared/dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { CreditCard, UserRound, CarFront, ArrowLeft, ShieldAlert } from "lucide-react";
import type { Booking, Person } from "@/lib/types";
import { useStore } from "../shared/Store";
import { CustomerFees } from "./CustomerFees";
import { Heading, Panel, Field, Upload, Notice } from "../shared/UI";
import { bookingWindow, toLocalIso } from "@/lib/bookingWindow";
import { useTripDates } from "./useBookingWindow";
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
} from "@/lib/rules";
import { makeBasicAuth, tnDriveApi } from "@/lib/api";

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
  const [vehicleId, setVehicleId] = useState<string | null>(null),
    [extras, setExtras] = useState<string[]>([]),
    [voucher, setVoucher] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [realIds, setRealIds] = useState<string[]>([]),
    [checkedBranches, setCheckedBranches] = useState<string[]>([]),
    [loadedApi, setLoadedApi] = useState(false),
    [checking, setChecking] = useState(false),
    [checkError, setCheckError] = useState(""),
    [formError, setFormError] = useState("");

  const [retryAvailability, setRetryAvailability] = useState(0);
  const holdLock = useRef(false);
  function showFormError(msg: string) {
    setFormError(msg);
    formPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    const rawId = (queryParam("xe") || "").trim();
    const requestedBranch = queryParam("branch");
    const first = publicVehicles?.find((v) => v.branchId === requestedBranch);
    setVehicleId(rawId ? (/^\d+$/.test(rawId) ? `v${rawId}` : rawId) : first?.id || "");
  }, []);

  const car = (publicVehicles || []).find((v) => v.id === vehicleId) || (publicVehicles || [])[0];
  const { start, setStart, end, setEnd, service, setService, windowInfo } =
    useTripDates(db.settings, vehicleId === null ? "" : car.branchId, quick);
  const range = !windowInfo.error;

  useEffect(() => {
    let live = true;
    setLoadedApi(false);
    setChecking(false);
    setCheckError("");
    setRealIds([]);
    setCheckedBranches([]);
    if (!range) return;

    const targets = db.branches
      .filter((b) => b.active && /^b\d+$/.test(b.id) && !bookingWindow(db.settings, b.id, service, start, end).error)
      .map((b) => Number(b.id.slice(1)));
    if (!targets.length) return;

    setChecking(true);
    Promise.allSettled(targets.map((bid) => tnDriveApi.availableVehicles(bid, toLocalIso(start), toLocalIso(end), service === "driver")))
      .then((results) => {
        if (!live) return;
        const ids: string[] = [];
        const okBranches: string[] = [];
        let failed = 0;

        results.forEach((res, idx) => {
          if (res.status === "fulfilled") {
            okBranches.push(`b${targets[idx]}`);
            for (const c of res.value) ids.push(`v${c.id}`);
          } else {
            failed++;
          }
        });

        if (!okBranches.length) {
          const first = results.find((result) => result.status === "rejected");
          setCheckError(first?.status === "rejected" && first.reason instanceof Error
            ? first.reason.message : "Không kiểm tra được lịch xe từ máy chủ.");
          return;
        }
        if (failed > 0) {
          setCheckError("Không kiểm tra được lịch xe tại một số chi nhánh. Vui lòng thử lại.");
        }

        setRealIds(ids);
        setCheckedBranches(okBranches);
        setLoadedApi(true);
        setVehicleId((curr) => curr || ids[0] || "");
      })
      .finally(() => {
        if (live) setChecking(false);
      });

    return () => {
      live = false;
    };
  }, [start, end, range, db.branches, db.settings, service, retryAvailability]);

  const p = db.people.find((x) => x.id === session?.personId && x.role === "customer");
  const kyc = p ? db.kycs.find((k) => k.personId === p.id) : undefined;
  const kycVerified = kyc?.status === "approved";

  const fromVN = start + ":00+07:00", toVN = end + ":00+07:00";
  const totals = start && end && end > start
    ? bookingTotal(car.pricePerDay, fromVN, toVN, service, extras, db.services)
    : { base: 0, addonTotal: 0, raw: 0 };
  const v = discountFor(db, voucher, car.branchId, totals.raw);
  const total = totals.raw - (v.error ? 0 : v.discount),
    deposit = Math.round((total * (db.settings.depositPercent ?? 30)) / 100),
    balance = total - deposit;
  const free = range && loadedApi && realIds.includes(car.id);
  useEffect(() => {
    const code = sessionStorage.getItem("tn-promo");
    if (range && !quick && code && !voucher && !discountFor(db, code, car.branchId, totals.raw).error) {
      setVoucher(code);
      sessionStorage.removeItem("tn-promo");
    }
  }, [range, quick, db.vouchers, car.branchId, totals.raw]);
  // Keep the original form mounted so dates, extras and customer input survive a conflict.
  const alternatives = (publicVehicles || []).filter(v =>
    v.id !== car.id && realIds.includes(v.id) && v.seats >= car.seats
  ).sort((a,b) =>
    Number(b.branchId === car.branchId) - Number(a.branchId === car.branchId)
    || Math.abs(a.seats-car.seats) - Math.abs(b.seats-car.seats)
    || Number(b.name === car.name) - Number(a.name === car.name)
    || Number(b.brand === car.brand) - Number(a.brand === car.brand)
    || Number(b.category === car.category) - Number(a.category === car.category)
    || Math.abs(a.pricePerDay-car.pricePerDay) - Math.abs(b.pricePerDay-car.pricePerDay)
  ).slice(0,3);
  const submitDisabled = submitting || checking || !free || (!!voucher && !!v.error);

  async function handle(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (holdLock.current || checking) return;
    setFormError("");
    const form = e.currentTarget;
    if (!quick && (!p || !authHeader)) {
      toast("Đăng nhập trước khi tạo đơn thuê; hoặc sử dụng Đặt xe nhanh.", "bad");
      router.push("/customer/dang-nhap");
      return;
    }
    const problem = bookingWindow(db.settings, car.branchId, service, start, end).error;
    if (problem) {
      showFormError(problem);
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
    if (
      db.blacklist.some(
        (x) =>
          (x.source === "admin" || x.branchId === car.branchId) &&
          db.people.find((person) => person.id === x.personId)?.phone === phone,
      )
    ) {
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
        password: "",
        role: "customer",
        branchId: car.branchId,
        active: true,
        createdAt: nowValue(),
      };
    }

    holdLock.current = true;
    setSubmitting(true);
    try {
      let createdId = makeId("TND");
      let apiTotal = total;
      let apiDeposit = deposit;
      let apiExpiresAt = new Date(Date.now() + db.settings.holdMinutes * 60000).toISOString();

      if (quick) {
        if (service !== "self" || extras.length || voucher.trim())
          throw Error("Đặt nhanh chỉ hỗ trợ tự lái không kèm dịch vụ hoặc voucher. Đăng nhập để đặt gói khác.");
        const payload = new FormData();
        payload.append("name", name);
        payload.append("phone", phone);
        payload.append("tempPassword", demoPassword);
        payload.append("vehicleId", car.id.replace(/^v/, ""));
        payload.append("from", toLocalIso(start));
        payload.append("to", toLocalIso(end));
        payload.append("file", licensePhoto!);
        const result = await tnDriveApi.quickBookingWithFile(payload);
        createdId = String(result.bookingId);
        apiTotal = Number(result.total);
        apiDeposit = Number(result.deposit);
        apiExpiresAt = result.expiresAt;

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
          voucher.trim(),
          service === "driver",
          extras,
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
        start: new Date(`${toLocalIso(start)}+07:00`).toISOString(),
        end: new Date(`${toLocalIso(end)}+07:00`).toISOString(),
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
        expiresAt: new Date(stamp(apiExpiresAt)).toISOString(),
        status: "holding",
      };

      mutate((d) => ({
        ...d,
        people: guestPerson ? [...d.people.filter((x) => x.id !== guestPerson!.id), guestPerson] : d.people,
        kycs: guestPerson ? d.kycs.filter((x) => x.personId !== guestPerson!.id) : d.kycs,
        bookings: [booking, ...d.bookings],
      }));

      if (guestPerson) {
        await inform(
          "Mật khẩu tài khoản mới: " +
            demoPassword +
            "\nVui lòng lưu mật khẩu để đăng nhập và đổi mật khẩu sau khi đăng nhập.",
        );
      }
      toast(`Đã tạo đơn giữ chỗ #${createdId}. Vui lòng hoàn tất tiền cọc trước khi hết giờ.`);
      router.push("/customer/thanh-toan-coc?don=" + encodeURIComponent(booking.id));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không thể giữ chỗ xe trên hệ thống.";
      if (/lịch giữ xe|trùng lịch|không khả dụng|đang bảo dưỡng|đang vệ sinh/i.test(message)) {
        setRealIds([]);
        setRetryAvailability(n => n+1);
        showFormError("Xe vừa được giữ hoặc không còn trống. Bạn có thể chọn xe khác bên dưới mà không cần nhập lại ngày giờ.");
      } else showFormError(message);
    } finally {
      holdLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow={quick ? "KHÁCH VÃNG LAI" : "BƯỚC 1 / 2"}
        title={quick ? "Đặt xe nhanh không cần tài khoản" : "Đặt xe & chọn dịch vụ"}
        desc="Tạm giữ xe trong thời gian giới hạn và thanh toán tiền cọc."
        actions={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href={`/customer/tim-xe?${new URLSearchParams({ branch: car.branchId, service, start, end })}`} className="btn btn-secondary">
              <ArrowLeft size={16} /> Chọn xe khác
            </Link>
            <button type="submit" form="booking-form" className="btn" disabled={submitDisabled}>
              <CreditCard size={18} /> {submitting ? "Đang giữ chỗ..." : "Giữ chỗ & thanh toán cọc"}
            </button>
          </div>
        }
      />

      {!quick && p && !kycVerified && (
        <Notice type="warning">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <span>
              <ShieldAlert size={16} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
              <b>Tài khoản chưa hoàn tất xác thực KYC:</b> Bạn vẫn có thể đặt đơn và thanh toán cọc giữ xe ngay, sau
              đó hệ thống sẽ chuyển sang trang xác thực CCCD &amp; GPLX để chi nhánh duyệt trước khi nhận xe.
            </span>
            <Link href="/customer/ho-so-kyc" className="btn btn-secondary">
              Xác thực KYC ngay
            </Link>
          </div>
        </Notice>
      )}

      {quick && (
        <Notice>
          Đặt nhanh sẽ tạo tài khoản nếu số điện thoại chưa đăng ký. Vui lòng lưu mật khẩu được cấp và hoàn tất xác
          minh hồ sơ.
        </Notice>
      )}
      <form
        id="booking-form"
        className="booking-layout"
        onSubmit={handle}
        onChange={() => formError && setFormError("")}
        noValidate
      >
        <div className="panel" ref={formPanelRef}>
          <div className="panel-head">
            <div>
              <h2>Thông tin thuê xe</h2>
              <p>{windowInfo.hint}</p>
            </div>
          </div>
          {formError && <Notice type="error">{formError}</Notice>}
          <label className="field">
            <span>Phương tiện</span>
            <select value={car.id} onChange={(e) => setVehicleId(e.target.value)}>
              {(publicVehicles || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.plate}
                  {loadedApi && range && checkedBranches.includes(c.branchId) && !realIds.includes(c.id)
                    ? " (Không trống trong lịch này)"
                    : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label className="field">
              <span>Thời gian nhận xe</span>
              <input type="datetime-local" min={windowInfo.minStart} value={start} onChange={(e) => setStart(e.target.value)} required />
            </label>
            <label className="field">
              <span>Thời gian trả xe</span>
              <input type="datetime-local" min={windowInfo.minEnd} value={end} onChange={(e) => setEnd(e.target.value)} required />
            </label>
          </div>
          {!range ? (
            <Notice type="warning">{windowInfo.error}</Notice>
          ) : checking ? (
            <Notice>Đang kiểm tra lịch xe...</Notice>
          ) : free ? (
            <Notice type="success">Xe khả dụng trong khoảng thời gian này.</Notice>
          ) : loadedApi ? (
            <Notice type="warning">
              Xe đã chọn không trống trong khoảng thời gian này. Vui lòng đổi thời gian hoặc chọn xe khác.
            </Notice>
          ) : !checkError ? (
            <Notice>Đang chờ tải danh sách chi nhánh...</Notice>
          ) : null}
          {checkError && <Notice type="error">{checkError}</Notice>}
          {range && !checking && !free && (loadedApi || checkError) && (
            <div style={{ display: "grid", gap: 10, margin: "12px 0" }}>
              {alternatives.length > 0 && <b>Xe trống cùng lịch thuê</b>}
              {alternatives.map(v => (
                <button key={v.id} type="button" className="btn btn-secondary"
                  style={{ whiteSpace: "normal", textAlign: "left", height: "auto" }}
                  onClick={() => {
                    setVehicleId(v.id);
                    setFormError("");
                    const url = new URL(window.location.href);
                    Object.entries({ xe:v.id, branch:v.branchId, start, end, service }).forEach(([k,val]) => url.searchParams.set(k,val));
                    window.history.replaceState(window.history.state,"",url);
                  }}>
                  {v.name} · {v.seats} chỗ · {db.branches.find(b=>b.id===v.branchId)?.name} · {money(v.pricePerDay)}/ngày
                </button>
              ))}
              <button type="button" className="btn btn-secondary" onClick={() => {
                setFormError(""); setRetryAvailability(n=>n+1);
              }}>Kiểm tra lại</button>
              <Link href={`/customer/tim-xe?${new URLSearchParams({branch:car.branchId,start,end,service})}`}>Xem thêm xe cùng lịch</Link>
            </div>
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
            {(db.services || []).map(({ name, price, unit }) => (
              <label key={name}>
                <input
                  type="checkbox"
                  disabled={quick}
                  checked={extras.includes(String(name))}
                  onChange={(e) =>
                    setExtras((arr) => (e.target.checked ? [...arr, String(name)] : arr.filter((x) => x !== name)))
                  }
                />
                {name}{" "}
                <small>
                  (+{money(Number(price))}/{unit === "ngay" ? "ngày" : unit === "gio" ? "giờ" : "lần"})
                </small>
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
            <b>{start && end && end > start ? days(fromVN, toVN) + " ngày" : "—"}</b>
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
              disabled={quick}
              placeholder="Nhập mã hoặc chọn bên dưới"
            />
          </label>
          {!quick && (
            <details open>
              <summary>Ưu đãi tại chi nhánh</summary>
              {db.vouchers
                .filter(
                  (x) =>
                    x.active &&
                    (x.scope === "global" || x.branchId === car.branchId) &&
                    x.used < x.quota &&
                    Date.parse(x.start) <= Date.now() &&
                    Date.parse(x.end) >= Date.now(),
                )
                .map((x) => (
                  <div className="summary-item" key={x.id}>
                    <span>
                      <b>{x.code}</b> · Giảm {x.type === "percent" ? x.value + "%" : money(x.value)}
                      {x.maxDiscount != null ? " tối đa " + money(x.maxDiscount) : ""}
                      <br />
                      Đơn từ {money(x.minSpend)}
                    </span>
                    <button
                      className="btn btn-secondary"
                      type="button"
                      disabled={totals.raw < x.minSpend}
                      onClick={() => setVoucher(x.code === voucher ? "" : x.code)}
                    >
                      {voucher === x.code ? "Bỏ mã" : "Nhận và áp dụng"}
                    </button>
                  </div>
                ))}
              <small>Mã được giữ khi tạo đơn thành công, tùy số lượt còn lại.</small>
            </details>
          )}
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
            <span>Cọc {db.settings.depositPercent}%</span>
            <b>{money(deposit)}</b>
          </div>
          <div className="summary-item">
            <span>Thu tại bãi</span>
            <b>{money(balance)}</b>
          </div>
          <CustomerFees branchId={car.branchId} />
          <button type="submit" className="btn btn-full" disabled={submitDisabled}>
            <CreditCard size={18} /> {submitting ? "Đang giữ chỗ..." : "Giữ chỗ & thanh toán cọc"}
          </button>
        </div>
      </form>
    </div>
  );
}
