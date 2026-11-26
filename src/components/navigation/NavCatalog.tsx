// 📌 หน้าที่: แคตตาล็อกเมนูกลางของ Class+ — /dashboard/tools, /dashboard/games, /dashboard/documents ใช้ component นี้ตัวเดียว
// หน้าตาตามแบบ Catalog/CatalogMobile (PHASE-1): กระดาษสีน้ำ ชิปกรองกลุ่ม การ์ดขาว · มือถือเป็นแถวรายการ
// รายการ ชื่อ หมวด และจำนวนมาจาก registry (`@/lib/navigation/registry`) ไม่มีรายการหรือตัวเลขเขียนมือในไฟล์นี้
"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Search, X } from "lucide-react";
import { isRouteLockedForGuest } from "@/lib/auth-helpers";
import { useSubscription } from "@/lib/subscription";
import { GuestLimitPromptModal } from "@/components/auth/GuestLimitPromptModal";
import { sound } from "@/lib/sound";
import {
  PLAY_MODES,
  getCatalogItems,
  getCatalogView,
  getGroup,
  getPlayMode,
  matchesSearch,
  resolveCatalogQuery,
  type CatalogViewId,
  type NavGroupId,
  type NavItem,
  type PlayMode,
} from "@/lib/navigation/registry";

/** หัวข้อย่อยในแคตตาล็อก: เกม/กิจกรรมจัดตามแบบการเล่นหลัก, รายการอื่นใช้ section เดิม */
function sectionOf(item: NavItem): string {
  return item.playModes?.length ? getPlayMode(item.playModes[0]).label : item.section ?? "";
}

function sectionOrder(section: string): number {
  const i = PLAY_MODES.findIndex((m) => m.label === section);
  return i < 0 ? 99 : i;
}

const isPlayMode = (v: string | null | undefined): v is PlayMode => PLAY_MODES.some((m) => m.id === v);
import { NavItemTile } from "@/components/navigation/NavItemIcon";
import { Smartphone, Hand, Projector, type LucideIcon } from "lucide-react";

const PLAY_MODE_ICONS: Record<string, LucideIcon> = { "dual-screen": Smartphone, touch: Hand, projector: Projector };

const subscribeNothing = () => () => {};

export function NavCatalog({ baseView }: { baseView: CatalogViewId }) {
  const searchParams = useSearchParams();
  const { view: viewId, group: queryGroup } = resolveCatalogQuery(baseView, {
    get: (name) => searchParams?.get(name) ?? null,
  });
  const view = getCatalogView(viewId);
  // ?q= มาจากช่องค้นหาหน้า "วันนี้" (ค่าเริ่มต้นของช่องค้นหาเท่านั้น)
  const [searchQuery, setSearchQuery] = useState(() => (searchParams?.get("q") ?? "").slice(0, 80));
  // หมวดที่เลือก: ค่าตั้งต้นจาก ?group= — เปลี่ยน view/query แล้วกลับไปใช้ค่าจาก URL (ไม่ต้อง sync ด้วย effect)
  const groupKey = `${viewId}|${queryGroup ?? ""}`;
  const [groupPick, setGroupPick] = useState<{ key: string; group: NavGroupId | null }>({ key: groupKey, group: queryGroup });
  const selectedGroup = groupPick.key === groupKey ? groupPick.group : queryGroup;
  const setSelectedGroup = (group: NavGroupId | null) => setGroupPick({ key: groupKey, group });
  const queryMode = searchParams?.get("mode");
  const [selectedMode, setSelectedMode] = useState<PlayMode | null>(isPlayMode(queryMode) ? queryMode : null);
  const [lockedModalOpen, setLockedModalOpen] = useState(false);
  const [lockedModalData, setLockedModalData] = useState<{ title?: string; description?: string }>({});
  const { isVip: subscriptionVip } = useSubscription();
  // สถานะสมาชิกอ่านจาก localStorage → ใช้หลัง mount เท่านั้น (HTML ฝั่ง server/client ต้องตรงกัน)
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const isVip = mounted ? subscriptionVip : false;

  const viewItems = useMemo(() => getCatalogItems(view.groups), [view]);
  const shownItems = viewItems.filter(
    (item) =>
      (!selectedGroup || item.group === selectedGroup) &&
      (!selectedMode || Boolean(item.playModes?.includes(selectedMode))) &&
      matchesSearch(item, searchQuery)
  );
  const hasPlayModes = viewItems.some((i) => i.playModes?.length);

  const selectMode = (mode: PlayMode | null) => {
    sound?.playPop();
    setSelectedMode(mode);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (mode) url.searchParams.set("mode", mode);
      else url.searchParams.delete("mode");
      window.history.replaceState(window.history.state, "", url.toString());
    }
  };

  const selectGroup = (group: NavGroupId | null) => {
    sound?.playPop();
    setSelectedGroup(group);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (group) url.searchParams.set("group", group);
      else url.searchParams.delete("group");
      window.history.replaceState(window.history.state, "", url.toString());
    }
  };

  const handleItemClick = (e: React.MouseEvent, isLocked: boolean, info?: { title: string; desc: string }) => {
    if (!isVip && isLocked) {
      e.preventDefault();
      sound?.playPop();
      setLockedModalData({ title: info?.title, description: info?.desc });
      setLockedModalOpen(true);
    }
  };

  const groupsInOrder = view.groups.filter((g) => shownItems.some((i) => i.group === g));
  const chip = (on: boolean) =>
    `inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors ${
      on
        ? "border-[var(--wc-primary)] bg-[var(--wc-primary-wash)] text-[var(--wc-primary)]"
        : "border-[var(--wc-border)] bg-white text-[var(--wc-text-secondary)] hover:border-[var(--wc-border-hover)]"
    }`;

  const modeChips = hasPlayModes && (
    <div className="space-y-1.5" data-catalog-play-modes>
      <p className="m-0 text-sm font-semibold text-[var(--wc-text-secondary)]">เลือกตามอุปกรณ์ในห้องเรียน</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="กรองตามแบบการเล่น">
        <button type="button" onClick={() => selectMode(null)} aria-pressed={!selectedMode} className={chip(!selectedMode)}>
          ทุกแบบ
        </button>
        {PLAY_MODES.map((m) => {
          const count = viewItems.filter((i) => i.playModes?.includes(m.id)).length;
          return (
            <button
              key={m.id}
              type="button"
              data-catalog-mode-chip={m.id}
              onClick={() => selectMode(m.id)}
              aria-pressed={selectedMode === m.id}
              title={m.description}
              className={chip(selectedMode === m.id)}
            >
              {(() => { const I = PLAY_MODE_ICONS[m.id]; return I ? <I className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" /> : null; })()} {m.label} <span className="tabular-nums">({count})</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      data-nav-catalog={view.id}
      className="relative min-h-screen overflow-x-hidden bg-[var(--wc-paper)] pb-28 text-[var(--wc-text-primary)] antialiased"
    >
      <div
        aria-hidden="true"
        className="wc-wash pointer-events-none -right-40 -top-32 h-[340px] w-[520px]"
        style={{ background: "var(--wc-wash-butter)", opacity: 0.55, filter: "blur(18px)" }}
      />

      <div className="relative mx-auto max-w-6xl space-y-6 px-4 pt-5 sm:px-8 sm:pt-7 lg:px-10">
        <header className="space-y-3 pl-12 lg:pl-0">
          <div>
            <h1 className="m-0 text-[26px] font-bold leading-tight sm:text-[32px] font-[family-name:var(--font-prompt)]">{view.title}</h1>
            <p className="m-0 mt-1 text-sm text-[var(--wc-text-secondary)]">
              {view.description} · <span data-catalog-count className="tabular-nums">{viewItems.length}</span> รายการ
            </p>
          </div>
        </header>

        <div className="space-y-3">
          <div className="relative max-w-[560px]">
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--wc-text-muted)]" />
            <input
              // type=text + enterKeyHint: ได้ปุ่มค้นหาบนแป้นมือถือ โดยไม่มีปุ่ม × ของเบราว์เซอร์ซ้อนกับปุ่มล้างของเรา
              type="text"
              role="searchbox"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหางาน เช่น เช็คชื่อ, หนังสือลา, จับเวลา, IOC"
              aria-label="ค้นหาเมนู"
              className="h-[52px] w-full rounded-2xl border border-[#D6CBBB] bg-white pl-12 pr-12 text-base placeholder:text-[var(--wc-text-muted)] focus:border-[var(--wc-primary)] focus:outline-none focus:ring-4 focus:ring-[rgba(61,90,214,.18)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="ล้างการค้นหา"
                className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 cursor-pointer place-items-center rounded-xl text-[var(--wc-text-secondary)] hover:bg-[var(--wc-paper-grain)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {view.groups.length > 1 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="กรองตามกลุ่มงาน">
              <button type="button" onClick={() => selectGroup(null)} aria-pressed={!selectedGroup} className={chip(!selectedGroup)}>
                ทุกกลุ่ม <span className="tabular-nums">({viewItems.length})</span>
              </button>
              {view.groups.map((g) => {
                const count = viewItems.filter((i) => i.group === g).length;
                return (
                  <button
                    key={g}
                    type="button"
                    data-catalog-group-chip={g}
                    onClick={() => selectGroup(g)}
                    aria-pressed={selectedGroup === g}
                    className={chip(selectedGroup === g)}
                  >
                    {getGroup(g).label} <span className="tabular-nums">({count})</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* กรองแบบการเล่นอยู่ด้านบนเมื่อมีแต่กลุ่มเกม หรือเมื่อเลือกแบบการเล่นไว้ (ส่วนอื่นถูกกรองออก) */}
          {(view.groups.length === 1 || selectedMode) && modeChips}
        </div>

        <main className="space-y-8">
          {shownItems.length === 0 ? (
            <div className="space-y-3 rounded-[18px] border border-dashed border-[#D6CBBB] bg-white p-10 text-center">
              <p className="m-0 text-base font-semibold">
                {searchQuery ? <>ไม่พบเมนูที่ตรงกับ &ldquo;{searchQuery}&rdquo;</> : "ไม่พบเมนูในตัวกรองนี้"}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  selectGroup(null);
                  selectMode(null);
                }}
                className="min-h-11 cursor-pointer rounded-xl bg-[var(--wc-primary)] px-4 text-sm font-semibold text-white hover:brightness-110"
              >
                ล้างการค้นหา
              </button>
            </div>
          ) : (
            groupsInOrder.map((groupId) => {
              const group = getGroup(groupId);
              const items = shownItems.filter((i) => i.group === groupId);
              const sections = Array.from(new Set(items.map(sectionOf))).sort((a, b) => sectionOrder(a) - sectionOrder(b));
              const withModes = items.some((i) => i.playModes?.length);
              return (
                <section key={groupId} data-catalog-group={groupId} className="space-y-3">
                  <div>
                    <h2 className="m-0 text-[17px] font-bold sm:text-[22px] font-[family-name:var(--font-prompt)]">
                      {group.label} <span className="text-sm font-semibold text-[var(--wc-text-muted)] tabular-nums">({items.length})</span>
                    </h2>
                    <p className="m-0 hidden text-sm text-[var(--wc-text-secondary)] sm:block">{group.description}</p>
                  </div>
                  {withModes && view.groups.length > 1 && !selectedMode && modeChips}
                  {sections.map((section) => (
                    <div key={section || "_"} className="space-y-2">
                      {section && <h3 className="m-0 mt-1 text-sm font-semibold text-[var(--wc-text-secondary)]">{section}</h3>}
                      <ul className="m-0 list-none overflow-hidden rounded-[18px] border border-[var(--wc-border)] bg-white p-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))] sm:gap-3.5 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent">
                        {items
                          .filter((i) => sectionOf(i) === section)
                          .map((item) => (
                            <li key={item.id} className="border-b border-[#F1EBE1] last:border-b-0 sm:border-0">
                              <CatalogCard item={item} isVip={isVip} onItemClick={handleItemClick} />
                            </li>
                          ))}
                      </ul>
                    </div>
                  ))}
                </section>
              );
            })
          )}
        </main>
      </div>

      <GuestLimitPromptModal
        isOpen={lockedModalOpen}
        onClose={() => setLockedModalOpen(false)}
        title={lockedModalData.title}
        description={lockedModalData.description}
      />
    </div>
  );
}

function CatalogCard({
  item,
  isVip,
  onItemClick,
}: {
  item: NavItem;
  isVip: boolean;
  onItemClick: (e: React.MouseEvent, isLocked: boolean, info?: { title: string; desc: string }) => void;
}) {
  const lockInfo = !isVip ? isRouteLockedForGuest(item.href, isVip) : { locked: false as const };
  const isLocked = lockInfo.locked;
  const modes = item.playModes?.map((m) => getPlayMode(m)) ?? [];

  return (
    <Link
      href={item.href}
      data-catalog-item={item.id}
      onClick={(e) => onItemClick(e, isLocked && !item.hasAccessScreen, lockInfo.info)}
      className="group flex min-h-[60px] items-center gap-3 px-3.5 py-2.5 text-[var(--wc-text-primary)] no-underline transition hover:bg-[var(--wc-paper)] sm:h-full sm:flex-col sm:items-stretch sm:gap-2 sm:rounded-[18px] sm:border sm:border-[var(--wc-border)] sm:bg-white sm:p-4 sm:shadow-[0_2px_10px_rgba(91,74,50,.05)] sm:hover:-translate-y-0.5 sm:hover:border-[var(--wc-border-hover)] sm:hover:bg-white sm:hover:shadow-[0_8px_20px_rgba(91,74,50,.10)]"
    >
      <span className="flex min-w-0 flex-1 items-center gap-3 sm:items-start">
        <NavItemTile item={item} muted={isLocked} />
        <span className="min-w-0 flex-1">
          <b className="block truncate font-semibold sm:whitespace-normal sm:text-[17px] sm:leading-snug sm:font-[family-name:var(--font-prompt)]">{item.label}</b>
          <span className="block truncate text-xs text-[var(--wc-text-muted)] sm:hidden">
            {modes.length ? modes.map((m) => m.short).join(" · ") : item.description}
          </span>
          <span className="mt-1 hidden text-[13px] leading-relaxed text-[var(--wc-text-muted)] sm:line-clamp-2">{item.description}</span>
        </span>
      </span>

      {(modes.length > 0 || isLocked || item.support === "pending") && (
        <span className="hidden flex-wrap gap-1.5 sm:flex">
          {modes.length > 0 && (
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="แบบการเล่น">
              {item.playModes!.map((m) => (
                <li
                  key={m}
                  data-play-mode={m}
                  className="rounded-full border border-[#D6CBBB] bg-[var(--wc-paper)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wc-text-secondary)]"
                >
                  {getPlayMode(m).short}
                </li>
              ))}
            </ul>
          )}
          {item.support === "pending" && (
            <span className="rounded-full bg-[#FFF3CF] px-2 py-0.5 text-[11px] font-semibold text-[#7A5A00]">อยู่ระหว่างตรวจสอบ</span>
          )}
        </span>
      )}
      {isLocked && (
        <span className="shrink-0 rounded-full bg-[var(--wc-ink)] px-2 py-0.5 text-[11px] font-semibold text-white sm:self-start">🔒 สิทธิ์ VIP</span>
      )}
      <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[var(--wc-text-muted)] sm:hidden" />
    </Link>
  );
}
