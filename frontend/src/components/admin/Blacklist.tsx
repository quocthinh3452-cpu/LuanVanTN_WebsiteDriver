"use client";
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
  FormActions,
  FormPopup,
} from "../shared/UI";
import { dateOnly, makeId, nowValue } from "@/lib/rules";

export function Blacklist() {
  const { db, mutate, toast, command } = useScope("admin");
  const { authHeader } = useStore();
  const [open, setOpen] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      personId = str(f, "person"),
      branchId = str(f, "branch"),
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
    if (db.blacklist.some((x) => x.personId === p.id && x.source === "admin")) {
      toast("Khách này đã có blacklist do Admin tạo.", "bad");
      return;
    }
    if (db.bookings.some((b) => b.personId === p.id && b.status === "rented")) {
      toast("Khách đang có chuyến thuê chưa thu hồi. Chưa thể cấm vĩnh viễn.", "bad");
      return;
    }
    const photo = await uploadForForm(authHeader, form, file, "blacklist", toast);
    if (!photo) return;
    const item: BlacklistRecord = {
      id: makeId("BL"),
      personId: p.id,
      branchId,
      source: "admin",
      reason,
      evidence: photo,
      createdAt: nowValue(),
      note: "Bản ghi do Admin tạo trực tiếp ở phạm vi toàn hệ thống.",
    };
    if (
      !(await mutate((d) => ({
        ...d,
        blacklist: [item, ...d.blacklist],
        people: d.people.map((x) => (x.id === p.id ? { ...x, active: false } : x)),
      })))
    )
      return;
    toast("Đã thêm khách vào Blacklist toàn hệ thống.");
    form.reset();
    setOpen(false);
  }

  return (
    <Panel
      title={`Blacklist toàn hệ thống (${db.blacklist.length})`}
      subtitle="Quản lý tập trung danh sách vi phạm gửi lên từ mọi chi nhánh và các bản ghi cấm trực tiếp ở cấp hệ thống."
      action={
        <FormPopup
          inline
          open={open}
          onOpenChange={setOpen}
          title="Thêm blacklist toàn hệ thống"
          trigger="Thêm blacklist"
        >
          <form onSubmit={submit} className="form-grid">
            <Select
              name="person"
              label="Khách hàng"
              options={opt(
                db.people.filter(
                  (p) =>
                    p.role === "customer" &&
                    !db.blacklist.some((x) => x.personId === p.id && x.source === "admin")
                )
              )}
            />
            <Select
              name="branch"
              label="Chi nhánh liên quan"
              options={opt(db.branches.filter((b) => b.active))}
            />
            <Textarea name="reason" label="Lý do vi phạm" required />
            <Upload name="photo" label="Ảnh bằng chứng" required />
            <FormActions label="Xác nhận Blacklist hệ thống" />
          </form>
          <Notice type="warning">
            Không thể cấm khách đang trong chuyến thuê. Bản thật cần quy trình xác minh định danh, thẩm quyền
            phê duyệt và cơ chế gỡ blacklist khi đã xử lý xong.
          </Notice>
        </FormPopup>
      }
    >
      <DataTable
        unit="bản ghi"
        headers={[
          "Khách",
          "Số điện thoại",
          "Chi nhánh liên quan",
          "Nguồn",
          "Lý do",
          "Bằng chứng",
          "Ngày",
          "Thao tác",
        ]}
        rows={db.blacklist.map((x) => [
          <b key={x.id}>{db.people.find((p) => p.id === x.personId)?.name || "—"}</b>,
          db.people.find((p) => p.id === x.personId)?.phone || "—",
          db.branches.find((b) => b.id === x.branchId)?.name || "—",
          x.source === "manager" ? "Manager gửi lên" : "Admin tạo",
          x.reason,
          x.evidence ? <EvidenceView key={x.id} role="admin" kind="blacklist" id={x.id} /> : "—",
          dateOnly(x.createdAt),
          <Button
            key={x.id}
            secondary
            onClick={async () => {
              const reason = prompt("Lý do gỡ blacklist?");
              if (reason && command && (await command("blacklist-remove", { ...x, reason })))
                toast("Đã gỡ blacklist.");
            }}
          >
            Gỡ
          </Button>,
        ])}
      />
    </Panel>
  );
}
