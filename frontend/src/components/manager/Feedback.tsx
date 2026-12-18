"use client";
import { askReason } from "../shared/dialog";
import { useState, type FormEvent } from "react";
import type { BlacklistRecord } from "@/lib/types";
import { EvidenceView } from "../shared/EvidenceView";
import { uploadForForm } from "@/lib/media";
import { useStore } from "../shared/Store";
import { useScope, str, opt } from "../shared/helpers";
import {
  Upload,
  Button,
  Panel,
  Select,
  Textarea,
  Notice,
  DataTable,
  Empty,
  FormActions,
  FormPopup,
  Pagination,
} from "../shared/UI";
import { dateOnly, makeId, nowValue } from "@/lib/rules";

const REVIEWS_PER_PAGE = 6;

export function Feedback() {
  const { db, branchId, mutate, toast, command } = useScope("manager");
  const { authHeader } = useStore();
  const [reply, setReply] = useState<Record<string, string>>({});
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [openBlacklist, setOpenBlacklist] = useState(false);
  const [reviewPage, setReviewPage] = useState(1);

  const [filter, setFilter] = useState("all"),
    [search, setSearch] = useState("");
  const reviews = db.reviews
    .filter((r) => {
      const name = db.bookings.find((x) => x.id === r.bookingId)?.name || "";
      return (
        (filter === "all" || (filter === "waiting" ? !r.reply : !!r.reply)) &&
        [name, r.bookingId, r.comment, r.reply].join(" ").toLowerCase().includes(search.trim().toLowerCase())
      );
    })
    .sort((a, b) => Number(!!a.reply) - Number(!!b.reply));
  const totalReviewPages = Math.max(1, Math.ceil(reviews.length / REVIEWS_PER_PAGE));
  const safeReviewPage = Math.min(reviewPage, totalReviewPages);
  const pagedReviews = reviews.slice((safeReviewPage - 1) * REVIEWS_PER_PAGE, safeReviewPage * REVIEWS_PER_PAGE);

  const customerIds = Array.from(new Set(db.bookings.map((b) => b.personId)));
  const branchBlacklist = db.blacklist.filter((x) => x.branchId === branchId);

  async function submitBlacklist(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      personId = str(f, "person"),
      reason = str(f, "reason"),
      file = f.get("photo");
    const p = db.people.find((p) => p.id === personId);
    if (!p || p.role !== "customer") {
      toast("Vui lòng chọn khách hàng hợp lệ.", "bad");
      return;
    }
    if (!reason || !(file instanceof File) || !file.size) {
      toast("Phải có lý do và ảnh bằng chứng.", "bad");
      return;
    }
    if (db.blacklist.some((x) => x.personId === p.id && x.branchId === branchId)) {
      toast("Khách này đã nằm trong blacklist của chi nhánh.", "bad");
      return;
    }
    if (db.bookings.some((b) => b.personId === p.id && b.status === "rented")) {
      toast("Khách đang có chuyến thuê chưa thu hồi. Chưa thể thêm blacklist.", "bad");
      return;
    }
    const photo = await uploadForForm(authHeader, form, file, "blacklist", toast);
    if (!photo) return;
    const item: BlacklistRecord = {
      id: makeId("BL"),
      personId: p.id,
      branchId,
      source: "manager",
      reason,
      evidence: photo,
      createdAt: nowValue(),
      note: "Đề xuất từ chi nhánh; đồng bộ để Admin quản lý tập trung.",
    };
    if (!(await mutate((d) => ({ ...d, blacklist: [item, ...d.blacklist] })))) return;
    toast("Đã thêm khách vào blacklist chi nhánh và gửi lên Admin.");
    form.reset();
    setOpenBlacklist(false);
  }

  function changeReviewPage(nextPage: number) {
    setReviewPage(nextPage);
    document.getElementById("danh-gia-khach-hang")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <details>
        <summary>Quản lý blacklist chi nhánh ({branchBlacklist.length})</summary>
        <Panel
          title={`Blacklist của chi nhánh (${branchBlacklist.length})`}
          subtitle="Mỗi bản ghi được đồng bộ sang màn hình Blacklist toàn hệ thống của Admin để quản lý tập trung."
          action={
            <FormPopup
              inline
              open={openBlacklist}
              onOpenChange={setOpenBlacklist}
              title="Thêm khách vào blacklist chi nhánh"
              trigger="Thêm blacklist"
            >
              <form onSubmit={submitBlacklist} className="form-grid">
                <Select
                  name="person"
                  label="Khách hàng"
                  options={opt(
                    db.people.filter(
                      (p) =>
                        p.role === "customer" &&
                        customerIds.includes(p.id) &&
                        !db.blacklist.some((x) => x.personId === p.id && x.branchId === branchId),
                    ),
                  )}
                />
                <Textarea name="reason" label="Lý do vi phạm" required />
                <Upload name="photo" label="Ảnh bằng chứng" required />
                <FormActions label="Xác nhận Blacklist chi nhánh" />
              </form>
              <Notice type="warning">
                Manager chỉ thao tác blacklist trong phạm vi chi nhánh. Admin sẽ nhìn thấy đầy đủ blacklist của toàn
                hệ thống để rà soát, khóa và quản trị tập trung.
              </Notice>
            </FormPopup>
          }
        >
          <DataTable
            unit="khách"
            headers={["Khách hàng", "SĐT", "Lý do", "Nguồn gửi lên Admin", "Bằng chứng", "Ngày", "Thao tác"]}
            rows={branchBlacklist.map((x) => [
              db.people.find((p) => p.id === x.personId)?.name || "—",
              db.people.find((p) => p.id === x.personId)?.phone || "—",
              x.reason,
              "Chi nhánh → Admin",
              x.evidence ? <EvidenceView key={x.id} role="manager" kind="blacklist" id={x.id} /> : "—",
              dateOnly(x.createdAt),
              <Button
                key={x.id}
                secondary
                onClick={async () => {
                  const reason = await askReason("Lý do gỡ blacklist?");
                  if (reason && command && (await command("blacklist-remove", { ...x, reason })))
                    toast("Đã gỡ blacklist chi nhánh.");
                }}
              >
                Gỡ
              </Button>,
            ])}
          />
        </Panel>
      </details>
      <section id="danh-gia-khach-hang" style={{ marginTop: 20 }}>
        <div className="result-line" style={{ marginBottom: 12 }}>
          <b>
            Đánh giá & phản hồi từ khách hàng ({reviews.length})
            {totalReviewPages > 1 ? ` · Trang ${safeReviewPage}/${totalReviewPages}` : ""}
          </b>
          <span>Hiển thị {REVIEWS_PER_PAGE} đánh giá mỗi trang</span>
        </div>

        <div className="review-tools">
          <input
            placeholder="Tìm khách, mã đơn, nội dung…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setReviewPage(1);
            }}
          />
          <select
            aria-label="Trạng thái phản hồi"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setReviewPage(1);
            }}
          >
            <option value="all">Tất cả · Chưa trả lời trước</option>
            <option value="waiting">Chờ trả lời ({db.reviews.filter((r) => !r.reply).length})</option>
            <option value="done">Đã phản hồi</option>
          </select>
        </div>
        <div className="review-manage">
          {reviews.length === 0 ? (
            <Empty
              title="Chưa có phản hồi khách hàng"
              desc="Khách chỉ đánh giá được sau khi chuyến đi đã hoàn thành."
            />
          ) : (
            pagedReviews.map((r) => {
              const b = db.bookings.find((x) => x.id === r.bookingId);
              return (
                <Panel
                  key={r.id}
                  title={`${r.reply ? "Đã phản hồi" : "Chờ trả lời"} · Đơn #${r.bookingId}`}
                  subtitle={`${b?.name || "Khách hàng"} · ${r.stars}/5 sao`}
                  action={
                    <FormPopup
                      inline
                      open={openReplyId === r.id}
                      onOpenChange={(v) => setOpenReplyId(v ? r.id : null)}
                      title="Trả lời đánh giá khách hàng"
                      trigger={r.reply ? "Sửa phản hồi" : "Phản hồi"}
                    >
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const text = (reply[r.id] ?? r.reply)?.trim();
                          if (!text) return;
                          if (
                            !(await mutate((d) => ({
                              ...d,
                              reviews: d.reviews.map((x) => (x.id === r.id ? { ...x, reply: text } : x)),
                            })))
                          )
                            return;
                          toast("Đã lưu phản hồi quản lý.");
                          setOpenReplyId(null);
                        }}
                      >
                        <label className="field">
                          {b?.name} · {r.stars}/5 — {r.comment}
                          <textarea
                            value={reply[r.id] ?? r.reply ?? ""}
                            onChange={(e) => setReply((a) => ({ ...a, [r.id]: e.target.value }))}
                            required
                            maxLength={1000}
                            rows={5}
                            placeholder="Phản hồi khách hàng..."
                          />
                        </label>
                        <Button type="submit">Gửi phản hồi</Button>
                      </form>
                    </FormPopup>
                  }
                >
                  <div className="review-stars">
                    {"★".repeat(r.stars)}
                    {"☆".repeat(5 - r.stars)}
                  </div>
                  <p>{r.comment}</p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {r.images
                      .filter((url) => url.startsWith("https://"))
                      .map((url) => (
                        <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                          <img
                            src={url}
                            alt="Ảnh đánh giá"
                            style={{ width: 100, height: 80, objectFit: "cover" }}
                          />
                        </a>
                      ))}
                  </div>
                  {r.reply && <Notice type="success">Phản hồi quản lý: {r.reply}</Notice>}
                </Panel>
              );
            })
          )}
        </div>

        <Pagination
          page={safeReviewPage}
          totalItems={reviews.length}
          pageSize={REVIEWS_PER_PAGE}
          unit="đánh giá"
          onPageChange={changeReviewPage}
        />
      </section>
    </>
  );
}
