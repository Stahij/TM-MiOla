import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ТМ MiOla — авторские изделия ручной работы",
  description: "Украшения, декор и вещи с характером. Авторские изделия ручной работы от ТМ MiOla.",
  applicationName: "ТМ MiOla",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f0e9" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body>{children}</body></html>;
}
