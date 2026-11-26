import { NextRequest, NextResponse } from 'next/server';
import { forbiddenResponse, getServerUser, unauthorizedResponse } from '@/lib/server-auth';
import { releaseRoomHost } from '@/lib/room-host-owner';
import { getTugRoom, closeTugRoom } from '@/lib/tugRoomStore';
import { publicQuestionState } from "@/lib/room-public-view";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  return NextResponse.json({ state: publicQuestionState(getTugRoom(pin)) });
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
  return NextResponse.json({ ok: true, message: 'Tug room closed' });
}
