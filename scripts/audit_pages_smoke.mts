// AUDIT: smoke-check ทุกหน้า (desktop 1366x900 + mobile 390x844)
// - next dev แยก (port 3110, distDir .next-audit/dev) + Supabase stub ในเครื่อง (port 54410); ไม่แตะ .env.local
// - browser บล็อกทุก request นอก localhost/stub → ไม่มี Supabase/AI/Stripe จริง
// - เก็บ: pageerror, console.error, HTTP >= 400, horizontal overflow (+ element ที่ล้น), ปุ่มที่ไม่มี handler, ปุ่มเล็กกว่า 48px ใน Mode B
// ใช้: npx tsx scripts/audit_pages_smoke.mts   (AUDIT_OUT=<dir> AUDIT_ONLY=<substring>)
// ตรวจ production build: AUDIT_PROD=1 → `next start` บน .next-e2e/build (สร้างก่อนด้วย
//   CLASSPLUS_E2E_DIST_DIR=.next-e2e/build NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54499 NEXT_PUBLIC_SUPABASE_ANON_KEY=stub-anon-key-not-a-secret npx next build)
//   ค่า NEXT_PUBLIC_* ถูกฝังตอน build → stub ต้องฟังที่ 54499 ให้ตรง
// หมายเหตุ: next dev อาจเพิ่ม include ใน tsconfig.json → สคริปต์คืนค่าเดิมตอนจบเสมอ
import { chromium, type Browser, type Page } from "playwright";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createSupabaseRosterStub, stubSessionCookieValue, STUB_ANON_KEY, type StubUser } from "./fixtures/supabase-roster-stub";

const PROD = process.env.AUDIT_PROD === "1";
const PORT = PROD ? 3126 : 3110;
const STUB_PORT = PROD ? 54499 : 54410;
const BASE = `http://localhost:${PORT}`;
const STUB_URL = `http://127.0.0.1:${STUB_PORT}`;
const OUT = process.env.AUDIT_OUT || path.join("output", "audit-pages");
const ONLY = process.env.AUDIT_ONLY || "";
fs.mkdirSync(OUT, { recursive: true });

const ROUTES = `/ /dashboard /dashboard/admin /dashboard/admin/codes /dashboard/admin/payments /dashboard/ai-lesson-plan /dashboard/ai-worksheet /dashboard/assignments /dashboard/classroom /dashboard/classroom/daily /dashboard/documents /dashboard/features /dashboard/games /dashboard/gradebook /dashboard/live-quiz /dashboard/profile /dashboard/reports /dashboard/rewards /dashboard/school-admin /dashboard/tools /dashboard/tools/answer-sheet /dashboard/tools/bmi-calculator /dashboard/tools/color-cards /dashboard/tools/crayon-wheel /dashboard/tools/edurtap /dashboard/tools/research-analysis /dashboard/tools/exam-grading /dashboard/tools/gachapon /dashboard/tools/gift-cards /dashboard/tools/group-maker /dashboard/tools/ioc-calculator /dashboard/tools/item-analysis /dashboard/tools/keyword-spinner /dashboard/tools/lesson-plan-prompt /dashboard/tools/letter-randomizer /dashboard/tools/live-quiz /dashboard/tools/lucky-wheel /dashboard/tools/noise-meter /dashboard/tools/page-number /dashboard/tools/racing /dashboard/tools/ranking /dashboard/tools/scoreboard /dashboard/tools/student-letter /dashboard/tools/teacher-links /dashboard/tools/time-bomb /dashboard/tools/timer /dashboard/tools/tug-of-war /dashboard/tools/wheel /dashboard/timetable /dashboard/workload /forgot-password /join /leave /link/audit-missing-page /login /play /play/live-quiz /play/racing /play/tug-of-war /register /showcase /student /student/homework /update-password`
  .split(" ")
  .filter((r) => !ONLY || r.includes(ONLY));

const TEACHER: StubUser = { id: "aaaaaaaa-0000-4000-8000-0000000000a1", email: "audit-teacher@test.local", token: "token-audit-teacher", displayName: "ครูตรวจ" };
const ROOM = "a1a1a1a1-0000-4000-8000-0000000000a1";
const stub = createSupabaseRosterStub([TEACHER], {
  classrooms: [{ id: ROOM, room_name: "AUD-ม.2/1", subject_name: "AUD คณิต", user_id: TEACHER.id }],
  students: Array.from({ length: 6 }, (_, i) => ({ id: `a1000000-0000-4000-8000-00000000000${i + 1}`, classroom_id: ROOM, name: `AUD นักเรียน ${i + 1}`, number: i + 1, points: i })),
  attendance: [],
});
const stubServer = await stub.startServer(STUB_PORT);

const TSCONFIG = path.join(process.cwd(), "tsconfig.json");
const tsconfigOriginal = fs.readFileSync(TSCONFIG);
let next: ChildProcess | undefined;
let browser: Browser | undefined;

const UA = {
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  mobile: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36",
};

async function startNext() {
  next = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), PROD ? "start" : "dev", "-p", String(PORT)], {
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: STUB_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: STUB_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: "",
      GEMINI_API_KEY: "",
      GOOGLE_API_KEY: "",
      STRIPE_SECRET_KEY: "",
      NEXT_PUBLIC_DEMO_MODE: "",
      CLASSPLUS_E2E_DIST_DIR: PROD ? ".next-e2e/build" : ".next-audit/dev",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = fs.createWriteStream(path.join(OUT, "next-dev.log"));
  next.stdout?.pipe(log);
  next.stderr?.pipe(log);
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${BASE}/login`, { redirect: "manual" })).status > 0) return;
    } catch {
      /* not ready */
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("next dev did not start");
}

type Finding = {
  route: string;
  viewport: "desktop" | "mobile";
  status: number | null;
  finalPath: string;
  pageErrors: string[];
  consoleErrors: string[];
  overflowPx: number;
  overflowEls: string[];
  deadButtons: string[];
  smallTargets: string[];
};

async function audit(page: Page, route: string, viewport: "desktop" | "mobile"): Promise<Finding> {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const onErr = (e: Error) => pageErrors.push(String(e.message).slice(0, 300));
  const onConsole = (m: { type(): string; text(): string }) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/ERR_FAILED|net::|Failed to load resource|favicon|\[Fast Refresh\]/.test(t)) return; // blocked external requests
    consoleErrors.push(t.slice(0, 300));
  };
  page.on("pageerror", onErr);
  page.on("console", onConsole);
  let status: number | null = null;
  try {
    const res = await page.goto(BASE + route, { waitUntil: "load", timeout: 240_000 });
    status = res?.status() ?? null;
    await page.waitForTimeout(2500);
  } catch (e) {
    pageErrors.push("NAV: " + String((e as Error).message).slice(0, 200));
  }
  const dom = await page
    .evaluate((isMobile) => {
      const vw = window.innerWidth;
      const sw = document.documentElement.scrollWidth;
      const describe = (el: Element) => {
        const h = el as HTMLElement;
        const cls = typeof h.className === "string" ? h.className.split(/\s+/).slice(0, 3).join(".") : "";
        const txt = (h.innerText || h.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40);
        return `${el.tagName.toLowerCase()}${h.id ? "#" + h.id : ""}${cls ? "." + cls : ""}${txt ? ` "${txt}"` : ""}`;
      };
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05;
      };
      const overflowEls: string[] = [];
      if (sw > vw + 1) {
        for (const el of Array.from(document.body.querySelectorAll("*"))) {
          const r = el.getBoundingClientRect();
          if (r.right > vw + 1 && r.width < sw && visible(el)) {
            const parentOver = el.parentElement && el.parentElement.getBoundingClientRect().right > vw + 1;
            if (!parentOver) overflowEls.push(`${describe(el)} right=${Math.round(r.right)}`);
            if (overflowEls.length >= 6) break;
          }
        }
      }
      const propsOf = (el: Element) => {
        const k = Object.keys(el).find((x) => x.startsWith("__reactProps$"));
        return k ? ((el as unknown as Record<string, Record<string, unknown>>)[k] || {}) : {};
      };
      const HANDLERS = ["onClick", "onMouseDown", "onMouseUp", "onPointerDown", "onPointerUp", "onTouchStart", "onTouchEnd", "onKeyDown"];
      const hasHandler = (el: Element | null, depth: number): boolean => {
        for (let n = el, d = 0; n && d <= depth; n = n.parentElement, d++) {
          const p = propsOf(n);
          if (HANDLERS.some((h) => typeof p[h] === "function")) return true;
        }
        return false;
      };
      const deadButtons: string[] = [];
      const smallTargets: string[] = [];
      for (const el of Array.from(document.querySelectorAll('button, [role="button"], a:not([href])'))) {
        if (!visible(el)) continue;
        const b = el as HTMLButtonElement;
        if (b.disabled || el.getAttribute("aria-disabled") === "true") continue;
        const form = el.closest("form");
        const isSubmit = el.tagName === "BUTTON" && (b.type === "submit" || !el.getAttribute("type")) && !!form;
        const formHandles = form && typeof propsOf(form).onSubmit === "function";
        if (!hasHandler(el, 2) && !(isSubmit && (formHandles || form?.getAttribute("action"))) && !el.closest("label") && !el.closest("summary")) {
          deadButtons.push(describe(el));
        }
        if (isMobile) {
          const r = el.getBoundingClientRect();
          if (r.height < 44 || r.width < 44) smallTargets.push(`${describe(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      return { overflowPx: Math.max(0, sw - vw), overflowEls, deadButtons: deadButtons.slice(0, 15), smallTargets: smallTargets.slice(0, 15) };
    }, viewport === "mobile")
    .catch((e) => ({ overflowPx: 0, overflowEls: [], deadButtons: [`EVAL: ${String(e).slice(0, 120)}`], smallTargets: [] }));
  page.off("pageerror", onErr);
  page.off("console", onConsole);
  const f: Finding = { route, viewport, status, finalPath: new URL(page.url()).pathname, pageErrors, consoleErrors: [...new Set(consoleErrors)].slice(0, 8), ...dom };
  if (f.pageErrors.length || f.overflowPx > 0 || (status ?? 0) >= 400) {
    await page.screenshot({ path: path.join(OUT, `${viewport}${route.replace(/\//g, "_") || "_root"}.png`) }).catch(() => {});
  }
  return f;
}

const findings: Finding[] = [];
try {
  await startNext();
  browser = await chromium.launch();
  for (const viewport of ["desktop", "mobile"] as const) {
    const mobile = viewport === "mobile";
    const context = await browser.newContext({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
      userAgent: UA[viewport],
      isMobile: mobile,
      hasTouch: mobile,
    });
    await context.addCookies([{ name: "sb-127-auth-token", value: stubSessionCookieValue(TEACHER), domain: "localhost", path: "/" }]);
    // tsx/esbuild ใส่ __name() รอบฟังก์ชันที่ส่งเข้า page.evaluate → shim ในเบราว์เซอร์
    await context.addInitScript({ content: "window.__name = (f) => f;" });
    await context.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        const s = document.createElement("style");
        s.textContent = "nextjs-portal{display:none !important}";
        document.head.appendChild(s);
      });
    });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(BASE) || url.startsWith(STUB_URL) || url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("ws:")) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    for (const r of ROUTES) {
      const f = await audit(page, r, viewport);
      findings.push(f);
      const flags = [f.pageErrors.length && `pageErr=${f.pageErrors.length}`, f.consoleErrors.length && `console=${f.consoleErrors.length}`, f.overflowPx && `overflow=${f.overflowPx}px`, f.deadButtons.length && `dead=${f.deadButtons.length}`, (f.status ?? 0) >= 400 && `http=${f.status}`].filter(Boolean);
      console.log(`${viewport.padEnd(7)} ${r.padEnd(38)} → ${f.finalPath.padEnd(28)} ${flags.join(" ") || "ok"}`);
      fs.writeFileSync(path.join(OUT, "findings.json"), JSON.stringify(findings, null, 2));
    }
    await context.close();
  }
} finally {
  await browser?.close().catch(() => {});
  if (next?.pid) {
    if (process.platform === "win32") spawn("taskkill", ["/PID", String(next.pid), "/T", "/F"], { stdio: "ignore" });
    else next.kill("SIGTERM");
  }
  stubServer.close();
  fs.writeFileSync(TSCONFIG, tsconfigOriginal);
}
console.log(`\nDONE ${findings.length} page-views → ${path.join(OUT, "findings.json")}`);
