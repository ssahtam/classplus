// 📌 หน้าที่: Sidebar ของ Class+ แบบยุบ-ขยายได้ — รายการเมนูทั้งหมดอ่านจาก registry กลาง (`@/lib/navigation/registry`)
// ห้ามเพิ่มรายการเมนูในไฟล์นี้: แก้ที่ registry เพื่อให้ desktop/mobile/แคตตาล็อกตรงกัน
"use client";

import { usePathname } from "next/navigation";
import { useState, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  getDefaultTeacherProfile,
  getStoredTeacherProfile,
  subscribeTeacherProfile,
  getTeacherStickerByGender,
  type TeacherProfileData,
} from "@/lib/teacher-profile";
import { PromptPayCheckoutModal } from "@/components/payment/PromptPayCheckoutModal";
import dynamic from "next/dynamic";
// โหลดหน้าต่าง QR (มีตัวเข้ารหัส QR) เมื่อกดเท่านั้น — ไม่ถ่วงการโหลดหน้า
const DonateModal = dynamic(() => import("@/components/payment/DonateModal").then((m) => m.DonateModal), { ssr: false });
import { DONATE_ENABLED, FREE_ACCESS } from "@/lib/features";
import { ClassPlusMark } from "@/components/brand/ClassPlusMark";
import {
  LayoutGrid,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Heart,
} from "lucide-react";
import { sound } from "@/lib/sound";
import { isRouteLockedForGuest, clearGuestMode } from "@/lib/auth-helpers";
import { useSubscription } from "@/lib/subscription";
import { GuestLimitPromptModal } from "@/components/auth/GuestLimitPromptModal";
import { createClient } from "@/lib/supabase/client";
import { signOutAction as defaultSignOutAction } from "@/app/actions/auth";
import {
  NAV_ITEMS,
  getSidebarSections,
  resolveActiveItem,
  type NavItem,
  type NavVisibility,
} from "@/lib/navigation/registry";
import { NavItemIcon } from "@/components/navigation/NavItemIcon";

interface SidebarProps {
  userEmail: string;
  signOutAction?: () => Promise<void>;
  /** มาจาก server layout เท่านั้น (ไม่ใช่หลักฐานสิทธิ์) */
  visibility?: NavVisibility;
  /** floating = ปุ่มเมนูลอยมุมซ้ายบน (ค่าเดิม) · bar = แถบบนไม่ลอย สำหรับหน้าเครื่องมือที่มี header ของตัวเอง */
  mobileTrigger?: "floating" | "bar";
}

const subscribeNothing = () => () => {};

export function Sidebar({
  userEmail,
  signOutAction,
  visibility = { platformAdmin: false },
  mobileTrigger = "floating",
}: SidebarProps) {
  const activeSignOutAction = signOutAction || defaultSignOutAction;
  const pathname = usePathname() || "/dashboard";
  const [isOpen, setIsOpen] = useState(false); // Mobile drawer
  const [isCollapsed, setIsCollapsed] = useState(false); // Desktop compact mode
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [redeemModalOpen, setRedeemModalOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  const [lockedModalData, setLockedModalData] = useState<{ title?: string; description?: string }>({});
  const [profile, setProfile] = useState<TeacherProfileData>(() =>
    getDefaultTeacherProfile(userEmail.split("@")[0])
  );
  const subscription = useSubscription();
  const { isVip } = subscription;

  const effectiveVip = mounted ? isVip : false;

  useEffect(() => {
    // อ่านค่าจากเครื่องหลัง mount (HTML ฝั่ง server/client ต้องตรงกัน)
    const timer = window.setTimeout(() => {
      try {
        const storedCollapse = localStorage.getItem("teacherhub_sidebar_collapsed");
        if (storedCollapse !== null) setIsCollapsed(storedCollapse === "true");
      } catch {
        /* ignore */
      }
      setProfile(getStoredTeacherProfile(userEmail.split("@")[0]));
    }, 0);
    const unsubscribe = subscribeTeacherProfile((updated) => {
      setProfile(updated);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [userEmail]);

  const handleNavClick = (
    e: React.MouseEvent,
    isLocked: boolean,
    info?: { title: string; desc: string }
  ) => {
    if (isLocked) {
      e.preventDefault();
      sound?.playPop();
      setLockedModalData({
        title: info?.title,
        description: info?.desc,
      });
      setLockedModalOpen(true);
      setIsOpen(false);
      return;
    }
    setIsOpen(false);
  };

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("teacherhub_sidebar_collapsed", String(next));
      sound?.playPop();
      return next;
    });
  };

  // active = รายการเดียวที่ตรงที่สุดจากทั้ง registry (legacy URL ของ suite นับเป็นรายการ suite)
  const activeItem = resolveActiveItem(pathname, NAV_ITEMS);
  const sections = getSidebarSections(visibility);
  const catalogItem = NAV_ITEMS.find((i) => i.id === "catalog-all");

  const renderItem = (item: NavItem) => {
    const active = activeItem?.id === item.id;
    // เมนูผู้ดูแลแสดงเฉพาะเมื่อ server ยืนยันแล้ว และ middleware ตรวจซ้ำทุกคำขอ → ไม่ซ้อน paywall VIP ฝั่ง client
    const lockInfo =
      !effectiveVip && item.audience !== "platform-admin"
        ? isRouteLockedForGuest(item.href, effectiveVip)
        : { locked: false as const };
    const isLocked = lockInfo.locked;

    return (
      <li key={item.id} className="relative group">
        <Link
          href={item.href}
          data-nav-id={item.id}
          aria-current={active ? "page" : undefined}
          onClick={(e) => handleNavClick(e, isLocked && !item.hasAccessScreen, lockInfo.info)}
          className={`flex items-center rounded-xl transition-colors duration-150 ${
            isCollapsed ? "justify-center px-0 h-10 w-10 mx-auto" : "justify-between min-h-10 px-2.5"
          } ${
            isLocked
              ? "text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] font-medium"
              : active
              ? "bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] font-semibold"
              : "text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)] font-medium"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg">
              <NavItemIcon item={item} muted={isLocked} className="h-[18px] w-[18px]" />
            </span>
            {!isCollapsed && <span className="text-sm truncate">{item.label}</span>}
          </div>

          {!isCollapsed &&
            (isLocked ? (
              <span className="shrink-0 rounded-full bg-[var(--wc-paper-grain)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wc-text-muted)] flex items-center gap-0.5">
                <span aria-hidden="true">🔒</span> ล็อก
              </span>
            ) : item.support === "pending" ? (
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  active ? "bg-white/70 text-[var(--wc-primary)]" : "bg-[var(--wc-warning-soft)] text-[var(--wc-warning)]"
                }`}
                title="อยู่ระหว่างตรวจสอบ"
              >
                ตรวจสอบ
              </span>
            ) : null)}
        </Link>

        {/* Tooltip when collapsed */}
        {isCollapsed && (
          <div className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-2.5 hidden group-hover:flex items-center z-50">
            <div className="whitespace-nowrap rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white shadow-lg flex items-center gap-1.5">
              {isLocked && <span>🔒</span>}
              <span>{item.label}</span>
              {isLocked && (
                <span className="ml-1 rounded-full bg-rose-500/80 px-1.5 py-0.2 text-[9px] font-black text-white">
                  เฉพาะสมาชิก
                </span>
              )}
            </div>
          </div>
        )}
      </li>
    );
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between overflow-hidden">
      {/* ─── Top Brand Header ─── */}
      <div>
        <div
          className={`flex items-center px-4 pb-3 pt-5 transition-all duration-300 ${
            isCollapsed ? "justify-center" : "justify-between"
          }`}
        >
          {/* Logo & Brand text */}
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 overflow-hidden text-[var(--wc-text-primary)] no-underline"
            title="Class+"
          >
            <ClassPlusMark size={36} />
            {!isCollapsed && <span className="text-[22px] font-bold font-[family-name:var(--font-prompt)]">Class+</span>}
          </Link>

          {/* Desktop Collapse / Expand Toggle Button */}
          <button
            type="button"
            onClick={toggleCollapse}
            aria-label={isCollapsed ? "ขยายเมนู" : "ย่อเมนู"}
            className="hidden lg:grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[var(--wc-text-muted)] hover:bg-[var(--wc-paper-grain)] hover:text-[var(--wc-text-primary)] transition"
            title={isCollapsed ? "คลิกเพื่อขยายเมนูด้านซ้าย" : "คลิกเพื่อย่อเมนูด้านซ้าย"}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* ─── Navigation Lists (จาก registry) ─── */}
      <nav aria-label="เมนู Class+" className="flex-1 space-y-3 px-3 py-3 overflow-y-auto overflow-x-hidden scrollbar-thin">
        {catalogItem && (
          <Link
            href={catalogItem.href}
            data-nav-id={catalogItem.id}
            aria-current={activeItem?.id === catalogItem.id ? "page" : undefined}
            onClick={() => setIsOpen(false)}
            title={catalogItem.label}
            className={`flex items-center rounded-xl transition-colors duration-150 ${
              isCollapsed ? "justify-center px-0 h-10 w-10 mx-auto" : "gap-2.5 min-h-11 px-2.5"
            } ${
              activeItem?.id === catalogItem.id
                ? "bg-[var(--wc-primary-wash)] text-[var(--wc-primary)] font-semibold"
                : "border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] font-semibold hover:border-[var(--wc-border-hover)]"
            }`}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg">
              <LayoutGrid className="h-[18px] w-[18px]" />
            </span>
            {!isCollapsed && <span className="text-sm truncate">{catalogItem.label}</span>}
          </Link>
        )}

        {sections.map(({ group, items }) => {
          const groupActive = activeItem?.group === group.id && activeItem.id !== "catalog-all";
          return (
            <div key={group.id} data-nav-group={group.id}>
              {!isCollapsed && (
                <p
                  data-group-active={groupActive ? "" : undefined}
                  className={`mb-1 px-2.5 text-xs font-semibold ${
                    groupActive ? "text-[var(--wc-primary)]" : "text-[var(--wc-text-muted)]"
                  }`}
                >
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">{items.map(renderItem)}</ul>
            </div>
          );
        })}
      </nav>

      {/* ─── Bottom User Profile, Settings & Sign Out ─── */}
      <div className="border-t border-[var(--wc-border)] p-2.5 space-y-2 shrink-0">
        {/* ช่วงเปิดฟรี: ปุ่มสนับสนุน (QR พร้อมเพย์) แทนปุ่มอัปเกรด */}
        {FREE_ACCESS ? (
          DONATE_ENABLED && (
            <button
              type="button"
              onClick={() => setDonateOpen(true)}
              title="สนับสนุน Class+ ด้วย QR พร้อมเพย์ (ไม่บังคับ)"
              data-testid="sidebar-donate"
              className={`wc-btn flex w-full items-center rounded-xl bg-[var(--wc-secondary-wash)] text-sm font-semibold text-[var(--wc-secondary)] hover:bg-[#F4D6C6] cursor-pointer ${
                isCollapsed ? "justify-center h-10 w-10 mx-auto" : "justify-center gap-1.5 min-h-10 px-3"
              }`}
            >
              <Heart className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span>สนับสนุน Class+</span>}
            </button>
          )
        ) : (
        <button
          type="button"
          onClick={() => setRedeemModalOpen(true)}
          title="อัปเกรดสมาชิก Class+ PRO / สแกนจ่าย PromptPay"
          className={`wc-btn flex w-full items-center rounded-xl bg-[var(--wc-secondary-wash)] text-sm font-semibold text-[var(--wc-secondary)] hover:bg-[#F4D6C6] cursor-pointer ${
            isCollapsed
              ? "justify-center h-10 w-10 mx-auto"
              : "justify-center gap-1.5 min-h-10 px-3"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>อัปเกรด PRO</span>}
        </button>
        )}


        {/* Compact Teacher Chip */}
        <div
          className={`flex items-center rounded-[14px] bg-[var(--wc-paper-grain)] p-2 ${
            isCollapsed ? "justify-center" : "gap-2.5"
          }`}
        >
          <Link
            href="/dashboard/profile"
            className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--wc-wash-peach)] p-0.5 overflow-hidden"
            title="ดูข้อมูลส่วนตัว & ลายเซ็น"
          >
            <img
              src={getTeacherStickerByGender(1, profile.gender)}
              alt="ครูประจำชั้น"
              className="h-full w-full object-contain"
            />
            <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-white bg-[var(--wc-success)]" />
          </Link>

          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <p className="truncate text-sm font-semibold text-[var(--wc-text-primary)]">
                  {profile.displayName ? `ครู${profile.displayName}` : "คุณครู"}
                </p>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    effectiveVip
                      ? "bg-[var(--wc-success-soft)] text-[var(--wc-success)]"
                      : "bg-white text-[var(--wc-text-secondary)]"
                  }`}
                >
                  {FREE_ACCESS ? "ใช้ฟรี" : effectiveVip ? "Class+ PRO" : "Free Starter"}
                </span>
              </div>
              <p className="truncate text-xs text-[var(--wc-text-muted)]">
                {FREE_ACCESS
                  ? subscription.planName
                  : effectiveVip
                  ? `${subscription.planName} (${subscription.daysRemaining} วัน)`
                  : "แพ็กเกจเริ่มต้น (Free Starter)"}
              </p>
            </div>
          )}
        </div>

        {/* Sign Out Button */}
        <form
          action={activeSignOutAction}
          onSubmit={() => {
            clearGuestMode();
            try {
              const supabase = createClient();
              void supabase.auth.signOut();
            } catch {
              /* ignore */
            }
          }}
        >
          <button
            type="submit"
            className={`flex w-full items-center rounded-xl text-sm font-medium text-[var(--wc-text-secondary)] hover:bg-[var(--wc-danger-soft)] hover:text-[var(--wc-danger)] transition-colors ${
              isCollapsed
                ? "justify-center h-10 w-10 mx-auto"
                : "justify-center gap-1.5 min-h-10"
            }`}
            title="ออกจากระบบ"
          >
            <LogOut className="h-3.5 w-3.5" />
            {!isCollapsed && <span>ออกจากระบบ</span>}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      {/* ─── Mobile Menu Trigger (ไม่ติดไปในงานพิมพ์) ─── */}
      {mobileTrigger === "bar" ? (
        <div
          data-nav-mobile-bar
          className="flex h-12 items-center gap-2 border-b border-[var(--wc-border)] bg-[var(--wc-surface-glass)] px-3 lg:hidden print:hidden"
        >
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="เปิดเมนู"
            className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--wc-border)] bg-white text-[var(--wc-text-primary)] transition hover:border-[var(--wc-border-hover)]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/dashboard" className="text-base font-bold text-[var(--wc-text-primary)] font-[family-name:var(--font-prompt)]">
            Class+
          </Link>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="เปิดเมนู"
          className="fixed left-3.5 top-3.5 z-40 grid h-11 w-11 place-items-center rounded-xl border border-[var(--wc-border)] bg-white/95 text-[var(--wc-text-primary)] shadow-[0_4px_14px_rgba(91,74,50,.08)] backdrop-blur-md transition hover:border-[var(--wc-border-hover)] lg:hidden print:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
      )}

      {/* ─── Mobile Backdrop Overlay ─── */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-[rgba(43,42,51,.35)] backdrop-blur-xs transition-opacity duration-300 lg:hidden print:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* ─── Sidebar Element ─── */}
      <aside
        data-nav-sidebar
        className={`fixed left-0 top-0 z-50 h-screen border-r border-[var(--wc-border)] bg-[rgba(255,253,249,.94)] backdrop-blur-xl transition-[width,transform] duration-300 ease-out lg:sticky lg:top-0 lg:z-30 lg:translate-x-0 shrink-0 print:hidden ${
          isCollapsed ? "lg:w-[72px]" : "lg:w-[240px]"
        } ${isOpen ? "translate-x-0 w-[240px]" : "-translate-x-full w-[240px]"}`}
      >
        {/* Mobile Close Button */}
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          aria-label="ปิดเมนู"
          className="absolute right-2.5 top-5 grid h-9 w-9 place-items-center rounded-lg bg-[var(--wc-paper-grain)] text-[var(--wc-text-secondary)] hover:bg-[var(--wc-border)] transition lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>

        {sidebarContent}
      </aside>

      {/* โมดอลแจ้งเตือนเมื่อคลิกฟีเจอร์ที่ล็อก */}
      <GuestLimitPromptModal
        isOpen={lockedModalOpen}
        onClose={() => setLockedModalOpen(false)}
        title={lockedModalData.title}
        description={lockedModalData.description}
      />

      {/* โมดอลชำระเงิน PromptPay QR & อัปเกรด Class+ PRO */}
      <PromptPayCheckoutModal
        isOpen={redeemModalOpen}
        onClose={() => setRedeemModalOpen(false)}
      />
      {donateOpen && <DonateModal isOpen onClose={() => setDonateOpen(false)} />}
    </>
  );
}
