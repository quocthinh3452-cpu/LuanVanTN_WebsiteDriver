"use client";
import { useState, useEffect, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Star, Plus, ChevronLeft, ChevronRight } from "lucide-react";
import { useStore } from "../shared/Store";
import { VehicleCard, Heading, Panel, Notice, Empty } from "../shared/UI";
import { days } from "@/lib/rules";
import { apiFetch, tnDriveApi } from "@/lib/api";

const CARS_PER_PAGE = 6;
const REVIEWS_PER_PAGE = 6;

type ApiAvailableVehicle = {
  id: number;
  branchId?: number;
  plate?: string;
  model?: string;
  seats?: number;
  dailyPrice?: number | string;
  imageUrl?: string | null;
};

interface BranchReviewItem {
  id: number;
  bookingId: number;
  customerName: string;
  rating: number;
  comment: string;
  reviewDate?: string;
  images?: string[];
  managerReply?: string;
}

const AVATAR_TONES = [
  { bg: "#dbeafe", color: "#1d4ed8" },
  { bg: "#dcfce7", color: "#15803d" },
  { bg: "#fef3c7", color: "#b45309" },
  { bg: "#f3e8ff", color: "#7e22ce" },
];

function getInitials(name: string): string {
  const parts = (name || "KH").trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function normalizeBranchId(raw: string | null): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  return /^\d+$/.test(trimmed) ? `b${trimmed}` : trimmed;
}

function toInputDateTime(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed) && !/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.slice(0, 16);
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

function toLocalIso(val: string): string {
  const input = toInputDateTime(val);
  return input ? `${input}:00` : "";
}

function toVnEpoch(val: string): number {
  const iso = toLocalIso(val);
  return iso ? new Date(`${iso}+07:00`).getTime() : NaN;
}

function isValidVnRange(start: string, end: string): boolean {
  const s = toVnEpoch(start);
  const e = toVnEpoch(end);
  return Number.isFinite(s) && Number.isFinite(e) && s > Date.now() && e > s;
}

function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize,
  unit,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  unit: string;
  onPageChange: (next: number) => void;
}) {
  if (totalItems <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <div className="tnd-pagination" role="navigation" aria-label="Phân trang">
      <span className="tnd-page-info">
        Hiển thị <b>{from}–{to}</b> trên tổng <b>{totalItems}</b> {unit}
      </span>
      <div className="tnd-page-controls">
        <button
          type="button"
          className="tnd-page-btn"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={16} /> Trước
        </button>
        {Array.from({ length: totalPages }).map((_, i) => {
          const p = i + 1;
          return (
            <button
              key={p}
              type="button"
              className={`tnd-page-num ${p === page ? "active" : ""}`}
              onClick={() => onPageChange(p)}
            >
              {p}
            </button>
          );
        })}
        <button
          type="button"
          className="tnd-page-btn"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Sau <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function SearchCars() {
  const { db, publicVehicles, catalogError } = useStore(),
    router = useRouter();

  const [branch, setBranch] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [urlReady, setUrlReady] = useState(false),
    [brand, setBrand] = useState(""),
    [category, setCategory] = useState(""),
    [maxPrice, setMaxPrice] = useState(""),
    [availableRows, setAvailableRows] = useState<ApiAvailableVehicle[]>([]),
    [loadedApi, setLoadedApi] = useState(false),
    [reloadKey, setReloadKey] = useState(0),
    [searchError, setSearchError] = useState(""),
    [formError, setFormError] = useState("");

  const [carPage, setCarPage] = useState(1);
  const [reviewPage, setReviewPage] = useState(1);
  const [branchReviews, setBranchReviews] = useState<BranchReviewItem[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qBranch = normalizeBranchId(params.get("branch"));
    const qStart = params.get("start");
    const qEnd = params.get("end");

    if (qBranch) setBranch(qBranch);
    if (qStart) {
      const parsedStart = toInputDateTime(qStart);
      if (parsedStart) setStart(parsedStart);
    }
    if (qEnd) {
      const parsedEnd = toInputDateTime(qEnd);
      if (parsedEnd) setEnd(parsedEnd);
    }
    setUrlReady(true);
  }, []);

  const activeBranches = useMemo(() => db.branches.filter((b) => b.active), [db.branches]);
  useEffect(() => {
    if (!urlReady || !activeBranches.length) return;
    if (!activeBranches.some((b) => b.id === branch)) {
      setBranch(activeBranches[0].id);
      setBrand("");
      setCategory("");
    }
  }, [urlReady, branch, activeBranches]);

  useEffect(() => {
    if (!urlReady || !branch) return;
    const params = new URLSearchParams(window.location.search);
    params.set("branch", branch);
    if (start) params.set("start", start);
    else params.delete("start");
    if (end) params.set("end", end);
    else params.delete("end");
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [urlReady, branch, start, end]);

  // Reset về trang 1 mỗi khi đổi điều kiện lọc
  useEffect(() => {
    setCarPage(1);
  }, [branch, start, end, brand, category, maxPrice, reloadKey]);

  const hasStart = Boolean(start.trim());
  const hasEnd = Boolean(end.trim());
  const branchOnly = !hasStart && !hasEnd;
  const hasBothDates = hasStart && hasEnd;
  const okay = hasBothDates && isValidVnRange(start, end);
  const branchReady = /^b\d+$/.test(branch);

  useEffect(() => {
    let live = true;
    setBranchReviews([]);
    setReviewPage(1);
    if (!branchReady) return;

    const numericBranchId = Number(branch.slice(1));
    setReviewsLoading(true);
    apiFetch<BranchReviewItem[]>(`/api/public/branches/${numericBranchId}/reviews`, {
      cache: "no-store",
    })
      .then((rows) => {
        if (live && Array.isArray(rows)) setBranchReviews(rows);
      })
      .catch(() => {
        if (live) setBranchReviews([]);
      })
      .finally(() => {
        if (live) setReviewsLoading(false);
      });

    return () => {
      live = false;
    };
  }, [branch, branchReady]);

  useEffect(() => {
    let live = true;
    setLoadedApi(false);
    setAvailableRows([]);
    setSearchError("");

    if (!urlReady || branchOnly || !okay || !branchReady) return;

    tnDriveApi
      .availableVehicles(Number(branch.slice(1)), toLocalIso(start), toLocalIso(end))
      .then((rows) => {
        if (!live) return;
        setAvailableRows((rows || []) as unknown as ApiAvailableVehicle[]);
        setLoadedApi(true);
      })
      .catch((e) => {
        if (live) setSearchError(e?.message || "Không kiểm tra được lịch xe.");
      });

    return () => {
      live = false;
    };
  }, [urlReady, branch, start, end, branchOnly, okay, branchReady, reloadKey]);

  const branchCatalog = useMemo(
    () => (publicVehicles || []).filter((v) => v.branchId === branch),
    [publicVehicles, branch]
  );

  const pool = useMemo(() => {
    if (branchOnly) return branchCatalog;
    if (!loadedApi) return [];
    const catalogById = new Map((publicVehicles || []).map((v) => [v.id, v]));
    return availableRows.map((row) => {
      const id = `v${row.id}`;
      const existing = catalogById.get(id);
      const rowBranchId = row.branchId ? `b${row.branchId}` : branch;
      return existing
        ? {
            ...existing,
            branchId: rowBranchId,
            plate: row.plate || existing.plate,
            name: row.model || existing.name,
            seats: row.seats ?? existing.seats,
            pricePerDay: Number(row.dailyPrice ?? existing.pricePerDay),
            image: row.imageUrl ?? existing.image,
          }
        : {
            id,
            branchId: rowBranchId,
            plate: row.plate || "",
            name: row.model || `Xe #${row.id}`,
            brand: "",
            category: "",
            seats: row.seats ?? 0,
            pricePerDay: Number(row.dailyPrice ?? 0),
            pricePerHour: 0,
            km: 0,
            fuel: 100,
            image: row.imageUrl || "",
            status: "ready" as const,
          };
    });
  }, [branchOnly, branchCatalog, loadedApi, availableRows, publicVehicles, branch]);

  const categoryOptions = useMemo(
    () => Array.from(new Set([...branchCatalog, ...pool].map((v) => v.category).filter(Boolean))),
    [branchCatalog, pool]
  );
  const brandOptions = useMemo(
    () => Array.from(new Set([...branchCatalog, ...pool].map((v) => v.brand).filter(Boolean))),
    [branchCatalog, pool]
  );

  const cars = pool.filter(
    (v) =>
      (!brand || v.brand === brand) &&
      (!category || v.category === category) &&
      (!maxPrice || v.pricePerDay <= Number(maxPrice)) &&
      (branchOnly || okay)
  );

  const totalCarPages = Math.max(1, Math.ceil(cars.length / CARS_PER_PAGE));
  const safeCarPage = Math.min(carPage, totalCarPages);
  const pagedCars = cars.slice((safeCarPage - 1) * CARS_PER_PAGE, safeCarPage * CARS_PER_PAGE);

  const totalReviewPages = Math.max(1, Math.ceil(branchReviews.length / REVIEWS_PER_PAGE));
  const safeReviewPage = Math.min(reviewPage, totalReviewPages);
  const pagedReviews = branchReviews.slice(
    (safeReviewPage - 1) * REVIEWS_PER_PAGE,
    safeReviewPage * REVIEWS_PER_PAGE
  );

  function changeCarPage(nextPage: number) {
    setCarPage(nextPage);
    document.getElementById("danh-sach-xe-ket-qua")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function find(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!branch) {
      setFormError("Vui lòng chọn chi nhánh nhận xe.");
      return;
    }
    if (branchOnly) return;
    if (!hasBothDates) {
      setFormError("Vui lòng nhập đủ ngày giờ nhận và trả, hoặc để trống cả hai để chỉ lọc theo chi nhánh.");
      return;
    }
    if (!isValidVnRange(start, end)) {
      setFormError("Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.");
      return;
    }
    setReloadKey((k) => k + 1);
  }

  function pick(id: string) {
    if (okay) {
      router.push(
        `/customer/chi-tiet-xe?xe=${encodeURIComponent(id)}&start=${encodeURIComponent(toInputDateTime(start))}&end=${encodeURIComponent(toInputDateTime(end))}`
      );
      return;
    }
    router.push(`/customer/chi-tiet-xe?xe=${encodeURIComponent(id)}`);
  }

  const currentBranch = db.branches.find((b) => b.id === branch);

  return (
    <div className="container public-page">
      <div className="tnd-page-top">
        <div>
          <Heading
            eyebrow="DANH SÁCH XE KHẢ DỤNG"
            title={currentBranch ? `Thuê xe tại ${currentBranch.name}` : "Tìm xe trống theo lịch"}
            desc={
              currentBranch?.address
                ? `Địa chỉ bãi xe: ${currentBranch.address} · Hiển thị ${CARS_PER_PAGE} xe mỗi trang.`
                : "Chọn chi nhánh để xem danh sách xe, hoặc nhập thêm ngày giờ để kiểm tra xe trống theo lịch."
            }
          />
        </div>
        <div className="tnd-page-top-actions">
          <Link href="/customer/dat-xe" className="btn">
            <Plus size={17} /> Tạo đơn đặt xe
          </Link>
        </div>
      </div>

      <div className="search-layout" id="danh-sach-xe-ket-qua">
        <Panel title="Tìm kiếm & bộ lọc">
          {formError && <Notice type="error">{formError}</Notice>}
          <form onSubmit={find} onChange={() => formError && setFormError("")} className="filter-form" noValidate>
            <label className="field">
              Chi nhánh nhận xe
              <select
                value={branch}
                onChange={(e) => {
                  setBranch(e.target.value);
                  setBrand("");
                  setCategory("");
                }}
              >
                {!activeBranches.length && <option value="">Đang tải chi nhánh...</option>}
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Ngày giờ nhận
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="field">
              Ngày giờ trả
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
            <label className="field">
              Loại xe
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Tất cả</option>
                {categoryOptions.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Hãng xe
              <select value={brand} onChange={(e) => setBrand(e.target.value)}>
                <option value="">Tất cả</option>
                {brandOptions.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Giá tối đa/ngày
              <select value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)}>
                <option value="">Không giới hạn</option>
                <option value="800000">800.000 ₫</option>
                <option value="1000000">1.000.000 ₫</option>
                <option value="1400000">1.400.000 ₫</option>
              </select>
            </label>
            <button className="btn btn-full" type="submit">
              <Search size={17} />
              {branchOnly ? "Xem xe chi nhánh" : "Kiểm tra xe trống"}
            </button>
            {(hasStart || hasEnd) && (
              <button
                type="button"
                className="btn btn-secondary btn-full"
                onClick={() => {
                  setStart("");
                  setEnd("");
                  setFormError("");
                }}
              >
                Xóa ngày giờ (chỉ lọc chi nhánh)
              </button>
            )}
          </form>
        </Panel>

        <div>
          <div className="result-line">
            <b>
              {branchOnly
                ? `${cars.length} xe tại chi nhánh (Trang ${safeCarPage}/${totalCarPages})`
                : okay
                  ? `${cars.length} xe phù hợp (Trang ${safeCarPage}/${totalCarPages})`
                  : "Chọn lại khoảng thời gian"}
            </b>
            <span>
              {currentBranch?.name || "—"} ·{" "}
              {branchOnly ? "Chưa lọc ngày giờ" : okay ? `${days(start, end)} ngày thuê` : "—"}
            </span>
          </div>
          {catalogError || searchError ? (
            <Empty title={catalogError || searchError} />
          ) : !activeBranches.length ? (
            <Empty title="Chưa có chi nhánh đang hoạt động" desc="Vui lòng thử lại sau." />
          ) : branchOnly && publicVehicles === null ? (
            <p role="status">Đang tải danh sách xe...</p>
          ) : !branchOnly && !hasBothDates ? (
            <Empty
              title="Chưa nhập đủ ngày giờ"
              desc="Nhập đủ ngày giờ nhận và trả, hoặc bấm xóa ngày giờ để xem toàn bộ xe của chi nhánh."
            />
          ) : !branchOnly && !okay ? (
            <Empty title="Khoảng thời gian chưa hợp lệ" desc="Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận." />
          ) : !branchReady || (!branchOnly && !loadedApi) ? (
            <p role="status">Đang kiểm tra lịch xe...</p>
          ) : pagedCars.length ? (
            <>
              <div className="car-grid compact">
                {pagedCars.map((v) => (
                  <VehicleCard key={v.id} vehicle={v} onPick={pick} />
                ))}
              </div>
              <PaginationBar
                page={safeCarPage}
                totalPages={totalCarPages}
                totalItems={cars.length}
                pageSize={CARS_PER_PAGE}
                unit="xe"
                onPageChange={changeCarPage}
              />
            </>
          ) : (
            <Empty
              title={branchOnly ? "Chi nhánh này chưa có xe" : "Chưa có xe trống"}
              desc="Thử thay đổi thời gian, bộ lọc hoặc chi nhánh khác."
            />
          )}
        </div>
      </div>

      {/* NHỮNG NHẬN XÉT TẠI CHI NHÁNH */}
      <section className="tnd-branch-reviews" id="nhan-xet-chi-nhanh">
        <div className="tnd-center-head">
          <h2>Những nhận xét tại {currentBranch?.name || "chi nhánh"}</h2>
          <p>
            {branchReviews.length > 0
              ? `Tổng hợp ${branchReviews.length} đánh giá thực tế từ khách hàng đã hoàn thành chuyến đi tại bãi xe`
              : "Đánh giá thực tế từ khách hàng sau khi trải nghiệm dịch vụ tại chi nhánh"}
          </p>
        </div>

        {reviewsLoading ? (
          <p role="status" style={{ textAlign: "center" }}>
            Đang tải nhận xét khách hàng...
          </p>
        ) : pagedReviews.length === 0 ? (
          <Empty
            title={`Chưa có nhận xét nào tại ${currentBranch?.name || "chi nhánh này"}`}
            desc="Sau khi khách hàng hoàn tất chuyến đi và gửi đánh giá, nhận xét sẽ hiển thị tại đây."
          />
        ) : (
          <>
            <div className="tnd-review-grid">
              {pagedReviews.map((r, idx) => {
                const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
                return (
                  <article key={r.id} className="tnd-review-card">
                    <div className="tnd-review-top">
                      <div className="tnd-review-author">
                        <div
                          className="tnd-review-avatar"
                          style={{ background: tone.bg, color: tone.color }}
                          aria-hidden="true"
                        >
                          {getInitials(r.customerName)}
                        </div>
                        <div>
                          <b>{r.customerName || "Khách hàng"}</b>
                          <div className="tnd-review-stars" aria-label={`${r.rating} trên 5 sao`}>
                            {Array.from({ length: 5 }).map((_, starIdx) => (
                              <Star
                                key={starIdx}
                                size={16}
                                fill={starIdx < r.rating ? "#f59e0b" : "none"}
                                color={starIdx < r.rating ? "#f59e0b" : "#cbd5e1"}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <span className="tnd-review-date">
                        {r.reviewDate || `Đơn #${r.bookingId}`}
                      </span>
                    </div>

                    <p className="tnd-review-comment">
                      {r.comment || "Khách hàng đã đánh giá chuyến đi 5 sao."}
                    </p>

                    {Array.isArray(r.images) && r.images.length > 0 && (
                      <div className="tnd-review-photos">
                        {r.images.map((img, imgIdx) => (
                          <a key={imgIdx} href={img} target="_blank" rel="noopener noreferrer">
                            <img src={img} alt={`Ảnh nhận xét ${imgIdx + 1}`} />
                          </a>
                        ))}
                      </div>
                    )}

                    {r.managerReply && (
                      <div className="tnd-review-reply">
                        <b>Phản hồi từ TN DRIVE:</b> {r.managerReply}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            <PaginationBar
              page={safeReviewPage}
              totalPages={totalReviewPages}
              totalItems={branchReviews.length}
              pageSize={REVIEWS_PER_PAGE}
              unit="nhận xét"
              onPageChange={(next) => {
                setReviewPage(next);
                document
                  .getElementById("nhan-xet-chi-nhanh")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
