import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Корзина — ТМ MiOla",
  description: "Проверка выбранных изделий и оформление заказа в ТМ MiOla.",
  robots: { index: false, follow: false },
};

export default function CartLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
