"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useMemo, type FormEvent } from "react";
import {
  ArrowRight,
  Search,
  MapPin,
  Calendar,
  CarFront,
  UserCheck,
  ShieldCheck,
  Copy,
  Check,
  Clock,
  FileCheck2,
  Wallet,
  KeyRound,
  Sparkles,
  Shield,
} from "lucide-react";
import { useStore } from "../shared/Store";
import { VehicleCard, Empty, Notice } from "../shared/UI";

const HERO_FALLBACK_IMG =
  "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1800&q=80";

const CITY_BACKDROPS = [
  "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1555921015-5532091f6026?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=900&q=80",
];

interface PromoItem {
  code: string;
  badge: string;
  title: string;
  desc: string;
  theme: "emerald" | "blue" | "amber";
}

export function PublicHome() {
  const { db, publicVehicles, catalogError } = useStore(),
    router = useRouter();
  const [serviceMode, setServiceMode] = useState<"self" | "driver">("self");
  const [branch, setBranch] = useState(""),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [formError, setFormError] = useState(""),
    [copiedCode, setCopiedCode] = useState("");

  const banner = db.banner;
  const activeBranches = useMemo(() => db.branches.filter((b) => b.active), [db.branches]);
  const readyVehicles = useMemo(
    () => (publicVehicles || []).filter((v) => v.status === "ready"),
    [publicVehicles]
  );
  const featuredCars = readyVehicles.slice(0, 6);

  // Kết hợp mã voucher thật từ hệ thống (nếu có) với gói ưu đãi mặc định
  const promos: PromoItem[] = useMemo(() => {
    const rawVouchers =
      (
        db as unknown as {
          vouchers?: Array<{
            code?: string;
            label?: string;
            description?: string;
            active?: boolean;
          }>;
        }
      ).vouchers || [];
    const activeVouchers = rawVouchers.filter((v) => v && v.code && v.active !== false);
    const defaults: PromoItem[] = [
      {
        code: "TNDWELCOME",
        badge: "ƯU ĐÃI KHÁCH MỚI",
        title: "Giảm ngay 100.000đ cho chuyến đầu tiên",
        desc: "Áp dụng khi đặt xe tự lái hoặc có tài xế trực tuyến trên hệ thống TN DRIVE.",
        theme: "emerald",
      },
      {
        code: "BINTAN50",
        badge: "ĐẶT XE CUỐI TUẦN",
        title: "Ưu đãi 50.000đ tại chi nhánh Bình Tân",
        desc: "Nhận xe nhanh tại bãi, miễn phí kiểm tra và vệ sinh nội thất trước chuyến đi.",
        theme: "blue",
      },
      {
        code: "TNDRIVEVIP",
        badge: "THUÊ DÀI NGÀY",
        title: "Tiết kiệm chi phí cho hành trình từ 3 ngày",
        desc: "Tự do vi vu liên tỉnh với dòng xe SUV, MPV 7 chỗ đời mới tiết kiệm nhiên liệu.",
        theme: "amber",
      },
    ];

    if (!activeVouchers.length) return defaults;
    const themes: Array<"emerald" | "blue" | "amber"> = ["emerald", "blue", "amber"];
    const mapped = activeVouchers.slice(0, 3).map((v, idx) => ({
      code: String(v.code),
      badge: "MÃ GIẢM GIÁ ĐANG MỞ",
      title: v.label || `Nhập mã ${v.code} nhận ưu đãi trực tiếp`,
      desc: v.description || "Áp dụng trực tiếp tại bước thanh toán tiền cọc 30% trên TN DRIVE.",
      theme: themes[idx % themes.length],
    }));
    while (mapped.length < 3) {
      mapped.push(defaults[mapped.length]);
    }
    return mapped;
  }, [db]);

  useEffect(() => {
    if (!activeBranches.some((b) => b.id === branch)) {
      setBranch(activeBranches[0]?.id || "");
    }
  }, [activeBranches, branch]);

  function copyPromo(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? "" : prev)), 2000);
  }

  function find(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!branch) {
      setFormError("Vui lòng chọn chi nhánh nhận xe.");
      return;
    }

    const hasStart = Boolean(start.trim());
    const hasEnd = Boolean(end.trim());

    if (!hasStart && !hasEnd) {
      router.push(`/customer/tim-xe?branch=${encodeURIComponent(branch)}`);
      return;
    }

    if (!hasStart || !hasEnd) {
      setFormError("Vui lòng nhập đủ ngày giờ nhận và trả, hoặc để trống cả hai để chỉ lọc theo chi nhánh.");
      return;
    }

    const s = start.length >= 16 ? new Date(`${start.slice(0, 16)}:00+07:00`).getTime() : NaN;
    const en = end.length >= 16 ? new Date(`${end.slice(0, 16)}:00+07:00`).getTime() : NaN;
    if (!Number.isFinite(s) || !Number.isFinite(en) || s <= Date.now() || en <= s) {
      setFormError("Giờ nhận phải ở tương lai và giờ trả phải sau giờ nhận.");
      return;
    }

    router.push(
      `/customer/tim-xe?branch=${encodeURIComponent(branch)}&start=${encodeURIComponent(start.slice(0, 16))}&end=${encodeURIComponent(end.slice(0, 16))}`
    );
  }

  const heroImageUrl =
    banner.enabled && banner.image?.trim() ? banner.image.trim() : HERO_FALLBACK_IMG;

  return (
    <div className="tnd-landing">
      {/* 1. HERO BANNER BO GÓC LỚN + FLOATING SEARCH BAR */}
      <section className="container tnd-hero-wrap">
        <div
          className="tnd-hero-card"
          style={{
            backgroundImage: `linear-gradient(180deg, rgba(13, 30, 54, 0.45) 0%, rgba(13, 30, 54, 0.72) 100%), url("${heroImageUrl}")`,
          }}
        >
          <div className="tnd-hero-center">
            <h1>
              {banner.enabled && banner.heading?.trim()
                ? banner.heading
                : "TN DRIVE - Cùng Bạn Trên Mọi Hành Trình"}
            </h1>
            <div className="tnd-hero-divider" />
            <p>
              {banner.enabled && banner.subtitle?.trim() ? (
                banner.subtitle
              ) : (
                <>
                  Trải nghiệm sự khác biệt từ <span>hệ thống xe gia đình đời mới</span> giao nhận minh bạch
                </>
              )}
            </p>
          </div>
        </div>

        {/* Hộp tìm kiếm nổi đè lên mép dưới Hero */}
        <div className="tnd-search-dock">
          <div className="tnd-search-tabs" role="tablist">
            <button
              type="button"
              className={`tnd-tab ${serviceMode === "self" ? "active" : ""}`}
              onClick={() => setServiceMode("self")}
            >
              <CarFront size={18} />
              <div>
                <b>Tự lái</b>
                <span>Thuê ngày linh hoạt</span>
              </div>
            </button>
            <button
              type="button"
              className={`tnd-tab ${serviceMode === "driver" ? "active" : ""}`}
              onClick={() => setServiceMode("driver")}
            >
              <UserCheck size={18} />
              <div>
                <b>Có tài xế</b>
                <span>Đưa đón tận nơi</span>
              </div>
            </button>
          </div>

          <form
            className="tnd-search-box"
            onSubmit={find}
            onChange={() => formError && setFormError("")}
            noValidate
          >
            <div className="tnd-search-cell">
              <div className="tnd-cell-label">
                <MapPin size={16} /> Địa điểm nhận xe
              </div>
              <select value={branch} onChange={(e) => setBranch(e.target.value)}>
                {!activeBranches.length && (
                  <option value="">
                    {db.branches.length ? "Chưa có chi nhánh hoạt động" : "Đang tải chi nhánh..."}
                  </option>
                )}
                {activeBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tnd-search-divider" />

            <div className="tnd-search-cell">
              <div className="tnd-cell-label">
                <Calendar size={16} /> Thời gian nhận xe
              </div>
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>

            <div className="tnd-search-divider" />

            <div className="tnd-search-cell">
              <div className="tnd-cell-label">
                <Calendar size={16} /> Thời gian trả xe
              </div>
              <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>

            <button className="tnd-search-submit" type="submit">
              <Search size={18} /> Tìm Xe
            </button>
          </form>
          {formError && (
            <div style={{ marginTop: 12 }}>
              <Notice type="error">{formError}</Notice>
            </div>
          )}
        </div>
      </section>

      {/* 2. CHƯƠNG TRÌNH KHUYẾN MÃI */}
      <section className="container tnd-section">
        <div className="tnd-center-head">
          <h2>Chương Trình Khuyến Mãi</h2>
          <p>Nhận nhiều ưu đãi hấp dẫn từ TN DRIVE</p>
        </div>
        <div className="tnd-promo-grid">
          {promos.map((p) => (
            <div key={p.code} className={`tnd-promo-card ${p.theme}`}>
              <span className="tnd-promo-badge">
                <Sparkles size={13} /> {p.badge}
              </span>
              <h3>{p.title}</h3>
              <p>{p.desc}</p>
              <div className="tnd-promo-footer">
                <div className="tnd-promo-code">
                  <small>NHẬP MÃ</small>
                  <b>{p.code}</b>
                </div>
                <button
                  type="button"
                  className="tnd-promo-copy"
                  onClick={() => copyPromo(p.code)}
                >
                  {copiedCode === p.code ? (
                    <>
                      <Check size={15} /> Đã chép
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Sao chép
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. XE DÀNH CHO BẠN */}
      <section className="tnd-section-alt">
        <div className="container">
          <div className="tnd-center-head">
            <h2>Xe Dành Cho Bạn</h2>
            <p>Khám phá các dòng xe đời mới đang sẵn sàng bàn giao ngay tại bãi</p>
          </div>
          {catalogError ? (
            <Empty title={catalogError} />
          ) : publicVehicles === null ? (
            <p role="status" style={{ textAlign: "center" }}>
              Đang tải danh sách phương tiện...
            </p>
          ) : featuredCars.length ? (
            <>
              <div className="car-grid">
                {featuredCars.map((v) => (
                  <VehicleCard
                    key={v.id}
                    vehicle={v}
                    onPick={(id) => router.push(`/customer/chi-tiet-xe?xe=${encodeURIComponent(id)}`)}
                  />
                ))}
              </div>
              <div className="tnd-center-cta">
                <Link href="/customer/tim-xe" className="btn">
                  Xem tất cả {readyVehicles.length} xe sẵn sàng <ArrowRight size={17} />
                </Link>
              </div>
            </>
          ) : (
            <Empty title="Chưa có phương tiện sẵn sàng" desc="Vui lòng thử lại sau." />
          )}
        </div>
      </section>

      {/* 4. HÀNH TRÌNH CỦA BẠN LUÔN ĐƯỢC BẢO VỆ */}
      <section className="container tnd-section">
        <div className="tnd-center-head">
          <h2>Hành Trình Của Bạn Luôn Được Bảo Vệ</h2>
          <p>An tâm tuyệt đối với gói bảo hiểm chuyến đi và quy trình kiểm định 2 chiều</p>
        </div>

        <div className="tnd-shield-banner">
          <div className="tnd-shield-copy">
            <span className="tnd-shield-tag">BẢO HIỂM THUÊ XE · AN TÂM HÀNH TRÌNH</span>
            <h3>Bảo hiểm vật chất xe & Bảo hiểm người ngồi trên xe</h3>
            <p>
              Mọi chuyến đi trên TN DRIVE đều được lập biên bản bàn giao rõ ràng bằng hình ảnh,
              hỗ trợ xử lý sự cố 24/7 và bảo vệ quyền lợi minh bạch cho khách hàng.
            </p>
            <Link href="/customer/tim-xe" className="tnd-shield-link">
              Khám phá xe có bảo hiểm <ArrowRight size={16} />
            </Link>
          </div>
          <div className="tnd-shield-emblem" aria-hidden="true">
            <div className="tnd-shield-ring">
              <ShieldCheck size={64} />
            </div>
            <b>100% Minh Bạch</b>
            <span>Biên bản giao nhận số hóa</span>
          </div>
        </div>

        <div className="tnd-partners">
          <div className="tnd-partner-card">
            <b style={{ color: "#e67e22" }}>GLOBAL CARE</b>
            <span>Bảo hiểm số toàn diện</span>
          </div>
          <div className="tnd-partner-card">
            <b style={{ color: "#15803d" }}>MIC</b>
            <span>Bảo hiểm Quân Đội</span>
          </div>
          <div className="tnd-partner-card">
            <b style={{ color: "#0369a1" }}>VNI</b>
            <span>Bảo hiểm Hàng Không</span>
          </div>
          <div className="tnd-partner-card">
            <b style={{ color: "#dc2626" }}>PVI INSURANCE</b>
            <span>Bảo hiểm Dầu Khí</span>
          </div>
        </div>
      </section>

      {/* 5. ĐỊA ĐIỂM NỔI BẬT (HỆ THỐNG CHI NHÁNH) */}
      <section className="tnd-section-alt">
        <div className="container">
          <div className="tnd-center-head">
            <h2>Địa Điểm Nổi Bật</h2>
            <p>Nhận xe nhanh chóng tại hệ thống bãi xe TN DRIVE phủ khắp các khu vực trọng điểm</p>
          </div>
          <div className="tnd-place-grid">
            {activeBranches.map((b, idx) => {
              const count = readyVehicles.filter((v) => v.branchId === b.id).length;
              const bg = CITY_BACKDROPS[idx % CITY_BACKDROPS.length];
              return (
                <Link
                  key={b.id}
                  href={`/customer/tim-xe?branch=${encodeURIComponent(b.id)}`}
                  className="tnd-place-card"
                  style={{
                    backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.08) 35%, rgba(15, 23, 42, 0.85) 100%), url("${bg}")`,
                  }}
                >
                  <div className="tnd-place-info">
                    <b>{b.name}</b>
                    <span>{count > 0 ? `${count} xe sẵn sàng` : b.address}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. ƯU ĐIỂM CỦA TN DRIVE */}
      <section className="container tnd-section">
        <div className="tnd-center-head">
          <h2>Ưu Điểm Của TN DRIVE</h2>
          <p>Những tính năng giúp bạn dễ dàng hơn khi thuê xe trên TN DRIVE</p>
        </div>
        <div className="tnd-feature-grid">
          {[
            {
              icon: <Shield size={32} />,
              title: "Lái xe an toàn cùng TN DRIVE",
              desc: "Xe luôn được vệ sinh khử khuẩn, kiểm tra kỹ thuật và bảo dưỡng định kỳ trước mỗi lượt giao.",
            },
            {
              icon: <Clock size={32} />,
              title: "An tâm đặt xe",
              desc: "Hệ thống giữ xe tự động 10 phút giúp bạn chủ động hoàn tất thanh toán cọc mà không lo trùng lịch.",
            },
            {
              icon: <FileCheck2 size={32} />,
              title: "Thủ tục đơn giản",
              desc: "Chỉ cần CCCD gắn chip và Giấy phép lái xe hợp lệ, xác minh KYC trực tuyến một lần duy nhất.",
            },
            {
              icon: <Wallet size={32} />,
              title: "Thanh toán dễ dàng",
              desc: "Đặt cọc trước 30% qua MoMo, VNPay hoặc chuyển khoản; thanh toán 70% còn lại khi nhận xe.",
            },
            {
              icon: <KeyRound size={32} />,
              title: "Giao nhận đúng giờ",
              desc: "Đối chiếu chỉ số km, mức nhiên liệu và hình ảnh hiện trạng minh bạch ngay tại chi nhánh.",
            },
            {
              icon: <CarFront size={32} />,
              title: "Dòng xe đa dạng",
              desc: "Đầy đủ các dòng xe từ Sedan tiết kiệm, CUV đô thị đến SUV và MPV 7 chỗ cho gia đình.",
            },
          ].map((item) => (
            <div key={item.title} className="tnd-feature-card">
              <div className="tnd-feature-icon">{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. DỊCH VỤ CỦA TN DRIVE */}
      <section className="tnd-section-alt">
        <div className="container">
          <div className="tnd-center-head">
            <h2>Dịch Vụ Của TN DRIVE</h2>
            <p>Lựa chọn hình thức di chuyển phù hợp nhất cho nhu cầu của bạn</p>
          </div>
          <div className="tnd-service-grid">
            <div
              className="tnd-service-card"
              style={{
                backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.15) 0%, rgba(15, 23, 42, 0.88) 100%), url("https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1100&q=80")`,
              }}
            >
              <div className="tnd-service-body">
                <h3>Xe đã sẵn sàng. Bắt đầu hành trình ngay!</h3>
                <p>Tự tay cầm lái chiếc xe bạn yêu thích cho hành trình thêm hứng khởi.</p>
                <Link href="/customer/tim-xe" className="tnd-service-btn">
                  Thuê xe tự lái
                </Link>
              </div>
            </div>

            <div
              className="tnd-service-card"
              style={{
                backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.15) 0%, rgba(15, 23, 42, 0.88) 100%), url("https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1100&q=80")`,
              }}
            >
              <div className="tnd-service-body right">
                <h3>Tài xế của bạn đã đến!</h3>
                <p>Chuyến đi thêm thư thái cùng đội ngũ tài xế chuyên nghiệp trên TN DRIVE.</p>
                <Link href="/customer/dat-xe" className="tnd-service-btn">
                  Thuê xe có tài xế
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. HƯỚNG DẪN THUÊ XE 4 BƯỚC */}
      <section className="container tnd-section">
        <div className="tnd-center-head">
          <h2>Hướng Dẫn Thuê Xe</h2>
          <p>Chỉ với 4 bước đơn giản để trải nghiệm thuê xe TN DRIVE một cách nhanh chóng</p>
        </div>
        <div className="tnd-steps-grid">
          {[
            {
              step: "01",
              icon: <Search size={34} />,
              title: "Đặt xe trên web TN DRIVE",
              desc: "Chọn mẫu xe, chi nhánh và khung giờ mong muốn.",
            },
            {
              step: "02",
              icon: <KeyRound size={34} />,
              title: "Nhận xe tại chi nhánh",
              desc: "Duyệt KYC, thanh toán 70% còn lại và ký biên bản giao xe.",
            },
            {
              step: "03",
              icon: <CarFront size={34} />,
              title: "Bắt đầu hành trình",
              desc: "Tự do tận hưởng chuyến đi an toàn và tiện nghi.",
            },
            {
              step: "04",
              icon: <ShieldCheck size={34} />,
              title: "Trả xe & kết thúc chuyến đi",
              desc: "Kiểm tra hiện trạng xe, quyết toán và gửi đánh giá.",
            },
          ].map((s) => (
            <div key={s.step} className="tnd-step-card">
              <div className="tnd-step-art">{s.icon}</div>
              <div className="tnd-step-title">
                <span>{s.step}</span>
                <h3>{s.title}</h3>
              </div>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 9. TN DRIVE BLOG */}
      <section className="tnd-section-alt">
        <div className="container">
          <div className="tnd-center-head">
            <h2>TN DRIVE Blog</h2>
            <p>Kinh nghiệm thuê xe tự lái và gợi ý cung đường du lịch hấp dẫn</p>
          </div>
          <div className="tnd-blog-grid">
            <div className="tnd-blog-stack">
              <Link
                href="/customer/tim-xe"
                className="tnd-blog-card small"
                style={{
                  backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.1) 20%, rgba(15, 23, 42, 0.85) 100%), url("https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=900&q=80")`,
                }}
              >
                <div className="tnd-blog-meta">
                  <span>12/12/2026</span>
                  <h3>Du lịch mùa lễ hội cuối năm: Kinh nghiệm thuê xe tự lái cần biết</h3>
                </div>
              </Link>

              <Link
                href="/customer/tim-xe"
                className="tnd-blog-card small"
                style={{
                  backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.1) 20%, rgba(15, 23, 42, 0.85) 100%), url("https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80")`,
                }}
              >
                <div className="tnd-blog-meta">
                  <span>29/11/2026</span>
                  <h3>Lần đầu thuê xe tự lái đi biển: 10 điều cần kiểm tra khi nhận xe</h3>
                </div>
              </Link>
            </div>

            <Link
              href="/customer/tim-xe"
              className="tnd-blog-card large"
              style={{
                backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.08) 35%, rgba(15, 23, 42, 0.88) 100%), url("https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1200&q=80")`,
              }}
            >
              <div className="tnd-blog-meta">
                <span>15/12/2026</span>
                <h3>Xu hướng thuê xe gia đình 7 chỗ tự lái cho những chuyến nghỉ dưỡng cuối tuần</h3>
              </div>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
