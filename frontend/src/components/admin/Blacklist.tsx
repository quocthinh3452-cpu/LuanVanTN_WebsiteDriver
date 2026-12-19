"use client";
import { askReason } from "../shared/dialog";
import { useMemo, useState, type FormEvent } from "react";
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
  Pill,
  DataTable,
  FormActions,
  FormPopup,
} from "../shared/UI";
import { dateOnly, makeId, nowValue } from "@/lib/rules";

function formatDateTime(value?: string): string {
  if (!value) return "—";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("vi-VN");
}

export function Blacklist() {
  const { db, mutate, toast, command } = useScope("admin");
  const { authHeader } = useStore();
  const [open, setOpen] = useState(false);

  const lockedCustomers = useMemo(
    () => db.people.filter((p) => p.role === "customer" && !p.active),
    [db.people],
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      personId = str(f, "person"),
      branchId = str(f, "branch"),
      reason = str(f, "reason").trim(),
      file = f.get("photo");
    const p = db.people.find((item) => item.id === personId);
    if (!p || p.role !== "customer") {
      toast("Vui lòng chọn khách hàng hợp lệ.", "bad");
      return;
    }
    if (!reason || !(file instanceof File) || !file.size) {
      toast("Phải có lý do và ảnh bằng chứng.", "bad");
      return;
    }
    if (reason.length > 255) {
      toast("Lý do tối đa 255 ký tự.", "bad");
      return;
    }
    if (
      p.status === "danh_sach_den" ||
      db.blacklist.some((x) => x.personId === p.id && x.source === "admin")
    ) {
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
        people: d.people.map((x) =>
          x.id === p.id
            ? { ...x, active: false, status: "danh_sach_den", lockReason: reason }
            : x,
        ),
      })))
    )
      return;
    toast("Đã thêm khách vào Blacklist toàn hệ thống.");
    form.reset();
    setOpen(false);
  }

  async function removeRecord(
    record: Pick<BlacklistRecord, "personId" | "branchId" | "source"> & Partial<BlacklistRecord>,
  ) {
    const reason = (await askReason("Lý do gỡ blacklist?"))?.trim();
    if (!reason) return;
    if (reason.length > 255) {
      toast("Lý do tối đa 255 ký tự.", "bad");
      return;
    }
    if (command && (await command("blacklist-remove", { ...record, reason }))) {
      toast("Đã gỡ blacklist.");
    }
  }

  return (
    <>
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
                      p.status !== "danh_sach_den" &&
                      !db.blacklist.some((x) => x.personId === p.id && x.source === "admin"),
                  ),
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
              Không thể cấm khách đang trong chuyến thuê. Bản thật cần quy trình xác minh định danh, thẩm quyền phê
              duyệt và cơ chế gỡ blacklist khi đã xử lý xong.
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
            "Người khóa",
            "Bằng chứng",
            "Ngày khóa",
            "Thao tác",
          ]}
          rows={db.blacklist.map((x) => {
            const p = db.people.find((item) => item.id === x.personId);
            return [
              <b key={x.id}>{p?.name || "—"}</b>,
              p?.phone || "—",
              db.branches.find((b) => b.id === x.branchId)?.name || "Bản ghi cũ chưa lưu chi nhánh",
              x.source === "manager" ? "Manager gửi lên" : "Admin tạo",
              x.reason,
              x.source === "admin" ? p?.lockedByName || "—" : "Quản lý chi nhánh",
              x.evidence ? <EvidenceView key={x.id} role="admin" kind="blacklist" id={x.id} /> : "—",
              x.source === "admin" && p?.lockedAt ? formatDateTime(p.lockedAt) : dateOnly(x.createdAt),
              <Button key={x.id} secondary onClick={() => removeRecord(x)}>
                Gỡ
              </Button>,
            ];
          })}
        />
      </Panel>

      <Panel
        title={`Tài khoản khách hàng đang bị khóa (${lockedCustomers.length})`}
        subtitle="Danh sách khách hàng không ở trạng thái hoạt động trong hệ thống (danh sách đen hoặc tạm khóa)."
      >
        <DataTable
          unit="khách hàng"
          headers={[
            "Khách hàng",
            "SĐT",
            "GPLX",
            "Lý do khóa",
            "Người khóa",
            "Ngày khóa",
            "Trạng thái",
            "Thao tác",
          ]}
          rows={lockedCustomers.map((p) => [
            <b key={p.id}>{p.name}</b>,
            p.phone,
            p.licenseClass || "—",
            <span key={p.id}>{p.lockReason || "Chưa lưu lý do"}</span>,
            p.lockedByName || "—",
            formatDateTime(p.lockedAt),
            <Pill key={p.id} tone="red">
              {p.status === "danh_sach_den" ? "Danh sách đen" : "Tạm khóa"}
            </Pill>,
            p.status === "danh_sach_den" ? (
              <Button
                key={p.id}
                secondary
                onClick={() => removeRecord({ personId: p.id, branchId: "", source: "admin" })}
              >
                Gỡ blacklist
              </Button>
            ) : (
              "—"
            ),
          ])}
        />
      </Panel>
    </>
  );
}
