import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Личный кабинет — ТМ MiOla",
  description: "Вход в аккаунт покупателя и история заказов ТМ MiOla.",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
