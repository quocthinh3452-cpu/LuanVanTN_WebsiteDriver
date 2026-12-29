"use client";
import Link from "next/link";
import { stamp } from "@/lib/shiftAttendance";
import { useRef, useState, useEffect } from "react";
import { ArrowLeft, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Notice, BookingBadge, Empty } from "../shared/UI";
import { queryParam } from "../shared/helpers";
import { money } from "@/lib/rules";
import { apiFetch, tnDriveApi } from "@/lib/api";

// Khớp với app.booking.no-show-grace-minutes trong application.yml
const NO_SHOW_GRACE_HOURS = 2;

export function Payment() {
  const { db, session, authHeader, toast } = useStore();
  const lock = useRef(false);
  const [bookingId, setBookingId] = useState(""),
    [time, setTime] = useState(Date.now()),
    [paying, setPaying] = useState(false);

  useEffect(() => {
    setBookingId(queryParam("don"));
    const resume = (e: PageTransitionEvent) => { if (e.persisted) { lock.current = false; setPaying(false); setTime(Date.now()); } };
    window.addEventListener("pageshow", resume);
    const timer = setInterval(() => setTime(Date.now()), 1000);
    return () => { clearInterval(timer); window.removeEventListener("pageshow", resume); };
  }, []);

  const booking = bookingId
    ? db.bookings.find((b) => b.id === bookingId && b.personId === session?.personId)
    : db.bookings.find((b) => b.personId === session?.personId && b.status === "holding");
  const deadline = booking?.expiresAt ? stamp(booking.expiresAt) : 0;
  const seconds = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - time) / 1000)) : 0;

  const [contract, setContract] = useState(""),
    [agreed, setAgreed] = useState(false),
    [policyAgreed, setPolicyAgreed] = useState(false),
    [failure, setFailure] = useState(""),
    [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    setContract("");
    setAgreed(false);
    setPolicyAgreed(false);
    setFailure("");
    if (authHeader && booking?.status === "holding") {
      apiFetch<{ body: string }>("/api/customer/bookings/" + booking.id + "/contract", {
        authHeader,
        cache: "no-store",
      })
        .then((r) => {
          if (live) setContract(r.body);
        })
        .catch((e) => {
          if (live) setFailure(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [authHeader, booking?.id, booking?.status, retry]);

  const okay =
    !!contract &&
    agreed &&
    policyAgreed &&
    !!authHeader &&
    !!booking &&
    booking.status === "holding" &&
    seconds > 0;

  const ownerId = booking?.personId || session?.personId;
  const kyc = ownerId ? db.kycs.find((k) => k.personId === ownerId) : undefined;
  const needsKycSubmit =
    !kyc ||
    !kyc.expiresAt ||
    Date.parse(kyc.expiresAt.slice(0, 10) + "T23:59:59") < Date.parse(booking?.end || "") ||
    (kyc.status !== "approved" && kyc.status !== "pending");

  async function pay() {
    if (!booking || lock.current) return;
    if (booking.status !== "holding") {
      toast("Đơn này không còn ở trạng thái chờ thanh toán cọc.", "bad");
      return;
    }
    if (seconds <= 0 || Date.now() >= deadline) {
      toast("Đơn đã hết thời gian giữ chỗ.", "bad");
      return;
    }
    if (!contract || !agreed) {
      toast("Vui lòng đọc và đồng ý điều khoản hợp đồng trước khi thanh toán.", "bad");
      return;
    }
    if (!policyAgreed) {
      toast("Vui lòng xác nhận đã hiểu chính sách không hoàn cọc trước khi thanh toán.", "bad");
      return;
    }

    lock.current = true;
    setPaying(true);
    let redirecting = false;
    try {
      if (!authHeader || !/^\d+$/.test(booking.id)) {
        throw new Error("Vui lòng đăng nhập và tải lại đơn.");
      }

      const result = await tnDriveApi.initVnpayDeposit(authHeader, Number(booking.id), {
        agreed,
        contract,
      });

      if (!result?.paymentUrl || !/^https?:\/\//i.test(result.paymentUrl)) {
        throw new Error("Không nhận được đường dẫn thanh toán hợp lệ từ VNPay.");
      }

      redirecting = true;
      window.location.href = result.paymentUrl;
    } catch (err: any) {
      setAgreed(false);
      setPolicyAgreed(false);
      setRetry((n) => n + 1);
      toast(err?.message || "Không thể khởi tạo thanh toán VNPay.", "bad");
    } finally {
      if (!redirecting) { lock.current = false; setPaying(false); }
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow="BƯỚC 2 / 2"
        title="Thanh toán tiền cọc"
        desc="Đọc hợp đồng thuê xe và thanh toán tiền cọc qua cổng VNPay Sandbox."
        actions={
          booking ? (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="btn btn-secondary" href="/customer/don-thue">
                <ArrowLeft size={16} /> Đơn thuê của tôi
              </Link>
              <Button disabled={!okay || paying} onClick={pay}>
                <CreditCard size={18} /> {paying ? "Đang chuyển sang VNPay..." : "Thanh toán qua VNPay"}
              </Button>
            </div>
          ) : (
            <Link className="btn" href="/customer/tim-xe">
              Tìm xe
            </Link>
          )
        }
      />

      {booking?.status === "holding" && (
        <Notice type={seconds <= 120 ? "warning" : "info"}>
          {seconds > 0 ? <>Xe đang được giữ cho bạn trong <b role="timer">{String(Math.floor(seconds / 60)).padStart(2,"0")}:{String(seconds % 60).padStart(2,"0")}</b>. Hoàn tất đặt cọc trước khi hết giờ.</>
            : <>Đã hết thời gian giữ chỗ. Nếu đã bị trừ tiền, hãy kiểm tra đơn và không thanh toán lại. <Link href="/customer/don-thue">Xem đơn thuê</Link></>}
        </Notice>
      )}
      {booking && booking.status === "holding" && (
        <Panel title="Hợp đồng thuê xe">
          {failure ? (
            <>
              <Notice type="warning">{failure}</Notice>
              <Button onClick={() => setRetry(retry + 1)}>Tải lại</Button>
            </>
          ) : (
            <section className="tn-contract" tabIndex={0} aria-label="Hợp đồng thuê xe">
              {contract
                ? contract.split("\n").map((line, i) =>
                    i === 0 || i === 9 ? <h3 key={i}>{line}</h3> : line && <p key={i}>{line}</p>,
                  )
                : "Đang tải hợp đồng…"}
            </section>
          )}
          <label className="check-field">
            <input
              type="checkbox"
              disabled={!contract || paying}
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />{" "}
            Tôi đã đọc và đồng ý với các điều khoản của hợp đồng thuê xe này.
          </label>
        </Panel>
      )}

      {booking && booking.status === "holding" && needsKycSubmit && (
        <Notice type="warning">
          <b>Lưu ý xác thực KYC:</b> Tài khoản của bạn chưa hoàn tất CCCD &amp; GPLX. Sau khi thanh toán xong và
          quay về trang <b>Đơn thuê của tôi</b>, vui lòng bấm <b>Xác thực KYC ngay</b> để bổ sung giấy tờ cho
          chi nhánh duyệt.
        </Notice>
      )}

      {!booking ? (
        <Panel>
          <Empty title="Chưa có đơn đang giữ chỗ" />
        </Panel>
      ) : (
        <div className="content-grid">
          <Panel
            title="Cổng thanh toán VNPay"
            subtitle="Giao dịch được ký bảo mật HMAC-SHA512 và xác thực trực tiếp trên Backend."
          >
            {booking.status !== "holding" ? (
              <Notice type="warning">
                Đơn <b>#{booking.id}</b> không còn ở trạng thái chờ thanh toán cọc. Bạn có thể kiểm tra lại ở
                trang <b>Đơn thuê của tôi</b>.
              </Notice>
            ) : (
              <>
                <div
                  className="payment-method-summary"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                    alignItems: "flex-start",
                    textAlign: "left",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#005baa" }}>
                    <ShieldCheck size={20} />
                    <b>VNPay Sandbox · Thanh toán đặt cọc ({money(booking.deposit)})</b>
                  </div>
                  <p style={{ margin: 0, fontSize: 14, color: "#475569", lineHeight: 1.5 }}>
                    {agreed && policyAgreed && contract
                      ? `Bấm "Thanh toán qua VNPay" để chuyển sang cổng VNPay Sandbox (không trừ tiền thật). Nội dung thanh toán: Dat coc don thue xe TN DRIVE ${booking.id}.`
                      : "Vui lòng tick đồng ý hợp đồng thuê xe ở phía trên và xác nhận chính sách đặt cọc bên dưới để kích hoạt nút thanh toán VNPay."}
                  </p>
                  <div
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: 8,
                      background: "#f8fafc",
                      border: "1px dashed #cbd5e1",
                      fontSize: 13,
                      color: "#334155",
                      lineHeight: 1.6,
                    }}
                  >
                    <b>Thẻ kiểm thử VNPay Sandbox (nội địa):</b> Ngân hàng <b>NCB</b> · Số thẻ{" "}
                    <code>9704198526191432198</code> · Chủ thẻ <b>NGUYEN VAN A</b> · Ngày phát hành{" "}
                    <b>07/15</b> · OTP <b>123456</b>
                  </div>
                </div>

                <Notice type="warning">
                  <b>Lưu ý quan trọng trước khi thanh toán:</b> Sau khi đặt cọc{" "}
                  <b>{money(booking.deposit)}</b>, nếu bạn <b>tự hủy đơn</b> hoặc đến trễ quá{" "}
                  <b>{NO_SHOW_GRACE_HOURS} tiếng</b> so với giờ nhận xe (No-show), hệ thống sẽ{" "}
                  <b>không hoàn lại 100% tiền cọc</b> (trừ trường hợp sự cố hoặc lỗi từ phía TN DRIVE).
                </Notice>

                <label className="check-field" style={{ marginTop: 10, marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    disabled={!contract || paying}
                    checked={policyAgreed}
                    onChange={(e) => setPolicyAgreed(e.target.checked)}
                  />{" "}
                  <span>
                    Tôi đã cân nhắc kỹ và chấp nhận{" "}
                    <b>mất 100% tiền cọc ({money(booking.deposit)})</b> nếu hủy đơn sau khi thanh toán hoặc
                    không đến nhận xe đúng hạn.
                  </span>
                </label>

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
                  <ExternalLink size={17} /> {paying ? "Đang chuyển sang VNPay..." : "Thanh toán qua VNPay"}
                </Button>
              </>
            )}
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
              <span>Tiền cọc theo đơn</span>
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
