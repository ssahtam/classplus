/**
 * 📌 Class+ Cloud Sync & Offline-First Persistence Manager
 * จัดการซิงค์ข้อมูลห้องเรียน นักเรียน และการเช็คชื่อระหว่าง LocalStorage และ Supabase Cloud
 * ทำงานแบบ Offline-First: ตอบสนอง UI ทันที และซิงค์ขึ้น Cloud ในพื้นหลังแบบ Silent Fail-Safe
 */

import { createClient } from '@/lib/supabase/client';

export interface SyncResult {
  synced: boolean;
  offline: boolean;
  error?: string;
}

/**
 * ซิงค์คะแนนดาวของนักเรียนขึ้น Supabase Cloud
 */
export async function syncStudentPoints(studentId: string, points: number): Promise<SyncResult> {
  if (typeof window === 'undefined') return { synced: false, offline: true };

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('students')
      .update({ points })
      .eq('id', studentId);

    if (error) {
      return { synced: false, offline: false, error: error.message };
    }
    return { synced: true, offline: false };
  } catch (err: any) {
    return { synced: false, offline: true, error: err?.message };
  }
}

/**
 * ซิงค์ข้อมูลการเช็คชื่อขึ้น Supabase Cloud
 */
export async function syncAttendanceRecords(
  records: { student_id: string; classroom_id: string; date: string; status: string }[]
): Promise<SyncResult> {
  if (typeof window === 'undefined' || records.length === 0) {
    return { synced: false, offline: true };
  }

  try {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      return { synced: false, offline: false, error: 'NO_USER' };
    }

    const payload = records.map((r) => ({
      ...r,
      user_id: userData.user.id,
    }));

    const { error } = await supabase
      .from('attendance')
      .upsert(payload, { onConflict: 'student_id,date' });

    if (error) {
      return { synced: false, offline: false, error: error.message };
    }
    return { synced: true, offline: false };
  } catch (err: any) {
    return { synced: false, offline: true, error: err?.message };
  }
}

/**
 * ซิงค์อัปเดต Avatar ของนักเรียน
 */
export async function syncStudentAvatar(studentId: string, avatar: string): Promise<SyncResult> {
  if (typeof window === 'undefined') return { synced: false, offline: true };

  try {
    const supabase = createClient();
    const { error } = await supabase
      .from('students')
      .update({ avatar })
      .eq('id', studentId);

    if (error) {
      return { synced: false, offline: false, error: error.message };
    }
    return { synced: true, offline: false };
  } catch (err: any) {
    return { synced: false, offline: true, error: err?.message };
  }
}
