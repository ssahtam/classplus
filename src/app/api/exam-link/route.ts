import { NextRequest, NextResponse } from "next/server";
import type { LinkedExamConfig } from "@/lib/exam-link";
import { getServerUser, unauthorizedResponse } from "@/lib/server-auth";
import { MISSING, listExamLinks, upsertExamLink } from "@/lib/server-store";

export const dynamic = "force-dynamic";

// 📌 ลิงก์ข้อสอบ + เฉลย (answer sheet / OMR) ซิงก์ข้ามอุปกรณ์ของครู
// 🛡️ มีเฉลย → อ่าน/เขียนได้เฉพาะครูที่ล็อกอิน และเห็นเฉพาะข้อสอบของตัวเอง
// เก็บใน public.exam_links (migration 20261120150000); ยังไม่ apply = memory แยกตามบัญชี

interface OwnerExamStore {
  byId: Map<string, LinkedExamConfig>;
  latestExamId: string | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __linkedExamsStore_v2: Map<string, OwnerExamStore> | undefined;
}

function getStore(ownerId: string): OwnerExamStore {
  if (!globalThis.__linkedExamsStore_v2) globalThis.__linkedExamsStore_v2 = new Map();
  const all = globalThis.__linkedExamsStore_v2;
  if (!all.has(ownerId)) all.set(ownerId, { byId: new Map(), latestExamId: null });
  return all.get(ownerId)!;
}

const noStore = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(req: NextRequest) {
  const user = await getServerUser(req);
  if (!user) return unauthorizedResponse();
  const examId = (req.nextUrl.searchParams.get("examId") || "").trim();

  const rows = await listExamLinks();
  if (rows !== MISSING) {
    const exams = Object.fromEntries(rows.map((r) => [r.exam_id, r.config as unknown as LinkedExamConfig]));
    if (examId) {
      const found = exams[examId] || null;
      return NextResponse.json({ ok: true, found: Boolean(found), config: found }, noStore);
    }
    const latestExamId = rows[0]?.exam_id ?? null;
    return NextResponse.json({ ok: true, latestExamId, latestConfig: latestExamId ? exams[latestExamId] : null, exams }, noStore);
  }

  const store = getStore(user.id);
  if (examId) {
    const found = store.byId.get(examId) || null;
    return NextResponse.json({ ok: true, found: Boolean(found), config: found }, noStore);
  }
  const latestConfig = store.latestExamId ? store.byId.get(store.latestExamId) || null : null;
  return NextResponse.json(
    { ok: true, latestExamId: store.latestExamId, latestConfig, exams: Object.fromEntries(store.byId.entries()) },
    noStore
  );
}

export async function POST(req: NextRequest) {
  try {
    const user = await getServerUser(req);
    if (!user) return unauthorizedResponse();
    const body = await req.json();
    const config = body?.config as LinkedExamConfig | undefined;
    if (!config || !config.examId || !Array.isArray(config.answerKey)) {
      return NextResponse.json({ ok: false, error: "INVALID_EXAM_CONFIG" }, { status: 400 });
    }
    const saved: LinkedExamConfig = { ...config, updatedAt: new Date().toISOString() };
    const dbSave = await upsertExamLink(user.id, saved.examId, saved as unknown as Record<string, unknown>);
    if (dbSave === MISSING) {
      const store = getStore(user.id);
      store.byId.set(saved.examId, saved);
      store.latestExamId = saved.examId;
    }
    return NextResponse.json({ ok: true, config: saved });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "EXAM_LINK_SAVE_FAILED" },
      { status: 500 }
    );
  }
}
