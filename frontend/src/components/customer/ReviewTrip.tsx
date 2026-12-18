"use client";
import Link from "next/link";
import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Star, ArrowLeft, Send } from "lucide-react";
import type { Booking, Review } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Notice, Textarea, Upload, FormActions, Empty } from "../shared/UI";
import { queryParam } from "../shared/helpers";
import { isImage, makeId, nowValue } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";

export function ReviewTrip() {
  const { db, session, authHeader, mutate, toast } = useStore(),
    router = useRouter();
  const [bookingId, setBookingId] = useState(""),
    [rating, setRating] = useState(5),
    [submitting, setSubmitting] = useState(false),
    [formError, setFormError] = useState("");

  useEffect(() => {
    setBookingId(queryParam("don"));
  }, []);

  useEffect(() => {
    if (!authHeader || !session?.personId) return;
    tnDriveApi
      .myBookingDetails(authHeader)
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const statusMap: Record<string, Booking["status"]> = {
          cho_coc: "holding",
          da_coc: "deposited",
          da_xac_nhan: "kyc-approved",
          dang_thue: "rented",
          hoan_thanh: "completed",
          da_huy: "cancelled",
        };
        mutate((prev) => {
          const me = prev.people.find((p) => p.id === session.personId);
          const nextVehicles = [...prev.vehicles];
          const fallbackCar = nextVehicles[0];
          const apiBookings: Booking[] = rows.map((r: any) => {
            const id = String(r.id);
            const vehicleId = `v${r.vehicleId}`;
            const old = prev.bookings.find((b) => b.id === id);
            if (fallbackCar && !nextVehicles.some((v) => v.id === vehicleId)) {
              nextVehicles.unshift({
                ...fallbackCar,
                id: vehicleId,
                name: r.vehicleName || fallbackCar.name,
                plate: r.plate || fallbackCar.plate,
              });
            }
            const total = Number(r.total || 0);
            const deposit = Number(r.deposit || 0);
            return {
              ...old,
              id,
              vehicleId,
              personId: session.personId,
              name: me?.name || "Khách hàng",
              phone: me?.phone || "",
              start: r.startAt ? new Date(r.startAt).toISOString() : nowValue(),
              end: r.endAt ? new Date(r.endAt).toISOString() : nowValue(),
              service: r.service === "co_tai_xe" ? "driver" : "self",
              addons: old?.addons || [],
              voucher: old?.voucher || "",
              base: Number(r.baseAmount || total),
              addonTotal: Number(r.addonAmount || 0),
              discount: Number(r.discountAmount || 0),
              total,
              deposit,
              balance: Math.max(0, total - deposit),
              createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : nowValue(),
              expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : nowValue(),
              status: statusMap[r.status] || "holding",
              reviewId: r.rating != null ? `RV-${id}` : old?.reviewId,
            };
          });
          const localOnly = prev.bookings.filter(
            (b) => b.personId !== session.personId && !apiBookings.some((a) => a.id === b.id),
          );
          return { ...prev, vehicles: nextVehicles, bookings: [...apiBookings, ...localOnly] };
        });
      })
      .catch(() => {});
  }, [authHeader, session?.personId]);

  const eligible = db.bookings.filter(
    (b) => b.personId === session?.personId && b.status === "completed" && !b.reviewId,
  );
  const b = bookingId ? eligible.find((b) => b.id === bookingId) : eligible[0];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");
    if (!b || submitting) {
      if (!b) setFormError("Đơn không đủ điều kiện đánh giá.");
      return;
    }
    const f = new FormData(e.currentTarget),
      comment = String(f.get("comment") || "").trim();
    const attachments = f.getAll("images").filter((x) => x instanceof File && x.size > 0) as File[];
    if (comment.length > 1000) {
      setFormError("Đánh giá tối đa 1.000 ký tự.");
      return;
    }
    if (!comment) {
      setFormError("Vui lòng nhập nội dung đánh giá.");
      return;
    }
    if (attachments.length > 5 || attachments.some((x) => !isImage(x))) {
      setFormError("Chỉ nhận tối đa 5 ảnh JPG/PNG dưới 5MB mỗi ảnh.");
      return;
    }

    setSubmitting(true);
    try {
      if (!authHeader || !/^\d+$/.test(b.id)) throw Error("Đơn thuê không hợp lệ hoặc chưa đăng nhập.");
      const uploaded = await Promise.all(attachments.map((file) => uploadImage(authHeader, file, "review")));
      await tnDriveApi.reviewTrip(authHeader, Number(b.id), {
        rating,
        comment,
        photoUrls: uploaded,
      });

      const review: Review = {
        id: makeId("RV"),
        bookingId: b.id,
        personId: b.personId,
        stars: rating,
        comment,
        images: uploaded,
        reply: "",
      };
      mutate((d) => ({
        ...d,
        reviews: [review, ...d.reviews],
        bookings: d.bookings.map((x) => (x.id === b.id ? { ...x, reviewId: review.id } : x)),
      }));
      toast("Cảm ơn bạn! Đánh giá đã được ghi nhận.");
      router.push("/customer/don-thue");
    } catch (err: any) {
      setFormError(err?.message || "Gửi đánh giá thất bại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow="CHẤT LƯỢNG DỊCH VỤ"
        title="Đánh giá & phản hồi chuyến đi"
        desc="Chỉ những đơn đã hoàn thành và chưa có đánh giá mới được gửi phản hồi."
        actions={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="btn btn-secondary" href="/customer/don-thue">
              <ArrowLeft size={16} /> Đơn thuê của tôi
            </Link>
            {b ? (
              <button type="submit" form="review-trip-form" className="btn" disabled={submitting}>
                <Send size={16} /> {submitting ? "Đang gửi..." : "Gửi đánh giá"}
              </button>
            ) : (
              <Link className="btn" href="/customer/tim-xe">
                Đặt xe mới
              </Link>
            )}
          </div>
        }
      />
      <div className="content-grid">
        <Panel title="Gửi đánh giá">
          {!b ? (
            <Empty title="Chưa có chuyến đi đủ điều kiện" desc="Hoàn thành thủ tục trả xe trước khi đánh giá." />
          ) : (
            <>
              {formError && <Notice type="error">{formError}</Notice>}
              <form
                id="review-trip-form"
                onSubmit={submit}
                onChange={() => formError && setFormError("")}
                noValidate
              >
                <label className="field">
                  <span>Chuyến đi</span>
                  <select value={b.id} onChange={(e) => setBookingId(e.target.value)}>
                    {eligible.map((x) => (
                      <option value={x.id} key={x.id}>
                        #{x.id} · {db.vehicles.find((v) => v.id === x.vehicleId)?.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="field">
                  <span>Mức độ hài lòng</span>
                  <div className="stars">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} sao`}>
                        <Star size={30} color="#E8A72D" fill={n <= rating ? "#E8A72D" : "none"} />
                      </button>
                    ))}
                  </div>
                </div>
                <Textarea name="comment" label="Nội dung nhận xét" required />
                <Upload name="images" label="Ảnh trải nghiệm (tối đa 5)" multiple />
                <FormActions label={submitting ? "Đang gửi..." : "Gửi đánh giá"} />
              </form>
            </>
          )}
        </Panel>
        <Panel title="Quy định phản hồi">
          <Notice>Đánh giá được gửi đến Quản lý chi nhánh. Không thể đánh giá lại cùng một đơn thuê.</Notice>
          <p>Số sao từ 1–5. Hình ảnh hỗ trợ JPG/PNG, tối đa 5 ảnh.</p>
        </Panel>
      </div>
    </div>
  );
}
