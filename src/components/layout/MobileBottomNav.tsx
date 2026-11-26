// 📌 หน้าที่: แถบเมนูล่างบนมือถือ — 5 ปุ่มจาก registry กลาง (mobileOrder) ชื่อ/ปลายทางเดียวกับ Sidebar
"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { sound } from "@/lib/sound";
import { getMobileItems, resolveActiveItem } from "@/lib/navigation/registry";
import { NavItemIcon } from "@/components/navigation/NavItemIcon";

export function MobileBottomNav() {
  const pathname = usePathname() || "/dashboard";
  const items = getMobileItems();
  const activeItem = resolveActiveItem(pathname);
  // เมนูทั้งหมด active เมื่ออยู่ในหน้าแคตตาล็อก (tools/games/documents) เท่านั้น
  const activeId = activeItem?.hub ? "catalog-all" : activeItem?.id;

  return (
    <nav
      aria-label="เมนูหลักบนมือถือ"
      data-nav-mobile
      className="fixed bottom-0 left-0 right-0 z-40 md:hidden print:hidden border-t border-[var(--wc-border)] bg-[rgba(255,253,249,.96)] backdrop-blur-xl select-none safe-pb"
    >
      <div className="grid grid-cols-5 h-15 items-center px-1 max-w-lg mx-auto">
        {items.map((item) => {
          const isActive = activeId === item.id;

          return (
            <Link
              key={item.id}
              href={item.href}
              data-nav-id={item.id}
              aria-current={isActive ? "page" : undefined}
              onClick={() => sound?.playPop()}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 py-1 transition-colors duration-150 ${
                isActive
                  ? "text-[var(--wc-primary)]"
                  : "text-[var(--wc-text-muted)] hover:text-[var(--wc-text-primary)]"
              }`}
            >
              <div
                className={`relative grid h-7 w-10 place-items-center rounded-full transition-colors duration-150 ${
                  isActive ? "bg-[var(--wc-primary-wash)]" : "bg-transparent"
                }`}
              >
                <NavItemIcon item={item} className={`h-5 w-5 ${isActive ? "" : "opacity-80"}`} />
              </div>

              <span
                className={`text-[11px] font-semibold tracking-tight ${
                  isActive ? "text-[var(--wc-primary)]" : "text-[var(--wc-text-muted)]"
                }`}
              >
                {item.mobileLabel ?? item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
