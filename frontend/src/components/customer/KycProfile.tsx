"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { UserRound, UploadCloud } from "lucide-react";
import type { Kyc } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Notice, Pill, Field, Select, Upload, FormActions, Modal } from "../shared/UI";
import { getPhoto, isImage, makeId, kycStatus } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";

export function KycProfile() {
  const { db, session, authHeader, mutate, toast } = useStore();
  const [submitting, setSubmitting] = useState(false);
  const [openForm, setOpenForm] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const ocrBannerRef = useRef<HTMLDivElement>(null);
  const scanningRef = useRef(false);

  const person = db.people.find((p) => p.id === session?.personId && p.role === "customer");
  const kyc = db.kycs.find((x) => x.personId === person?.id);

  // Đồng bộ trạng thái KYC thật từ Backend MySQL
  useEffect(() => {
    if (!authHeader || !person?.id) return;
    let live = true;
    tnDriveApi
      .myKyc(authHeader)
      .then((res) => {
        if (!live) return;
        if (!res.exists) {
          mutate((d) => ({ ...d, kycs: d.kycs.filter((x) => x.personId !== person.id) }));
          return;
        }
        const statusMap: Record<string, Kyc["status"]> = {
          cho_duyet: "pending",
          da_duyet: "approved",
          tu_choi: "rejected",
        };
        const mappedStatus = statusMap[res.status || "cho_duyet"] || "pending";
        const cccd = String(res.soCccd || "");
        const gplx = String(res.soGplx || "");
        const synced: Kyc = {
          id: `KYC-${person.id}`,
          personId: person.id,
          phone: person.phone,
          ccidMasked: cccd ? "********" + cccd.slice(-4) : "Đã nộp",
          licenseMasked: gplx ? "******" + gplx.slice(-4) : "Đã nộp",
          licenseClass: res.hangGplx || "Chưa khai báo",
          expiresAt: res.ngayHetHanGplx || "",
          ccidPhoto: res.anhCccdTruocUrl || "",
          licensePhoto: res.anhGplxUrl || "",
          status: mappedStatus,
          reason: res.reason || "",
        };
        mutate((d) => ({ ...d, kycs: [...d.kycs.filter((x) => x.personId !== person.id), synced] }));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [authHeader, person?.id]);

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

  function showOcrBanner(text: string, tone: "info" | "success" | "warning") {
    const el = ocrBannerRef.current;
    if (!el) return;
    if (!text) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.style.display = "block";
    el.textContent = text;
    if (tone === "success") {
      el.style.background = "#ecfdf5";
      el.style.color = "#065f46";
      el.style.border = "1px solid #a7f3d0";
    } else if (tone === "warning") {
      el.style.background = "#fffbeb";
      el.style.color = "#92400e";
      el.style.border = "1px solid #fde68a";
    } else {
      el.style.background = "#eff6ff";
      el.style.color = "#1e40af";
      el.style.border = "1px solid #bfdbfe";
    }
  }

  function fillFormField(fieldName: string, value: string) {
    if (!value || !formRef.current) return;
    const element = formRef.current.elements.namedItem(fieldName) as HTMLInputElement | HTMLSelectElement | null;
    if (element) {
      element.value = value;
    }
  }

  async function handleFormChange(e: ChangeEvent<HTMLFormElement>) {
    if (!(e.target instanceof HTMLInputElement) || e.target.type !== "file") return;
    const target = e.target;

    let docType: "cccd" | "gplx" | null = null;
    if (target.name === "ccPhoto") docType = "cccd";
    if (target.name === "gpPhoto") docType = "gplx";
    if (!docType) return;

    const file = target.files?.[0];
    if (!file) return;

    if (!isImage(file)) {
      showOcrBanner("Ảnh phải là JPG/PNG và dưới 5MB.", "warning");
      return;
    }
    if (!authHeader) {
      showOcrBanner("Phiên đăng nhập hết hạn, vui lòng đăng nhập lại.", "warning");
      return;
    }

    scanningRef.current = true;
    showOcrBanner(`Đang quét OCR ảnh ${docType === "cccd" ? "CCCD mặt trước" : "GPLX"}...`, "info");

    try {
      const res = await tnDriveApi.scanKycDocument(authHeader, docType, file);

      if (docType === "cccd") {
        fillFormField("ccid", res.idNumber);
        showOcrBanner(
          res.demoMode
            ? `Đã quét thử (Demo) CCCD: ${res.idNumber}. Hãy chọn đủ 3 ảnh và kiểm tra lại trước khi gửi.`
            : `Đã tự động điền số CCCD (${res.idNumber}). Hãy chọn đủ 3 ảnh và kiểm tra lại trước khi gửi.`,
          "success",
        );
      } else {
        fillFormField("license", res.idNumber);
        fillFormField("expiry", res.expiryDate);
        if (["B", "B1", "B2", "C", "C1", "D", "D1", "D2", "E"].includes(res.licenseClass)) {
          fillFormField("class", res.licenseClass);
        }
        showOcrBanner(
          res.demoMode
            ? `Đã quét thử (Demo) GPLX: ${res.idNumber}. Hãy chọn đủ 3 ảnh và kiểm tra lại trước khi gửi.`
            : `Đã tự động điền thông tin GPLX (${res.idNumber}). Hãy chọn đủ 3 ảnh và kiểm tra lại trước khi gửi.`,
          "success",
        );
      }
    } catch (err: any) {
      showOcrBanner(
        err?.message || "Không nhận diện được chữ từ ảnh, bạn có thể nhập thông tin thủ công.",
        "warning",
      );
    } finally {
      scanningRef.current = false;
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || scanningRef.current) return;

    const form = e.currentTarget;
    const f = new FormData(form),
      ccid = String(f.get("ccid") || "").trim(),
      license = String(f.get("license") || "").trim(),
      className = String(f.get("class") || ""),
      expiry = String(f.get("expiry") || "");
    const ccPhoto = getPhoto(f, "ccPhoto"),
      gpPhoto = getPhoto(f, "gpPhoto"),
      backPhoto = getPhoto(f, "backPhoto");

    if (
      !/^\d{12}$/.test(ccid) ||
      !/^[A-Za-z0-9]{6,20}$/.test(license) ||
      !className ||
      !expiry ||
      new Date(expiry + "T23:59:59").getTime() < Date.now()
    ) {
      toast("CCCD phải đủ 12 số, GPLX từ 6 đến 20 chữ hoặc số và ngày hết hạn phải hợp lệ.", "bad");
      return;
    }
    if (!isImage(ccPhoto) || !isImage(gpPhoto) || !isImage(backPhoto)) {
      toast("Ảnh CCCD/GPLX phải là JPG/PNG và dưới 5MB.", "bad");
      return;
    }

    setSubmitting(true);
    try {
      if (!authHeader) throw Error("Vui lòng đăng nhập lại.");
      const [frontUrl, backUrl, licenseUrl] = await Promise.all([
        uploadImage(authHeader, ccPhoto!, "kyc"),
        uploadImage(authHeader, backPhoto!, "kyc"),
        uploadImage(authHeader, gpPhoto!, "kyc"),
      ]);

      await tnDriveApi.submitKyc(authHeader, {
        soCccd: ccid,
        soGplx: license,
        ngayHetHanGplx: expiry,
        anhCccdTruocUrl: frontUrl,
        anhCccdSauUrl: backUrl,
        anhGplxUrl: licenseUrl,
        hangGplx: className,
      });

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
      showOcrBanner("", "info");
      form.reset();
      setOpenForm(false);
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
        actions={
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="btn btn-secondary" href="/customer/don-thue">
              Đơn thuê của tôi
            </Link>
            <button type="button" className="btn" onClick={() => setOpenForm(true)}>
              <UploadCloud size={17} /> {kyc ? "Cập nhật hồ sơ KYC" : "Tải hồ sơ KYC"}
            </button>
          </div>
        }
      />

      <div className="content-grid">
        <Panel title="Trạng thái hồ sơ xác minh">
          <div className="status-row">
            <span>Trạng thái hồ sơ:</span>
            <Pill tone={kyc?.status === "approved" ? "green" : kyc?.status === "rejected" ? "red" : "orange"}>
              {kyc ? kycStatus[kyc.status] : "Chưa gửi"}
            </Pill>
          </div>
          {kyc?.reason && <Notice type="warning">Lý do từ chối: {kyc.reason}</Notice>}
          {kyc ? (
            <div className="spec-grid">
              <div>
                <span>Số CCCD</span>
                <b>{kyc.ccidMasked}</b>
              </div>
              <div>
                <span>Số GPLX</span>
                <b>{kyc.licenseMasked}</b>
              </div>
              <div>
                <span>Hạng GPLX</span>
                <b>Hạng {kyc.licenseClass}</b>
              </div>
              <div>
                <span>Hạn GPLX</span>
                <b>{kyc.expiresAt || "—"}</b>
              </div>
            </div>
          ) : (
            <Notice type="warning">
              Bạn chưa nộp hồ sơ KYC. Bấm nút <b>Tải hồ sơ KYC</b> ở góc trên để tải ảnh CCCD và GPLX.
            </Notice>
          )}
        </Panel>

        <div>
          <Panel title="Thông tin tài khoản">
            <div className="account-info">
              <div className="big-avatar">
                <UserRound size={35} />
              </div>
              <h3>{person.name}</h3>
              <p>{person.phone}</p>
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

      {openForm && (
        <Modal
          title={kyc ? "Cập nhật hồ sơ xác minh KYC" : "Gửi hồ sơ xác minh KYC"}
          onClose={() => {
            if (!submitting) {
              showOcrBanner("", "info");
              setOpenForm(false);
            }
          }}
        >
          <div className="modal-content">
            <Notice>
              Chọn ảnh CCCD mặt trước và ảnh GPLX để tự động điền thông tin, chọn đủ 3 ảnh rồi bấm{" "}
              <b>Gửi thẩm định KYC</b>.
            </Notice>
            <form ref={formRef} onChange={handleFormChange} onSubmit={submit} className="form-grid">
              <div
                ref={ocrBannerRef}
                style={{
                  display: "none",
                  gridColumn: "1 / -1",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  fontSize: "14px",
                }}
              />

              <Field label="Họ và tên" name="name" defaultValue={person.name} readOnly />
              <Field label="Số điện thoại" name="phone" defaultValue={person.phone} readOnly />
              <Field name="ccid" label="Số CCCD (12 số)" required />
              <Field name="license" label="Số GPLX" required />
              <Select
                name="class"
                label="Hạng GPLX"
                required
                options={["B", "B1", "B2", "C", "C1", "D", "D1", "D2", "E"].map((x) => ({
                  value: x,
                  label: "Hạng " + x,
                }))}
              />
              <Field name="expiry" label="Ngày hết hạn GPLX" type="date" required />
              <Upload name="ccPhoto" label="Ảnh CCCD mặt trước (Tự động đọc số CCCD)" required />
              <Upload name="backPhoto" label="Ảnh CCCD mặt sau" required />
              <Upload name="gpPhoto" label="Ảnh GPLX (Tự động đọc số & hạn GPLX)" required />
              <FormActions label={submitting ? "Đang gửi..." : "Gửi thẩm định KYC"} />
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}
