"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { CreditCard, CheckCircle2 } from "lucide-react";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Notice, BookingBadge, Empty } from "../shared/UI";
import { queryParam } from "../shared/helpers";
import { money } from "@/lib/rules";
import { tnDriveApi } from "@/lib/api";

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
      toast("Đã ghi nhận giao dịch cọc 30% vào MySQL. Tiếp theo: chờ thẩm định KYC.");
      router.push("/customer/don-thue");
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
        desc="Ghi nhận giao dịch cọc 30% vào bảng giao_dich và chuyển đơn sang trạng thái da_coc."
      />
      {!booking ? (
        <Panel>
          <Empty title="Chưa có đơn đang giữ chỗ" />
          <Link className="btn" href="/customer/tim-xe">
            Tìm xe
          </Link>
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
            <div className="qr-demo">
              <CreditCard size={52} />
              <b>{method} · Giao dịch cọc 30%</b>
              <p>Xác nhận sẽ lưu giao dịch thật xuống MySQL.</p>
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
              <CheckCircle2 size={18} /> {paying ? "Đang xử lý..." : "Xác nhận thanh toán cọc thành công"}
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