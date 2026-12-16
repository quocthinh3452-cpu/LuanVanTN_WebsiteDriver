"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useMemo } from "react";
import { Plus, ChevronLeft, ChevronRight, ShieldAlert } from "lucide-react";
import type { Booking } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Notice, DataTable, BookingBadge, Pill, ActionIcon, Modal } from "../shared/UI";
import { downloadText } from "../shared/helpers";
import { dt, money, nowValue } from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";

const ORDERS_PER_PAGE = 5;

export function History() {
  const { db, session, authHeader, toast, mutate } = useStore(),
    router = useRouter();
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "completed" | "cancelled">("all");
  const [page, setPage] = useState(1);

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
                vehicleId,
                personId: session.personId,
                name: me?.name || oldBooking?.name || "Khách hàng",
                phone: me?.phone || oldBooking?.phone || "",
                start: r.startAt ? new Date(r.startAt).toISOString() : oldBooking?.start || nowValue(),
                end: r.endAt ? new Date(r.endAt).toISOString() : oldBooking?.end || nowValue(),
                service: r.service === "co_tai_xe" ? "driver" : "self",
                addons: oldBooking?.addons || [],
                voucher: oldBooking?.voucher || "",
                base: Number(r.baseAmount || total),
                addonTotal: Number(r.addonAmount || 0),
                discount: Number(r.discountAmount || 0),
                total,
                deposit,
                balance: Math.max(0, total - deposit),
                createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : oldBooking?.createdAt || nowValue(),
                expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : oldBooking?.expiresAt || nowValue(),
                status: mappedStatus,
                forfeitedDeposit: mappedStatus === "cancelled" ? deposit : oldBooking?.forfeitedDeposit,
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

            const localOnly = prev.bookings.filter((b) => !apiBookings.some((a) => a.id === b.id));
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
    [db.bookings, session?.personId]
  );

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

  const cancelBooking = mine.find((b) => b.id === cancelId);
  const canCancel = (b: Booking) => ["deposited", "kyc-approved"].includes(b.status);

  function contract(b: Booking) {
    const v = db.vehicles.find((v) => v.id === b.vehicleId);
    const content = `HỢP ĐỒNG THUÊ XE - TN DRIVE\nMã đơn: #${b.id}\nNgười thuê: ${b.name}\nĐiện thoại: ${b.phone}\nXe: ${v?.name} - ${v?.plate}\nNhận xe: ${dt(b.start)}\nTrả xe: ${dt(b.end)}\nTiền thuê: ${money(b.total)}\nCọc đã ghi nhận: ${money(b.deposit)}\nTrạng thái: ${b.status}`;
    downloadText("hop-dong-" + b.id + ".txt", content);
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
            : x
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

  return (
    <div className="container public-page">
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
              <b>Bạn có đơn đã đặt cọc nhưng chưa hoàn tất xác thực KYC!</b> Vui lòng tải lên CCCD &amp; GPLX để
              chi nhánh phê duyệt trước giờ nhận xe.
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
            title={`Lịch sử đơn thuê (${filteredMine.length}${
              statusFilter !== "all" ? ` / ${mine.length}` : ""
            })`}
          >
            <div className="choice-row" style={{ marginBottom: 14 }}>
              {[
                { key: "all", label: `Tất cả (${mine.length})` },
                {
                  key: "active",
                  label: `Đang xử lý / thuê (${
                    mine.filter((b) => ["holding", "deposited", "kyc-approved", "rented"].includes(b.status)).length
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
              <b>mất 100% tiền cọc</b> theo hợp đồng.
            </Notice>

            <DataTable
              headers={["Mã đơn / xe", "Lịch nhận – trả", "Tổng tiền", "Đã cọc 30%", "Còn lại 70%", "Trạng thái", "Thao tác"]}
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
                money(b.status === "holding" ? 0 : b.status === "cancelled" ? b.forfeitedDeposit || 0 : b.deposit),
                money(b.status === "cancelled" ? 0 : b.balance),
                <BookingBadge key={b.id} booking={b} />,
                <div className="row-actions" key={b.id}>
                  {b.status === "deposited" && needsKycSubmit && (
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
                  {["deposited", "kyc-approved", "rented", "completed"].includes(b.status) && (
                    <ActionIcon action="download" label="Tải hợp đồng" onClick={() => contract(b)} />
                  )}
                  {b.status === "cancelled" && !!b.forfeitedDeposit && (
                    <span className="muted">Mất cọc {money(b.forfeitedDeposit)}</span>
                  )}
                  {b.status === "completed" && !b.reviewId && (
                    <ActionIcon
                      action="review"
                      label="Đánh giá chuyến thuê"
                      onClick={() => router.push("/customer/danh-gia?don=" + b.id)}
                    />
                  )}
                  {b.status === "completed" && b.reviewId && <Pill tone="green">Đã đánh giá</Pill>}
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
