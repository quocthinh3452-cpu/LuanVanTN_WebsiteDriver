import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "TN DRIVE | Thuê xe và quản lý chi nhánh",
  description: "Frontend demo 41 nghiệp vụ TN DRIVE — Next.js App Router"
};
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
