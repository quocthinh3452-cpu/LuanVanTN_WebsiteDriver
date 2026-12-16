"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { CheckCircle2, ArrowLeft } from "lucide-react";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Notice, BookingBadge, Empty } from "../shared/UI";
import { queryParam } from "../shared/helpers";
import { money } from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";
import { MockPaymentQR } from "./MockPaymentQR";

export function Payment() {
  const { db, session, authHeader, mutate, toast } = useStore(),
    router = useRouter();
  const [bookingId, setBookingId] = useState(""),
    [method, setMethod] = useState("MoMo"),
    [time, setTime] = useState(Date.now()),
    [paying, setPaying] = useState(false);

  useEffect(() => {
    setBookingId(queryParam("don"));
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const booking =
    db.bookings.find((b) => b.id === bookingId) ||
    db.bookings.find((b) => b.personId === session?.personId && b.status === "holding");
  const seconds = booking ? Math.max(0, Math.floor((new Date(booking.expiresAt).getTime() - time) / 1000)) : 0;
  const okay = !!booking && booking.status === "holding" && seconds > 0;

  const ownerId = booking?.personId || session?.personId;
  const kyc = ownerId ? db.kycs.find((k) => k.personId === ownerId) : undefined;
  const needsKycSubmit = !kyc || (kyc.status !== "approved" && kyc.status !== "pending");


  async function pay() {
    if (!booking || !okay) {
      toast("Đơn đã hết thời gian giữ chỗ.", "bad");
      return;
    }

    setPaying(true);
    try {
      if (authHeader && /^\d+$/.test(booking.id)) {
        await tnDriveApi.payDeposit(
          authHeader,
          Number(booking.id),
          method.toLowerCase(),
          "TX-" + Date.now()
        );
      }

      mutate((d) => ({
        ...d,
        bookings: d.bookings.map((b) => (b.id === booking.id ? { ...b, status: "deposited" as const } : b)),
        vouchers: d.vouchers.map((v) => (v.code === booking.voucher ? { ...v, used: v.used + 1 } : v)),
      }));

      if (needsKycSubmit) {
        toast("Đặt cọc giữ xe thành công! Vui lòng hoàn tất xác thực KYC để chi nhánh duyệt đơn.");
        router.push("/customer/ho-so-kyc");
      } else if (kyc.status === "pending") {
        toast("Đặt cọc thành công! Hồ sơ KYC của bạn đang chờ chi nhánh thẩm định.");
        router.push("/customer/don-thue");
      } else {
        toast("Đã xác nhận giao dịch thanh toán cọc thành công!");
        router.push("/customer/don-thue");
      }
    } catch (err: any) {
      toast(err?.message || "Thanh toán cọc thất bại.", "bad");
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow="BƯỚC 2 / 2"
        title="Thanh toán tiền cọc"
        desc="Kiểm tra số tiền cọc và chọn phương thức thanh toán."
        actions={
          booking ? (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="btn btn-secondary" href="/customer/don-thue">
                <ArrowLeft size={16} /> Đơn thuê của tôi
              </Link>
              <Button disabled={!okay || paying} onClick={pay}>
                <CheckCircle2 size={18} /> {paying ? "Đang xử lý..." : "Xác nhận giao dịch thành công"}
              </Button>
            </div>
          ) : (
            <Link className="btn" href="/customer/tim-xe">
              Tìm xe
            </Link>
          )
        }
      />

      {booking && needsKycSubmit && (
        <Notice type="warning">
          <b>Lưu ý xác thực KYC:</b> Tài khoản của bạn chưa hoàn tất CCCD &amp; GPLX. Sau khi xác nhận đặt cọc giữ
          xe, hệ thống sẽ tự động chuyển bạn sang trang <b>Xác thực KYC</b> để bổ sung giấy tờ.
        </Notice>
      )}

      {!booking ? (
        <Panel>
          <Empty title="Chưa có đơn đang giữ chỗ" />
        </Panel>
      ) : (
        <div className="content-grid">
          <Panel
            title="Chọn phương thức thanh toán"
            subtitle="Sau khi thanh toán thành công, đơn chuyển sang chờ duyệt KYC."
          >
            <div className="choice-row">
              {["MoMo", "VNPay"].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={"choice " + (method === m ? "active" : "")}
                  onClick={() => setMethod(m)}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="payment-method-summary">
              <MockPaymentQR method={method} bookingId={booking.id} amount={booking.deposit} />
            </div>
            <Notice type="warning">
              Thời hạn giữ chỗ còn{" "}
              <b>
                {Math.floor(seconds / 60)
                  .toString()
                  .padStart(2, "0")}
                :{(seconds % 60).toString().padStart(2, "0")}
              </b>
              . Hết hạn sẽ giải phóng xe.
            </Notice>
            <Button disabled={!okay || paying} onClick={pay}>
              <CheckCircle2 size={18} /> {paying ? "Đang xử lý..." : "Xác nhận giao dịch thành công"}
            </Button>
          </Panel>
          <Panel title="Chi tiết giao dịch">
            <div className="summary-item">
              <span>Mã đơn</span>
              <b>#{booking.id}</b>
            </div>
            <div className="summary-item">
              <span>Xe</span>
              <b>{db.vehicles.find((v) => v.id === booking.vehicleId)?.name}</b>
            </div>
            <div className="summary-item">
              <span>Tổng tiền thuê</span>
              <b>{money(booking.total)}</b>
            </div>
            <div className="summary-item total">
              <span>Thanh toán cọc 30%</span>
              <b>{money(booking.deposit)}</b>
            </div>
            <div className="summary-item">
              <span>Thu tại bãi</span>
              <b>{money(booking.balance)}</b>
            </div>
            <BookingBadge booking={booking} />
          </Panel>
        </div>
      )}
    </div>
  );
} 
