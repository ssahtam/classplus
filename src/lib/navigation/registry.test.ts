// SYSTEM-3 / B2: พิสูจน์ registry เมนูกลาง + mapping รายการเดิม
// Usage: npx tsx --test src/lib/navigation/registry.test.ts
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CATALOG_VIEWS,
  NAV_GROUPS,
  NAV_ITEMS,
  TEACHER_VISIBILITY,
  getCatalogItems,
  getCatalogView,
  getMobileItems,
  getSidebarSections,
  resolveActiveItem,
  resolveCatalogQuery,
  resolveRouteChrome,
} from "./registry";
import { LEGACY_NAV_MAPPING } from "./legacy-mapping";
import { parseAdminEmails, shouldShowAdminNav } from "./admin-visibility";

const APP = path.join(process.cwd(), "src", "app");
const pageExists = (href: string) => fs.existsSync(path.join(APP, ...href.split("?")[0].split("/").filter(Boolean), "page.tsx"));
const params = (q: string) => new URLSearchParams(q);
const ADMIN = { platformAdmin: true };

function dashboardRoutes(dir = path.join(APP, "dashboard"), prefix = "/dashboard"): string[] {
  const out: string[] = [];
  if (fs.existsSync(path.join(dir, "page.tsx"))) out.push(prefix);
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("(")) {
      out.push(...dashboardRoutes(path.join(dir, e.name), `${prefix}/${e.name}`));
    }
  }
  return out;
}

test("negative control: page check rejects a missing route", () => {
  assert.equal(pageExists("/dashboard/tools/does-not-exist"), false);
  assert.equal(pageExists("/dashboard/tools/timer"), true);
});

test("every href and legacy href in the registry has a real page.tsx", () => {
  for (const item of NAV_ITEMS) {
    for (const href of [item.href, ...(item.legacyHrefs ?? [])]) {
      assert.ok(href.startsWith("/dashboard"), `${item.id}: internal dashboard route expected (${href})`);
      assert.ok(pageExists(href), `${item.id}: no page for ${href}`);
    }
  }
});

test("ids and destinations are unique (no duplicate list entries)", () => {
  assert.equal(new Set(NAV_ITEMS.map((i) => i.id)).size, NAV_ITEMS.length);
  const all = NAV_ITEMS.flatMap((i) => [i.href, ...(i.legacyHrefs ?? [])]);
  assert.equal(new Set(all).size, all.length, "a URL belongs to exactly one item");
});

test("every route under /dashboard is covered by the registry (href or legacy)", () => {
  const covered = new Set(NAV_ITEMS.flatMap((i) => [i.href, ...(i.legacyHrefs ?? [])]));
  const missing = dashboardRoutes().filter((r) => !covered.has(r));
  assert.deepEqual(missing, []);
});

test("groups follow the agreed teacher-task structure", () => {
  assert.deepEqual(
    NAV_GROUPS.map((g) => g.label),
    ["วันนี้", "ห้องเรียน", "สอนหน้าชั้น", "แผนและสื่อ", "งานและคะแนน", "เอกสารและรายงาน", "บัญชี", "ผู้ดูแล"]
  );
  for (const item of NAV_ITEMS) assert.ok(NAV_GROUPS.some((g) => g.id === item.group), item.id);
  // ไม่ใช้ provider/เทคโนโลยีเป็นชื่อเมนู
  for (const item of NAV_ITEMS) assert.doesNotMatch(item.label, /\bAI\b|Gemini|OpenAI|Supabase|Stripe/i, item.id);
});

test("mobile bottom nav = วันนี้ ห้องเรียน แผน คะแนน เมนูทั้งหมด with registry destinations", () => {
  const mobile = getMobileItems();
  assert.deepEqual(mobile.map((i) => i.mobileLabel), ["วันนี้", "ห้องเรียน", "แผน", "คะแนน", "เมนูทั้งหมด"]);
  assert.deepEqual(mobile.map((i) => i.href), [
    "/dashboard",
    "/dashboard/classroom",
    "/dashboard/ai-lesson-plan",
    "/dashboard/gradebook",
    "/dashboard/tools",
  ]);
});

test("every visible item is reachable; hidden items carry a reason", () => {
  const sidebarIds = new Set(getSidebarSections(ADMIN).flatMap((s) => s.items.map((i) => i.id)));
  const catalogIds = new Set(getCatalogItems(undefined, ADMIN).map((i) => i.id));
  const mobileIds = new Set(getMobileItems(ADMIN).map((i) => i.id));
  for (const item of NAV_ITEMS) {
    if (item.hiddenReason) {
      assert.ok(item.hiddenReason.length > 10, item.id);
      assert.ok(!sidebarIds.has(item.id) && !catalogIds.has(item.id), `${item.id} hidden but listed`);
      continue;
    }
    assert.ok(sidebarIds.has(item.id) || catalogIds.has(item.id) || mobileIds.has(item.id), `${item.id} unreachable`);
  }
});

test("active item: segment boundaries, longest match, suite aliases, no double match", () => {
  const cases: Array<[string, string | null]> = [
    ["/dashboard", "today"],
    ["/dashboard/", "today"],
    ["/dashboard/tools", "catalog-all"],
    ["/dashboard/tools?cat=games", "catalog-all"],
    ["/dashboard/games", "catalog-games"],
    ["/dashboard/tools/timer", "timer-suite"],
    ["/dashboard/tools/time-bomb", "timer-suite"],
    ["/dashboard/tools/color-cards", "randomizer-suite"],
    ["/dashboard/tools/wheel?mode=letter", "randomizer-suite"],
    ["/dashboard/tools/ranking", "scoreboard-suite"],
    ["/dashboard/tools/timer-fake", null],
    ["/dashboard/gradebook-other", null],
    ["/dashboard/classroom?room=abc", "classroom"],
    ["/dashboard/rewards", "classroom"],
    ["/dashboard/admin", "admin-payments"],
    ["/dashboard/admin/codes", "admin-codes"],
    ["/dashboard/admin/research", "admin-research"],
    ["/dashboard/tools/live-quiz", "live-quiz"],
  ];
  for (const [p, id] of cases) assert.equal(resolveActiveItem(p)?.id ?? null, id, p);
  // ทุก href ของรายการต้องเลือกตัวเองเท่านั้น (ไม่มีรายการอื่นแย่ง prefix)
  for (const item of NAV_ITEMS) {
    for (const href of [item.href, ...(item.legacyHrefs ?? [])]) {
      assert.equal(resolveActiveItem(href)?.id, item.id, href);
    }
  }
});

test("chrome: document tools keep navigation, games/projector stay full screen, explicit per route", () => {
  for (const p of ["/dashboard/tools/research-analysis", "/dashboard/tools/page-number", "/dashboard/tools/answer-sheet",
    "/dashboard/tools/student-letter", "/dashboard/tools/ioc-calculator", "/dashboard/tools/item-analysis",
    "/dashboard/tools/exam-grading", "/dashboard/tools/bmi-calculator", "/dashboard/tools/teacher-links"]) {
    assert.equal(resolveRouteChrome(p), "tool-shell", p);
  }
  for (const p of ["/dashboard", "/dashboard/tools", "/dashboard/games", "/dashboard/documents", "/dashboard/gradebook", "/dashboard/reports"]) {
    assert.equal(resolveRouteChrome(p), "shell", p);
  }
  for (const p of ["/dashboard/classroom", "/dashboard/tools/racing", "/dashboard/tools/tug-of-war", "/dashboard/tools/wheel",
    "/dashboard/tools/color-cards", "/dashboard/tools/time-bomb", "/dashboard/tools/ranking", "/dashboard/tools/noise-meter",
    "/dashboard/tools/group-maker", "/dashboard/tools/lucky-wheel", "/dashboard/tools/gachapon"]) {
    assert.equal(resolveRouteChrome(p), "focus", p);
  }
  assert.equal(resolveRouteChrome("/dashboard/live-quiz"), "immersive");
  // ไม่เหมารวม /tools/*: ทุกรายการใต้ /dashboard/tools/ ต้องระบุ chrome เอง
  for (const item of NAV_ITEMS.filter((i) => i.href.startsWith("/dashboard/tools/"))) {
    assert.ok(item.chrome, `${item.id} must declare chrome`);
  }
});

test("admin entries only with server-verified visibility; helper mirrors middleware list", () => {
  const teacherSidebar = getSidebarSections(TEACHER_VISIBILITY).flatMap((s) => s.items);
  assert.ok(!teacherSidebar.some((i) => i.audience === "platform-admin"));
  assert.ok(!getSidebarSections(TEACHER_VISIBILITY).some((s) => s.group.id === "admin"));
  assert.ok(!getCatalogItems(undefined, ADMIN).some((i) => i.audience === "platform-admin"), "admin never in catalog");
  const adminSidebar = getSidebarSections(ADMIN).find((s) => s.group.id === "admin");
  assert.deepEqual(adminSidebar?.items.map((i) => i.href), ["/dashboard/admin/payments", "/dashboard/admin/codes", "/dashboard/admin/research"]);
  assert.equal(shouldShowAdminNav(null, "boss@test.local"), false);
  assert.equal(shouldShowAdminNav("", "boss@test.local"), false);
  assert.equal(shouldShowAdminNav("teacher@classplus.app", "boss@test.local"), false);
  assert.equal(shouldShowAdminNav(" Boss@Test.Local ", "x@y.z, boss@test.local"), true);
  assert.deepEqual(parseAdminEmails(" A@b.c ,,d@e.f"), ["a@b.c", "d@e.f"]);
  // school-admin ไม่ใช่สิทธิ์ที่ระบบตรวจ → ไม่อยู่ในเมนูใดเลย
  const schoolAdmin = NAV_ITEMS.find((i) => i.id === "school-admin");
  assert.ok(schoolAdmin?.hiddenReason);
});

test("catalog: one entry per suite, counts from items, legacy URLs open matching view", () => {
  const all = getCatalogItems(getCatalogView("all").groups);
  for (const legacy of ["/dashboard/tools/color-cards", "/dashboard/tools/time-bomb", "/dashboard/tools/ranking", "/dashboard/tools/lucky-wheel", "/dashboard/tools/crayon-wheel", "/dashboard/tools/gachapon"]) {
    assert.ok(!all.some((i) => i.href === legacy), `${legacy} must not be its own card`);
  }
  assert.equal(all.filter((i) => i.id.endsWith("-suite")).length, 3);
  assert.ok(!all.some((i) => i.hub), "hubs are not cards");
  const games = getCatalogItems(getCatalogView("games").groups);
  assert.ok(games.every((i) => i.group === "teach"));
  // รายการเกมยังอยู่ใน view เกม (PHASE-G1: วงล้อ 3 มิติ + วงล้อสีเทียน รวมเป็นวงล้อเดียวใน /tools/wheel)
  for (const href of ["/dashboard/tools/racing", "/dashboard/tools/tug-of-war", "/dashboard/live-quiz",
    "/dashboard/tools/wheel", "/dashboard/tools/timer",
    "/dashboard/tools/group-maker", "/dashboard/tools/scoreboard", "/dashboard/tools/noise-meter"]) {
    assert.ok(games.some((i) => i.href === href), href);
  }
  const docs = getCatalogItems(getCatalogView("documents").groups);
  for (const href of ["/dashboard/tools/student-letter", "/dashboard/tools/answer-sheet", "/dashboard/tools/page-number",
    "/dashboard/tools/research-analysis", "/dashboard/tools/ioc-calculator", "/dashboard/tools/item-analysis",
    "/dashboard/tools/exam-grading", "/dashboard/tools/bmi-calculator"]) {
    assert.ok(docs.some((i) => i.href === href), href);
  }
  // teacher-links ย้ายไปห้องเรียน (mapping บันทึกไว้) แต่ยังอยู่ใน "เมนูทั้งหมด"
  assert.ok(all.some((i) => i.id === "teacher-links"));
  assert.equal(LEGACY_NAV_MAPPING.find((m) => m.href === "/dashboard/tools/teacher-links")?.decision, "move");
  assert.deepEqual(resolveCatalogQuery("all", params("cat=games")), { view: "games", group: null });
  assert.deepEqual(resolveCatalogQuery("all", params("cat=activities")), { view: "games", group: null });
  assert.deepEqual(resolveCatalogQuery("all", params("tab=forms")), { view: "documents", group: null });
  assert.deepEqual(resolveCatalogQuery("documents", params("group=grading")), { view: "documents", group: "grading" });
  assert.deepEqual(resolveCatalogQuery("documents", params("group=teach")), { view: "documents", group: null });
  for (const v of CATALOG_VIEWS) assert.ok(pageExists(v.href), v.href);
});

test("legacy mapping: every old entry maps to a real item with a reason; decisions match registry", () => {
  for (const m of LEGACY_NAV_MAPPING) {
    const target = NAV_ITEMS.find((i) => i.id === m.target);
    assert.ok(target, `${m.label}: unknown target ${m.target}`);
    assert.ok(m.reason.length > 3, m.label);
    assert.ok([target.href, ...(target.legacyHrefs ?? [])].includes(m.href), `${m.label}: ${m.href} not served by ${m.target}`);
    if (m.decision === "hide") assert.ok(target.hiddenReason, `${m.label} hidden without reason in registry`);
    else assert.ok(!target.hiddenReason, `${m.label} marked ${m.decision} but target hidden`);
  }
  // ทุก route ของ dashboard มีบันทึกใน mapping หรือเป็นรายการใหม่ของ registry
  const mapped = new Set(LEGACY_NAV_MAPPING.map((m) => m.href));
  const registryHrefs = new Set(NAV_ITEMS.map((i) => i.href));
  for (const r of dashboardRoutes()) assert.ok(mapped.has(r) || registryHrefs.has(r), r);
});

test("renderers read the registry: no hand-written menu lists or hard-coded counts", () => {
  const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
  const sidebar = read("src/components/layout/sidebar.tsx");
  const mobile = read("src/components/layout/MobileBottomNav.tsx");
  const catalog = read("src/components/navigation/NavCatalog.tsx");
  for (const [name, src] of [["sidebar", sidebar], ["mobile", mobile], ["catalog", catalog]] as const) {
    const hrefs = Array.from(src.matchAll(/href[=:]\s*["{]\s*"?(\/dashboard[^"]*)"/g)).map((m) => m[1]);
    const allowed = name === "sidebar" ? ["/dashboard", "/dashboard/profile"] : [];
    assert.deepEqual(hrefs.filter((h) => !allowed.includes(h)), [], `${name} has hard-coded menu hrefs`);
  }
  for (const p of ["src/app/dashboard/tools/page.tsx", "src/app/dashboard/games/page.tsx", "src/app/dashboard/documents/page.tsx",
    "src/app/dashboard/page.tsx", "src/components/layout/sidebar.tsx"]) {
    assert.doesNotMatch(read(p), /11 เกม|8 ฟอร์ม|8 แบบฟอร์ม/, p);
  }
  assert.ok(!fs.existsSync(path.join(process.cwd(), "src/lib/tools-data.ts")), "old duplicate list removed");
  for (const p of ["src/components/layout/sidebar.tsx", "src/components/layout/MobileBottomNav.tsx"]) {
    assert.match(read(p), /print:hidden/, `${p} must not print`);
  }
});

test("games: every teach catalog item declares play modes (dual-screen / touch / projector)", async () => {
  const { PLAY_MODES } = await import("./registry");
  const ids = new Set(PLAY_MODES.map((m) => m.id));
  const teach = getCatalogItems(["teach"], ADMIN);
  assert.ok(teach.length > 0);
  for (const item of teach) {
    assert.ok(item.playModes && item.playModes.length > 0, `${item.id} has no playModes`);
    for (const m of item.playModes!) assert.ok(ids.has(m), `${item.id} unknown mode ${m}`);
    assert.equal(new Set(item.playModes).size, item.playModes!.length, `${item.id} duplicate mode`);
  }
});
