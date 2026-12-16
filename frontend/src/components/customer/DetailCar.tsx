"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Star, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useStore } from "../shared/Store";
import { Heading, Panel, Button, Pill } from "../shared/UI";
import { futureHours } from "../shared/time";
import { queryParam } from "../shared/helpers";
import { apiFetch, tnDriveApi } from "@/lib/api";
import { money } from "@/lib/rules";

const REVIEWS_PER_PAGE = 5;

interface VehicleReviewItem {
  id: number;
  bookingId: number;
  customerName: string;
  rating: number;
  comment: string;
  images: string[];
  managerReply: string;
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

function isValidVnRange(start: string, end: string): boolean {
  const sIso = toLocalIso(start);
  const eIso = toLocalIso(end);
  const s = sIso ? new Date(`${sIso}+07:00`).getTime() : NaN;
  const e = eIso ? new Date(`${eIso}+07:00`).getTime() : NaN;
  return Number.isFinite(s) && Number.isFinite(e) && s > Date.now() && e > s;
}

export function DetailCar() {
  const { db, publicVehicles, catalogError } = useStore(),
    router = useRouter();
  const [id, setId] = useState(""),
    [start, setStart] = useState(futureHours(24)),
    [end, setEnd] = useState(futureHours(72)),
    [avail, setAvail] = useState(false),
    [checking, setChecking] = useState(false),
    [checkError, setCheckError] = useState("");

  const [reviews, setReviews] = useState<VehicleReviewItem[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewPage, setReviewPage] = useState(1);

  useEffect(() => {
    const rawId = (queryParam("xe") || "").trim();
    if (rawId) setId(/^\d+$/.test(rawId) ? `v${rawId}` : rawId);

    const parsedStart = toInputDateTime(queryParam("start") || "");
    const parsedEnd = toInputDateTime(queryParam("end") || "");
    if (parsedStart) setStart(parsedStart);
    if (parsedEnd) setEnd(parsedEnd);
  }, []);

  const v = publicVehicles?.find((item) => item.id === id);
  const branch = db.branches.find((b) => b.id === v?.branchId);
  const rangeValid = isValidVnRange(start, end);

  useEffect(() => {
    let live = true;
    setAvail(false);
    setChecking(false);
    setCheckError("");
    if (!v || !/^b\d+$/.test(v.branchId) || !rangeValid) return;

    const vehicleId = v.id;
    setChecking(true);
    tnDriveApi
      .availableVehicles(Number(v.branchId.slice(1)), toLocalIso(start), toLocalIso(end))
      .then((rows) => {
        if (live) setAvail(rows.some((r) => `v${r.id}` === vehicleId));
      })
      .catch((err) => {
        if (live) {
          setCheckError((err as { message?: string } | null)?.message || "Không kiểm tra được lịch xe.");
        }
      })
      .finally(() => {
        if (live) setChecking(false);
      });

    return () => {
      live = false;
    };
  }, [v?.id, v?.branchId, start, end, rangeValid]);

  // Tải danh sách đánh giá công khai của xe từ Backend MySQL
  useEffect(() => {
    let live = true;
    setReviews([]);
    setReviewPage(1);
    if (!v) return;
    const numericVehicleId = Number(v.id.replace(/\D/g, ""));
    if (!numericVehicleId) return;

    setReviewsLoading(true);
    apiFetch<VehicleReviewItem[]>(`/api/public/vehicles/${numericVehicleId}/reviews`, {
      cache: "no-store",
    })
      .then((rows) => {
        if (live && Array.isArray(rows)) setReviews(rows);
      })
      .catch(() => {
        if (live) setReviews([]);
      })
      .finally(() => {
        if (live) setReviewsLoading(false);
      });

    return () => {
      live = false;
    };
  }, [v?.id]);

  if (!v) {
    return (
      <div className="container public-page">
        <Panel>
          <p>{catalogError || (!publicVehicles ? "Đang tải phương tiện..." : "Không tìm thấy phương tiện này.")}</p>
          <Link href="/customer/tim-xe">Quay lại tìm xe</Link>
        </Panel>
      </div>
    );
  }

  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / reviews.length).toFixed(1)
      : null;

  const totalReviewPages = Math.max(1, Math.ceil(reviews.length / REVIEWS_PER_PAGE));
  const safeReviewPage = Math.min(reviewPage, totalReviewPages);
  const pagedReviews = reviews.slice(
    (safeReviewPage - 1) * REVIEWS_PER_PAGE,
    safeReviewPage * REVIEWS_PER_PAGE
  );

  const canBook = avail && !checking && rangeValid && !checkError;
  const bookHref = `/customer/dat-xe?xe=${encodeURIComponent(v.id)}&start=${encodeURIComponent(
    toInputDateTime(start)
  )}&end=${encodeURIComponent(toInputDateTime(end))}`;

  return (
    <div className="container public-page">
      <Heading
        eyebrow="THÔNG TIN PHƯƠNG TIỆN"
        title={v.name}
        desc={`${v.brand} · ${v.category} · ${v.seats} chỗ · ${v.plate}`}
        actions={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href="/customer/tim-xe" className="btn btn-secondary">
              <ArrowLeft size={16} /> Danh sách xe
            </Link>
            <Button disabled={!canBook} onClick={() => router.push(bookHref)}>
              Tiếp tục đặt xe <ArrowRight size={16} />
            </Button>
          </div>
        }
      />
      <div className="detail-grid">
        <div>
          <div className="detail-photo">
            {v.image?.trim() ? (
              <img src={v.image} alt={"Ảnh xe " + v.name} />
            ) : (
              <div className="vehicle-photo-empty">Chưa có ảnh xe</div>
            )}
          </div>
          <Panel title="Thông số và dịch vụ">
            <div className="spec-grid">
              <div>
                <span>Biển số</span>
                <b>{v.plate}</b>
              </div>
              <div>
                <span>Số chỗ</span>
                <b>{v.seats} chỗ</b>
              </div>
              <div>
                <span>Km hiện tại</span>
                <b>{v.km.toLocaleString("vi-VN")} km</b>
              </div>
              <div>
                <span>Bãi nhận</span>
                <b>{branch?.name || "—"}</b>
              </div>
            </div>
          </Panel>

          <div id="danh-gia-xe">
            <Panel
              title="Đánh giá từ khách hàng"
              subtitle={
                avgRating
                  ? `Điểm trung bình ${avgRating}/5 sao từ ${reviews.length} chuyến đi đã hoàn thành (${REVIEWS_PER_PAGE} đánh giá/trang)`
                  : "Chưa có đánh giá công khai cho phương tiện này"
              }
            >
              {reviewsLoading ? (
                <p>Đang tải đánh giá...</p>
              ) : reviews.length === 0 ? (
                <p style={{ color: "#64748b", margin: 0 }}>
                  Chưa có nhận xét nào. Đánh giá của khách hàng sau khi hoàn thành chuyến đi sẽ hiển thị tại đây.
                </p>
              ) : (
                <>
                  <div style={{ display: "grid", gap: 16 }}>
                    {pagedReviews.map((r) => (
                      <div
                        key={r.id}
                        style={{
                          padding: 16,
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          background: "#f8fafc",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <div>
                            <b style={{ color: "#0f172a" }}>{r.customerName || "Khách hàng"}</b>{" "}
                            <span style={{ color: "#64748b", fontSize: 13 }}>· Đơn #{r.bookingId}</span>
                          </div>
                          <div
                            style={{ display: "inline-flex", alignItems: "center", gap: 2 }}
                            aria-label={`${r.rating} trên 5 sao`}
                          >
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star
                                key={idx}
                                size={16}
                                fill={idx < r.rating ? "#f59e0b" : "none"}
                                color={idx < r.rating ? "#f59e0b" : "#cbd5e1"}
                              />
                            ))}
                          </div>
                        </div>

                        {r.comment && (
                          <p style={{ margin: "0 0 10px 0", color: "#1e293b", lineHeight: 1.5 }}>{r.comment}</p>
                        )}

                        {Array.isArray(r.images) && r.images.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: r.managerReply ? 10 : 0 }}>
                            {r.images.map((img, idx) => (
                              <a key={idx} href={img} target="_blank" rel="noopener noreferrer">
                                <img
                                  src={img}
                                  alt={`Ảnh đánh giá ${idx + 1}`}
                                  style={{
                                    width: 88,
                                    height: 66,
                                    objectFit: "cover",
                                    borderRadius: 8,
                                    border: "1px solid #cbd5e1",
                                  }}
                                />
                              </a>
                            ))}
                          </div>
                        )}

                        {r.managerReply && (
                          <div
                            style={{
                              marginTop: 8,
                              padding: "10px 12px",
                              borderRadius: 8,
                              background: "#eff6ff",
                              borderLeft: "3px solid #2563eb",
                              fontSize: 14,
                              color: "#1e3a8a",
                            }}
                          >
                            <b>Phản hồi từ TN DRIVE:</b> {r.managerReply}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {reviews.length > REVIEWS_PER_PAGE && (
                    <div className="tnd-pagination" role="navigation" aria-label="Phân trang đánh giá xe">
                      <span className="tnd-page-info">
                        Hiển thị{" "}
                        <b>
                          {(safeReviewPage - 1) * REVIEWS_PER_PAGE + 1}–
                          {Math.min(safeReviewPage * REVIEWS_PER_PAGE, reviews.length)}
                        </b>{" "}
                        trên tổng <b>{reviews.length}</b> đánh giá
                      </span>
                      <div className="tnd-page-controls">
                        <button
                          type="button"
                          className="tnd-page-btn"
                          disabled={safeReviewPage <= 1}
                          onClick={() => {
                            setReviewPage(safeReviewPage - 1);
                            document
                              .getElementById("danh-gia-xe")
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          <ChevronLeft size={16} /> Trước
                        </button>
                        {Array.from({ length: totalReviewPages }).map((_, idx) => {
                          const p = idx + 1;
                          return (
                            <button
                              key={p}
                              type="button"
                              className={`tnd-page-num ${p === safeReviewPage ? "active" : ""}`}
                              onClick={() => {
                                setReviewPage(p);
                                document
                                  .getElementById("danh-gia-xe")
                                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
                              }}
                            >
                              {p}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          className="tnd-page-btn"
                          disabled={safeReviewPage >= totalReviewPages}
                          onClick={() => {
                            setReviewPage(safeReviewPage + 1);
                            document
                              .getElementById("danh-gia-xe")
                              ?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                        >
                          Sau <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Panel>
          </div>
        </div>

        <Panel title="Đặt xe này">
          <div className="big-price">
            {money(v.pricePerDay)} <small>/ ngày</small>
          </div>
          <p>Kiểm tra ngày giờ trước khi giữ xe.</p>
          <label className="field">
            Nhận xe
            <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            Trả xe
            <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          {checkError ? (
            <Pill tone="red">{checkError}</Pill>
          ) : !rangeValid ? (
            <Pill tone="orange">Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận</Pill>
          ) : checking ? (
            <Pill>Đang kiểm tra lịch...</Pill>
          ) : avail ? (
            <Pill tone="green">Xe trống trong khoảng đã chọn</Pill>
          ) : (
            <Pill tone="orange">Không khả dụng trong khoảng đã chọn</Pill>
          )}
          <div style={{ marginTop: 24 }}>
            <Button disabled={!canBook} onClick={() => router.push(bookHref)}>
              Tiếp tục đặt xe <ArrowRight size={16} />
            </Button>
          </div>
          <div className="spacer-sm" />
          <Link className="text-link" href={`/customer/dat-xe-nhanh?xe=${encodeURIComponent(v.id)}`}>
            Đặt nhanh (không cần tài khoản) →
          </Link>
        </Panel>
      </div>
    </div>
  );
}
