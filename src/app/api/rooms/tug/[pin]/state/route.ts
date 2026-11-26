import { NextRequest, NextResponse } from 'next/server';
import { forbiddenResponse, getServerUser, unauthorizedResponse } from '@/lib/server-auth';
import { claimOrVerifyRoomHost, releaseRoomHost } from '@/lib/room-host-owner';
import { getTugRoom, updateTugRoomState, closeTugRoom, isTugRoomClosed } from '@/lib/tugRoomStore';
import { publicQuestionState } from "@/lib/room-public-view";

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  if (isTugRoomClosed(pin)) {
    return NextResponse.json({ found: false, error: 'ROOM_CLOSED', message: 'ห้องชักเย่อนี้ถูกปิดหรือยกเลิกโดยคุณครูแล้ว' }, { status: 404 });
  }
  const room = getTugRoom(pin);
  if (!room) {
    return NextResponse.json({ found: false, error: 'ROOM_NOT_FOUND', message: 'ไม่พบห้อง Game PIN นี้' }, { status: 404 });
  }
  return NextResponse.json(publicQuestionState(room));
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  // เขียนสถานะทั้งห้องได้เฉพาะครูเจ้าของห้อง — นักเรียนส่งคำตอบผ่าน /action เท่านั้น
  const user = await getServerUser(req);
  if (!user) return unauthorizedResponse("เฉพาะครูผู้เปิดห้องเท่านั้นที่อัปเดตสถานะเกมได้");
  if (!claimOrVerifyRoomHost("tug", pin, user.id)) return forbiddenResponse("ห้องนี้เปิดโดยครูท่านอื่น");
  try {
    const body = await req.json();
    updateTugRoomState(pin, body);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  // ปิดห้องได้เฉพาะครูเจ้าของห้อง (นักเรียนที่รู้ PIN / ครูคนอื่น ห้ามปิดเกมกลางคาบ)
  const user = await getServerUser(_req);
  if (!user) return unauthorizedResponse("เฉพาะครูผู้เปิดห้องเท่านั้นที่ปิดห้องได้");
  const { pin } = await params;
  if (!releaseRoomHost("tug", pin, user.id)) return forbiddenResponse("ห้องนี้เปิดโดยครูท่านอื่น");
  closeTugRoom(pin);
  return NextResponse.json({ ok: true, message: 'TUG_ROOM_CLOSED' });
}
