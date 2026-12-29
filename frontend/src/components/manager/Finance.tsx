"use client";
import { useState } from "react";
import type { Booking } from "@/lib/types";
import { useScope } from "../shared/helpers";
import { Panel, DataTable, BookingBadge, MetricGrid } from "../shared/UI";
import { bookingStatus, money, earned, netRental } from "@/lib/rules";

type BookingFilter = "all" | Booking["status"];
const bookingFilters: BookingFilter[] = ["all", ...(Object.keys(bookingStatus) as Booking["status"][])];

export function Finance() {
  const { bookings } = useScope("manager");
  const income = bookings.map((b) => ({
    b,
    dep: b.paidDeposit ?? 0,
    bal: b.paidBalance ?? 0,
    extra: b.paidExtra ?? 0,
    refund: b.paidRefund ?? 0,
  }));
  const [statusFilter, setStatusFilter] = useState<BookingFilter>("all");
  const visibleIncome = statusFilter === "all" ? income : income.filter(({ b }) => b.status === statusFilter);
  const agg = (key: "dep" | "bal" | "extra" | "refund") => income.reduce((n, x) => n + x[key], 0);

  return (
    <>
      <Panel
        title={"Doanh thu thuê xe · " + money(bookings.reduce((n, b) => n + earned(b), 0))}
        subtitle="Gồm thực thu đơn hoàn thành và phần cọc giữ lại của đơn hủy."
      >
        Thu ròng cho thuê (kể cả đơn đang mở) <b>{money(bookings.reduce((n, b) => n + netRental(b), 0))}</b>
      </Panel>
      <MetricGrid
        items={[
          { label: "Tiền cọc đã thu", value: money(agg("dep")) },
          { label: "Tiền thuê còn lại đã thu", value: money(agg("bal")) },
          { label: "Phụ phí & bồi thường", value: money(agg("extra")) },
          { label: "Hoàn/giảm sau Check-out", value: money(agg("refund")) },
        ]}
      />
      <Panel
        title={`Đối soát từng đơn thuê (${visibleIncome.length}/${income.length})`}
        subtitle="Phân biệt khoản thu theo từng giai đoạn để không cộng ảo doanh thu."
      >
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
          headers={[
            "Đơn",
            "Khách",
            "Cọc đã thu",
            "Thu còn lại",
            "Phụ phí",
            "Hoàn tiền",
            "Doanh thu thuê",
            "Trạng thái",
          ]}
          rows={visibleIncome.map((x) => [
            <b key={x.b.id}>#{x.b.id}</b>,
            x.b.name,
            money(x.dep),
            money(x.bal),
            money(x.extra),
            money(x.refund),
            money(earned(x.b)),
            <BookingBadge key={x.b.id} booking={x.b} />,
          ])}
        />
      </Panel>
    </>
  );
}
