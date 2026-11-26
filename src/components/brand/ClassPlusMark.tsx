// 📌 หน้าที่: โลโก้ Class+ แบบเรียบ (แบบ B ที่ผู้ใช้เลือก 2026-11-20) — ตัว C สีขาว + เครื่องหมายบวกสีพีช บนสี่เหลี่ยมมุมมน Ultramarine
// ใช้ทั้งเว็บ (หน้าแรก ล็อกอิน เมนูซ้าย) · ไฟล์ภาพเดียวกันอยู่ที่ public/brand/classplus-mark.svg (favicon/manifest)
export function ClassPlusMark({ size = 40, className = "", title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      viewBox="16 16 480 480"
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect x="16" y="16" width="480" height="480" rx="112" fill="#3D5AD6" />
      <path d="M120 300c10-120 150-190 250-130 30 18 40 50 26 76-60-50-170-30-190 50-12 50 14 96 60 110-90 4-152-40-146-106z" fill="#A9C4EB" opacity=".35" />
      <path d="M312 164c-24-18-55-27-88-24-68 7-114 66-105 134 9 66 72 110 140 99 24-4 46-14 62-29" fill="none" stroke="#FFFFFF" strokeWidth="50" strokeLinecap="round" />
      <g stroke="#F6C9A8" strokeWidth="32" strokeLinecap="round">
        <path d="M370 216v88" />
        <path d="M326 260h88" />
      </g>
    </svg>
  );
}
