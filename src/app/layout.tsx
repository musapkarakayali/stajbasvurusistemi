import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/sw-register";

export const metadata: Metadata = {
  title: { default: "Akıllı Staj Yönetim Sistemi", template: "%s · Akıllı Staj" },
  description: "Su Ürünleri Fakültesi – Staj başvuru, defter ve arşiv yönetimi",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = { themeColor: "#1d55ed", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
