"use client";
import { useEffect, useState } from "react";
import type { Booking } from "@/lib/types";
import { apiFetch } from "@/lib/api";
import { money, dt, netRental } from "@/lib/rules";
import { downloadText } from "../shared/helpers";
import { Button, Modal } from "../shared/UI";
import { useStore } from "../shared/Store";
import Link from "next/link";

type Review = {
  bookingId: number;
  customerName: string;
  rating: number;
  comment: string;
  managerReply: string;
  images: string[];
};
export function TripDetails({ b, close }: { b: Booking; close: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [state, setState] = useState("Đang tải đánh giá…");
  const [retry, refresh] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    setState("Đang tải đánh giá…");
    apiFetch<Review[]>(
      "/api/public/vehicles/" + b.vehicleId.replace(/^v/, "") + "/reviews",
      { signal: ctrl.signal, cache: "no-store" },
    )
      .then((data) => {
        if (!ctrl.signal.aborted) {
          if (!Array.isArray(data)) throw Error();
          setReviews(data);
          setState("");
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setState("Chưa tải được đánh giá.");
      });
    return () => ctrl.abort();
  }, [b.vehicleId, retry]);
  const mine = reviews.find((x) => String(x.bookingId) === b.id);
  const others = reviews.filter((x) => String(x.bookingId) !== b.id);
  const { db } = useStore();
  const car = db.vehicles.find((v) => v.id === b.vehicleId);
  const lines = [
    "Xe: " + (car ? car.name + " · " + car.plate : b.vehicleId),
    "Hình thức: " + (b.service === "driver" ? "Có tài xế" : "Tự lái"),
    "Khách thuê: " + b.name,
    "Nhận: " + dt(b.start),
    "Trả: " + dt(b.end),
    "Tiền xe: " + money(b.base),
    "Dịch vụ và tài xế: " + money(b.addonTotal),
    "Giảm giá: " + money(b.discount),
    "Giá thuê: " + money(b.total),
    "Cọc đã thu: " + money(b.paidDeposit ?? 0),
    "Thu khi giao: " + money(b.paidBalance ?? 0),
    "Phụ phí: " + money(b.paidExtra ?? 0),
    "Hoàn: " + money(b.paidRefund ?? 0),
    ...(b.invoiceNo
      ? ["Tổng hóa đơn: " + money(b.invoiceTotal ?? b.total)]
      : []),
    "Thực thu: " + money(netRental(b)),
    "Chưa gồm phạt nguội sau chuyến.",
  ];
  function card(x: Review, title: string) {
    return (
      <article key={x.bookingId} className="tn-review">
        <b>
          {title} · {x.rating}/5 ★
        </b>
        <p>{x.comment}</p>
        {x.images
          ?.filter((url) => url.startsWith("https://"))
          .map((url, i) => (
            <a key={i} target="_blank" rel="noopener noreferrer" href={url}>
              <img width="80" loading="lazy" src={url} alt="Ảnh chuyến đi" />
            </a>
          ))}
        {x.managerReply && (
          <p>
            <b>Chi nhánh</b> · {x.managerReply}
          </p>
        )}
      </article>
    );
  }
  return (
    <Modal title={"Đơn thuê #" + b.id} onClose={close}>
      <h3>{b.invoiceNo ? "Hóa đơn " + b.invoiceNo : "Chi tiết thanh toán"}</h3>
      <div className="tn-facts">
        {lines.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      {b.invoiceNo ? (
        <Button
          onClick={() =>
            downloadText(
              "hoa-don-" + b.id + ".docx",
              [
                "TN DRIVE · HÓA ĐƠN THUÊ XE " + b.invoiceNo,
                "Đơn #" + b.id,
                ...lines,
              ].join("\n"),
            )
          }
        >
          Tải hóa đơn Word
        </Button>
      ) : (
        <p>
          {b.status === "completed"
            ? "Chi nhánh chưa phát hành hóa đơn."
            : "Hóa đơn được phát hành sau khi hoàn tất chuyến."}
        </p>
      )}
      {b.status === "completed" && (
        <>
          <h3>Đánh giá của bạn</h3>
          {mine ? (
            card(mine, "Bạn")
          ) : b.reviewId ? (
            <p>
              {b.rating}/5 ★ · {b.reviewComment}
              <br />
              {b.managerReply}
            </p>
          ) : (
            <Link className="btn" href={"/customer/danh-gia?don=" + b.id}>
              Viết đánh giá
            </Link>
          )}
        </>
      )}
      <h3>Đánh giá khác về xe này</h3>
      {state ? (
        <p>
          {state}{" "}
          {state.startsWith("Chưa") && (
            <Button secondary onClick={() => refresh((x) => x + 1)}>
              Thử lại
            </Button>
          )}
        </p>
      ) : others.length ? (
        others.map((x) => card(x, x.customerName))
      ) : (
        <p>Chưa có đánh giá khác.</p>
      )}
    </Modal>
  );
}