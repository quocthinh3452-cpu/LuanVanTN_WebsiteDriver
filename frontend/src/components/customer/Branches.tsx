"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Phone, Search } from "lucide-react";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Pagination } from "../shared/UI";

const BRANCHES_PER_PAGE = 6;

export function Branches() {
  const { db } = useStore(),
    router = useRouter();
  const [page, setPage] = useState(1);

  const activeBranches = db.branches.filter((b) => b.active);
  const totalPages = Math.max(1, Math.ceil(activeBranches.length / BRANCHES_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedBranches = activeBranches.slice(
    (safePage - 1) * BRANCHES_PER_PAGE,
    safePage * BRANCHES_PER_PAGE
  );

  return (
    <div className="container public-page">
      <Heading
        eyebrow="MẠNG LƯỚI TN DRIVE"
        title="Hệ thống chi nhánh"
        desc={`Thông tin địa chỉ và số xe tại từng bãi xe (${BRANCHES_PER_PAGE} chi nhánh/trang).`}
        actions={
          <Link className="btn" href="/customer/tim-xe">
            <Search size={16} /> Tìm xe ngay
          </Link>
        }
      />
      <div className="branch-grid">
        {pagedBranches.map((b, i) => {
          const orderNum = (safePage - 1) * BRANCHES_PER_PAGE + i + 1;
          return (
            <Panel key={b.id}>
              <div className="branch-visual">
                <MapPin size={32} />
                <span>{orderNum.toString().padStart(2, "0")}</span>
              </div>
              <h2>{b.name}</h2>
              <p>
                <MapPin size={16} /> {b.address}
              </p>
              <p>
                <Phone size={16} /> {b.phone} · {b.hours}
              </p>
              <p>
                {db.vehicles.filter((v) => v.branchId === b.id && v.status === "ready").length} xe đang sẵn sàng tại
                bãi (chưa xét lịch thuê).
              </p>
              <div className="button-row">
                <a className="btn btn-secondary" href={b.mapsUrl} target="_blank" rel="noreferrer">
                  Xem Google Maps
                </a>
                <Button onClick={() => router.push("/customer/tim-xe?branch=" + b.id)}>Tìm xe ở đây</Button>
              </div>
            </Panel>
          );
        })}
      </div>
      <Pagination
        page={safePage}
        totalItems={activeBranches.length}
        pageSize={BRANCHES_PER_PAGE}
        unit="chi nhánh"
        onPageChange={setPage}
      />
    </div>
  );
}
