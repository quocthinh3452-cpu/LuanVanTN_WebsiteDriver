"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight, ChevronLeft, ShieldCheck, Eye, EyeOff } from "lucide-react";
import type { Role } from "@/lib/types";
import { ROLE_NAMES } from "@/lib/screens";
import { phoneValid } from "@/lib/rules";
import { makeBasicAuth, tnDriveApi } from "@/lib/api";
import { useStore } from "./Store";
import { Logo, Field, Notice } from "./UI";

export function AuthPage({ role, slug }: { role: Role; slug: string }) {
  const { loginFromApi, toast } = useStore(),
    router = useRouter();
  const register = role === "customer" && slug === "dang-ky";
  const [visible, setVisible] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget),
      phone = String(f.get("phone") || "").trim(),
      password = String(f.get("password") || "");

    if (!phoneValid(phone)) {
      setError("Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.");
      return;
    }

    setLoading(true);
    try {
      if (register) {
        const name = String(f.get("name") || "").trim(),
          confirm = String(f.get("confirm") || "");
        if (name.length < 2 || password.length < 10 || password !== confirm) {
          setError("Kiểm tra họ tên, mật khẩu tối thiểu 10 ký tự và xác nhận mật khẩu.");
          return;
        }
        await tnDriveApi.register(name, phone, password);
        const header = makeBasicAuth(phone, password);
        const me = await tnDriveApi.me(header);
        loginFromApi(me, password, header);
        toast("Tạo tài khoản thành công (đã lưu vào MySQL).");
        router.push("/customer/ho-so-kyc");
        return;
      }

      const header = makeBasicAuth(phone, password);
      const me = await tnDriveApi.me(header);
      const actualRole = loginFromApi(me, password, header);
      toast(`Xin chào ${me.name}! Đăng nhập thành công.`);
      router.push(actualRole === "customer" ? "/customer/don-thue" : "/" + actualRole + "/tong-quan");
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (msg.includes("401")) {
        setError("Số điện thoại hoặc mật khẩu không đúng.");
      } else {
        setError(msg || "Không thể kết nối máy chủ Backend (port 8081).");
      }
    } finally {
      setLoading(false);
    }
  }

  const accounts: { [k in Role]: string } = {
    customer: "0901234567",
    staff: "0902222222",
    manager: "0903333333",
    admin: "0904444444",
  };

  return (
    <div className="auth-layout">
      <aside className="auth-left">
        <Logo light />
        <div className="auth-visual">
          <span>TN DRIVE · MOBILITY PLATFORM</span>
          <h1>{register ? "Khởi đầu hành trình theo cách của bạn" : "Chào mừng bạn quay lại TN DRIVE"}</h1>
          <p>Thuê xe thuận tiện. Quản lý minh bạch. Vận hành chuyên nghiệp.</p>
        </div>
        <div className="auth-car">
          <img src="https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=1100&q=85" alt="Ảnh xe minh họa" />
        </div>
      </aside>
      <section className="auth-right">
        <div className="auth-back">
          <Link href="/">
            <ChevronLeft size={18} /> Về trang chủ
          </Link>
        </div>
        <div className="auth-card">
          <span className="eyebrow">{register ? "Khách hàng" : "Đăng nhập chung cho mọi vai trò"}</span>
          <h1>{register ? "Tạo tài khoản" : "Đăng nhập hệ thống"}</h1>
          <p>{register ? "Chỉ cần số điện thoại, mật khẩu tối thiểu 10 ký tự." : "Nhập thông tin tài khoản để tiếp tục."}</p>
          {error && <Notice type="warning">{error}</Notice>}
          <form onSubmit={submit} className="auth-form">
            {register && <Field name="name" label="Họ và tên" required />}
            <Field name="phone" type="tel" label="Số điện thoại" placeholder="0901234567" required />
            <div className="pass-input">
              <Field name="password" label="Mật khẩu" type={visible ? "text" : "password"} required />
              <button
                type="button"
                onClick={() => setVisible(!visible)}
                aria-label="Ẩn hoặc hiện mật khẩu"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {register && (
              <Field name="confirm" label="Xác nhận mật khẩu" type={visible ? "text" : "password"} required />
            )}
            <button type="submit" className="btn btn-full" disabled={loading}>
              {loading ? "Đang xử lý..." : register ? "Đăng ký tài khoản" : "Đăng nhập"} <ArrowRight size={18} />
            </button>
          </form>
          {!register && (
            <div className="demo-account">
              <b>Tài khoản MySQL {ROLE_NAMES[role]}:</b>
              <code>{accounts[role]} / 1234567890</code>
              <small>Đã kết nối xác thực thật với Spring Boot API (8081).</small>
            </div>
          )}
          {role === "customer" && (
            <p className="auth-bottom">
              {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
              <Link href={register ? "/customer/dang-nhap" : "/customer/dang-ky"}>
                {register ? "Đăng nhập" : "Đăng ký ngay"}
              </Link>
            </p>
          )}
        </div>
        <div className="auth-security">
          <ShieldCheck size={17} /> Giao diện TN DRIVE · Kết nối Backend & MySQL
        </div>
      </section>
    </div>
  );
}