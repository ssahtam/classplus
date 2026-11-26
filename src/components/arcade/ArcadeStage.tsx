"use client";
// 📌 หน้าที่: เวทีเต็มจอของเกม/กิจกรรมหน้าชั้น — กระดาษสีน้ำ + คราบสี + สปอตไลต์ + แถบหัวอาร์เคด
// ใช้ร่วมทุกเครื่องมือสุ่ม/กิจกรรม เพื่อหน้าตาเป็นชุดเดียว (DESIGN_SYSTEM §1.5 + §3)
import type { ReactNode } from "react";

export function ArcadeStage({
  title,
  badge,
  subtitle,
  icon,
  actions,
  children,
  stageRef,
  className = "",
  tone = "warm",
  embedded = false,
}: {
  title: string;
  badge?: string;
  subtitle?: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  stageRef?: React.Ref<HTMLDivElement>;
  className?: string;
  /** สีคราบน้ำหลังเวที */
  tone?: "warm" | "cool" | "berry";
  /** อยู่ในพื้นที่ของหน้า (absolute) แทนเต็มจอ fixed */
  embedded?: boolean;
}) {
  const washes =
    tone === "cool"
      ? ["var(--wc-wash-blue)", "var(--wc-wash-sage)", "var(--wc-wash-lilac)"]
      : tone === "berry"
        ? ["var(--wc-wash-lilac)", "var(--wc-wash-peach)", "var(--wc-wash-blue)"]
        : ["var(--wc-wash-butter)", "var(--wc-wash-peach)", "var(--wc-wash-blue)"];
  return (
    <div
      ref={stageRef}
      data-arcade-stage
      className={`${embedded ? "absolute inset-0 z-10 h-full w-full" : "fixed inset-0 z-[100010] h-[100dvh] w-screen"} flex select-none flex-col overflow-hidden bg-[var(--wc-paper)] text-[var(--wc-ink)] ${className}`}
    >
      {/* พื้นหลังตกแต่ง — aria-hidden, ไม่รับคลิก */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="wc-wash -left-[12vw] -top-[18vh] h-[60vh] w-[55vw]" style={{ background: washes[0], opacity: 0.55, filter: "blur(40px)" }} />
        <div className="wc-wash -right-[14vw] top-[12vh] h-[64vh] w-[50vw]" style={{ background: washes[1], opacity: 0.5, filter: "blur(44px)" }} />
        <div className="wc-wash -bottom-[24vh] left-[22vw] h-[52vh] w-[56vw]" style={{ background: washes[2], opacity: 0.45, filter: "blur(44px)" }} />
        <div className="absolute left-1/2 top-[-30vh] h-[90vh] w-[70vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,250,235,.95),rgba(255,250,235,0))]" />
        <div
          className="absolute inset-0 opacity-[0.05]"
          style={{ backgroundImage: "radial-gradient(#2B2A33 0.6px, transparent 0.6px)", backgroundSize: "6px 6px" }}
        />
      </div>

      <header className="relative z-10 flex flex-wrap items-center gap-3 border-b-[3px] border-[var(--wc-ink)] bg-white/90 px-3 py-2.5 backdrop-blur-md sm:px-5">
        {icon && (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[3px] border-[var(--wc-ink)] bg-[#FFD45A] text-xl shadow-[0_3px_0_#2B2A33]">
            {icon}
          </span>
        )}
        <div className="min-w-[9.5rem] flex-1">
          <h2 className="m-0 flex items-center gap-2 whitespace-nowrap text-lg font-extrabold leading-tight sm:text-xl font-[family-name:var(--font-prompt)]">
            {title}
            {badge && (
              <span className="hidden rounded-full border-2 border-[var(--wc-ink)] bg-[#FFD45A] px-2.5 py-0.5 text-xs font-bold sm:inline">{badge}</span>
            )}
          </h2>
          {subtitle && <p className="m-0 hidden truncate text-sm text-[var(--wc-text-secondary)] sm:block">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>

      <div className="relative z-10 flex min-h-0 flex-1">{children}</div>
    </div>
  );
}
