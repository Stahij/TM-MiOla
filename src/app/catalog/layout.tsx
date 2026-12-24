import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Каталог изделий ручной работы — ТМ MiOla",
  description: "Каталог авторских украшений, декора и других изделий ручной работы мастерской ТМ MiOla.",
  alternates: { canonical: "/catalog" },
};

export default function CatalogLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
