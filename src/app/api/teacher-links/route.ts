import { NextRequest, NextResponse } from "next/server";
import type { TeacherProfileConfig } from "@/lib/teacher-links";
import { getServerUser, unauthorizedResponse } from "@/lib/server-auth";
import { MISSING, getTeacherLinkPage, saveTeacherLinkPage } from "@/lib/server-store";

export const dynamic = "force-dynamic";

// 📌 หน้าลิงก์ครู /link/[slug]
// - GET ?slug= : สาธารณะ (หน้าโปรไฟล์ที่ครูแชร์) — ไม่พบ = found:false (ไม่คืนหน้าของครูคนอื่นแทน)
// - POST       : ครูที่ล็อกอินเท่านั้น; slug เป็นของคนแรกที่จอง; 1 บัญชี = 1 หน้า (เปลี่ยนชื่อ = ปล่อย slug เดิม)
// เก็บใน public.teacher_link_pages (migration 20261120150000); ยังไม่ apply = memory

interface MemoryPage {
  ownerId: string;
  config: TeacherProfileConfig;
}

declare global {
  // eslint-disable-next-line no-var
  var __teacherLinksStore_v2: Map<string, MemoryPage> | undefined;
}

function getStore(): Map<string, MemoryPage> {
  if (!globalThis.__teacherLinksStore_v2) globalThis.__teacherLinksStore_v2 = new Map();
  return globalThis.__teacherLinksStore_v2;
}

const SLUG_RE = /^[A-Za-z0-9ก-๙_-]{1,80}$/;

export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("slug") || "").trim();
  if (!slug) return NextResponse.json({ ok: true, found: false, config: null });
  const page = await getTeacherLinkPage(slug);
  if (page !== MISSING) {
    return NextResponse.json({ ok: true, found: Boolean(page), config: page ? page.config : null });
  }
  const mem = getStore().get(slug);
  return NextResponse.json({ ok: true, found: Boolean(mem), config: mem ? mem.config : null });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getServerUser(req);
    if (!user) return unauthorizedResponse("กรุณาเข้าสู่ระบบก่อนเผยแพร่หน้าลิงก์");
    const body = await req.json();
    const config = body?.config as TeacherProfileConfig | undefined;
    if (!config || !config.name || !Array.isArray(config.sections)) {
      return NextResponse.json({ ok: false, error: "INVALID_CONFIG" }, { status: 400 });
    }
    const slug = (config.customSlug || "").trim();
    if (!SLUG_RE.test(slug)) {
      return NextResponse.json({ ok: false, error: "INVALID_SLUG", message: "ชื่อลิงก์ใช้ได้เฉพาะ a-z 0-9 - _" }, { status: 400 });
    }
    const saved: TeacherProfileConfig = { ...config, customSlug: slug, updatedAt: new Date().toISOString() };

    const dbSave = await saveTeacherLinkPage(user.id, slug, saved as unknown as Record<string, unknown>);
    if (dbSave === "taken") {
      return NextResponse.json({ ok: false, error: "SLUG_TAKEN", message: "ชื่อลิงก์นี้มีครูท่านอื่นใช้แล้ว กรุณาเปลี่ยนชื่อลิงก์" }, { status: 409 });
    }
    if (dbSave === MISSING) {
      const store = getStore();
      const current = store.get(slug);
      if (current && current.ownerId !== user.id) {
        return NextResponse.json({ ok: false, error: "SLUG_TAKEN", message: "ชื่อลิงก์นี้มีครูท่านอื่นใช้แล้ว กรุณาเปลี่ยนชื่อลิงก์" }, { status: 409 });
      }
      for (const [k, v] of store) if (v.ownerId === user.id && k !== slug) store.delete(k);
      store.set(slug, { ownerId: user.id, config: saved });
    }
    return NextResponse.json({ ok: true, slug, config: saved });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "SAVE_FAILED" },
      { status: 500 }
    );
  }
}
