import { NextRequest, NextResponse } from 'next/server';
import { broadcastAction, getRoom, updateRoomState, createRacingRoom } from '@/lib/racingRoomStore';
import { checkRateLimit, sanitizePin, sanitizeStudentName, sanitizeText } from '@/lib/omegaSecurity';
import { publicQuestionState } from "@/lib/room-public-view";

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

    // Omega Invariant #3 & #17: 5 requests/second throttling
    const rateCheck = checkRateLimit(`racing_join:${pin}:${clientIp}`, 5, 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { ok: false, error: 'RATE_LIMITED', message: 'กรุณารอสักครู่' },
        { status: 429 }
      );
    }

    const rawStudent = await req.json();
    if (!rawStudent || typeof rawStudent !== 'object') {
      return NextResponse.json({ ok: false, error: 'INVALID_PAYLOAD' }, { status: 400 });
    }

    const studentId = sanitizeText(rawStudent.id, 32, `stu_${Date.now()}`);
    const student = {
      ...rawStudent,
      id: studentId,
      name: sanitizeStudentName(rawStudent.name, 24)
    };
    
    const roomState = getRoom(pin);
    if (!roomState) {
      return NextResponse.json(
        { ok: false, error: 'ROOM_NOT_FOUND', message: 'ห้องนี้ปิดหรือถูกยกเลิกโดยคุณครูแล้ว' },
        { status: 404 }
      );
    }

    // Broadcast JOIN_OR_UPDATE_PROFILE action to teacher screen
    broadcastAction(pin, {
      type: 'JOIN_OR_UPDATE_PROFILE',
      student
    });

    if (studentId) {
      const currentStudents = { ...((roomState as any).students || {}) };
      const normalizedName = student.name.trim().toLowerCase();
      // ลบรายการเก่าของนักเรียนชื่อเดียวกัน ป้องกันชื่อซ้ำเมื่อนักเรียนรีเฟรชหรือกดเข้าใหม่
      for (const [existingId, existingStudent] of Object.entries(currentStudents)) {
        if (
          existingId !== studentId &&
          (existingStudent as any)?.name?.trim()?.toLowerCase() === normalizedName
        ) {
          delete currentStudents[existingId];
        }
      }

      currentStudents[studentId] = {
        ...(currentStudents[studentId] || {}),
        ...student,
        joinedAt: currentStudents[studentId]?.joinedAt || Date.now()
      };

      updateRoomState(pin, {
        ...(roomState as any),
        students: currentStudents,
        replaceStudents: true
      });
    }

    return NextResponse.json({ ok: true, room: publicQuestionState(getRoom(pin)) });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 400 });
  }
}
