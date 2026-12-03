import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "TN DRIVE | Thuê xe và quản lý chi nhánh",
  description: "TN DRIVE — Dịch vụ thuê xe tự lái, có tài xế và quản lý vận hành chi nhánh."
};
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
