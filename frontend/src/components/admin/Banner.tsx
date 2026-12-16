"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { uploadForForm } from "@/lib/media";
import { useStore } from "../shared/Store";
import { useScope, str } from "../shared/helpers";
import { Upload, Panel, Field, Textarea, FormActions, FormPopup, Pill } from "../shared/UI";

export function BannerView() {
  const { db, mutate, toast } = useScope("admin");
  const { authHeader } = useStore();
  const [open, setOpen] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(e.currentTarget),
      heading = str(f, "heading"),
      subtitle = str(f, "subtitle"),
      file = f.get("image"),
      enabled = f.get("enabled") === "on";
    if (!heading || !subtitle) {
      toast("Banner cần tiêu đề và mô tả.", "bad");
      return;
    }
    let image = db.banner.image;
    if (file instanceof File && file.size) {
      const url = await uploadForForm(authHeader, form, file, "banner", toast);
      if (!url) return;
      image = url;
    }
    if (!image) {
      toast("Vui lòng chọn ảnh banner.", "bad");
      return;
    }
    if (!(await mutate((d) => ({ ...d, banner: { heading, subtitle, image, enabled } })))) return;
    toast("Banner trang chủ đã thay đổi.");
    setOpen(false);
  }

  return (
    <Panel
      title="Banner & Chiến dịch trang chủ"
      subtitle="Quản trị hình ảnh, tiêu đề và thông điệp hiển thị đầu trang chủ."
      action={
        <div className="row-actions">
          <Link className="btn btn-secondary" href="/">
            Xem trang chủ <ArrowRight size={17} />
          </Link>
          <FormPopup
            inline
            open={open}
            onOpenChange={setOpen}
            title="Chỉnh sửa banner trang chủ"
            trigger="Chỉnh sửa banner"
          >
            <form onSubmit={submit} className="form-grid">
              <Field name="heading" label="Tiêu đề banner" defaultValue={db.banner.heading} required />
              <Textarea name="subtitle" label="Thông điệp quảng cáo" defaultValue={db.banner.subtitle} required />
              <Upload name="image" label="Hình banner" currentUrl={db.banner.image} required={!db.banner.image} />
              <label className="check-field">
                <input type="checkbox" name="enabled" defaultChecked={db.banner.enabled} /> Hiển thị chiến dịch trên
                trang chủ
              </label>
              <FormActions label="Cập nhật trang chủ" />
            </form>
          </FormPopup>
        </div>
      }
    >
      <div className="status-row" style={{ marginBottom: 12 }}>
        <span>Trạng thái hiển thị:</span>
        <Pill tone={db.banner.enabled ? "green" : "gray"}>
          {db.banner.enabled ? "Đang hiển thị trên trang chủ" : "Đang ẩn"}
        </Pill>
      </div>
      <div
        className="banner-preview"
        style={{
          backgroundImage: `linear-gradient(115deg,#0d2e58c9,#1765d5ac),url('${db.banner.image}')`,
        }}
      >
        <span className="eyebrow">TN DRIVE</span>
        <h2>{db.banner.heading}</h2>
        <p>{db.banner.subtitle}</p>
      </div>
    </Panel>
  );
}
