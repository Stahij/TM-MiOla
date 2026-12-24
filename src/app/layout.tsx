import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./miola-refinement.css";
import "./commerce.css";
import {ThemeProvider} from "@/context/ThemeContext";
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||"https://tm-miola.onrender.com"),title:"ТМ MiOla — творческая мастерская",description:"Авторские изделия ручной работы из качественных материалов с любовью к деталям.",applicationName:"ТМ MiOla"};
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#f5ece1"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru" data-theme="cottagecore" suppressHydrationWarning><body><ThemeProvider>{children}</ThemeProvider></body></html>}
