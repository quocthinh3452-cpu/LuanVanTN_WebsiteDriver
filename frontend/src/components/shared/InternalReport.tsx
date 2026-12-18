"use client";
import { excel, saveOffice } from "@/lib/office";
import type { Booking, Role } from "@/lib/types";
import { useScope } from "./helpers";
import { Panel, DataTable, MetricGrid } from "./UI";
import { bookingStatus, money, earned, netRental } from "@/lib/rules";

export function InternalReport({ role }: { role: Role }) {
  const { db, cars, bookings } = useScope(role);
  const branches = db.branches;
  const rows = branches.map((branch) => {
    const vs = db.vehicles.filter((v) => v.branchId === branch.id),
      bs = db.bookings.filter((b) => b.branchId === branch.id);
    const revenue = bs.reduce((n, b) => n + earned(b), 0);
    return {
      branch,
      vehicles: vs.length,
      bookings: bs.length,
      revenue,
      net: bs.reduce((s, b) => s + netRental(b), 0),
      fine: bs.reduce((s, b) => s + (b.paidFine || 0), 0),
    };
  });
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  function exportReport() {
    saveOffice(
      "bao-cao-tn-drive.xlsx",
      excel([
        ["Chi nhánh", "Xe", "Đơn", "Doanh thu thuê (đ)", "Thu ròng thuê (đ)", "Phạt thu hộ (đ)"],
        ...rows.map((r) => [r.branch.name, r.vehicles, r.bookings, r.revenue, r.net, r.fine]),
        [],
        [
          "Đơn",
          "Chi nhánh",
          "Trạng thái",
          "Cọc",
          "Thu khi giao",
          "Phụ phí",
          "Hoàn",
          "Doanh thu thuê (đ)",
          "Phạt thu hộ (đ)",
        ],
        ...bookings.map((b) => [
          b.id,
          branches.find((x) => x.id === b.branchId)?.name || "",
          bookingStatus[b.status],
          b.paidDeposit || 0,
          b.paidBalance || 0,
          b.paidExtra || 0,
          b.paidRefund || 0,
          earned(b),
          b.paidFine || 0,
        ]),
      ]),
    );
  }
  return (
    <>
      <button className="btn" onClick={exportReport}>
        Xuất báo cáo Excel
      </button>
      <MetricGrid
        items={[
          { label: "Số chi nhánh", value: String(branches.length) },
          { label: "Tổng phương tiện", value: String(cars.length) },
          { label: "Tổng đơn thuê", value: String(bookings.length) },
          { label: "Doanh thu thuê xe", value: money(rows.reduce((n, r) => n + r.revenue, 0)) },
        ]}
      />
      <div className="content-grid">
        <Panel title="So sánh doanh thu theo chi nhánh">
          <div className="revenue-bars">
            {rows.map((r) => (
              <div className="revenue-bar" key={r.branch.id}>
                <div className="revenue-name">
                  <b>{r.branch.name}</b>
                  <span>{money(r.revenue)}</span>
                </div>
                <div className="bar-track">
                  <div style={{ width: (Math.max(0, r.revenue) / max) * 100 + "%" }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Cơ cấu trạng thái đơn">
          {(
            ["holding", "deposited", "kyc-approved", "rented", "completed", "cancelled"] as Booking["status"][]
          ).map((status) => (
            <div className="report-row" key={status}>
              <span>{bookingStatus[status]}</span>
              <b>{bookings.filter((b) => b.status === status).length}</b>
            </div>
          ))}
        </Panel>
      </div>
      <Panel
        title="Dữ liệu chi tiết theo chi nhánh"
        subtitle="Doanh thu gồm thực thu đơn hoàn thành và cọc giữ lại khi hủy. Thu ròng thuê bao gồm cả tiền đã nhận của đơn đang mở. Phạt nguội tách riêng."
      >
        <DataTable
          headers={["Chi nhánh", "Số xe", "Số đơn", "Doanh thu thuê xe", "Thu ròng thuê", "Phạt thu hộ"]}
          rows={rows.map((r) => [
            r.branch.name,
            String(r.vehicles),
            String(r.bookings),
            money(r.revenue),
            money(r.net),
            money(r.fine),
          ])}
        />
      </Panel>
    </>
  );
}
