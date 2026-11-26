"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { resolveRouteChrome, type NavVisibility } from "@/lib/navigation/registry";
import { ResearchTracker } from "@/components/research/ResearchTracker";

interface DashboardShellProps {
  children: React.ReactNode;
  userEmail: string;
  signOutAction: () => Promise<void>;
  /** คำนวณที่ server layout — ใช้ซ่อน/แสดงเมนูเท่านั้น ไม่ใช่การอนุญาตเข้าถึง */
  navVisibility?: NavVisibility;
}

export function DashboardShell({
  children,
  userEmail,
  signOutAction,
  navVisibility,
}: DashboardShellProps) {
  const pathname = usePathname() || "/dashboard";

  // chrome มาจาก route metadata ใน registry (ไม่เหมารวม /dashboard/tools/*):
  // shell/tool-shell = มี sidebar (หน้าเอกสาร) · focus = เต็มจอบน desktop (เกม/จอฉาย) · immersive = ไม่มีเมนูเลย
  const chrome = resolveRouteChrome(pathname);
  const showSidebar = chrome === "shell" || chrome === "tool-shell";
  const showMobileNav = chrome !== "immersive";

  return (
    <div
      data-route-chrome={chrome}
      className="app-theme-canvas relative flex min-h-screen flex-col lg:flex-row antialiased transition-colors duration-300"
    >
      {showSidebar && (
        <Sidebar
          userEmail={userEmail}
          signOutAction={signOutAction}
          visibility={navVisibility}
          mobileTrigger={chrome === "tool-shell" ? "bar" : "floating"}
        />
      )}
      <main
        className={`relative flex-1 min-w-0 overflow-x-hidden print:p-0 ${
          showSidebar ? "pb-20 md:pb-6" : "w-full min-h-screen"
        }`}
      >
        {children}
      </main>

      {/* สถิติวิจัย: เก็บเฉพาะบัญชีที่ยินยอม (ไม่แสดงอะไรถ้าไม่ยินยอม) */}
      <ResearchTracker />

      {/* 📱 Mobile Bottom Navigation Bar for Smart Phones (< 768px) */}
      {showMobileNav && <MobileBottomNav />}
    </div>
  );
}
