import { NextRequest, NextResponse } from "next/server";
import { forbiddenResponse, getServerUser, unauthorizedResponse } from "@/lib/server-auth";
import { claimOrVerifyRoomHost } from "@/lib/room-host-owner";

export const dynamic = "force-dynamic";

export type BroadcastEventType =
  | "quiz"
  | "answer"
  | "state"
  | "attendance"
  | "lobby"
  | "quiz_phase";

export interface ServerBroadcastEvent {
  seq: number;
  eventId: string;
  type: BroadcastEventType;
  roomPin: string;
  payload: unknown;
  createdAt: number;
}

interface RoomBroadcastBuffer {
  events: ServerBroadcastEvent[];
  latestByType: Partial<Record<BroadcastEventType, ServerBroadcastEvent>>;
}

interface GlobalBroadcastStore {
  seqCounter: number;
  rooms: Map<string, RoomBroadcastBuffer>;
}

declare global {
  // eslint-disable-next-line no-var
  var __classroomBroadcastStore_v1: GlobalBroadcastStore | undefined;
}

function getStore(): GlobalBroadcastStore {
  if (!globalThis.__classroomBroadcastStore_v1) {
    globalThis.__classroomBroadcastStore_v1 = {
      seqCounter: 1,
      rooms: new Map<string, RoomBroadcastBuffer>(),
    };
  }
  return globalThis.__classroomBroadcastStore_v1;
}

function normalizePin(pin?: string | null): string {
  const clean = (pin || "").trim().replace(/\D/g, "");
  return clean || "global";
}

function getRoomBuffer(roomPin: string): RoomBroadcastBuffer {
  const store = getStore();
  let buf = store.rooms.get(roomPin);
  if (!buf) {
    buf = { events: [], latestByType: {} };
    store.rooms.set(roomPin, buf);
  }
  return buf;
}

export async function GET(req: NextRequest) {
  const roomPin = normalizePin(req.nextUrl.searchParams.get("roomPin"));
  const sinceSeq = parseInt(req.nextUrl.searchParams.get("since") || "0", 10) || 0;
  const includeSnapshot = req.nextUrl.searchParams.get("snapshot") === "1";

  const buf = getRoomBuffer(roomPin);
  const cutoffTime = Date.now() - 30 * 60 * 1000; // keep last 30 mins
  buf.events = buf.events.filter((e) => e.createdAt >= cutoffTime);

  const newEvents = buf.events.filter((e) => e.seq > sinceSeq);
  const currentSeq =
    buf.events.length > 0 ? buf.events[buf.events.length - 1].seq : sinceSeq;

  return NextResponse.json({
    ok: true,
    roomPin,
    currentSeq,
    events: newEvents,
    snapshot: includeSnapshot ? buf.latestByType : undefined,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = body?.type as BroadcastEventType;
    const validTypes: BroadcastEventType[] = [
      "quiz",
      "answer",
      "state",
      "attendance",
      "lobby",
      "quiz_phase",
    ];

    if (!type || !validTypes.includes(type) || !body?.payload) {
      return NextResponse.json({ ok: false, error: "INVALID_EVENT" }, { status: 400 });
    }

    const roomPin = normalizePin(body.roomPin || body.payload?.roomPin);
    // 🛡️ เหตุการณ์ฝั่งครู (ส่งคำถาม/สถานะห้อง/เฟสควิซ) ต้องเป็นครูเจ้าของห้อง; นักเรียนส่งได้เฉพาะ answer / attendance / lobby
    if (type === "quiz" || type === "state" || type === "quiz_phase") {
      const user = await getServerUser(req);
      if (!user) return unauthorizedResponse("เฉพาะครูผู้เปิดห้องเท่านั้นที่ส่งคำถาม/สถานะห้องได้");
      // ห้อง "global" (ไม่มี PIN) ใช้ร่วมกัน → ตรวจแค่ล็อกอิน; ห้องที่มี PIN ผูกกับครูคนแรก
      if (roomPin !== "global" && !claimOrVerifyRoomHost("broadcast", roomPin, user.id)) {
        return forbiddenResponse("ห้องนี้เปิดโดยครูท่านอื่น");
      }
    }
    const eventId =
      typeof body.eventId === "string" && body.eventId
        ? body.eventId
        : `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const store = getStore();
    const buf = getRoomBuffer(roomPin);

    // Deduplicate by eventId
    const existing = buf.events.find((e) => e.eventId === eventId);
    if (existing) {
      return NextResponse.json({ ok: true, seq: existing.seq, duplicate: true });
    }

    const event: ServerBroadcastEvent = {
      seq: store.seqCounter++,
      eventId,
      type,
      roomPin,
      payload: body.payload,
      createdAt: Date.now(),
    };

    buf.events.push(event);
    if (buf.events.length > 250) {
      buf.events.splice(0, buf.events.length - 250);
    }

    if (type === "state" || type === "quiz" || type === "quiz_phase") {
      buf.latestByType[type] = event;
    }

    return NextResponse.json({
      ok: true,
      seq: event.seq,
      eventId: event.eventId,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "BROADCAST_FAILED" },
      { status: 500 }
    );
  }
}
