import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "تهران‌رو | راهنمای اتوبوس تهران",
  description: "مسیریابی و جست‌وجوی ایستگاه‌ها و خطوط اتوبوس تندرو، شهری و مکمل تهران",
  manifest: "/manifest.webmanifest",
  applicationName: "تهران‌رو",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.svg", type: "image/svg+xml", sizes: "192x192" }
    ],
    apple: [{ url: "/icons/icon-192.svg", type: "image/svg+xml" }]
  },
  appleWebApp: { capable: true, title: "تهران‌رو", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#087b68", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="fa" dir="rtl"><body>{children}</body></html>;
}
