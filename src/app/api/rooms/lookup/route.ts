import { NextRequest, NextResponse } from 'next/server';
import { getRoom } from '@/lib/racingRoomStore';
import { getTugRoom } from '@/lib/tugRoomStore';
import { getPuffyRoom, isPuffyRoomClosed } from '@/lib/puffyRoomStore';
import { getAllAvailableClassrooms } from '@/lib/classroom-pins';
import { sanitizePin } from '@/lib/omegaSecurity';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const rawPin = req.nextUrl.searchParams.get('pin');
  const pin = sanitizePin(rawPin, 10);
  if (!pin) {
    return NextResponse.json({ found: false, error: 'NO_PIN' });
  }

  // Check Racing room
  const racing = getRoom(pin);
  if (racing) {
    return NextResponse.json({
      found: true,
      game: 'racing',
      title: 'ฮีโร่สายฟ้า ซิ่งทะลุคลาส',
      joinUrl: `/play/racing?room=${pin}`,
      phase: racing.phase
    });
  }

  // Check Tug of war room
  const tug = getTugRoom(pin);
  if (tug) {
    return NextResponse.json({
      found: true,
      game: 'tug',
      title: 'ชักเย่อ 2 ทีม',
      joinUrl: `/play/tug-of-war?room=${pin}`,
      phase: tug.phase
    });
  }

  // Check PuffyQuiz / Live quiz room
  const puffy = getPuffyRoom(pin);
  if (puffy) {
    return NextResponse.json({
      found: true,
      game: 'live-quiz',
      title: puffy.quizTitle || 'PuffyQuiz Arena (ตอบคำถามสด 4 สี)',
      joinUrl: `/play/live-quiz?pin=${pin}`,
      phase: puffy.phase,
    });
  }

  // Check Classroom / Student portal room
  try {
    const classrooms = getAllAvailableClassrooms();
    const matchedClass = classrooms.find((c) => c.pin === pin);
    if (matchedClass) {
      return NextResponse.json({
        found: true,
        game: 'classroom',
        title: `${matchedClass.roomName} - ${matchedClass.subjectName}`,
        joinUrl: `/student?pin=${pin}`,
      });
    }
  } catch {
    // ignore
  }

  // Default fallback if pin is not found
  return NextResponse.json({
    found: false,
    message: 'ไม่พบห้องที่เปิดใช้งานอยู่ กรุณาตรวจสอบรหัส PIN กับคุณครู'
  });
}
