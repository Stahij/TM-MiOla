import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Админ-панель — ТМ MiOla",
  description: "Управление каталогом и заказами мастерской ТМ MiOla.",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
