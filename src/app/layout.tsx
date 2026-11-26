// 📌 หน้าที่: โครงสร้างหลักของเว็บ (Root Layout) รองรับฟอนต์มินิมอล IBM Plex Sans Thai, Noto Sans Thai, Prompt และระบบธีม
import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "@/lib/theme-context";
import { AntiReverseEngineeringGuard } from "@/components/security/AntiReverseEngineeringGuard";
import "./fonts.css";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
  themeColor: "#FAF8F5",
};

export const metadata: Metadata = {
  title: "Class+ | ระบบปฏิบัติการห้องเรียนและเครื่องมือครูยุคใหม่",
  description: "Class+ (คลาสพลัส) ระบบปฏิบัติการ EdTech จัดการชั้นเรียน สตูดิโอสร้างใบงาน แผนการสอน และเครื่องมือครูระดับพรีเมียม",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Class+",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/brand/classplus-mark.svg", type: "image/svg+xml" },
      { url: "/brand/classplus-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/brand/classplus-maskable-512.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai+Looped:wght@400;500;600;700&family=Itim&family=Mitr:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">
        <AntiReverseEngineeringGuard />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
