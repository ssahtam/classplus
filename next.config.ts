import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 🌐 อนุญาตการเชื่อมต่อทดสอบผ่าน Wi-Fi IP ของครูและนักเรียน
  allowedDevOrigins: ['192.168.1.100', 'localhost', '127.0.0.1'],
  // 🛡️ ปิดการสร้าง Source Maps ฝั่งเบราว์เซอร์ 100% เพื่อไม่ให้เครื่องมือ Reverse Engineering แกะโค้ดต้นฉบับ (.tsx/.ts) ได้
  productionBrowserSourceMaps: false,
  // 🛡️ ซ่อน Header X-Powered-By เพื่อป้องกันการตรวจสอบเทคโนโลยีเบื้องหลัง (Fingerprinting)
  poweredByHeader: false,
  // 🧪 E2E เท่านั้น: แยก build dir ให้ dev server ทดสอบ (Supabase stub) รันคู่กับ dev server หลักได้; ค่าปกติ .next
  ...(process.env.CLASSPLUS_E2E_DIST_DIR ? { distDir: process.env.CLASSPLUS_E2E_DIST_DIR } : {}),
  // 🛡️ ลบ console.log อัตโนมัติในโหมด Production เพื่อไม่ให้ข้อมูลภายในรั่วไหลใน DevTools
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error", "warn"] }
        : false,
  },
  experimental: {
    agentUpgrade: "security",
  } as any,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'self';",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "X-Robots-Tag",
            value: "noai, noimageai",
          },
          {
            key: "Permissions-Policy",
            value: "browsing-topics=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
