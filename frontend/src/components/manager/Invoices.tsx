"use client";
import { ContractUpload } from "./ContractUpload";
import { askConfirm } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import type { Booking } from "@/lib/types";
import { EvidenceView } from "../shared/EvidenceView";
import { uploadForForm } from "@/lib/media";
import { useStore } from "../shared/Store";
import { useScope, downloadText } from "../shared/helpers";
import {
  Upload,
  Button,
  Panel,
  Notice,
  Pill,
  DataTable,
  BookingBadge,
  FormActions,
  Modal,
  FormPopup,
  ActionIcon,
} from "../shared/UI";
import { dt, makeId, money, nowValue, phoneValid } from "@/lib/rules";

export function Invoices() {
  const { db, bookings, session, mutate, toast, command } = useScope("manager");
  const { authHeader } = useStore();
  const managerId = session?.role === "manager" ? session.personId : "m1";
  const eligible = bookings.filter((b) => b.status === "completed" && b.checkout?.settled);

  const [bookingId, setBookingId] = useState(""),
    [reason, setReason] = useState(""),
    [amount, setAmount] = useState(""),
    [noticeRef, setNoticeRef] = useState(""),
    [violationAt, setViolationAt] = useState(""),
    [openFine, setOpenFine] = useState(false);
  const [smsFeeId, setSmsFeeId] = useState<string | null>(null);
  const [smsStates, setSmsStates] = useState<Record<string, string>>({});

  const selected =
    eligible.find((b) => b.id === bookingId) ||
    eligible.find((b) => b.fineReview?.state === "dang_theo_doi") ||
    eligible[0];
  const fineCharges = db.phiPhatSinh || [];
  const branchCharges = fineCharges.filter((p) => eligible.some((b) => b.id === p.bookingId));
  const smsFee = branchCharges.find((f) => f.id === smsFeeId || f.maThongBaoPhat === smsFeeId);
  const smsBooking = smsFee ? db.bookings.find((b) => b.id === smsFee.bookingId) : undefined;
  const smsPhone = smsBooking
    ? db.people.find((x) => x.id === smsBooking.personId && x.role === "customer")?.phone || ""
    : "";
  const smsMessage =
    smsFee && smsBooking
      ? `TN DRIVE: Don ${smsBooking.id} co thong bao phat nguoi ${smsFee.maThongBaoPhat}, so tien ${Math.round(smsFee.soTien).toLocaleString("vi-VN")} VND. Vui long lien he chi nhanh de doi chieu, xac minh va xu ly theo hop dong. TN DRIVE.`
      : "";
  const smsHref = phoneValid(smsPhone) ? `sms:${smsPhone}?body=${encodeURIComponent(smsMessage)}` : "";

  async function updateSms(status: "opened" | "manually-confirmed") {
    if (!smsFee || !phoneValid(smsPhone)) {
      toast("Chưa có số điện thoại đã đăng ký hợp lệ để gửi SMS.", "bad");
      return;
    }
    setSmsStates((old) => ({ ...old, [smsFee.id]: status }));
    toast(
      status === "opened"
        ? "Đã mở trình soạn SMS (chưa xác nhận tin được gửi)."
        : "Đã ghi nhận thao tác xác nhận thủ công; chưa có biên nhận từ nhà cung cấp SMS.",
    );
  }

  const stages: Record<string, string> = {
    chua_ra_soat: "Chưa rà soát",
    dang_theo_doi: "Đang theo dõi",
    phat_hien_vi_pham: "Có vi phạm / chờ thu",
    da_xu_ly: "Đã xử lý vi phạm",
    ket_thuc_theo_doi: "Đã kết thúc theo dõi",
  };

  async function changeStage(b: Booking, state: "dang_theo_doi" | "ket_thuc_theo_doi") {
    if (
      state === "ket_thuc_theo_doi" &&
      fineCharges.some((p) => p.bookingId === b.id && p.trangThaiThu === "chua_thu")
    ) {
      toast("Còn khoản phạt nguội chưa thu; không thể kết thúc hậu kiểm.", "bad");
      return;
    }
    if (
      state === "ket_thuc_theo_doi" &&
      !(await askConfirm(
        `Kết thúc theo dõi phạt nguội cho đơn ${b.id}? Chỉ xác nhận khi đã kiểm tra theo thời hạn hậu kiểm đã thỏa thuận.`,
      ))
    )
      return;
    const t = nowValue();
    if (
      !(await mutate((d) => ({
        ...d,
        bookings: d.bookings.map((x) =>
          x.id === b.id
            ? {
                ...x,
                fineReview: {
                  state,
                  managerId,
                  note:
                    state === "dang_theo_doi"
                      ? "Manager tiếp tục theo dõi thông báo phạt nguội sau trả xe."
                      : "Manager đã kết thúc hậu kiểm sau khi đối chiếu nguồn thông tin.",
                  staffCheckoutAt: x.fineReview?.staffCheckoutAt,
                  startedAt: x.fineReview?.startedAt || t,
                  resolvedAt: state === "ket_thuc_theo_doi" ? t : undefined,
                },
              }
            : x,
        ),
      })))
    )
      return;
    toast(state === "dang_theo_doi" ? "Đã mở lại hậu kiểm." : "Đã kết thúc hậu kiểm; đơn thuê vẫn hoàn thành.");
  }

  async function recordFine(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!selected) {
      toast("Chưa có đơn đã hoàn thành Check-out.", "bad");
      return;
    }
    if (!["dang_theo_doi", "phat_hien_vi_pham", "da_xu_ly"].includes(selected.fineReview?.state || "")) {
      toast("Cần chọn Theo dõi / mở lại hậu kiểm trước khi ghi nhận phạt mới.", "bad");
      return;
    }
    const a = Number(amount),
      time = new Date(violationAt).getTime();
    if (!Number.isFinite(a) || a <= 0 || !reason.trim() || !noticeRef.trim() || !violationAt) {
      toast("Cần số tiền > 0, lý do, mã thông báo và thời gian vi phạm.", "bad");
      return;
    }
    const from = new Date(selected.checkin?.at || selected.start).getTime();
    const to = new Date(selected.checkout?.at || selected.end).getTime();
    if (!Number.isFinite(time) || time < from || time > to) {
      toast("Thời gian vi phạm phải nằm trong khoảng khách đang sử dụng xe (từ giao tới trả).", "bad");
      return;
    }
    const file = new FormData(form).get("evidence");
    if (!(file instanceof File) || !file.size) {
      toast("Vui lòng chọn ảnh bằng chứng.", "bad");
      return;
    }
    if (db.phiPhatSinh?.some((x) => x.maThongBaoPhat.toLowerCase() === noticeRef.trim().toLowerCase())) {
      toast("Mã thông báo phạt đã tồn tại; tránh ghi trùng khoản tiền.", "bad");
      return;
    }
    if (!(await askConfirm(`Ghi nhận khoản phạt nguội đã đối chiếu cho đơn ${selected.id}: ${money(a)}?`))) return;
    const evidenceUrl = await uploadForForm(authHeader, form, file, "fine", toast);
    if (!evidenceUrl) return;
    const id = makeId("PHAT"),
      createdAt = nowValue();
    if (
      !(await mutate((d) => ({
        ...d,
        phiPhatSinh: [
          ...(d.phiPhatSinh || []),
          {
            id,
            bookingId: selected.id,
            branchId: d.vehicles.find((v) => v.id === selected.vehicleId)?.branchId || "",
            loai: "thu_them" as const,
            loaiPhi: "phat_nguoi" as const,
            soTien: a,
            lyDo: reason.trim(),
            anhMinhChungUrls: [evidenceUrl.trim()],
            maThongBaoPhat: noticeRef.trim(),
            thoiGianViPham: new Date(violationAt).toISOString(),
            maQuanLyDuyet: managerId,
            daDuyet: true,
            trangThaiThu: "chua_thu" as const,
            createdAt,
          },
        ],
        bookings: d.bookings.map((x) =>
          x.id === selected.id
            ? {
                ...x,
                fineReview: {
                  state: "phat_hien_vi_pham" as const,
                  note: "Có thông báo phạt nguội đã đối chiếu; đang theo dõi việc thu khoản phát sinh riêng.",
                  managerId,
                  staffCheckoutAt: x.fineReview?.staffCheckoutAt,
                  startedAt: x.fineReview?.startedAt || createdAt,
                },
              }
            : x,
        ),
      })))
    )
      return;
    setReason("");
    setAmount("");
    setNoticeRef("");
    setViolationAt("");
    setOpenFine(false);
    setSmsFeeId(noticeRef.trim());
    toast("Đã ghi phi_phat_sinh; mở cửa sổ thông báo SMS đến số khách đăng ký.");
  }

  async function collectFine(id: string) {
    const fee = fineCharges.find((x) => x.id === id);
    if (!fee || fee.trangThaiThu === "da_thu") return;
    if (!(await askConfirm(`Xác nhận đã thu ${money(fee.soTien)} cho khoản phạt nguội ${fee.maThongBaoPhat}?`)))
      return;
    if (
      !(await mutate((d) => {
        const fees = (d.phiPhatSinh || []).map((x) =>
          x.id === id ? { ...x, trangThaiThu: "da_thu" as const, ngayThu: nowValue() } : x,
        );
        const allPaid = fees.filter((x) => x.bookingId === fee.bookingId).every((x) => x.trangThaiThu === "da_thu");
        return {
          ...d,
          phiPhatSinh: fees,
          bookings: d.bookings.map((x) =>
            x.id === fee.bookingId && allPaid
              ? {
                  ...x,
                  fineReview: {
                    state: "da_xu_ly" as const,
                    managerId,
                    staffCheckoutAt: x.fineReview?.staffCheckoutAt,
                    startedAt: x.fineReview?.startedAt || nowValue(),
                    resolvedAt: nowValue(),
                    note: "Đã thu đủ các khoản phạt nguội được xác minh.",
                  },
                }
              : x,
          ),
        };
      }))
    )
      return;
    toast("Đã ghi nhận thu khoản phạt nguội bằng tiền mặt.");
  }

  async function invoice(b: Booking) {
    if (b.status !== "completed" || !b.checkout?.settled) {
      toast("Chỉ xuất chứng từ cho đơn đã hoàn thành Check-out.", "bad");
      return;
    }
    const content = `TN DRIVE - CHỨNG TỪ TIỀN THUÊ NỘI BỘ\nĐơn: ${b.id}\nKhách: ${b.name}\nTổng thuê: ${money(b.total)}\nTiền cọc: ${money(b.paidDeposit ?? b.deposit)}\nThu lúc giao: ${money(b.paidBalance ?? b.balance)}\nPhụ phí Check-out: ${money(b.checkout.extraFee)}\nHoàn tiền khi trả: ${money(b.checkout.refund)}\nTổng thực thu: ${money((b.paidDeposit || 0) + (b.paidBalance || 0) + (b.paidExtra || 0) - (b.paidRefund || 0))}\n\nPhạt nguội phát hiện sau trả xe được ghi nhận bằng chứng từ bổ sung riêng, không điều chỉnh lại tình trạng đơn thuê.\n\nChứng từ nội bộ, không thay thế hóa đơn điện tử hợp lệ.`;
    if (!command || !(await command("invoice-issue", { id: b.id }))) return;
    downloadText("chung-tu-thue-" + b.id + ".docx", content);
    toast("Đã tải chứng từ tiền thuê, độc lập với hậu kiểm phạt nguội.");
  }

  async function cancel(b: Booking) {
    if (
      !(await askConfirm(
        b.status === "holding" ? "Hủy đơn chưa cọc?" : "Hủy đơn và giữ lại 100% khoản cọc đã thu?",
      ))
    )
      return;
    if (command && (await command("booking-cancel", { id: b.id, confirmed: true }))) toast("Đã hủy đơn.");
  }

  return (
    <>
      <ContractUpload />
      <Panel title="Quản lý hợp đồng">
        <DataTable
          headers={["Đơn", "Khách", "Xác nhận", "Thời gian", "Nội dung"]}
          rows={(db.contracts || []).map((c) => [
            "#" + c.booking_id,
            bookings.find((b) => b.id === "o" + c.booking_id)?.name || "—",
            c.accepted_by === "customer" ? "Khách trực tuyến" : "Tại quầy · " + c.accepted_by,
            new Date(c.accepted_at).toLocaleString("vi-VN"),
            <details key={c.booking_id}>
              <summary>Xem hợp đồng</summary>
              <div className="contract-body">{c.body}</div>
              <Button onClick={() => downloadText("hop-dong-" + c.booking_id + ".docx", c.body)}>Tải Word</Button>
            </details>,
          ])}
        />
      </Panel>
      <Panel title={`Quản lý tất cả đơn thuê chi nhánh (${bookings.length})`}>
        <DataTable
          unit="đơn"
          headers={["Đơn", "Khách", "Ngày nhận", "Trạng thái", "Thao tác"]}
          rows={bookings.map((b) => [
            <b key={b.id}>#{b.id}</b>,
            b.name,
            dt(b.start),
            <BookingBadge key={b.id} booking={b} />,
            ["holding", "deposited", "kyc-approved"].includes(b.status) ? (
              <Button secondary key={b.id} onClick={() => cancel(b)}>
                Hủy đơn
              </Button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>

      <Panel
        title={`Đơn đã hoàn thành & phát hành chứng từ (${eligible.length})`}
        subtitle="Kết thúc Check-out là hoàn thành đơn và khách được đánh giá. Không đợi hậu kiểm phạt nguội mới phát hành chứng từ tiền thuê."
      >
        <DataTable
          unit="đơn"
          headers={["Đơn thuê", "Khách", "Tình trạng đơn", "Hậu kiểm phạt nguội", "Chứng từ"]}
          rows={eligible.map((b) => [
            <b key={b.id}>#{b.id}</b>,
            b.name,
            <BookingBadge key={b.id + "s"} booking={b} />,
            <Pill key={b.id + "fine"} tone={b.fineReview?.state === "ket_thuc_theo_doi" ? "green" : "orange"}>
              {stages[b.fineReview?.state || "chua_ra_soat"] || "Chưa rà soát"}
            </Pill>,
            <div key={b.id + "doc"}>
              <details>
                <summary>Chi tiết</summary>
                <p>
                  Cọc {money(b.paidDeposit || 0)} · Thu khi giao {money(b.paidBalance || 0)} · Phụ phí{" "}
                  {money(b.paidExtra || 0)} · Hoàn {money(b.paidRefund || 0)}
                </p>
                <b>
                  Tổng{" "}
                  {money((b.paidDeposit || 0) + (b.paidBalance || 0) + (b.paidExtra || 0) - (b.paidRefund || 0))}
                </b>
              </details>
              <ActionIcon
                key={b.id + "inv"}
                action="download"
                label={b.invoiceIssued ? "Tải lại chứng từ" : "Xuất chứng từ nội bộ"}
                onClick={() => invoice(b)}
              />
            </div>,
          ])}
        />
      </Panel>

      <Panel
        title="Manager — Theo dõi phạt nguội sau trả xe"
        subtitle="Đối chiếu thông tin từ nguồn có thẩm quyền, theo dõi hậu kiểm và ghi phạt vào phi_phat_sinh sau khi xác minh."
        action={
          <FormPopup
            inline
            open={openFine}
            onOpenChange={setOpenFine}
            title="Ghi nhận phạt nguội xác minh"
            trigger="Thêm khoản phạt nguội"
            disabled={!eligible.length}
          >
            <form onSubmit={recordFine} className="form-grid">
              <label className="field">
                Đơn thuê đã hoàn thành
                <select value={selected?.id || ""} onChange={(e) => setBookingId(e.target.value)}>
                  {eligible.map((b) => (
                    <option key={b.id} value={b.id}>
                      #{b.id} — {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Mã thông báo / quyết định
                <input
                  required
                  value={noticeRef}
                  onChange={(e) => setNoticeRef(e.target.value)}
                  placeholder="Số thông báo vi phạm"
                />
              </label>
              <label className="field">
                Thời gian xảy ra vi phạm
                <input
                  type="datetime-local"
                  required
                  value={violationAt}
                  onChange={(e) => setViolationAt(e.target.value)}
                />
              </label>
              <label className="field">
                Số tiền phạt (VNĐ)
                <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              <Upload name="evidence" label="Ảnh chứng cứ / thông báo vi phạm" required />
              <label className="field">
                Lý do / ghi chú
                <textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Đã xác minh biển số, giờ vi phạm và người thuê..."
                />
              </label>
              <FormActions label="Lưu vào phi_phat_sinh" />
            </form>
            <Notice type="warning">
              Chỉ nhập phạt khi có thông báo và bằng chứng đáng tin cậy; không tự động phát sinh tiền phạt chỉ vì hồ
              sơ đang rà soát.
            </Notice>
          </FormPopup>
        }
      >
        <Notice>
          Staff chỉ lập biên bản Check-out và quyết toán tại bãi. Manager đối chiếu thông tin từ nguồn có thẩm
          quyền, theo dõi hậu kiểm và ghi phạt vào bảng <b>phi_phat_sinh</b> sau khi xác minh. Đơn thuê vẫn Hoàn
          thành.
        </Notice>
        <DataTable
          unit="đơn"
          headers={["Đơn", "Khách hàng", "Hồ sơ hậu kiểm", "Thao tác"]}
          rows={eligible.map((b) => [
            <b key={b.id}>#{b.id}</b>,
            b.name,
            stages[b.fineReview?.state || "chua_ra_soat"] || "Chưa rà soát",
            <div className="row-actions" key={b.id}>
              {["chua_ra_soat", "ket_thuc_theo_doi"].includes(b.fineReview?.state || "chua_ra_soat") && (
                <ActionIcon
                  action="clock"
                  label="Theo dõi hoặc mở lại hậu kiểm"
                  onClick={() => changeStage(b, "dang_theo_doi")}
                />
              )}
              {["dang_theo_doi", "phat_hien_vi_pham", "da_xu_ly"].includes(b.fineReview?.state || "") && (
                <ActionIcon
                  action="edit"
                  label="Ghi phạt nguội"
                  onClick={() => {
                    setBookingId(b.id);
                    setOpenFine(true);
                  }}
                />
              )}
              {["dang_theo_doi", "da_xu_ly"].includes(b.fineReview?.state || "") && (
                <ActionIcon
                  action="approve"
                  label="Kết thúc hậu kiểm"
                  onClick={() => changeStage(b, "ket_thuc_theo_doi")}
                />
              )}
            </div>,
          ])}
        />
      </Panel>

      <Panel
        title={`Các khoản phạt nguội phát sinh thực tế (${branchCharges.length})`}
        subtitle="Theo dõi khoản phạt và thông báo cho khách hàng."
      >
        <DataTable
          unit="khoản"
          headers={[
            "Đơn",
            "Mã thông báo",
            "Thời điểm vi phạm",
            "Số tiền",
            "Trạng thái thu",
            "Thông báo SMS",
            "Thao tác",
          ]}
          rows={branchCharges.map((x) => [
            <b key={x.id}>#{x.bookingId}</b>,
            x.maThongBaoPhat,
            dt(x.thoiGianViPham),
            money(x.soTien),
            <Pill key={x.id} tone={x.trangThaiThu === "da_thu" ? "green" : "orange"}>
              {x.trangThaiThu === "da_thu" ? "Đã thu" : "Chưa thu"}
            </Pill>,
            smsStates[x.id] === "manually-confirmed"
              ? "Đã xác nhận thủ công"
              : smsStates[x.id] === "opened"
                ? "Đã mở ứng dụng SMS"
                : "Chưa soạn",
            <div className="row-actions" key={x.id}>
              {x.anhMinhChungUrls.length > 0 && <EvidenceView role="manager" kind="fine" id={x.id} />}
              <ActionIcon action="message" label="Soạn tin nhắn SMS cho khách" onClick={() => setSmsFeeId(x.id)} />
              {x.trangThaiThu === "chua_thu" ? (
                <ActionIcon action="check" label="Xác nhận đã thu phạt nguội" onClick={() => collectFine(x.id)} />
              ) : (
                "Đã xử lý"
              )}
            </div>,
          ])}
        />
      </Panel>

      {smsFee && (
        <Modal title="Thông báo phạt nguội qua SMS" onClose={() => setSmsFeeId(null)}>
          <div className="modal-body">
            <Notice type="warning">
              Mở ứng dụng SMS, gửi thông báo cho khách hàng và xác nhận đã gửi. Tin nhắn không được gửi tự động.
            </Notice>
            <p>
              <b>Đơn thuê:</b> #{smsBooking?.id} · <b>Mã phạt:</b> {smsFee.maThongBaoPhat}
            </p>
            <p>
              <b>SĐT đăng ký của khách:</b> {smsPhone || "Chưa có"}
            </p>
            <label className="field">
              Nội dung SMS (không chỉnh sửa số điện thoại nhận)
              <textarea value={smsMessage} readOnly rows={5} />
            </label>
            <div className="form-actions">
              <Button
                secondary
                onClick={() => {
                  void navigator.clipboard?.writeText(smsMessage);
                  toast("Đã thử sao chép nội dung SMS; nếu không được, hãy chọn chữ và sao chép thủ công.");
                }}
              >
                Sao chép nội dung
              </Button>
              {smsHref && (
                <a className="btn" href={smsHref} onClick={() => updateSms("opened")}>
                  Mở ứng dụng SMS
                </a>
              )}
              <Button
                onClick={() => {
                  updateSms("manually-confirmed");
                  setSmsFeeId(null);
                }}
              >
                Tôi đã gửi SMS thủ công
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
