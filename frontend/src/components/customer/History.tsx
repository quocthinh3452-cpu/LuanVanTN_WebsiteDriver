"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useMemo } from "react";
import { Plus, ChevronLeft, ChevronRight, ShieldAlert, BellRing } from "lucide-react";
import type { Booking } from "@/lib/types";
import { useStore } from "../shared/Store";
import {
  Heading,
  Panel,
  Button,
  Notice,
  DataTable,
  BookingBadge,
  Pill,
  ActionIcon,
  Modal,
} from "../shared/UI";
import { downloadText } from "../shared/helpers";
import { dt, money, nowValue, netRental } from "@/lib/rules";
import { apiFetch, tnDriveApi } from "@/lib/api";

const ORDERS_PER_PAGE = 5;
// Khớp với app.booking.no-show-grace-minutes trong application.yml
const NO_SHOW_GRACE_MINUTES = 120;

type PaymentNotice = {
  state: "success" | "failed" | "invalid_signature";
  bookingId: string;
  txnRef: string;
  code: string;
};

function getVnpayFailureMessage(code: string): string {
  switch (code) {
    case "24":
      return "Bạn đã hủy giao dịch thanh toán trên cổng VNPay.";
    case "11":
      return "Đã hết thời gian chờ thanh toán VNPay.";
    case "13":
      return "Nhập sai mật khẩu xác thực giao dịch (OTP).";
    case "51":
      return "Tài khoản không đủ số dư để thực hiện giao dịch.";
    case "09":
      return "Thẻ/tài khoản chưa đăng ký dịch vụ Internet Banking.";
    case "10":
      return "Xác thực thông tin thẻ/tài khoản không đúng quá số lần quy định.";
    case "12":
      return "Thẻ/tài khoản của bạn đang bị khóa.";
    case "65":
      return "Tài khoản đã vượt quá hạn mức giao dịch trong ngày.";
    case "75":
      return "Ngân hàng thanh toán đang bảo trì.";
    default:
      return code
        ? `Giao dịch chưa hoàn tất (mã phản hồi VNPay: ${code}).`
        : "Giao dịch thanh toán VNPay chưa hoàn tất.";
  }
}

function formatRemaining(ms: number): string {
  const totalMins = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  if (h <= 0) return `${m} phút`;
  return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
}

export function History() {
  const { db, session, authHeader, toast, mutate } = useStore(),
    router = useRouter();
  const [detailId, setDetailId] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed" | "cancelled">("all");
  const [page, setPage] = useState(1);
  const [paymentNotice, setPaymentNotice] = useState<PaymentNotice | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  // Đọc kết quả chuyển hướng từ VNPay Sandbox về /customer/don-thue?payment=...
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const rawPayment = params.get("payment");
    if (!rawPayment) return;

    const state: PaymentNotice["state"] =
      rawPayment === "success"
        ? "success"
        : rawPayment === "invalid_signature"
          ? "invalid_signature"
          : "failed";
    const bookingId = params.get("bookingId") || "";
    const txnRef = params.get("txnRef") || "";
    const code = params.get("code") || "";

    setPaymentNotice({ state, bookingId, txnRef, code });

    if (state === "success") {
      toast(
        bookingId
          ? `Thanh toán đặt cọc VNPay thành công cho đơn #${bookingId}.`
          : "Thanh toán đặt cọc VNPay thành công.",
      );
    } else if (state === "invalid_signature") {
      toast("Chữ ký phản hồi VNPay không hợp lệ. Giao dịch không được ghi nhận.", "bad");
    } else {
      toast(
        bookingId
          ? `Thanh toán đặt cọc VNPay chưa hoàn tất cho đơn #${bookingId}.`
          : "Thanh toán đặt cọc VNPay chưa hoàn tất.",
        "bad",
      );
    }

    window.history.replaceState({}, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!authHeader || !session?.personId) return;
    let live = true;

    const loadDetails = () => {
      tnDriveApi
        .myBookingDetails(authHeader)
        .then((rows) => {
          if (!live || !Array.isArray(rows)) return;
          const statusMap: Record<string, Booking["status"]> = {
            cho_coc: "holding",
            da_coc: "deposited",
            da_xac_nhan: "kyc-approved",
            dang_thue: "rented",
            hoan_thanh: "completed",
            da_huy: "cancelled",
          };

          mutate((prev) => {
            const me = prev.people.find((p) => p.id === session.personId);
            const nextVehicles = [...prev.vehicles];
            const fallbackCar = nextVehicles[0];

            const apiBookings: Booking[] = rows.map((r: any) => {
              const bookingId = String(r.id);
              const vehicleId = `v${r.vehicleId}`;
              const oldBooking = prev.bookings.find((b) => b.id === bookingId);

              if (fallbackCar && !nextVehicles.some((v) => v.id === vehicleId)) {
                nextVehicles.unshift({
                  ...fallbackCar,
                  id: vehicleId,
                  name: r.vehicleName || fallbackCar.name,
                  plate: r.plate || fallbackCar.plate,
                  branchId: r.branchId ? `b${r.branchId}` : fallbackCar.branchId,
                });
              }

              const mappedStatus = statusMap[r.status] || "holding";
              const total = Number(r.total || 0);
              const deposit = Number(r.deposit || 0);
              const fineState = r.fineReviewStatus || oldBooking?.fineReview?.state || "chua_ra_soat";

              return {
                ...oldBooking,
                id: bookingId,
                contractBody: r.contractBody,
                invoiceNo: r.invoiceNo,
                invoiceTotal: r.invoiceTotal,
                rating: r.rating,
                reviewComment: r.reviewComment,
                managerReply: r.managerReply,
                paidDeposit: Number(r.paidDeposit || 0),
                paidBalance: Number(r.paidBalance || 0),
                paidExtra: Number(r.paidExtra || 0),
                paidRefund: Number(r.paidRefund || 0),
                vehicleId,
                personId: session.personId,
                name: me?.name || oldBooking?.name || "Khách hàng",
                phone: me?.phone || oldBooking?.phone || "",
                start: r.startAt ? new Date(r.startAt).toISOString() : oldBooking?.start || nowValue(),
                end: r.endAt ? new Date(r.endAt).toISOString() : oldBooking?.end || nowValue(),
                service: r.service === "co_tai_xe" ? "driver" : "self",
                addons: oldBooking?.addons || [],
                voucher: oldBooking?.voucher || "",
                base: Number(r.baseAmount ?? total),
                addonTotal: Number(r.addonAmount || 0),
                discount: Number(r.discountAmount || 0),
                total,
                deposit,
                balance: Math.max(0, total - deposit),
                createdAt: r.createdAt
                  ? new Date(r.createdAt).toISOString()
                  : oldBooking?.createdAt || nowValue(),
                expiresAt: r.expiresAt
                  ? new Date(r.expiresAt).toISOString()
                  : oldBooking?.expiresAt || nowValue(),
                status: mappedStatus,
                forfeitedDeposit:
                  mappedStatus === "cancelled"
                    ? Math.max(0, Number(r.paidDeposit || 0) - Number(r.paidRefund || 0))
                    : oldBooking?.forfeitedDeposit,
                reviewId: r.rating != null ? `RV-${bookingId}` : oldBooking?.reviewId,
                fineReview:
                  mappedStatus === "completed"
                    ? {
                        state: fineState,
                        note:
                          r.fineReviewNote ||
                          oldBooking?.fineReview?.note ||
                          (fineState === "ket_thuc_theo_doi"
                            ? "Chi nhánh đã kết thúc theo dõi hậu kiểm phạt nguội."
                            : "Đơn đã hoàn thành; chi nhánh đang theo dõi hậu kiểm phạt nguội."),
                        staffCheckoutAt: oldBooking?.fineReview?.staffCheckoutAt || nowValue(),
                        startedAt: r.fineReviewStartedAt
                          ? new Date(r.fineReviewStartedAt).toISOString()
                          : oldBooking?.fineReview?.startedAt || nowValue(),
                        resolvedAt: r.fineReviewResolvedAt
                          ? new Date(r.fineReviewResolvedAt).toISOString()
                          : undefined,
                      }
                    : oldBooking?.fineReview,
              };
            });

            const localOnly = prev.bookings.filter(
              (b) => b.personId !== session.personId && !apiBookings.some((a) => a.id === b.id),
            );
            return {
              ...prev,
              vehicles: nextVehicles,
              bookings: [...apiBookings, ...localOnly],
            };
          });
        })
        .catch(() => {});
    };

    loadDetails();
    const timer = setInterval(loadDetails, 15000);
    window.addEventListener("focus", loadDetails);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", loadDetails);
    };
  }, [authHeader, session?.personId]);

  const mine = useMemo(
    () => db.bookings.filter((b) => b.personId === session?.personId),
    [db.bookings, session?.personId],
  );

  const pickupReminders = useMemo(() => {
    const HOUR_MS = 60 * 60 * 1000;
    return mine
      .filter((b) => ["deposited", "kyc-approved"].includes(b.status))
      .map((b) => ({ b, diffMs: new Date(b.start).getTime() - nowMs }))
      .filter(({ diffMs }) => !Number.isNaN(diffMs) && diffMs <= 24 * HOUR_MS)
      .sort((a, b) => a.diffMs - b.diffMs);
  }, [mine, nowMs]);

  const kyc = session?.personId ? db.kycs.find((k) => k.personId === session.personId) : undefined;
  const needsKycSubmit = !kyc || (kyc.status !== "approved" && kyc.status !== "pending");
  const hasDepositedAwaitingKyc = needsKycSubmit && mine.some((b) => b.status === "deposited");

  const filteredMine = useMemo(() => {
    if (statusFilter === "active") {
      return mine.filter((b) => ["holding", "deposited", "kyc-approved", "rented"].includes(b.status));
    }
    if (statusFilter === "completed") {
      return mine.filter((b) => b.status === "completed");
    }
    if (statusFilter === "cancelled") {
      return mine.filter((b) => b.status === "cancelled");
    }
    return mine;
  }, [mine, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredMine.length / ORDERS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedMine = filteredMine.slice((safePage - 1) * ORDERS_PER_PAGE, safePage * ORDERS_PER_PAGE);

  const detail = mine.find((b) => b.id === detailId);
  const cancelBooking = mine.find((b) => b.id === cancelId);
  const canCancel = (b: Booking) => ["deposited", "kyc-approved"].includes(b.status);

  function contract(b: Booking) {
    if (b.contractBody) downloadText("hop-dong-" + b.id + ".docx", b.contractBody);
  }

  async function confirmCancel() {
    if (!cancelBooking) return;
    setCancelling(true);
    try {
      if (authHeader && /^\d+$/.test(cancelBooking.id)) {
        await tnDriveApi.cancelBooking(authHeader, Number(cancelBooking.id));
      }
      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === cancelBooking.id
            ? {
                ...x,
                status: "cancelled" as const,
                refund: 0,
                forfeitedDeposit: x.deposit,
                cancelledAt: nowValue(),
              }
            : x,
        ),
      }));
      toast("Đã hủy đơn thuê. Theo hợp đồng, tiền cọc bị mất 100%.", "bad");
      setCancelId(null);
    } catch (err: any) {
      toast(err?.message || "Không thể hủy đơn.", "bad");
    } finally {
      setCancelling(false);
    }
  }

  const graceMs = NO_SHOW_GRACE_MINUTES * 60 * 1000;

  return (
    <div className="container public-page">
      {detail && <TripDetails key={detail.id} b={detail} close={() => setDetailId("")} />}
      <Heading
        eyebrow="TÀI KHOẢN"
        title="Đơn thuê của tôi"
        desc={`Theo dõi tiền cọc, số còn lại và các trạng thái của từng chuyến đi (${ORDERS_PER_PAGE} đơn/trang).`}
        actions={
          session ? (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="btn btn-secondary" href="/customer/ho-so-kyc">
                Hồ sơ KYC
              </Link>
              <Link className="btn" href="/customer/tim-xe">
                <Plus size={17} /> Đặt xe mới
              </Link>
            </div>
          ) : (
            <Link className="btn" href="/customer/dang-nhap">
              Đăng nhập
            </Link>
          )
        }
      />

      {paymentNotice && (
        <div
          role={paymentNotice.state === "success" ? "status" : "alert"}
          style={{
            marginBottom: 16,
            padding: "14px 16px",
            borderRadius: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            fontSize: 14,
            background:
              paymentNotice.state === "success"
                ? "#f0fdf4"
                : paymentNotice.state === "invalid_signature"
                  ? "#fef2f2"
                  : "#fffbeb",
            color:
              paymentNotice.state === "success"
                ? "#166534"
                : paymentNotice.state === "invalid_signature"
                  ? "#991b1b"
                  : "#92400e",
            border: `1px solid ${
              paymentNotice.state === "success"
                ? "#bbf7d0"
                : paymentNotice.state === "invalid_signature"
                  ? "#fecaca"
                  : "#fde68a"
            }`,
          }}
        >
          <div>
            <b>
              {paymentNotice.state === "success"
                ? `Thanh toán đặt cọc VNPay thành công${paymentNotice.bookingId ? ` · Đơn #${paymentNotice.bookingId}` : ""}`
                : paymentNotice.state === "invalid_signature"
                  ? "Cảnh báo bảo mật: Chữ ký phản hồi VNPay không hợp lệ"
                  : `Thanh toán đặt cọc VNPay chưa hoàn tất${paymentNotice.bookingId ? ` · Đơn #${paymentNotice.bookingId}` : ""}`}
            </b>
            <div style={{ marginTop: 4 }}>
              {paymentNotice.state === "success" ? (
                <>
                  Hệ thống đã xác thực chữ ký và cập nhật trạng thái đơn thuê.
                  {paymentNotice.txnRef ? ` Mã giao dịch: ${paymentNotice.txnRef}.` : ""}
                </>
              ) : paymentNotice.state === "invalid_signature" ? (
                "Dữ liệu phản hồi không khớp chữ ký HMAC-SHA512 nên hệ thống không cập nhật trạng thái đơn thuê."
              ) : (
                <>
                  {getVnpayFailureMessage(paymentNotice.code)} Đơn vẫn giữ chỗ trong thời hạn còn lại để bạn
                  thử thanh toán lại.
                </>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {paymentNotice.state === "failed" && paymentNotice.bookingId && (
              <Link
                className="btn"
                href={`/customer/thanh-toan-coc?don=${encodeURIComponent(paymentNotice.bookingId)}`}
              >
                Thanh toán lại
              </Link>
            )}
            <Button secondary onClick={() => setPaymentNotice(null)}>
              Đóng
            </Button>
          </div>
        </div>
      )}

      {session && pickupReminders.length > 0 && (
        <Notice type="warning">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {pickupReminders.map(({ b, diffMs }) => {
              const carName = db.vehicles.find((v) => v.id === b.vehicleId)?.name || "xe đã đặt";
              if (diffMs <= -graceMs) {
                return (
                  <div key={b.id}>
                    <BellRing size={15} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
                    <b>
                      Đơn #{b.id} ({carName}) đã quá thời hạn ân hạn nhận xe ({dt(b.start)}).
                    </b>{" "}
                    Hệ thống đang xử lý tự động hủy đơn (No-show), giữ 100% tiền cọc và giải phóng xe.
                  </div>
                );
              }
              if (diffMs <= 0) {
                const leftBeforeCancel = graceMs + diffMs;
                return (
                  <div key={b.id}>
                    <BellRing size={15} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
                    <b>
                      Đơn #{b.id} ({carName}) đã quá giờ hẹn nhận xe ({dt(b.start)})!
                    </b>{" "}
                    Vui lòng liên hệ / đến chi nhánh ngay — còn khoảng{" "}
                    <b>{formatRemaining(leftBeforeCancel)}</b> trước khi hệ thống tự động hủy (No-show) và
                    giữ 100% tiền cọc.
                  </div>
                );
              }
              return (
                <div key={b.id}>
                  <BellRing size={15} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
                  <b>Sắp đến giờ nhận xe:</b> Đơn <b>#{b.id}</b> ({carName}) hẹn nhận lúc{" "}
                  <b>{dt(b.start)}</b> (còn khoảng <b>{formatRemaining(diffMs)}</b>). Vui lòng đến chi nhánh
                  đúng giờ
                  {b.status === "deposited" ? " và đảm bảo đã hoàn tất/được duyệt hồ sơ KYC." : "."}
                </div>
              );
            })}
          </div>
        </Notice>
      )}

      {session && hasDepositedAwaitingKyc && (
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
              <b>Bạn có đơn đã đặt cọc nhưng chưa hoàn tất xác thực KYC!</b> Vui lòng tải lên CCCD &amp; GPLX
              để chi nhánh phê duyệt trước giờ nhận xe.
            </span>
            <Link className="btn" href="/customer/ho-so-kyc">
              Xác thực KYC ngay
            </Link>
          </div>
        </Notice>
      )}

      {!session ? (
        <Panel>
          <Notice type="warning">Đăng nhập để xem lịch sử đơn.</Notice>
        </Panel>
      ) : (
        <>
          <Panel
            title={`Lịch sử đơn thuê (${filteredMine.length}${statusFilter !== "all" ? ` / ${mine.length}` : ""})`}
          >
            <div className="choice-row" style={{ marginBottom: 14 }}>
              {[
                { key: "all", label: `Tất cả (${mine.length})` },
                {
                  key: "active",
                  label: `Đang xử lý / thuê (${
                    mine.filter((b) => ["holding", "deposited", "kyc-approved", "rented"].includes(b.status))
                      .length
                  })`,
                },
                {
                  key: "completed",
                  label: `Hoàn thành (${mine.filter((b) => b.status === "completed").length})`,
                },
                {
                  key: "cancelled",
                  label: `Đã hủy (${mine.filter((b) => b.status === "cancelled").length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`choice ${statusFilter === tab.key ? "active" : ""}`}
                  onClick={() => setStatusFilter(tab.key as typeof statusFilter)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Notice type="warning">
              Khách chỉ được hủy đơn khi đã đặt cọc nhưng chưa nhận xe. Khi xác nhận hủy, hệ thống ghi nhận{" "}
              <b>mất 100% tiền cọc</b> theo hợp đồng. Trường hợp quá giờ nhận xe trên{" "}
              <b>{NO_SHOW_GRACE_MINUTES / 60} tiếng</b> mà không đến nhận (No-show), hệ thống sẽ tự động hủy
              đơn, giữ cọc và giải phóng xe cho khách khác đặt.
            </Notice>

            <DataTable
              headers={[
                "Mã đơn / xe",
                "Lịch nhận – trả",
                "Tổng tiền",
                "Đã cọc",
                "Còn phải trả",
                "Trạng thái",
                "Thao tác",
              ]}
              rows={pagedMine.map((b) => [
                <div key={b.id}>
                  <b>#{b.id}</b>
                  <div>{db.vehicles.find((v) => v.id === b.vehicleId)?.name}</div>
                </div>,
                <div key={b.id}>
                  {dt(b.start)}
                  <br />
                  {dt(b.end)}
                </div>,
                money(b.total),
                money(b.paidDeposit ?? 0),
                money(
                  b.status === "cancelled"
                    ? 0
                    : Math.max(0, b.total - (b.paidDeposit || 0) - (b.paidBalance || 0)),
                ),
                <BookingBadge key={b.id} booking={b} />,
                <div className="row-actions" key={b.id}>
                  {b.status === "deposited" &&
                    (needsKycSubmit ||
                      !kyc?.expiresAt ||
                      Date.parse(kyc.expiresAt + "T23:59:59") < Date.parse(b.end)) && (
                      <Button onClick={() => router.push("/customer/ho-so-kyc")}>Xác thực KYC</Button>
                    )}
                  {b.status === "completed" && b.fineReview?.state === "dang_theo_doi" && (
                    <Pill tone="orange">Hậu kiểm đang theo dõi</Pill>
                  )}
                  {b.status === "completed" && b.fineReview?.state === "phat_hien_vi_pham" && (
                    <Pill tone="orange">Phát hiện phạt nguội</Pill>
                  )}
                  {b.status === "completed" &&
                    ["ket_thuc_theo_doi", "da_xu_ly"].includes(b.fineReview?.state || "") && (
                      <Pill tone="green">Đã kết thúc hậu kiểm</Pill>
                    )}
                  {b.status === "holding" && (
                    <ActionIcon
                      action="check"
                      label="Thanh toán cọc"
                      onClick={() => router.push("/customer/thanh-toan-coc?don=" + b.id)}
                    />
                  )}
                  {canCancel(b) && (
                    <ActionIcon
                      action="cancel"
                      destructive
                      label="Hủy đơn (mất 100% cọc theo hợp đồng)"
                      onClick={() => setCancelId(b.id)}
                    />
                  )}
                  <Button secondary onClick={() => setDetailId(b.id)}>
                    Chi tiết & đánh giá
                  </Button>
                  {b.contractBody && (
                    <ActionIcon action="download" label="Tải hợp đồng" onClick={() => contract(b)} />
                  )}
                  {b.status === "cancelled" && !!b.forfeitedDeposit && (
                    <span className="muted">Mất cọc {money(b.forfeitedDeposit)}</span>
                  )}
                </div>,
              ])}
            />

            {filteredMine.length > ORDERS_PER_PAGE && (
              <div className="tnd-pagination" role="navigation" aria-label="Phân trang đơn thuê">
                <span className="tnd-page-info">
                  Hiển thị{" "}
                  <b>
                    {(safePage - 1) * ORDERS_PER_PAGE + 1}–
                    {Math.min(safePage * ORDERS_PER_PAGE, filteredMine.length)}
                  </b>{" "}
                  trên tổng <b>{filteredMine.length}</b> đơn thuê
                </span>
                <div className="tnd-page-controls">
                  <button
                    type="button"
                    className="tnd-page-btn"
                    disabled={safePage <= 1}
                    onClick={() => setPage(safePage - 1)}
                  >
                    <ChevronLeft size={16} /> Trước
                  </button>
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const p = idx + 1;
                    return (
                      <button
                        key={p}
                        type="button"
                        className={`tnd-page-num ${p === safePage ? "active" : ""}`}
                        onClick={() => setPage(p)}
                      >
                        {p}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    className="tnd-page-btn"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(safePage + 1)}
                  >
                    Sau <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </Panel>

          {cancelBooking && (
            <Modal title="Xác nhận hủy đơn thuê" onClose={() => setCancelId(null)}>
              <div className="modal-body">
                <Notice type="warning">
                  Nếu tiếp tục hủy đơn <b>#{cancelBooking.id}</b>, bạn sẽ{" "}
                  <b>mất 100% tiền cọc {money(cancelBooking.deposit)}</b> theo điều khoản hợp đồng.
                </Notice>
                <p>Thao tác này chỉ áp dụng khi đơn đã đặt cọc nhưng chưa nhận xe.</p>
                <div className="form-actions">
                  <Button secondary onClick={() => setCancelId(null)}>
                    Quay lại
                  </Button>
                  <Button disabled={cancelling} onClick={confirmCancel}>
                    {cancelling ? "Đang hủy..." : "Xác nhận hủy đơn"}
                  </Button>
                </div>
              </div>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}

type Review = {
  bookingId: number;
  customerName: string;
  rating: number;
  comment: string;
  managerReply: string;
  images: string[];
};
function TripDetails({ b, close }: { b: Booking; close: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [state, setState] = useState("Đang tải đánh giá…");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState("Đang tải đánh giá…");
    apiFetch<Review[]>("/api/public/vehicles/" + b.vehicleId.replace(/^v/, "") + "/reviews", {
      signal: ctrl.signal,
      cache: "no-store",
    })
      .then((data) => {
        if (!ctrl.signal.aborted) {
          if (!Array.isArray(data)) throw Error();
          setReviews(data);
          setState("");
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setState("Chưa tải được đánh giá.");
      });
    return () => ctrl.abort();
  }, [b.vehicleId, retry]);
  const mine = reviews.find((x) => String(x.bookingId) === b.id);
  const others = reviews.filter((x) => String(x.bookingId) !== b.id);
  const { db } = useStore();
  const car = db.vehicles.find((v) => v.id === b.vehicleId);
  const lines = [
    "Xe: " + (car ? car.name + " · " + car.plate : b.vehicleId),
    "Hình thức: " + (b.service === "driver" ? "Có tài xế" : "Tự lái"),
    "Khách thuê: " + b.name,
    "Nhận: " + dt(b.start),
    "Trả: " + dt(b.end),
    "Tiền xe: " + money(b.base),
    "Dịch vụ và tài xế: " + money(b.addonTotal),
    "Giảm giá: " + money(b.discount),
    "Giá thuê: " + money(b.total),
    "Cọc đã thu: " + money(b.paidDeposit ?? 0),
    "Thu khi giao: " + money(b.paidBalance ?? 0),
    "Phụ phí: " + money(b.paidExtra ?? 0),
    "Hoàn: " + money(b.paidRefund ?? 0),
    ...(b.invoiceNo ? ["Tổng hóa đơn: " + money(b.invoiceTotal ?? b.total)] : []),
    "Thực thu: " + money(netRental(b)),
    "Chưa gồm phạt nguội sau chuyến.",
  ];
  function card(x: Review, title: string) {
    return (
      <article
        key={x.bookingId}
        style={{
          background: "#f4f8ff",
          padding: 16,
          borderRadius: 12,
          margin: "14px 0",
          overflowWrap: "anywhere",
          whiteSpace: "pre-wrap",
        }}
      >
        <b>
          {title} · {x.rating}/5 ★
        </b>
        <p>{x.comment}</p>
        {x.images
          ?.filter((url) => url.startsWith("https://"))
          .map((url, i) => (
            <a key={i} target="_blank" rel="noopener noreferrer" href={url}>
              <img width="80" loading="lazy" src={url} alt="Ảnh chuyến đi" />
            </a>
          ))}
        {x.managerReply && (
          <p>
            <b>Chi nhánh</b> · {x.managerReply}
          </p>
        )}
      </article>
    );
  }
  return (
    <Modal title={"Đơn thuê #" + b.id} onClose={close}>
      <h3>{b.invoiceNo ? "Hóa đơn " + b.invoiceNo : "Chi tiết thanh toán"}</h3>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,230px),1fr))",
          gap: 10,
          background: "#f4f8ff",
          padding: 16,
          borderRadius: 12,
          margin: "14px 0",
          overflowWrap: "anywhere",
        }}
      >
        {lines.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      {b.invoiceNo ? (
        <Button
          onClick={() =>
            downloadText(
              "hoa-don-" + b.id + ".docx",
              ["TN DRIVE · HÓA ĐƠN THUÊ XE " + b.invoiceNo, "Đơn #" + b.id, ...lines].join("\n"),
            )
          }
        >
          Tải hóa đơn Word
        </Button>
      ) : (
        <p>
          {b.status === "completed"
            ? "Chi nhánh chưa phát hành hóa đơn."
            : "Hóa đơn được phát hành sau khi hoàn tất chuyến."}
        </p>
      )}
      {b.status === "completed" && (
        <>
          <h3>Đánh giá của bạn</h3>
          {mine ? (
            card(mine, "Bạn")
          ) : b.reviewId ? (
            <p>
              {b.rating}/5 ★ · {b.reviewComment}
              <br />
              {b.managerReply}
            </p>
          ) : (
            <Link className="btn" href={"/customer/danh-gia?don=" + b.id}>
              Viết đánh giá
            </Link>
          )}
        </>
      )}
      <h3>Đánh giá khác về xe này</h3>
      {state ? (
        <p>
          {state}{" "}
          {state.startsWith("Chưa") && (
            <Button secondary onClick={() => refresh((x) => x + 1)}>
              Thử lại
            </Button>
          )}
        </p>
      ) : others.length ? (
        others.map((x) => card(x, x.customerName))
      ) : (
        <p>Chưa có đánh giá khác.</p>
      )}
    </Modal>
  );
}
