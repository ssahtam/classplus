"use client";

import { useEffect, useState } from "react";

// 📌 หน้าที่: จัดการข้อมูลโปรไฟล์คุณครู (ชื่อที่แสดง, คำทักทาย ครับ/ค่ะ, วิทยฐานะ, เพศตัวละครครู 3D)
// ซิงก์ข้อมูลแบบเรียลไทม์ทั่วทั้งเว็บผ่าน localStorage + CustomEvent และป้องกัน Hydration Error 100%

export interface TeacherProfileData {
  displayName: string; // เช่น "สมศรี" หรือ "สมชาย" (ชื่อเล่นหรือชื่อสั้นสำหรับทักทาย)
  politeParticle: "ครับ" | "ค่ะ";
  rankTitle: string; // เช่น "Lv. 12 ครูชำนาญการ"
  schoolSubtext: string; // เช่น "ครูชำนาญการ • ระดับมาตรฐาน"
  gender: "female" | "male";

  // 👤 ข้อมูลผู้ใช้งาน
  fullName?: string; // ชื่อ-นามสกุลจริง เช่น "สหัสวรรษ สารธรรม"
  nickname?: string; // ชื่อเล่น (ใช้ทักทาย) เช่น "บอส"
  phoneNumber?: string; // เบอร์โทรศัพท์ * เช่น "081-234-5678"
  email?: string; // อีเมลผู้ใช้งาน เช่น "teacher@example.com"
  learningSubjectGroup?: string; // กลุ่มสาระการเรียนรู้ เช่น "วิทยาศาสตร์และเทคโนโลยี"
  additionalPosition?: string; // ตำแหน่งหรือหน้าที่เพิ่มเติม เช่น "หัวหน้าฝ่ายวิชาการ"

  // 🏫 ข้อมูลหน่วยงาน
  schoolName?: string; // เช่น "โรงเรียนบ้านหนองบัว"
  educationalServiceArea?: string; // เขตพื้นที่การศึกษา เช่น "สำนักงานเขตพื้นที่การศึกษา"
  affiliation?: string; // เช่น "สถานศึกษาขั้นพื้นฐาน" หรือ "อปท."
  subdistrict?: string; // ตำบล/แขวง เช่น "ช้างเผือก"
  district?: string; // อำเภอ/เขต เช่น "เมืองเชียงใหม่"
  province?: string; // จังหวัด เช่น "เชียงใหม่"

  // ✍️ รายชื่อบุคลากรสำหรับลงชื่อในรายงาน
  directorName?: string; // ชื่อผู้อำนวยการ/ผู้บริหาร เช่น "นายสมเกียรติ ยิ่งยืน"
  academicHeadName?: string; // ชื่อหัวหน้าฝ่ายวิชาการ เช่น "นางสาวสมศรี ใจดีเลิศ"
  coHomeroomTeacherName?: string; // ชื่อครูประจำชั้นคนที่ 2 เช่น "นายมานพ รักเรียน"

  // 🔒 ลายเซ็นเพิ่มเติม (Custom Signature Slot)
  customSignatureName?: string; // ชื่อลายเซ็นพิเศษ เช่น "นายอภิชาติ มานะยิ่ง"
  customSignaturePosition?: string; // ตำแหน่งลายเซ็นพิเศษ เช่น "หัวหน้ากลุ่มสาระการเรียนรู้"

  // ☁️ บริการสำรองข้อมูล
  googleDriveConnected?: boolean;
  googleDriveEmail?: string;

  // 🖼️ รูปภาพโปรไฟล์จริงของคุณครู (Custom Photo)
  avatarPhotoUrl?: string;
}

const STORAGE_KEY = "teacher_hub_profile_v1";
const EVENT_NAME = "teacher-hub-profile-updated";
export const TEACHER_CUTOUT_VERSION = "v9";

export const LEARNING_SUBJECT_GROUPS = [
  "ภาษาไทย",
  "คณิตศาสตร์",
  "วิทยาศาสตร์และเทคโนโลยี",
  "สังคมศึกษา ศาสนา และวัฒนธรรม",
  "สุขศึกษาและพลศึกษา",
  "ศิลปะ",
  "การงานอาชีพ",
  "ภาษาต่างประเทศ (ภาษาอังกฤษ)",
  "กิจกรรมพัฒนาผู้เรียน",
  "การศึกษาปฐมวัย",
  "ไม่ระบุ",
] as const;

export function formatCleanTeacherName(rawName: string): string {
  const trimmed = (rawName || "").trim();
  if (!trimmed || trimmed.toLowerCase() === "ssahtam") {
    return "สมศรี";
  }
  return trimmed.replace(/^คุณครู\s*/i, "").replace(/^ครู\s*/i, "").trim() || "สมศรี";
}

/**
 * คืนค่าโปรไฟล์จำลองสำหรับโหมดทดลองสอน (Guest Mode)
 */
export function getGuestTeacherProfile(): TeacherProfileData {
  return {
    displayName: "สมศรี",
    politeParticle: "ค่ะ",
    rankTitle: "ครูชำนาญการ",
    schoolSubtext: "โรงเรียนอนุบาลและประถมศึกษา",
    gender: "female",
    fullName: "คุณครูสมศรี ใจดีเลิศ",
    nickname: "สมศรี",
    phoneNumber: "081-234-5678",
    email: "teacher@school.ac.th",
    learningSubjectGroup: "วิทยาศาสตร์และเทคโนโลยี",
    additionalPosition: "ครูประจำชั้น",
    schoolName: "โรงเรียนอนุบาลและประถมศึกษาบ้านหนองบัว",
    educationalServiceArea: "สำนักงานเขตพื้นที่การศึกษา",
    affiliation: "สถานศึกษาขั้นพื้นฐาน",
    subdistrict: "ช้างเผือก",
    district: "เมืองเชียงใหม่",
    province: "เชียงใหม่",
    directorName: "นายสมเกียรติ ยิ่งยืน",
    academicHeadName: "นางสาวสมศรี ใจดีเลิศ",
    coHomeroomTeacherName: "นายมานพ รักเรียน",
    customSignatureName: "นายอภิชาติ มานะยิ่ง",
    customSignaturePosition: "หัวหน้ากลุ่มสาระการเรียนรู้",
    googleDriveConnected: false,
    googleDriveEmail: "",
  };
}

/**
 * คืนค่าเริ่มต้นที่ตรงกันทั้งฝั่ง Server (SSR) และ Client ก่อน Hydration
 */
export function getDefaultTeacherProfile(fallbackName?: string): TeacherProfileData {
  const display = formatCleanTeacherName(fallbackName || "สมศรี");
  return {
    displayName: display,
    politeParticle: "ค่ะ",
    rankTitle: "Lv. 12 ครูชำนาญการ",
    schoolSubtext: "ครูชำนาญการ • ระดับมาตรฐาน",
    gender: "female",
    fullName: `ครู${display} ใจดีเลิศ`,
    nickname: display,
    phoneNumber: "081-234-5678",
    email: "teacher@school.ac.th",
    learningSubjectGroup: "วิทยาศาสตร์และเทคโนโลยี",
    additionalPosition: "หัวหน้าฝ่ายวิชาการ",
    schoolName: "โรงเรียนอนุบาลและประถมศึกษาบ้านหนองบัว",
    educationalServiceArea: "สำนักงานเขตพื้นที่การศึกษา",
    affiliation: "สถานศึกษาขั้นพื้นฐาน",
    subdistrict: "ช้างเผือก",
    district: "เมืองเชียงใหม่",
    province: "เชียงใหม่",
    directorName: "นายสมเกียรติ ยิ่งยืน",
    academicHeadName: `นางสาว${display} ใจดีเลิศ`,
    coHomeroomTeacherName: "นายมานพ รักเรียน",
    customSignatureName: "นายอภิชาติ มานะยิ่ง",
    customSignaturePosition: "หัวหน้ากลุ่มสาระการเรียนรู้",
    googleDriveConnected: false,
    googleDriveEmail: "",
  };
}

/**
 * DOC-6D: ช่องข้อมูลทางการที่ใช้ในเอกสาร (ชื่อผู้จัดทำ โรงเรียน เขตพื้นที่ สังกัด)
 * storage เก็บเฉพาะค่าที่ครูกรอกจริง ค่าตัวอย่างใช้แสดงผลผ่าน getStoredTeacherProfile เท่านั้น
 */
export const OFFICIAL_PROFILE_FIELDS = ["fullName", "schoolName", "educationalServiceArea", "affiliation"] as const;
export type OfficialProfileField = (typeof OFFICIAL_PROFILE_FIELDS)[number];

type StoredTeacherProfile = Partial<TeacherProfileData> & {
  /** ช่องทางการที่ครูยืนยันแล้วว่าเป็นข้อมูลจริง แม้ค่าจะตรงกับค่าตัวอย่างของระบบ */
  confirmedOfficialFields?: OfficialProfileField[];
  /**
   * DOC-6D1: ช่องทางการที่ยังไม่ยืนยัน พร้อมค่าที่ตรวจพบ — บันทึกตั้งแต่การเขียนครั้งแรกหลังอ่านข้อมูลเก่า
   * สถานะจึงไม่หลุดเมื่อแก้ชื่อแสดงผล/ชื่อเล่น/รูป (ค่าตัวอย่างของชื่อขึ้นกับชื่อแสดงผล ณ เวลาที่ข้อมูลถูกบันทึก)
   */
  pendingOfficialValues?: Partial<Record<OfficialProfileField, string>>;
};

const PROFILE_META_KEYS = ["confirmedOfficialFields", "pendingOfficialValues"] as const;

function readRawProfile(): StoredTeacherProfile {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as StoredTeacherProfile) : {};
  } catch {
    return {};
  }
}

/** เขียน storage โดยพกสถานะ "ยังไม่ยืนยัน" ของข้อมูลก่อนแก้ไปด้วย (คงไว้เฉพาะช่องที่ค่าไม่เปลี่ยนและยังไม่ยืนยัน) */
function writeRawProfile(prev: StoredTeacherProfile, next: StoredTeacherProfile): void {
  const confirmed = next.confirmedOfficialFields ?? [];
  const pending: Partial<Record<OfficialProfileField, string>> = {};
  for (const [field, value] of Object.entries(pendingOfficialValuesOf(prev)) as Array<[OfficialProfileField, string]>) {
    if (!confirmed.includes(field) && trimmedField(next, field) === value) pending[field] = value;
  }
  const raw: StoredTeacherProfile = { ...next, pendingOfficialValues: pending };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(raw));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: getStoredTeacherProfile() }));
  } catch {
    /* ignore */
  }
}

/** ค่าตัวอย่างของระบบสำหรับช่องนี้ (ค่าเริ่มต้น ค่าที่สร้างจากชื่อแสดงผล/ชื่อเล่นที่บันทึกไว้ และโหมดทดลอง) */
function demoValuesFor(field: keyof TeacherProfileData, raw: StoredTeacherProfile): unknown[] {
  const profiles = [
    getDefaultTeacherProfile(),
    getDefaultTeacherProfile(raw.displayName),
    getDefaultTeacherProfile(raw.nickname),
    getGuestTeacherProfile(),
  ];
  return profiles.map((p) => p[field]);
}

const trimmedField = (raw: StoredTeacherProfile, field: OfficialProfileField): string =>
  typeof raw[field] === "string" ? (raw[field] as string).trim() : "";

/**
 * ช่องทางการที่ยังไม่ยืนยันพร้อมค่า: มีสถานะที่บันทึกไว้ใช้สถานะนั้น (ไม่คำนวณใหม่จากชื่อแสดงผลปัจจุบัน)
 * ข้อมูลเก่าที่ยังไม่มีสถานะ → ตรวจค่าที่ตรงกับค่าตัวอย่างของระบบแบบตรงทุกตัวอักษร (ไม่เดาจากคำในชื่อ)
 */
function pendingOfficialValuesOf(raw: StoredTeacherProfile): Partial<Record<OfficialProfileField, string>> {
  const confirmed = raw.confirmedOfficialFields ?? [];
  const pending: Partial<Record<OfficialProfileField, string>> = {};
  const stored = raw.pendingOfficialValues;
  for (const field of OFFICIAL_PROFILE_FIELDS) {
    const value = trimmedField(raw, field);
    if (!value || confirmed.includes(field)) continue;
    const isPending =
      stored && typeof stored === "object" ? stored[field] === value : demoValuesFor(field, raw).includes(value);
    if (isPending) pending[field] = value;
  }
  return pending;
}

/**
 * ช่องทางการในโปรไฟล์เก่าที่ค่าตรงกับค่าตัวอย่างและครูยังไม่ยืนยัน (ที่มาไม่ทราบ)
 * ไม่ลบทิ้ง แต่ไม่นำไปใช้ในเอกสารจนกว่าครูจะยืนยันหรือแก้ไข
 */
export function getUnconfirmedOfficialFields(): OfficialProfileField[] {
  const pending = pendingOfficialValuesOf(readRawProfile());
  return OFFICIAL_PROFILE_FIELDS.filter((field) => pending[field] !== undefined);
}

/** ค่าที่ครูบันทึกในช่องทางการ (ไม่มี หรือยังไม่ยืนยัน → "") ใช้กับเอกสารทางการที่ห้ามแต่งข้อมูล */
export function getUserEnteredOfficialField(field: OfficialProfileField): string {
  if (getUnconfirmedOfficialFields().includes(field)) return "";
  const value = readRawProfile()[field];
  return typeof value === "string" ? value.trim() : "";
}

/** DOC-6B: ชื่อ-นามสกุลที่ครูบันทึกในโปรไฟล์จริง */
export function getUserEnteredTeacherFullName(): string {
  return getUserEnteredOfficialField("fullName");
}

/** DOC-6C: ชื่อโรงเรียนที่ครูบันทึกในโปรไฟล์จริง */
export function getUserEnteredSchoolName(): string {
  return getUserEnteredOfficialField("schoolName");
}

/**
 * DOC-6D: โปรไฟล์สำหรับฟอร์มแก้ไข — เฉพาะค่าที่ครูบันทึก (ช่องว่างแสดง placeholder ตัวอย่างแทน)
 * ช่องทางการที่ยังไม่ยืนยันแสดงเป็นค่าว่างจนกว่าครูจะยืนยัน
 */
export function getEnteredTeacherProfile(): TeacherProfileData {
  const raw = readRawProfile();
  const display = getStoredTeacherProfile();
  const entered: TeacherProfileData = {
    displayName: display.displayName,
    politeParticle: display.politeParticle,
    rankTitle: display.rankTitle,
    schoolSubtext: display.schoolSubtext,
    gender: display.gender,
    avatarPhotoUrl: display.avatarPhotoUrl,
    googleDriveConnected: display.googleDriveConnected,
    googleDriveEmail: display.googleDriveEmail,
  };
  for (const key of Object.keys(raw) as Array<keyof StoredTeacherProfile>) {
    if ((PROFILE_META_KEYS as readonly string[]).includes(key) || key in entered) continue;
    (entered as unknown as Record<string, unknown>)[key] = raw[key];
  }
  for (const field of getUnconfirmedOfficialFields()) entered[field] = "";
  return entered;
}

/**
 * DOC-6D: บันทึกค่าที่ครูกรอกโดยตรง (ฟอร์มโปรไฟล์ สมัครสมาชิก ตั้งค่า Google) — ค่าว่างที่ล้างไว้บันทึกเป็น ""
 * ช่องทางการที่กรอกค่าไว้ถือว่าครูยืนยันแล้ว; ช่องที่ไม่ได้ส่งมาคงค่าเดิม
 */
export function saveEnteredTeacherProfile(fields: Partial<TeacherProfileData>): void {
  if (typeof window === "undefined") return;
  const raw = readRawProfile();
  const next: StoredTeacherProfile = { ...raw, ...fields };
  if (fields.displayName !== undefined || fields.nickname !== undefined) {
    next.displayName = formatCleanTeacherName(fields.displayName || fields.nickname || raw.displayName || "");
  }
  const confirmed = new Set(raw.confirmedOfficialFields ?? []);
  for (const field of OFFICIAL_PROFILE_FIELDS) {
    const value = fields[field];
    if (typeof value !== "string") continue;
    if (value.trim()) confirmed.add(field);
    else confirmed.delete(field);
  }
  next.confirmedOfficialFields = [...confirmed];
  writeRawProfile(raw, next);
}

/** DOC-6D: ครูยืนยันว่าค่าในช่องทางการที่ตรงกับค่าตัวอย่างเป็นข้อมูลจริง */
export function confirmOfficialProfileFields(fields: OfficialProfileField[]): void {
  if (typeof window === "undefined") return;
  const raw = readRawProfile();
  writeRawProfile(raw, { ...raw, confirmedOfficialFields: [...new Set([...(raw.confirmedOfficialFields ?? []), ...fields])] });
}

export function getStoredTeacherProfile(fallbackName?: string): TeacherProfileData {
  const defaultProfile = getDefaultTeacherProfile(fallbackName);

  if (typeof window === "undefined") {
    return defaultProfile;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProfile;
    const parsed = JSON.parse(raw) as Partial<TeacherProfileData>;
    return {
      ...defaultProfile,
      ...parsed,
      displayName: formatCleanTeacherName(parsed.displayName || defaultProfile.displayName),
      politeParticle: parsed.politeParticle === "ครับ" ? "ครับ" : "ค่ะ",
      rankTitle: parsed.rankTitle || defaultProfile.rankTitle,
      schoolSubtext: parsed.schoolSubtext || defaultProfile.schoolSubtext,
      gender: parsed.gender === "male" ? "male" : "female",
      fullName: parsed.fullName ?? defaultProfile.fullName,
      nickname: parsed.nickname ?? (parsed.displayName || defaultProfile.nickname),
      phoneNumber: parsed.phoneNumber ?? defaultProfile.phoneNumber,
      email: parsed.email ?? defaultProfile.email,
      learningSubjectGroup: parsed.learningSubjectGroup ?? defaultProfile.learningSubjectGroup,
      additionalPosition: parsed.additionalPosition ?? defaultProfile.additionalPosition,
      schoolName: parsed.schoolName ?? defaultProfile.schoolName,
      educationalServiceArea: parsed.educationalServiceArea ?? defaultProfile.educationalServiceArea,
      affiliation: parsed.affiliation ?? defaultProfile.affiliation,
      subdistrict: parsed.subdistrict ?? defaultProfile.subdistrict,
      district: parsed.district ?? defaultProfile.district,
      province: parsed.province ?? defaultProfile.province,
      directorName: parsed.directorName ?? defaultProfile.directorName,
      academicHeadName: parsed.academicHeadName ?? defaultProfile.academicHeadName,
      coHomeroomTeacherName: parsed.coHomeroomTeacherName ?? defaultProfile.coHomeroomTeacherName,
      customSignatureName: parsed.customSignatureName ?? defaultProfile.customSignatureName,
      customSignaturePosition: parsed.customSignaturePosition ?? defaultProfile.customSignaturePosition,
      googleDriveConnected: Boolean(parsed.googleDriveConnected),
      googleDriveEmail: parsed.googleDriveEmail ?? "",
      avatarPhotoUrl: parsed.avatarPhotoUrl ?? defaultProfile.avatarPhotoUrl ?? "",
    };
  } catch {
    return defaultProfile;
  }
}

/**
 * บันทึกโปรไฟล์จากคอมโพเนนต์ที่ส่ง object แสดงผล (รวมค่าตัวอย่าง) หรือส่งมาบางส่วน
 * DOC-6D: รวมกับค่าที่บันทึกไว้ (ช่องที่ไม่ได้ส่งมาไม่หาย) และไม่บันทึกค่าตัวอย่างของช่องที่ครูไม่เคยกรอก
 */
export function saveStoredTeacherProfile(profile: Partial<TeacherProfileData>): void {
  if (typeof window === "undefined") return;
  const raw = readRawProfile();
  const next: StoredTeacherProfile = { ...raw };
  for (const [key, value] of Object.entries(profile) as Array<[keyof TeacherProfileData, unknown]>) {
    if (value === undefined) continue;
    if (key in raw || !demoValuesFor(key, raw).includes(value)) {
      (next as unknown as Record<string, unknown>)[key] = value;
    }
  }
  if (next.displayName !== undefined || next.nickname !== undefined) {
    next.displayName = formatCleanTeacherName(next.displayName || next.nickname || "สมศรี");
  }
  writeRawProfile(raw, next);
}

/** บันทึกบางช่องที่ผู้ใช้กรอกเอง (สมัครสมาชิก / ตั้งค่า Google) */
export function setTeacherProfile(partial: Partial<TeacherProfileData>): void {
  if (typeof window === "undefined") return;
  const politeParticle =
    partial.politeParticle ??
    (partial.gender === "male" ? "ครับ" : partial.gender === "female" ? "ค่ะ" : undefined);
  saveEnteredTeacherProfile(politeParticle ? { ...partial, politeParticle } : partial);
}

export function subscribeTeacherProfile(
  callback: (profile: TeacherProfileData) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<TeacherProfileData>;
    if (customEvent.detail) {
      callback(customEvent.detail);
    } else {
      callback(getStoredTeacherProfile());
    }
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

/**
 * แปลง Path รูปคุณครู หรือหมายเลขท่า ให้ตรงกับมาสคอตครู Class+ ตามเพศที่คุณครูเลือก (หญิง/ชาย)
 */
export function getTeacherStickerByGender(
  poseOrPath: number | string,
  gender: "female" | "male"
): string {
  if (gender === "male") {
    if (typeof poseOrPath === "number") {
      if (poseOrPath === 2 || poseOrPath === 5 || poseOrPath === 8) return "/mascots/t02_teaching.png";
      if (poseOrPath === 3 || poseOrPath === 6) return "/mascots/t02_facepalm.png";
      return "/mascots/t02_avatar.png";
    }
    return "/mascots/t02_avatar.png";
  } else {
    if (typeof poseOrPath === "number") {
      if (poseOrPath === 2 || poseOrPath === 8 || poseOrPath === 10) return "/mascots/t01_cheer.png";
      if (poseOrPath === 3 || poseOrPath === 6) return "/mascots/t01_panic.png";
      return "/mascots/t01_avatar.png";
    }
    return "/mascots/t01_avatar.png";
  }
}

/**
 * React Hook ที่ปลอดภัยต่อ SSR (ไม่มี Hydration Error) และอัปเดตทันทีเมื่อเปลี่ยนเพศหรือชื่อครู
 */
export function useTeacherProfile(fallbackName?: string) {
  const [profile, setProfile] = useState<TeacherProfileData>(() =>
    getDefaultTeacherProfile(fallbackName)
  );

  useEffect(() => {
    setProfile(getStoredTeacherProfile(fallbackName));
    return subscribeTeacherProfile((updated) => {
      setProfile(updated);
    });
  }, [fallbackName]);

  const updateProfile = (next: Partial<TeacherProfileData>) => {
    const merged: TeacherProfileData = {
      ...profile,
      ...next,
    };
    setProfile(merged);
    saveStoredTeacherProfile(merged);
  };

  return { profile, updateProfile };
}
