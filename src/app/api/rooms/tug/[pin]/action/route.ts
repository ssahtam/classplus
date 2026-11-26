import { NextRequest, NextResponse } from 'next/server';
import { broadcastTugAction, addStudentToTugRoom, removeStudentFromTugRoom } from '@/lib/tugRoomStore';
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
    
    // ป้องกันการกดยิง Action รัวเกิน 8 ครั้งต่อวินาที
    const limit = checkActionRateLimit(`tug:${pin}:${clientIp}`, 8, 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, error: 'RATE_LIMITED', message: 'กรุณารอสักครู่ อย่ากดรัว' },
        { status: 429 }
      );
    }

    const action = await req.json();
    if (action.type === 'JOIN_TEAM' && action.studentName && action.team) {
      const res = addStudentToTugRoom(pin, action.studentName, action.team, action.studentId);
      if (!res.ok && res.error) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      }
    } else if (action.type === 'REMOVE_STUDENT' && action.studentId) {
      removeStudentFromTugRoom(pin, action.studentId);
    }

    broadcastTugAction(pin, action);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
  }
}
