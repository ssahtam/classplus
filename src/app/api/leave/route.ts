import { NextRequest, NextResponse } from "next/server";
import type { ClassroomLeaveRequest, LeaveStatus } from "@/lib/classroom-leave";
import { forbiddenResponse, getServerUser, unauthorizedResponse } from "@/lib/server-auth";
import {
  MISSING,
  deleteLeave,
  getLeaveRow,
  getLeaveStatus,
  insertLeave,
  listLeaves,
  reviewLeave,
  upsertLeaveAsTeacher,
  type LeaveRow,
} from "@/lib/server-store";

// ฐานข้อมูล (leave_requests) เป็นหลัก; ถ้ายังไม่ apply migration ใช้ memory store ด้านล่าง
function rowToLeave(r: LeaveRow): ClassroomLeaveRequest {
  return {
    ...(r.payload as unknown as ClassroomLeaveRequest),
    id: r.id,
    classId: r.class_id,
    status: r.status,
    reviewerNote: r.reviewer_note ?? undefined,
    reviewedAt: r.reviewed_at ?? undefined,
    createdAt: (r.payload?.createdAt as string) || r.created_at,
  };
}

function payloadOf(l: ClassroomLeaveRequest): Record<string, unknown> {
  const { status: _s, reviewerNote: _n, reviewedAt: _r, ...rest } = l;
  return rest as unknown as Record<string, unknown>;
}

const noStore = { headers: { "Cache-Control": "private, no-store" } };

export const dynamic = "force-dynamic";

interface GlobalLeaveStore {
  leaves: ClassroomLeaveRequest[];
  updatedAt: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __classroomLeaveStore_v1: GlobalLeaveStore | undefined;
}

// ไม่มีข้อมูลตัวอย่างฝังใน server store (Zero Mock Data) — ใบลาจริงมาจากหน้า /leave เท่านั้น
function getInitialLeaves(): ClassroomLeaveRequest[] {
  return [];
}

/** ข้อมูลที่ผู้ปกครอง (ไม่ได้ล็อกอิน) ดูได้จากรหัสใบลา — ไม่มีชื่อ เบอร์ หรือเหตุผลการลา */
function publicLeaveStatus(leave: ClassroomLeaveRequest) {
  return {
    id: leave.id,
    status: leave.status,
    reviewerNote: leave.reviewerNote,
    reviewedAt: leave.reviewedAt,
    createdAt: leave.createdAt,
  };
}

function getLeaveStore(): GlobalLeaveStore {
  if (!globalThis.__classroomLeaveStore_v1) {
    globalThis.__classroomLeaveStore_v1 = {
      leaves: getInitialLeaves(),
      updatedAt: Date.now(),
    };
  }
  return globalThis.__classroomLeaveStore_v1;
}

export async function GET(req: NextRequest) {
  const store = getLeaveStore();
  const leaveId = req.nextUrl.searchParams.get("leaveId");
  const classId = req.nextUrl.searchParams.get("classId");
  const user = await getServerUser(req);

  if (leaveId) {
    const dbLeave = user ? await getLeaveRow(leaveId) : await getLeaveStatus(leaveId);
    if (dbLeave !== MISSING) {
      const leave = dbLeave ? (user ? rowToLeave(dbLeave as LeaveRow) : dbLeave) : null;
      return NextResponse.json({ ok: true, found: Boolean(leave), leave }, noStore);
    }
    const found = store.leaves.find((l) => l.id === leaveId) || null;
    return NextResponse.json(
      {
        ok: true,
        found: Boolean(found),
        // ครูที่ล็อกอินเห็นใบลาเต็ม; ผู้ปกครองเห็นเฉพาะสถานะของใบลาที่ตนส่ง
        leave: found ? (user ? found : publicLeaveStatus(found)) : null,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  // รายการใบลา (ชื่อเด็ก เหตุผล เบอร์ผู้ปกครอง) — เฉพาะครูที่ล็อกอิน
  if (!user) return unauthorizedResponse();

  const rows = await listLeaves(classId);
  if (rows !== MISSING) {
    // RLS: เฉพาะใบลาของห้องที่ครูคนนี้เป็นเจ้าของ
    return NextResponse.json({ ok: true, updatedAt: Date.now(), leaves: rows.map(rowToLeave) }, noStore);
  }

  let list = store.leaves;
  if (classId) {
    const isDemo1 = classId === "demo-room-1" || classId === "class-demo-1";
    list = list.filter((item) => {
      if (item.classId === classId) return true;
      if (isDemo1 && (item.classId === "demo-room-1" || item.classId === "class-demo-1")) {
        return true;
      }
      return false;
    });
  }

  return NextResponse.json({
    ok: true,
    updatedAt: store.updatedAt,
    leaves: list,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action || "save";
    const store = getLeaveStore();
    const user = await getServerUser(req);

    if (action === "save" && body?.leave) {
      const incoming = body.leave as ClassroomLeaveRequest;
      if (!incoming.id || !incoming.studentName) {
        return NextResponse.json({ ok: false, error: "INVALID_LEAVE" }, { status: 400 });
      }
      if (!user) {
        const dbInsert = await insertLeave({ id: incoming.id, class_id: String(incoming.classId || ""), payload: payloadOf(incoming) });
        if (dbInsert === "exists") return forbiddenResponse("ใบลานี้ถูกส่งแล้ว ไม่สามารถแก้ไขได้");
        if (dbInsert === "ok") {
          return NextResponse.json({ ok: true, leave: { id: incoming.id, status: "pending", createdAt: incoming.createdAt }, updatedAt: Date.now() });
        }
      } else {
        const dbSave = await upsertLeaveAsTeacher({
          id: incoming.id,
          class_id: String(incoming.classId || ""),
          payload: payloadOf(incoming),
          status: incoming.status || "pending",
          reviewer_note: incoming.reviewerNote ?? null,
          reviewed_at: incoming.reviewedAt ?? null,
        });
        if (dbSave === "ok") return NextResponse.json({ ok: true, leave: incoming, updatedAt: Date.now() });
      }
      const idx = store.leaves.findIndex((item) => item.id === incoming.id);
      if (!user) {
        // ผู้ปกครองส่งใบลาใหม่ได้โดยไม่ล็อกอิน แต่แก้ใบลาเดิมหรือกำหนดสถานะเองไม่ได้
        if (idx >= 0) return forbiddenResponse("ใบลานี้ถูกส่งแล้ว ไม่สามารถแก้ไขได้");
        const fresh: ClassroomLeaveRequest = { ...incoming, status: "pending", reviewerNote: undefined, reviewedAt: undefined };
        store.leaves.unshift(fresh);
        store.updatedAt = Date.now();
        return NextResponse.json({ ok: true, leave: publicLeaveStatus(fresh), updatedAt: store.updatedAt });
      }
      if (idx >= 0) {
        store.leaves[idx] = incoming;
      } else {
        store.leaves.unshift(incoming);
      }
      store.updatedAt = Date.now();
      return NextResponse.json({ ok: true, leave: incoming, updatedAt: store.updatedAt });
    }

    // อนุมัติ/ปฏิเสธ/ลบใบลา — เฉพาะครูที่ล็อกอิน
    if ((action === "status" || action === "delete") && !user) return unauthorizedResponse();

    if (action === "status" && body?.id) {
      const id = String(body.id);
      const status = body.status as LeaveStatus;
      const reviewerNote = body.reviewerNote as string | undefined;
      if (!["pending", "approved", "rejected"].includes(status)) {
        return NextResponse.json({ ok: false, error: "INVALID_STATUS" }, { status: 400 });
      }
      const reviewed = await reviewLeave(id, status, reviewerNote ?? null);
      if (reviewed !== MISSING) {
        if (!reviewed) return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
        return NextResponse.json({ ok: true, leave: rowToLeave(reviewed), updatedAt: Date.now() });
      }
      const idx = store.leaves.findIndex((item) => item.id === id);
      if (idx < 0) {
        return NextResponse.json({ ok: false, error: "NOT_FOUND" }, { status: 404 });
      }
      const updated: ClassroomLeaveRequest = {
        ...store.leaves[idx],
        status,
        reviewerNote: reviewerNote ?? store.leaves[idx].reviewerNote,
        reviewedAt: new Date().toISOString(),
      };
      store.leaves[idx] = updated;
      store.updatedAt = Date.now();
      return NextResponse.json({ ok: true, leave: updated, updatedAt: store.updatedAt });
    }

    if (action === "delete" && body?.id) {
      const id = String(body.id);
      if ((await deleteLeave(id)) === "ok") return NextResponse.json({ ok: true, updatedAt: Date.now() });
      store.leaves = store.leaves.filter((item) => item.id !== id);
      store.updatedAt = Date.now();
      return NextResponse.json({ ok: true, updatedAt: store.updatedAt });
    }

    return NextResponse.json({ ok: false, error: "UNKNOWN_ACTION" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "LEAVE_API_ERROR" },
      { status: 500 }
    );
  }
}
