"use client";
import { inform } from "../shared/dialog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { CreditCard, UserRound, CarFront, ArrowLeft, ShieldAlert } from "lucide-react";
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
} from "@/lib/rules";
import { makeBasicAuth, tnDriveApi } from "@/lib/api";

function toInputDateTime(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed) && !/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.slice(0, 16);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

function toLocalIso(val: string): string {
  const input = toInputDateTime(val);
  return input ? `${input}:00` : "";
}

function isValidVnRange(start: string, end: string): boolean {
  const sIso = toLocalIso(start);
  const eIso = toLocalIso(end);
  const s = sIso ? new Date(`${sIso}+07:00`).getTime() : NaN;
  const e = eIso ? new Date(`${eIso}+07:00`).getTime() : NaN;
  return Number.isFinite(s) && Number.isFinite(e) && s > Date.now() && e > s;
}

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
  const [vehicleId, setVehicleId] = useState(""),
    [start, setStart] = useState(futureHours(24)),
    [end, setEnd] = useState(futureHours(72)),
    [service, setService] = useState<"self" | "driver">("self"),
    [extras, setExtras] = useState<string[]>([]),
    [voucher, setVoucher] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [realIds, setRealIds] = useState<string[]>([]),
    [checkedBranches, setCheckedBranches] = useState<string[]>([]),
    [loadedApi, setLoadedApi] = useState(false),
    [checking, setChecking] = useState(false),
    [checkError, setCheckError] = useState(""),
    [formError, setFormError] = useState("");

  function showFormError(msg: string) {
    setFormError(msg);
    formPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    const rawId = (queryParam("xe") || "").trim();
    if (rawId) setVehicleId(/^\d+$/.test(rawId) ? `v${rawId}` : rawId);

    const parsedStart = toInputDateTime(queryParam("start") || "");
    const parsedEnd = toInputDateTime(queryParam("end") || "");
    if (parsedStart) setStart(parsedStart);
    if (parsedEnd) setEnd(parsedEnd);
  }, []);

  const range = isValidVnRange(start, end);

  useEffect(() => {
    let live = true;
    setLoadedApi(false);
    setChecking(false);
    setCheckError("");
    setRealIds([]);
    setCheckedBranches([]);
    if (!range) return;

    const targets = db.branches.filter((b) => b.active && /^b\d+$/.test(b.id)).map((b) => Number(b.id.slice(1)));
    if (!targets.length) return;

    setChecking(true);
    Promise.allSettled(targets.map((bid) => tnDriveApi.availableVehicles(bid, toLocalIso(start), toLocalIso(end))))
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
          setCheckError("Không kiểm tra được lịch xe từ máy chủ.");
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
  }, [start, end, range, db.branches]);

  const car = (publicVehicles || []).find((v) => v.id === vehicleId) || (publicVehicles || [])[0];
  const p = db.people.find((x) => x.id === session?.personId && x.role === "customer");
  const kyc = p ? db.kycs.find((k) => k.personId === p.id) : undefined;
  const kycVerified = kyc?.status === "approved";

  const totals = bookingTotal(car.pricePerDay, start, end, service, extras, db.services),
    v = discountFor(db, voucher, car.branchId, totals.raw);
  const total = totals.raw - (v.error ? 0 : v.discount),
    deposit = Math.round((total * (db.settings.depositPercent ?? 30)) / 100),
    balance = total - deposit;
  const free = range && loadedApi && realIds.includes(car.id);
  useEffect(() => {
    const code = sessionStorage.getItem("tn-promo");
    if (!quick && code && !voucher && !discountFor(db, code, car.branchId, totals.raw).error) {
      setVoucher(code);
      sessionStorage.removeItem("tn-promo");
    }
  }, [quick, db.vouchers, car.branchId, totals.raw]);
  const submitDisabled = submitting || checking || !free || (!!voucher && !!v.error);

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
        expiresAt: apiExpiresAt,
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
      toast(`Đã tạo đơn giữ chỗ #${createdId}. Hoàn tất tiền cọc trong ${db.settings.holdMinutes} phút.`);
      router.push("/customer/thanh-toan-coc?don=" + encodeURIComponent(booking.id));
    } catch (err) {
      showFormError((err as { message?: string } | null)?.message || "Không thể giữ chỗ xe trên hệ thống.");
    } finally {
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
            <Link href="/customer/tim-xe" className="btn btn-secondary">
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
              <p>Chọn xe và khung thời gian phù hợp.</p>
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
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
            </label>
            <label className="field">
              <span>Thời gian trả xe</span>
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
            </label>
          </div>
          {!range ? (
            <Notice type="warning">Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.</Notice>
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
          <button type="submit" className="btn btn-full" disabled={submitDisabled}>
            <CreditCard size={18} /> {submitting ? "Đang giữ chỗ..." : "Giữ chỗ & thanh toán cọc"}
          </button>
        </div>
      </form>
    </div>
  );
}
