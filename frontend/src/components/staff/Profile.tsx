"use client";
import { useState, type FormEvent } from "react";
import { useScope, str } from "../shared/helpers";
import { useStore } from "../shared/Store";
import { Panel, Field, FormActions, FormPopup } from "../shared/UI";
import { tnDriveApi } from "@/lib/api";

export function StaffProfile() {
  const { db, session, mutate, toast } = useScope("staff");
  const { authHeader } = useStore();
  const [saving, setSaving] = useState(false);

  const person =
    db.people.find((p) => p.id === session?.personId && p.role === "staff") ||
    db.people.find((p) => p.id === "s1")!;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      name = str(f, "name"),
      oldPass = str(f, "oldPass"),
      newPass = str(f, "newPass");

    if (name.length < 2) {
      toast("Họ tên nhân viên không hợp lệ.", "bad");
      return;
    }
    if (newPass) {
      if (person.password && oldPass !== person.password) {
        toast("Mật khẩu cũ không chính xác.", "bad");
        return;
      }
      if (newPass.length < 6) {
        toast("Mật khẩu mới phải từ 6 ký tự trở lên.", "bad");
        return;
      }
    }

    setSaving(true);
    try {
      if (authHeader) {
        await tnDriveApi.updateProfile(authHeader, {
          name,
          newPassword: newPass || undefined,
        });
      }

      mutate((d) => ({
        ...d,
        people: d.people.map((p) =>
          p.id === person.id ? { ...p, name, password: newPass || p.password } : p
        ),
      }));
      toast(
        newPass
          ? "Đã cập nhật hồ sơ & mật khẩu mới vào MySQL (dùng mật khẩu mới ở lần đăng nhập sau)."
          : "Đã cập nhật họ tên nhân viên vào MySQL."
      );
    } catch (err: any) {
      toast(err?.message || "Cập nhật hồ sơ thất bại.", "bad");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="content-grid">
      <Panel title="Hồ sơ nhân viên">
        <FormPopup
          title="Chỉnh sửa hồ sơ nhân viên"
          trigger="Chỉnh sửa hồ sơ"
          description="Tài khoản định danh bằng số điện thoại. Cập nhật họ tên hoặc đổi mật khẩu trực tiếp trên MySQL."
        >
          <form onSubmit={submit} className="form-grid">
            <Field name="phone" label="Số điện thoại (Tài khoản)" defaultValue={person.phone} readOnly />
            <Field name="name" label="Họ tên" defaultValue={person.name} required />
            <Field name="oldPass" label="Mật khẩu hiện tại (nếu đổi mật khẩu)" type="password" />
            <Field name="newPass" label="Mật khẩu mới (tối thiểu 6 ký tự)" type="password" />
            <FormActions label={saving ? "Đang lưu..." : "Lưu hồ sơ"} />
          </form>
        </FormPopup>
      </Panel>
      <Panel title="Thông tin công việc">
        <div className="spec-grid">
          <div>
            <span>Họ tên</span>
            <b>{person.name}</b>
          </div>
          <div>
            <span>Số điện thoại</span>
            <b>{person.phone}</b>
          </div>
          <div>
            <span>Chi nhánh</span>
            <b>{db.branches.find((b) => b.id === person.branchId)?.name}</b>
          </div>
          <div>
            <span>Vai trò</span>
            <b>Nhân viên vận hành</b>
          </div>
        </div>
      </Panel>
    </div>
  );
}