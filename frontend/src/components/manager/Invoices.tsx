"use client";
import { useState } from "react";
import { ContractUpload } from "./ContractUpload";
import { askConfirm } from "../shared/dialog";
import type { Booking } from "@/lib/types";
import { useScope, downloadText } from "../shared/helpers";
import {
  Button,
  Panel,
  DataTable,
  BookingBadge,
  ActionIcon,
  Modal,
} from "../shared/UI";
import { bookingStatus, dt, money } from "@/lib/rules";

type BookingFilter = "all" | Booking["status"];
const bookingFilters: BookingFilter[] = ["all", ...(Object.keys(bookingStatus) as Booking["status"][])];

export function Invoices() {
  const { db, bookings, toast, command } = useScope("manager");
  const [statusFilter, setStatusFilter] = useState<BookingFilter>("all");
  const visibleBookings = statusFilter === "all" ? bookings : bookings.filter((b) => b.status === statusFilter);
  const eligible = bookings.filter((b) => b.status === "completed" && b.checkout?.settled);

  const [preview, setPreview] = useState<
    { kind: "contract"; id: number } | { kind: "invoice"; id: string } | null
  >(null);
  const contract = preview?.kind === "contract"
    ? db.contracts?.find(c => c.booking_id === preview.id) : undefined;
  const bill = preview?.kind === "invoice" ? eligible.find(b => b.id === preview.id) : undefined;
  const closePreview = () => setPreview(null);

  async function invoice(b: Booking) {
    if (b.status !== "completed" || !b.checkout?.settled) {
      toast("Chỉ xuất chứng từ cho đơn đã hoàn thành Check-out.", "bad");
      return;
    }
    const content = `TN DRIVE - CHỨNG TỪ TIỀN THUÊ NỘI BỘ\nĐơn: ${b.id}\nKhách: ${b.name}\nTổng thuê: ${money(b.total)}\nTiền cọc: ${money(b.paidDeposit ?? b.deposit)}\nThu lúc giao: ${money(b.paidBalance ?? b.balance)}\nPhụ phí Check-out: ${money(b.checkout.extraFee)}\nHoàn tiền khi trả: ${money(b.checkout.refund)}\nTổng thực thu: ${money((b.paidDeposit || 0) + (b.paidBalance || 0) + (b.paidExtra || 0) - (b.paidRefund || 0))}\n\nChứng từ nội bộ, không thay thế hóa đơn điện tử hợp lệ.`;
    if (!command || !(await command("invoice-issue", { id: b.id }))) return;
    downloadText("chung-tu-thue-" + b.id + ".docx", content);
    toast("Đã tải chứng từ tiền thuê.");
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
            <ActionIcon
              key={c.booking_id}
              action="view"
              label={`Xem hợp đồng đơn #${c.booking_id}`}
              onClick={() => setPreview({ kind: "contract", id: c.booking_id })}
            />,
          ])}
        />
      </Panel>
      <Panel title={`Quản lý đơn thuê chi nhánh (${visibleBookings.length}/${bookings.length})`}>
        <div
          role="group"
          aria-label="Lọc nhanh theo trạng thái đơn thuê"
          style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}
        >
          {bookingFilters.map((status) => {
            const selected = statusFilter === status;
            const label = status === "all" ? "Tất cả" : bookingStatus[status];
            const count = status === "all" ? bookings.length : bookings.filter((b) => b.status === status).length;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={selected}
                className={selected ? "btn" : "btn btn-secondary"}
                style={{ minHeight: 36, padding: "6px 12px", fontSize: 14 }}
                onClick={() => setStatusFilter(status)}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
        <DataTable
          key={statusFilter}
          unit="đơn"
          headers={["Đơn", "Khách", "Ngày nhận", "Trạng thái", "Thao tác"]}
          rows={visibleBookings.map((b) => [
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
        subtitle="Kết thúc Check-out là hoàn thành đơn và khách được đánh giá."
      >
        <DataTable
          unit="đơn"
          headers={["Đơn thuê", "Khách", "Tình trạng đơn", "Chứng từ"]}
          rows={eligible.map((b) => [
            <b key={b.id}>#{b.id}</b>,
            b.name,
            <BookingBadge key={b.id + "s"} booking={b} />,
            <div className="row-actions" key={b.id + "doc"}>
              <ActionIcon
                action="view"
                label={`Xem chi tiết chứng từ đơn #${b.id}`}
                onClick={() => setPreview({ kind: "invoice", id: b.id })}
              />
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
      {contract && (
        <Modal title={`Hợp đồng thuê xe · Đơn #${contract.booking_id}`} onClose={closePreview}>
          <Button onClick={() => downloadText("hop-dong-" + contract.booking_id + ".docx", contract.body)}>
            Tải Word
          </Button>
          <div className="contract-body">{contract.body}</div>
        </Modal>
      )}
      {bill && (
        <Modal title={`Chi tiết chứng từ · Đơn #${bill.id}`} onClose={closePreview}>
          <p><b>Khách hàng</b> · {bill.name}</p>
          <div className="summary-item"><span>Tiền cọc đã thu</span><b>{money(bill.paidDeposit || 0)}</b></div>
          <div className="summary-item"><span>Thu khi giao xe</span><b>{money(bill.paidBalance || 0)}</b></div>
          <div className="summary-item"><span>Phụ phí</span><b>{money(bill.paidExtra || 0)}</b></div>
          <div className="summary-item"><span>Đã hoàn khách</span><b>{money(bill.paidRefund || 0)}</b></div>
          <div className="summary-item total">
            <span>Tổng thực thu</span>
            <b>{money((bill.paidDeposit || 0) + (bill.paidBalance || 0) + (bill.paidExtra || 0) - (bill.paidRefund || 0))}</b>
          </div>
        </Modal>
      )}
    </>
  );
}
