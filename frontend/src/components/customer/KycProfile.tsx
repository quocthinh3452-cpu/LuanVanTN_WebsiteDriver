"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { UserRound, UploadCloud } from "lucide-react";
import type { Kyc } from "@/lib/types";
import { useStore } from "../shared/Store";
import { Heading, Panel, Notice, Pill, Field, Select, Upload, FormActions, Modal } from "../shared/UI";
import { getPhoto, isImage, makeId, kycStatus } from "@/lib/rules";
import { uploadImage } from "@/lib/media";
import { tnDriveApi } from "@/lib/api";

const LICENSE_CLASSES = ["B", "B1", "B2", "C", "C1", "D", "D1", "D2", "E"];

type SubmitPhase = "idle" | "verifying" | "uploading";

type VerifyFeedback = {
  tone: "error" | "warning";
  title: string;
  items: string[];
};

type SubmitNotice = {
  title: string;
  items: string[];
};

function getTodayLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function validateCccdStructure(ccid: string): string | null {
  if (!/^\d{12}$/.test(ccid)) {
    return "Số CCCD phải gồm đúng 12 chữ số.";
  }
  const provinceCode = Number(ccid.slice(0, 3));
  const genderCentury = Number(ccid[3]);
  const birthYear = (genderCentury <= 1 ? 1900 : 2000) + Number(ccid.slice(4, 6));
  const currentYear = new Date().getFullYear();

  if (
    provinceCode < 1 ||
    provinceCode > 96 ||
    genderCentury > 3 ||
    birthYear < 1920 ||
    birthYear > currentYear
  ) {
    return "Số CCCD không đúng cấu trúc hợp lệ.";
  }
  if (currentYear - birthYear < 18) {
    return "Người thuê xe tự lái phải từ đủ 18 tuổi trở lên (theo năm sinh trên CCCD).";
  }
  return null;
}

export function KycProfile() {
  const { db, session, authHeader, mutate, toast } = useStore();
  const [phase, setPhase] = useState<SubmitPhase>("idle");
  const [openForm, setOpenForm] = useState(false);
  const [feedback, setFeedback] = useState<VerifyFeedback | null>(null);
  const [submitNotice, setSubmitNotice] = useState<SubmitNotice | null>(null);

  const feedbackRef = useRef<HTMLDivElement>(null);
  const busy = phase !== "idle";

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

  useEffect(() => {
    if (feedback) {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [feedback]);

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

  function closeModal() {
    if (busy) return;
    setFeedback(null);
    setOpenForm(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;

    const form = e.currentTarget;
    const f = new FormData(form),
      ccid = String(f.get("ccid") || "").trim(),
      license = String(f.get("license") || "").trim().toUpperCase(),
      className = String(f.get("class") || "").trim().toUpperCase(),
      expiry = String(f.get("expiry") || "").trim();
    const ccPhoto = getPhoto(f, "ccPhoto"),
      gpPhoto = getPhoto(f, "gpPhoto"),
      backPhoto = getPhoto(f, "backPhoto");

    const clientErrors: string[] = [];
    const cccdError = validateCccdStructure(ccid);
    if (cccdError) clientErrors.push(cccdError);
    if (!/^[A-Za-z0-9]{6,20}$/.test(license)) {
      clientErrors.push("Số GPLX gồm 6 đến 20 ký tự chữ hoặc số.");
    }
    if (!LICENSE_CLASSES.includes(className)) {
      clientErrors.push("Vui lòng chọn hạng GPLX hợp lệ.");
    }
    if (!expiry || expiry < getTodayLocal()) {
      clientErrors.push("Ngày hết hạn GPLX phải từ hôm nay trở đi.");
    }
    if (!isImage(ccPhoto) || !isImage(gpPhoto) || !isImage(backPhoto)) {
      clientErrors.push("Cả 3 ảnh CCCD/GPLX phải là JPG/PNG và dưới 5MB.");
    }

    if (clientErrors.length > 0) {
      setFeedback({
        tone: "error",
        title: "Vui lòng kiểm tra lại thông tin:",
        items: clientErrors,
      });
      toast(clientErrors[0], "bad");
      return;
    }

    if (!authHeader) {
      const msg = "Vui lòng đăng nhập lại.";
      setFeedback({ tone: "error", title: "Phiên đăng nhập hết hạn:", items: [msg] });
      toast(msg, "bad");
      return;
    }

    setFeedback(null);

    try {
      // Bước 1: Kiểm tra cục bộ (SHA-256 chống trùng ảnh, trùng DB) + Gemini sàng lọc kiểu fail-safe
      setPhase("verifying");
      const verifyRes = await tnDriveApi.verifyKycImages(authHeader, {
        cccdFront: ccPhoto!,
        cccdBack: backPhoto!,
        gplx: gpPhoto!,
        soCccd: ccid,
        soGplx: license,
        hangGplx: className,
        ngayHetHanGplx: expiry,
      });

      const issues = (verifyRes.issues ?? []).filter(Boolean);
      const warnings = (verifyRes.warnings ?? []).filter(Boolean);

      if (!verifyRes.passed) {
        setFeedback({
          tone: "error",
          title: verifyRes.summary || "Ảnh giấy tờ chưa đạt yêu cầu, vui lòng kiểm tra lại:",
          items: issues.length
            ? issues
            : ["Vui lòng chụp rõ nét, đúng mặt giấy tờ và đối chiếu lại thông tin đã nhập."],
        });
        toast("Ảnh giấy tờ chưa hợp lệ, vui lòng xem chi tiết trong cửa sổ.", "bad");
        return;
      }

      // Bước 2: Đạt tầng lọc (hoặc AI fail-safe chuyển duyệt tay) -> upload ImageKit và lưu hồ sơ KYC
      setPhase("uploading");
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

      if (warnings.length > 0) {
        setSubmitNotice({
          title: verifyRes.summary || "Đã gửi hồ sơ KYC kèm lưu ý:",
          items: warnings,
        });
        toast("Đã gửi hồ sơ KYC. Vui lòng xem lưu ý trên trang.");
      } else {
        setSubmitNotice(null);
        toast("Ảnh giấy tờ hợp lệ. Đã gửi hồ sơ KYC, chờ nhân viên thẩm định.");
      }

      setFeedback(null);
      form.reset();
      setOpenForm(false);
    } catch (err: any) {
      const message = err?.message || "Gửi hồ sơ KYC thất bại.";
      setFeedback({
        tone: "error",
        title: "Chưa thể hoàn tất gửi hồ sơ:",
        items: [message],
      });
      toast(message, "bad");
    } finally {
      setPhase("idle");
    }
  }

  const submitLabel =
    phase === "verifying"
      ? "Đang kiểm tra ảnh..."
      : phase === "uploading"
        ? "Đang tải ảnh & gửi..."
        : "Gửi thẩm định KYC";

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
            <button
              type="button"
              className="btn"
              onClick={() => {
                setFeedback(null);
                setOpenForm(true);
              }}
            >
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
          {kyc?.status === "pending" && submitNotice && (
            <Notice type="warning">
              <b>{submitNotice.title}</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {submitNotice.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </Notice>
          )}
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
          onClose={closeModal}
        >
          <Notice>
            Tải lên đủ 3 ảnh chụp ngang, rõ nét, đúng mặt giấy tờ rồi tự nhập thông tin khớp với ảnh. Khi bấm{" "}
            <b>Gửi thẩm định KYC</b>, hệ thống sẽ kiểm tra tính hợp lệ và sàng lọc ảnh trước khi gửi nhân viên duyệt.
          </Notice>

          {feedback && (
            <div
              ref={feedbackRef}
              role="alert"
              style={{
                marginTop: 12,
                padding: "12px 14px",
                borderRadius: 8,
                fontSize: 14,
                background: feedback.tone === "error" ? "#fef2f2" : "#fffbeb",
                color: feedback.tone === "error" ? "#991b1b" : "#92400e",
                border: `1px solid ${feedback.tone === "error" ? "#fecaca" : "#fde68a"}`,
              }}
            >
              <b>{feedback.title}</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {feedback.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <form
            onSubmit={submit}
            onChange={() => {
              if (feedback && !busy) setFeedback(null);
            }}
            className="form-grid"
          >
            <Field label="Họ và tên" name="name" defaultValue={person.name} readOnly />
            <Field label="Số điện thoại" name="phone" defaultValue={person.phone} readOnly />

            <Upload name="ccPhoto" label="Ảnh CCCD mặt trước" required />
            <Upload name="backPhoto" label="Ảnh CCCD mặt sau" required />
            <Upload name="gpPhoto" label="Ảnh GPLX" required />

            <Field
              name="ccid"
              label="Số CCCD (12 số)"
              required
              inputMode="numeric"
              maxLength={12}
              pattern="\d{12}"
              title="Số CCCD phải gồm đúng 12 chữ số."
              autoComplete="off"
              onInput={(e) => {
                e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "").slice(0, 12);
              }}
            />
            <Field
              name="license"
              label="Số GPLX"
              required
              maxLength={20}
              pattern="[A-Za-z0-9]{6,20}"
              title="Số GPLX gồm 6 đến 20 ký tự chữ hoặc số."
              autoComplete="off"
              onInput={(e) => {
                e.currentTarget.value = e.currentTarget.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 20);
              }}
            />
            <Select
              name="class"
              label="Hạng GPLX"
              required
              placeholder="-- Chọn hạng GPLX --"
              options={LICENSE_CLASSES.map((x) => ({
                value: x,
                label: "Hạng " + x,
              }))}
            />
            <Field
              name="expiry"
              label="Ngày hết hạn GPLX"
              type="date"
              min={getTodayLocal()}
              required
            />

            <FormActions label={submitLabel} disabled={busy} />
          </form>
        </Modal>
      )}
    </div>
  );
}
