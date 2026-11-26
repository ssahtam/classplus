import { NextRequest, NextResponse } from 'next/server';
import { forbiddenResponse, getServerUser, unauthorizedResponse } from '@/lib/server-auth';
import { claimOrVerifyRoomHost, releaseRoomHost } from '@/lib/room-host-owner';
import { getPuffyRoom, updatePuffyRoomState, closePuffyRoom, isPuffyRoomClosed } from '@/lib/puffyRoomStore';
import { publicQuizRoom } from "@/lib/room-public-view";

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  if (isPuffyRoomClosed(pin)) {
    return NextResponse.json({ found: false, error: 'ROOM_CLOSED', message: 'ห้องนี้ถูกปิดหรือยกเลิกโดยคุณครูแล้ว' }, { status: 404 });
  }
  const room = getPuffyRoom(pin);
  if (!room) {
    return NextResponse.json({ found: false, error: 'ROOM_NOT_FOUND', message: 'ไม่พบ Game PIN นี้' }, { status: 404 });
  }
  return NextResponse.json(publicQuizRoom(room));
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  // เขียนสถานะทั้งห้องได้เฉพาะครูเจ้าของห้อง — นักเรียนส่งคำตอบผ่าน /action เท่านั้น
  const user = await getServerUser(req);
  if (!user) return unauthorizedResponse("เฉพาะครูผู้เปิดห้องเท่านั้นที่อัปเดตสถานะเกมได้");
  if (!claimOrVerifyRoomHost("quiz", pin, user.id)) return forbiddenResponse("ห้องนี้เปิดโดยครูท่านอื่น");
  try {
    const body = await req.json();
    updatePuffyRoomState(pin, body);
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
  if (!releaseRoomHost("quiz", pin, user.id)) return forbiddenResponse("ห้องนี้เปิดโดยครูท่านอื่น");
  closePuffyRoom(pin);
  return NextResponse.json({ ok: true, message: 'ROOM_CLOSED' });
}
