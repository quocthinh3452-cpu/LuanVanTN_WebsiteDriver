"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Role } from "@/lib/types";
import { ROLE_NAMES } from "@/lib/screens";
import { tnDriveApi, type ApiUserMe } from "@/lib/api";
import { useStore } from "./Store";
import { Button, Field, Notice, Panel } from "./UI";

export function AccountProfile({ role }: { role: Role }) {
  const { authHeader, session, db, mutate, setSession, toast } = useStore();
  const router = useRouter();
  const [me, setMe] = useState<ApiUserMe | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setMe(null);
    setError("");
    if (authHeader && session?.role === role) {
      tnDriveApi
        .me(authHeader)
        .then((value) => {
          if (live) setMe(value);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [authHeader, session?.role, role]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!me || !authHeader || !session || busy) return;
    setFormError("");
    const form = e.currentTarget,
      data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const oldPassword = String(data.get("oldPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    const confirm = String(data.get("confirm") || "");
    if (
      !name ||
      name.length > 100 ||
      (newPassword && (!oldPassword || newPassword.length < 10 || new TextEncoder().encode(newPassword).length > 72)) ||
      newPassword !== confirm
    ) {
      setFormError("Kiểm tra họ tên, mật khẩu hiện tại, mật khẩu mới (tối thiểu 10 ký tự) và xác nhận.");
      return;
    }
    setBusy(true);
    try {
      await tnDriveApi.updateProfile(authHeader, { name, oldPassword, newPassword });
      form.reset();
      if (newPassword) {
        setSession(null);
        toast("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
        router.replace(`/${role}/dang-nhap`);
        return;
      }
      setMe({ ...me, name });
      mutate((d) => ({
        ...d,
        people: d.people.map((p) => (p.id === session.personId ? { ...p, name, password: "" } : p)),
      }));
      toast("Đã cập nhật thông tin cá nhân.");
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Không thể lưu hồ sơ.");
    } finally {
      setBusy(false);
    }
  }

  const content =
    !authHeader || session?.role !== role ? (
      <Panel>
        <Link href={`/${role}/dang-nhap`}>Đăng nhập để xem thông tin tài khoản</Link>
      </Panel>
    ) : error ? (
      <Panel>
        <Notice type="error">{error}</Notice>
      </Panel>
    ) : !me ? (
      <Panel>Đang tải thông tin tài khoản...</Panel>
    ) : (
      <div className="content-grid">
        <Panel title="Thông tin tài khoản">
          <div className="spec-grid">
            <div>
              <span>Họ tên</span>
              <b>{me.name}</b>
            </div>
            <div>
              <span>Số điện thoại</span>
              <b>{me.phone}</b>
            </div>
            <div>
              <span>Vai trò</span>
              <b>{ROLE_NAMES[role]}</b>
            </div>
            {me.branchId !== null && (
              <div>
                <span>Chi nhánh</span>
                <b>{db.branches.find((b) => b.id === `b${me.branchId}`)?.name || `#${me.branchId}`}</b>
              </div>
            )}
          </div>
          {me.mustChangePassword && (
            <Notice type="warning">Bạn đang sử dụng mật khẩu cấp ban đầu. Hãy đổi mật khẩu riêng.</Notice>
          )}
          {role === "customer" && <Link href="/customer/ho-so-kyc">Xác minh hồ sơ KYC</Link>}
        </Panel>
        <Panel title="Cập nhật hồ sơ / Đổi mật khẩu">
          {formError && <Notice type="error">{formError}</Notice>}
          <form
            onSubmit={submit}
            onChange={() => formError && setFormError("")}
            className="form-grid"
            key={me.id + me.name}
            noValidate
          >
            <Field name="name" label="Họ và tên" defaultValue={me.name} required />
            <Field name="oldPassword" label="Mật khẩu hiện tại (khi đổi)" type="password" />
            <Field name="newPassword" label="Mật khẩu mới (ít nhất 10 ký tự)" type="password" />
            <Field name="confirm" label="Xác nhận mật khẩu mới" type="password" />
            <Button type="submit" disabled={busy}>
              {busy ? "Đang lưu..." : "Lưu thay đổi"}
            </Button>
          </form>
        </Panel>
      </div>
    );
  return role === "customer" ? <div className="container public-page">{content}</div> : content;
}