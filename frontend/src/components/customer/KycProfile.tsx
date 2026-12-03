"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { UserRound } from "lucide-react";
import type { Kyc } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Notice, Pill, Field, Select, Upload, FormActions, FormPopup } from "../shared/UI";
import { getPhoto, isImage, makeId, kycStatus } from "@/lib/rules";
import {uploadImage} from "@/lib/media";
import { tnDriveApi } from "@/lib/api";

export function KycProfile() {
  const { db, session, authHeader, mutate, toast } = useStore();
  const [submitting, setSubmitting] = useState(false);
  const person = db.people.find((p) => p.id === session?.personId && p.role === "customer");
  const kyc = db.kycs.find((x) => x.personId === person?.id);

  if (!person)
    return (
      <div className="container public-page">
        <Heading title="Hồ sơ & KYC" />
        <Panel>
          <Notice type="warning">Bạn cần đăng nhập để cập nhật và gửi hồ sơ xác minh.</Notice>
          <Link className="btn" href="/customer/dang-nhap">
            Đăng nhập
          </Link>
        </Panel>
      </div>
    );

  const currentPersonId = person.id,
    currentPhone = person.phone;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form),
      ccid = String(f.get("ccid") || "").trim(),
      license = String(f.get("license") || "").trim(),
      className = String(f.get("class") || ""),
      expiry = String(f.get("expiry") || "");
    const ccPhoto = getPhoto(f, "ccPhoto"),
      gpPhoto = getPhoto(f, "gpPhoto"), backPhoto=getPhoto(f,"backPhoto");

    if (!/^\d{12}$/.test(ccid) || !license || !className || new Date(expiry).getTime() < Date.now()) {
      toast("CCCD phải đủ 12 số, GPLX và ngày hết hạn phải hợp lệ.", "bad");
      return;
    }
    if (!isImage(ccPhoto) || !isImage(gpPhoto) || !isImage(backPhoto)) {
      toast("Ảnh CCCD/GPLX phải là JPG/PNG và dưới 5MB.", "bad");
      return;
    }

    setSubmitting(true);
    try {
      if(!authHeader)throw Error("Vui lòng đăng nhập lại.");
      const [frontUrl,backUrl,licenseUrl]=await Promise.all([uploadImage(authHeader,ccPhoto!,"kyc"),uploadImage(authHeader,backPhoto!,"kyc"),uploadImage(authHeader,gpPhoto!,"kyc")]);
      {
        await tnDriveApi.submitKyc(authHeader, {
          soCccd: ccid,
          soGplx: license,
          ngayHetHanGplx: expiry,
          anhCccdTruocUrl: frontUrl,
          anhCccdSauUrl: backUrl,
          anhGplxUrl: licenseUrl,
          hangGplx:className,
        });
      }

      const item: Kyc = {
        id: kyc?.id || makeId("KYC"),
        personId: currentPersonId,
        phone: currentPhone,
        ccidMasked: "********" + ccid.slice(-4),
        licenseMasked: "******" + license.slice(-4),
        licenseClass: className,
        expiresAt: expiry,
        ccidPhoto: frontUrl,
        licensePhoto: licenseUrl,
        status: "pending",
      };
      mutate((d) => ({ ...d, kycs: [...d.kycs.filter((x) => x.personId !== currentPersonId), item] }));
      toast("Đã gửi hồ sơ KYC, chờ nhân viên thẩm định.");
      form.reset();
    } catch (err: any) {
      toast(err?.message || "Gửi hồ sơ KYC thất bại.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container public-page">
      <Heading
        eyebrow="TÀI KHOẢN KHÁCH HÀNG"
        title="Thông tin cá nhân & KYC"
        desc="Hoàn tất thông tin và giấy tờ để nhân viên xác minh hồ sơ."
      />
      <div className="content-grid">
        <Panel title="Gửi hồ sơ xác minh">
          <div className="status-row">
            <span>Trạng thái hồ sơ:</span>
            <Pill tone={kyc?.status === "approved" ? "green" : kyc?.status === "rejected" ? "red" : "orange"}>
              {kyc ? kycStatus[kyc.status] : "Chưa gửi"}
            </Pill>
          </div>
          {kyc?.reason && <Notice type="warning">Lý do từ chối: {kyc.reason}</Notice>}
          <FormPopup
            title="Gửi hồ sơ xác minh KYC"
            trigger={kyc ? "Cập nhật hồ sơ KYC" : "Tải hồ sơ KYC"}
            description="Nhập CCCD (12 số), GPLX và ảnh hai mặt CCCD, GPLX để nhân viên thẩm định."
          >
            <form onSubmit={submit} className="form-grid">
              <Field label="Họ và tên" name="name" defaultValue={person.name} readOnly />
              <Field label="Số điện thoại" name="phone" defaultValue={person.phone} readOnly />
              <Field name="ccid" label="Số CCCD (12 số)" required />
              <Field name="license" label="Số GPLX" required />
              <Select
                name="class"
                label="Hạng GPLX"
                required
                options={["B", "B1", "C", "D"].map((x) => ({ value: x, label: "Hạng " + x }))}
              />
              <Field name="expiry" label="Ngày hết hạn GPLX" type="date" required />
              <Upload name="ccPhoto" label="Ảnh CCCD mặt trước" required />
              <Upload name="backPhoto" label="Ảnh CCCD mặt sau" required />
              <Upload name="gpPhoto" label="Ảnh GPLX" required />
              <FormActions label={submitting ? "Đang gửi..." : "Gửi thẩm định KYC"} />
            </form>
          </FormPopup>
        </Panel>
        <div>
          <Panel title="Thông tin tài khoản">
            <div className="account-info">
              <div className="big-avatar">
                <UserRound size={35} />
              </div>
              <h3>{person.name}</h3>
              <p>{person.phone}</p>
              {person.email && <p>{person.email}</p>}
            </div>
            {kyc && (
              <div className="spec-grid slim">
                <div>
                  <span>CCCD</span>
                  <b>{kyc.ccidMasked}</b>
                </div>
                <div>
                  <span>GPLX</span>
                  <b>{kyc.licenseMasked}</b>
                </div>
              </div>
            )}
          </Panel>
          <Notice>Khách hàng chỉ được nhận xe sau khi nhân viên chi nhánh duyệt hồ sơ KYC.</Notice>
        </div>
      </div>
    </div>
  );
}