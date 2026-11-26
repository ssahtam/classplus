import { NextRequest, NextResponse } from 'next/server';
import { broadcastPlayerJoin, broadcastPlayerAnswer, getPuffyRoom, closePuffyRoom, isPuffyRoomClosed } from '@/lib/puffyRoomStore';
import { checkRateLimit, sanitizePin, sanitizeStudentName, sanitizeText, sanitizeChoiceIndex } from '@/lib/omegaSecurity';
import { publicQuizRoom } from "@/lib/room-public-view";

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin: rawPin } = await params;
  const pin = sanitizePin(rawPin);

  if (!pin) {
    return NextResponse.json({ ok: false, error: 'INVALID_PIN' }, { status: 400 });
  }

  try {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown-client';

    // Omega Invariant #3 & #17: 5 requests/second throttling per IP+PIN
    const rateCheck = checkRateLimit(`quiz:${pin}:${clientIp}`, 6, 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { ok: false, error: 'RATE_LIMITED', message: 'กดส่งคำตอบเร็วเกินไป กรุณารอสักครู่' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { type, player, playerId, choiceIndex } = body;

    if (type === 'room:close') {
      closePuffyRoom(pin);
      return NextResponse.json({ ok: true, action: 'closed' });
    }

    if (type === 'player:join' && player) {
      if (isPuffyRoomClosed(pin)) {
        return NextResponse.json(
          { ok: false, error: 'ROOM_CLOSED', message: 'ห้องนี้ถูกยกเลิกหรือปิดโดยคุณครูแล้ว' },
          { status: 404 }
        );
      }
      const existingRoom = getPuffyRoom(pin);
      if (!existingRoom) {
        return NextResponse.json(
          { ok: false, error: 'ROOM_NOT_FOUND', message: 'ไม่พบห้อง Game PIN นี้บนระบบ หรือครูยังไม่เปิดห้อง' },
          { status: 404 }
        );
      }
      const sanitizedPlayer = {
        ...player,
        id: sanitizeText(player.id, 32, `stu_${Date.now()}`),
        name: sanitizeStudentName(player.name, 24)
      };
      const joined = broadcastPlayerJoin(pin, sanitizedPlayer);
      if (!joined) {
        return NextResponse.json(
          { ok: false, error: 'ROOM_NOT_FOUND', message: 'ห้องนี้ถูกปิดหรือยกเลิกแล้ว' },
          { status: 404 }
        );
      }
      const room = getPuffyRoom(pin);
      return NextResponse.json({ ok: true, action: 'joined', room: publicQuizRoom(room) });
    }

    if (type === 'player:answer' && playerId !== undefined && choiceIndex !== undefined) {
      const safeId = sanitizeText(playerId, 32);
      const safeChoice = sanitizeChoiceIndex(choiceIndex, 4);

      if (!safeId || safeChoice === null) {
        return NextResponse.json({ ok: false, error: 'INVALID_CHOICE' }, { status: 400 });
      }

      broadcastPlayerAnswer(pin, safeId, safeChoice);
      return NextResponse.json({ ok: true, action: 'answered' });
    }

    return NextResponse.json({ ok: false, error: 'UNKNOWN_ACTION' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
  }
}
