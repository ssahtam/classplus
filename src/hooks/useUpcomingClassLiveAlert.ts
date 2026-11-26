"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  type TimetableSlot,
  type DayOfWeek,
  INITIAL_DEMO_TIMETABLE_SLOTS,
  getStoredDemoTimetableSlots,
} from "@/lib/demo-classroom-data";

export type LiveAlertStatus =
  | "TEACHING_NOW"       // กำลังอยู่ในคาบสอน (now >= start && now <= end)
  | "UPCOMING_SOON"      // ใกล้ถึงเวลาสอน (< 15 นาที)
  | "FREE_BREAK"         // พักผ่อน / ยังมีคาบสอนในวันนี้แต่ยังไม่ถึงเวลา
  | "DONE_TODAY"          // วันนี้สอนครบทุกคาบแล้ว
  | "NO_CLASSES_TODAY";   // วันนี้ไม่มีคาบสอนตามตาราง (วันหยุดหรือวันว่าง)

export interface UpcomingClassAlertInfo {
  status: LiveAlertStatus;
  activeSlot: TimetableSlot | null;
  upcomingSlot: TimetableSlot | null;
  minutesUntilStart: number;
  remainingMinutes: number;
  todaySlots: TimetableSlot[];
  allSlots: TimetableSlot[];
  formattedCurrentTime: string;
  refresh: () => void;
}

// แปลงเวลา "HH:mm" เป็นจำนวนนาทีนับจาก 00:00
function timeToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(":").map((v) => parseInt(v, 10) || 0);
  return h * 60 + m;
}

// แปลงวันของสัปดาห์จาก Date.getDay() (0=อาทิตย์ .. 6=เสาร์) เป็น DayOfWeek (1=จันทร์ .. 7=อาทิตย์)
function getDayOfWeek(date: Date): DayOfWeek {
  const d = date.getDay();
  return (d === 0 ? 7 : d) as DayOfWeek;
}

export function useUpcomingClassLiveAlert(customSlots?: TimetableSlot[]): UpcomingClassAlertInfo {
  // เริ่มต้นด้วย INITIAL_DEMO_TIMETABLE_SLOTS เสมอ เพื่อให้ SSR และ Initial Client Render ตรงกัน 100%
  const [allSlots, setAllSlots] = useState<TimetableSlot[]>(() => {
    return customSlots || INITIAL_DEMO_TIMETABLE_SLOTS;
  });
  const [now, setNow] = useState<Date>(() => new Date());

  const refresh = useCallback(() => {
    setNow(new Date());
    setAllSlots(customSlots || getStoredDemoTimetableSlots());
  }, [customSlots]);

  // ซิงก์กับ Storage & นาฬิกาเมื่อ mount และทุก 15 วินาที พร้อม Event listener
  useEffect(() => {
    // อัปเดตทันทีเมื่อ client mount เสร็จสิ้น เพื่อโหลดข้อมูลจาก localStorage ได้อย่างปลอดภัย
    setNow(new Date());
    if (!customSlots) {
      setAllSlots(getStoredDemoTimetableSlots());
    }

    const timer = setInterval(() => {
      setNow(new Date());
      if (!customSlots) {
        setAllSlots(getStoredDemoTimetableSlots());
      }
    }, 15000);

    const handleStorageOrCustom = () => {
      setNow(new Date());
      if (!customSlots) {
        setAllSlots(getStoredDemoTimetableSlots());
      }
    };

    window.addEventListener("storage", handleStorageOrCustom);
    window.addEventListener("timetable_slots_updated", handleStorageOrCustom);

    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", handleStorageOrCustom);
      window.removeEventListener("timetable_slots_updated", handleStorageOrCustom);
    };
  }, [customSlots]);

  // คำนวณสถานะคาบสอน
  const alertInfo = useMemo(() => {
    const currentDay = getDayOfWeek(now);
    const currentHours = now.getHours().toString().padStart(2, "0");
    const currentMinutes = now.getMinutes().toString().padStart(2, "0");
    const formattedCurrentTime = `${currentHours}:${currentMinutes}`;
    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

    // กรองเฉพาะคาบของวันนี้ เรียงตามเวลาเริ่ม
    const todaySlots = allSlots
      .filter((s) => s.dayOfWeek === currentDay)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

    if (todaySlots.length === 0) {
      // ค้นหาคาบสอนที่ใกล้ที่สุดในวันถัดไปของสัปดาห์
      const sortedAll = [...allSlots].sort((a, b) => {
        const diffA = (a.dayOfWeek - currentDay + 7) % 7 || 7;
        const diffB = (b.dayOfWeek - currentDay + 7) % 7 || 7;
        if (diffA !== diffB) return diffA - diffB;
        return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
      });
      const nextUpcomingSlot = sortedAll[0] || null;

      return {
        status: "NO_CLASSES_TODAY" as LiveAlertStatus,
        activeSlot: null,
        upcomingSlot: nextUpcomingSlot,
        minutesUntilStart: 0,
        remainingMinutes: 0,
        todaySlots,
        allSlots,
        formattedCurrentTime,
      };
    }

    // 1. ตรวจสอบว่าขณะนี้ "กำลังสอนอยู่" หรือไม่
    const activeSlot =
      todaySlots.find((s) => {
        const start = timeToMinutes(s.startTime);
        const end = timeToMinutes(s.endTime);
        return currentTotalMinutes >= start && currentTotalMinutes <= end;
      }) || null;

    if (activeSlot) {
      const endMinutes = timeToMinutes(activeSlot.endTime);
      const remainingMinutes = Math.max(0, endMinutes - currentTotalMinutes);
      return {
        status: "TEACHING_NOW" as LiveAlertStatus,
        activeSlot,
        upcomingSlot: null,
        minutesUntilStart: 0,
        remainingMinutes,
        todaySlots,
        allSlots,
        formattedCurrentTime,
      };
    }

    // 2. ตรวจสอบคาบถัดไปของวันนี้
    const upcomingSlot =
      todaySlots.find((s) => {
        const start = timeToMinutes(s.startTime);
        return currentTotalMinutes < start;
      }) || null;

    if (upcomingSlot) {
      const startMinutes = timeToMinutes(upcomingSlot.startTime);
      const minutesUntilStart = Math.max(0, startMinutes - currentTotalMinutes);

      // ถ้าเหลือเวลาน้อยกว่าหรือเท่ากับ 15 นาที ให้เตือนสถานะ UPCOMING_SOON
      const isSoon = minutesUntilStart <= 15;

      return {
        status: (isSoon ? "UPCOMING_SOON" : "FREE_BREAK") as LiveAlertStatus,
        activeSlot: null,
        upcomingSlot,
        minutesUntilStart,
        remainingMinutes: 0,
        todaySlots,
        allSlots,
        formattedCurrentTime,
      };
    }

    // 3. ถ้าไม่มี activeSlot และไม่มี upcomingSlot แสดงว่าสอนครบทุกคาบแล้ว
    return {
      status: "DONE_TODAY" as LiveAlertStatus,
      activeSlot: null,
      upcomingSlot: null,
      minutesUntilStart: 0,
      remainingMinutes: 0,
      todaySlots,
      allSlots,
      formattedCurrentTime,
    };
  }, [allSlots, now]);

  return {
    ...alertInfo,
    refresh,
  };
}
