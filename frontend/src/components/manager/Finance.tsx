"use client";
import { useScope } from "../shared/helpers";
import { Panel, DataTable, BookingBadge, MetricGrid } from "../shared/UI";
import { money, earned, netRental } from "@/lib/rules";

export function Finance() {
  const { bookings } = useScope("manager");
  const income = bookings.map((b) => ({
    b,
    dep: b.paidDeposit ?? 0,
    bal: b.paidBalance ?? 0,
    extra: b.paidExtra ?? 0,
    refund: b.paidRefund ?? 0,
  }));
  const agg = (key: "dep" | "bal" | "extra" | "refund") => income.reduce((n, x) => n + x[key], 0);

  return (
    <>
      <Panel
        title={"Doanh thu thuê xe · " + money(bookings.reduce((n, b) => n + earned(b), 0))}
        subtitle="Gồm thực thu đơn hoàn thành và phần cọc giữ lại của đơn hủy."
      >
        Thu ròng cho thuê (kể cả đơn đang mở) <b>{money(bookings.reduce((n, b) => n + netRental(b), 0))}</b> · Phạt
        nguội thu hộ <b>{money(bookings.reduce((n, b) => n + (b.paidFine || 0), 0))}</b>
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
        title={`Đối soát từng đơn thuê (${income.length})`}
        subtitle="Phân biệt khoản thu theo từng giai đoạn để không cộng ảo doanh thu."
      >
        <DataTable
          unit="đơn"
          headers={[
            "Đơn",
            "Khách",
            "Cọc đã thu",
            "Thu còn lại",
            "Phụ phí",
            "Hoàn tiền",
            "Doanh thu thuê",
            "Phạt thu hộ",
            "Trạng thái",
          ]}
          rows={income.map((x) => [
            <b key={x.b.id}>#{x.b.id}</b>,
            x.b.name,
            money(x.dep),
            money(x.bal),
            money(x.extra),
            money(x.refund),
            money(earned(x.b)),
            money(x.b.paidFine || 0),
            <BookingBadge key={x.b.id} booking={x.b} />,
          ])}
        />
      </Panel>
    </>
  );
}
