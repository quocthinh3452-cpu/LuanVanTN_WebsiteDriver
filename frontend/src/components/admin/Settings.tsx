"use client";
import { useState, type FormEvent } from "react";
import { useScope, num } from "../shared/helpers";
import { Panel, Field, Notice, FormActions, FormPopup } from "../shared/UI";
import { money } from "@/lib/rules";

export function Settings() {
  const { db, mutate, toast } = useScope("admin");
  const [open, setOpen] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      hold = num(f, "hold"),
      buffer = num(f, "buffer"),
      selfLeadHours = num(f, "selfLeadHours"),
      driverLeadHours = num(f, "driverLeadHours"),
      minRentalHours = num(f, "minRentalHours"),
      km = num(f, "km"),
      refundHours = num(f, "refundHours"),
      earlyRate = num(f, "earlyRate");
    if (![hold, buffer, selfLeadHours, driverLeadHours, minRentalHours, km, refundHours, earlyRate].every((n) => Number.isInteger(n) && n > 0)) {
      toast("Các tham số phải là số nguyên dương.", "bad");
      return;
    }
    if (selfLeadHours > 168 || driverLeadHours > 168 || minRentalHours > 720) {
      toast("Thời gian đặt trước tối đa 168 giờ và thời gian thuê tối thiểu tối đa 720 giờ.", "bad");
      return;
    }
    if (hold < 5 || hold > 30 || buffer > 240 || km < 50 || km > 1000 || refundHours > 24) {
      toast("Giá trị vượt giới hạn vận hành cho phép.", "bad");
      return;
    }
    if (
      !(await mutate((d) => ({
        ...d,
        settings: {
          depositPercent: num(f, "deposit"),
          holdMinutes: hold,
          cleaningBufferMinutes: buffer,
          selfLeadHours,
          driverLeadHours,
          minRentalHours,
          kmPerDay: km,
          refundEarlyHours: refundHours,
          earlyRefundPerHour: earlyRate,
        },
      })))
    )
      return;
    toast("Đã cập nhật tham số vận hành.");
    setOpen(false);
  }

  return (
    <div className="content-grid">
      <Panel
        title="Cấu hình lõi vận hành"
        action={
          <FormPopup
            inline
            open={open}
            onOpenChange={setOpen}
            title="Cập nhật tham số vận hành"
            trigger="Chỉnh sửa cấu hình"
          >
            <form key={JSON.stringify(db.settings)} onSubmit={submit} className="form-grid">
              <Field
                name="hold"
                label="Giữ chỗ thanh toán (phút)"
                type="number"
                min={5}
                max={30}
                defaultValue={db.settings.holdMinutes}
                required
              />
              <Field name="selfLeadHours" label="Tự lái · Đặt trước (giờ)" type="number"
                min={1} max={168} defaultValue={db.settings.selfLeadHours ?? 2} required />
              <Field name="driverLeadHours" label="Có tài xế · Đặt trước (giờ)" type="number"
                min={1} max={168} defaultValue={db.settings.driverLeadHours ?? 4} required />
              <Field name="minRentalHours" label="Thời gian thuê tối thiểu (giờ)" type="number"
                min={1} max={720} defaultValue={db.settings.minRentalHours ?? 24} required />
              <Field
                name="buffer"
                label="Đệm vệ sinh sau chuyến (phút)"
                type="number"
                min={1}
                max={240}
                defaultValue={db.settings.cleaningBufferMinutes}
                required
              />
              <Field
                name="deposit"
                label="Tỷ lệ cọc (%)"
                type="number"
                min={1}
                max={100}
                defaultValue={db.settings.depositPercent ?? 30}
                required
              />
              <Field
                name="km"
                label="Kilomet tiêu chuẩn/ngày"
                type="number"
                min={50}
                max={1000}
                defaultValue={db.settings.kmPerDay}
                required
              />
              <Field
                name="refundHours"
                label="Ngưỡng trả sớm để hoàn (giờ)"
                type="number"
                min={1}
                max={24}
                defaultValue={db.settings.refundEarlyHours}
                required
              />
              <Field
                name="earlyRate"
                label="Mức hoàn tiền mỗi giờ (VNĐ)"
                type="number"
                min={1}
                defaultValue={db.settings.earlyRefundPerHour}
                required
              />
              <FormActions label="Lưu cấu hình" />
            </form>
          </FormPopup>
        }
      >
        <div className="spec-grid">
          <div>
            <span>Giữ chỗ thanh toán</span>
            <b>{db.settings.holdMinutes} phút</b>
          </div>
          <div>
            <span>Tự lái · Đặt trước</span>
            <b>{db.settings.selfLeadHours ?? 2} giờ</b>
          </div>
          <div>
            <span>Có tài xế · Đặt trước</span>
            <b>{db.settings.driverLeadHours ?? 4} giờ</b>
          </div>
          <div>
            <span>Thời gian thuê tối thiểu</span>
            <b>{db.settings.minRentalHours ?? 24} giờ</b>
          </div>
          <div>
            <span>Đệm vệ sinh sau chuyến</span>
            <b>{db.settings.cleaningBufferMinutes} phút</b>
          </div>
          <div>
            <span>Tỷ lệ đặt cọc</span>
            <b>{db.settings.depositPercent ?? 30}%</b>
          </div>
          <div>
            <span>Kilomet tiêu chuẩn/ngày</span>
            <b>{db.settings.kmPerDay} km</b>
          </div>
          <div>
            <span>Ngưỡng trả sớm để hoàn</span>
            <b>{db.settings.refundEarlyHours} giờ</b>
          </div>
          <div>
            <span>Mức hoàn tiền mỗi giờ</span>
            <b>{money(db.settings.earlyRefundPerHour)}</b>
          </div>
        </div>
      </Panel>

      <Panel title="Ảnh hưởng đến các phân hệ">
        <Notice>
          Giữ cọc 5–30 phút, mặc định 10 phút theo nghiệp vụ. Các đơn mới áp dụng thời gian giữ cấu hình hiện hành.
        </Notice>
        <p>Thời gian đặt trước và thời lượng tối thiểu áp dụng cho đơn mới trên website. Giờ nhận và trả xe theo từng chi nhánh.</p>
        <p>Thời gian đệm được dùng để lọc xe trống. Giới hạn km và điều kiện hoàn tiền được dùng khi Check-out.</p>
        <p>Tỷ lệ cọc mới áp dụng cho đơn mới; đơn đã tạo giữ nguyên số tiền đã chốt.</p>
      </Panel>
    </div>
  );
}
