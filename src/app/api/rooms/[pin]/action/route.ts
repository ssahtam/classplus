import { NextRequest, NextResponse } from 'next/server';
import { broadcastAction, removeStudentFromRacingRoom, clearAllStudentsFromRacingRoom, gradeRacingAnswer } from '@/lib/racingRoomStore';
import { checkActionRateLimit } from '@/lib/rateLimitHelper';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ pin: string }> }
) {
  const { pin } = await params;
  try {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown-client';
    
    // ป้องกันการกดยิง Action รัวเกิน 5 ครั้งต่อวินาที
    const limit = checkActionRateLimit(`racing:${pin}:${clientIp}`, 5, 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, error: 'RATE_LIMITED', message: 'กรุณารอสักครู่ อย่ากดรัว' },
        { status: 429 }
      );
    }

    const action = await req.json();
    if (action.type === 'REMOVE_STUDENT' && action.studentId) {
      removeStudentFromRacingRoom(pin, action.studentId);
    } else if (action.type === 'CLEAR_ALL_STUDENTS') {
      clearAllStudentsFromRacingRoom(pin);
    }

    // ตรวจคำตอบที่เซิร์ฟเวอร์ ก่อนส่งต่อให้จอครู (มือถือไม่มีเฉลยแล้ว — audit O1)
    const correct =
      action.type === 'ANSWER' ? gradeRacingAnswer(pin, String(action.studentId ?? ''), Number(action.choiceIndex)) : null;
    broadcastAction(pin, action);
    return NextResponse.json(correct === null ? { ok: true } : { ok: true, correct });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
  }
}
