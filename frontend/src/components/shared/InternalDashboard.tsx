"use client";
import type { Role } from "@/lib/types";
import { useScope } from "./helpers";
import { Panel, Notice, DataTable, BookingBadge, MetricGrid } from "./UI";
import { dt, money, earned, netRental } from "@/lib/rules";

export function InternalDashboard({ role }: { role: Role }) {
  const { db, cars, bookings } = useScope(role);
  const paid = bookings;
  const income = paid.reduce((s, b) => s + earned(b), 0);
  const metrics = [
    { label: "Đơn thuê tại phạm vi", value: String(bookings.length), detail: "Tất cả trạng thái" },
    {
      label: "Xe sẵn sàng",
      value: String(cars.filter((v) => v.status === "ready").length),
      detail: `/ ${cars.length} phương tiện`,
    },
    {
      label: "Chờ xử lý KYC",
      value: String(bookings.filter((b) => b.status === "deposited").length),
      detail: "Cần nhân viên duyệt",
    },
    role === "staff"
      ? {
          label: "Đang thuê",
          value: String(bookings.filter((b) => b.status === "rented").length),
          detail: "Đã giao xe",
        }
      : { label: "Doanh thu thuê xe", value: money(income), detail: "Đơn hoàn thành và cọc giữ lại" },
  ];
  const ordered = [...bookings]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6);
  return (
    <>
      <MetricGrid items={metrics} />
      <div className="content-grid">
        <Panel title="Đơn thuê gần đây" subtitle="Các đơn thuê mới nhất.">
          <DataTable
            headers={["Đơn thuê", "Xe", "Ngày nhận", "Trạng thái"]}
            rows={ordered.map((b) => [
              <b key={b.id}>{b.id}</b>,
              db.vehicles.find((v) => v.id === b.vehicleId)?.name || "—",
              dt(b.start),
              <BookingBadge key={b.id} booking={b} />,
            ])}
          />
        </Panel>
        <Panel title="Quy trình cần xử lý">
          <div className="workflow-list">
            {[
              ["Đã đặt cọc", bookings.filter((b) => b.status === "deposited").length, "Thẩm định KYC"],
              ["Đã duyệt KYC", bookings.filter((b) => b.status === "kyc-approved").length, "Chuẩn bị bàn giao xe"],
              ["Đang thuê", bookings.filter((b) => b.status === "rented").length, "Chờ thu hồi xe"],
              [
                "Đang hậu kiểm phạt nguội",
                bookings.filter(
                  (b) =>
                    b.status === "completed" &&
                    ["dang_theo_doi", "phat_hien_vi_pham"].includes(b.fineReview?.state || ""),
                ).length,
                "Theo dõi sau trả xe",
              ],
            ].map(([a, n, label]) => (
              <div key={String(a)}>
                <div>
                  <b>{a}</b>
                  <span>{label}</span>
                </div>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <Notice>Phạm vi thống kê: {role === "admin" ? "toàn hệ thống" : "chi nhánh"}.</Notice>
        </Panel>
      </div>
    </>
  );
}
