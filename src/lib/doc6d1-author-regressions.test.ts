// DOC-6D1: regression ที่ PM พบใน 353cc5d
// 1) ค่าว่างที่ครูล้างใน input ต้องไม่ถูกแทนด้วยค่าเก่าใน plan (fallback เฉพาะเมื่อ input ไม่มีฟิลด์)
// 2) แก้ชื่อแสดงผล/ชื่อเล่น/รูป ต้องไม่ทำให้ช่องทางการที่ยังไม่ยืนยันกลายเป็นข้อมูลจริง
// ทดสอบ helper/builder จริง — จำลองเฉพาะ localStorage ไม่ได้พิสูจน์ Live AI/Supabase
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_INPUT, buildPlanDocumentHtml, type LessonPlanContent, type LessonPlanInput } from "./lesson-plan";
import { buildOfficialDossierHtml } from "./official-dossier-builder";
import { resolvePlanAuthor, resolvePlanSchoolName } from "./lesson-plan-authorship";
import {
  confirmOfficialProfileFields,
  getDefaultTeacherProfile,
  getEnteredTeacherProfile,
  getStoredTeacherProfile,
  getUnconfirmedOfficialFields,
  getUserEnteredOfficialField,
  getUserEnteredSchoolName,
  getUserEnteredTeacherFullName,
  saveEnteredTeacherProfile,
  saveStoredTeacherProfile,
  setTeacherProfile,
} from "./teacher-profile";

const LEGACY_PLAN = { teacherName: "LEGACY_NAME", teacherCode: "LEGACY_CODE", schoolName: "LEGACY_SCHOOL" };

describe("DOC-6D1 (1): explicit empty input is kept; plan fallback only when input lacks the field", () => {
  it("explicit empty strings stay empty (PM repro)", () => {
    const author = resolvePlanAuthor({ teacherName: "", teacherCode: "", schoolName: "" }, LEGACY_PLAN);
    assert.equal(author.teacherName, "");
    assert.equal(author.teacherCode, "");
    assert.equal(author.schoolName, "");
    assert.equal(resolvePlanSchoolName({ schoolName: "" }, LEGACY_PLAN), "");
  });

  it("whitespace-only input counts as explicitly cleared", () => {
    assert.equal(resolvePlanAuthor({ teacherName: "   " }, LEGACY_PLAN).teacherName, "");
  });

  it("absent input fields fall back to the saved plan (legacy data kept)", () => {
    const author = resolvePlanAuthor({}, LEGACY_PLAN);
    assert.equal(author.teacherName, "LEGACY_NAME");
    assert.equal(author.teacherCode, "LEGACY_CODE");
    assert.equal(author.schoolName, "LEGACY_SCHOOL");
    assert.equal(resolvePlanAuthor(null, LEGACY_PLAN).schoolName, "LEGACY_SCHOOL");
    assert.equal(resolvePlanSchoolName(undefined, LEGACY_PLAN), "LEGACY_SCHOOL");
  });

  it("entered input values win over plan values", () => {
    const author = resolvePlanAuthor({ teacherName: " ครูใหม่ ", schoolName: "โรงเรียนใหม่" }, LEGACY_PLAN);
    assert.equal(author.teacherName, "ครูใหม่");
    assert.equal(author.schoolName, "โรงเรียนใหม่");
  });

  it("plan Word and Dossier Word follow the same rule (cleared stays empty, absent falls back)", () => {
    const plan = { ...LEGACY_PLAN } as unknown as LessonPlanContent;
    const cleared: LessonPlanInput = { ...EMPTY_INPUT, topic: "T", teacherName: "", teacherCode: "", schoolName: "" };
    for (const html of [buildPlanDocumentHtml(cleared, plan), buildOfficialDossierHtml({ input: cleared, plan })]) {
      assert.ok(!html.includes("LEGACY_"), "cleared values must not fall back to legacy plan data");
    }
    const absent = { ...EMPTY_INPUT, topic: "T" } as Partial<LessonPlanInput>;
    delete absent.teacherName;
    delete absent.teacherCode;
    delete absent.schoolName;
    for (const html of [
      buildPlanDocumentHtml(absent as LessonPlanInput, plan),
      buildOfficialDossierHtml({ input: absent as LessonPlanInput, plan }),
    ]) {
      assert.ok(html.includes("LEGACY_NAME") && html.includes("LEGACY_CODE") && html.includes("LEGACY_SCHOOL"), "legacy kept");
    }
  });
});

describe("DOC-6D1 (2): unconfirmed official fields survive unrelated edits", () => {
  const KEY = "teacher_hub_profile_v1";
  const store = new Map<string, string>();
  const raw = () => JSON.parse(store.get(KEY) || "{}");
  const seedLegacyDemo = () => store.set(KEY, JSON.stringify(getDefaultTeacherProfile("ก้อง")));

  beforeEach(() => {
    store.clear();
    (globalThis as any).window = globalThis;
    (globalThis as any).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    };
  });
  afterEach(() => {
    delete (globalThis as any).window;
    delete (globalThis as any).localStorage;
  });

  it("PM repro: setTeacherProfile({ displayName }) does not auto-confirm the demo full name", () => {
    seedLegacyDemo();
    assert.equal(getUserEnteredTeacherFullName(), "");
    setTeacherProfile({ displayName: "คนใหม่" });
    assert.equal(getUserEnteredTeacherFullName(), "", "still unconfirmed after rename");
    assert.ok(getUnconfirmedOfficialFields().includes("fullName"));
    assert.equal(raw().fullName, "ครูก้อง ใจดีเลิศ", "legacy value not deleted");
  });

  it("nickname / display-object save / avatar change keep every official field unconfirmed", () => {
    seedLegacyDemo();
    const before = getUnconfirmedOfficialFields().sort();
    saveEnteredTeacherProfile({ nickname: "เล่นใหม่", displayName: "เล่นใหม่" });
    saveStoredTeacherProfile({ ...getStoredTeacherProfile(), displayName: "อีกชื่อ", nickname: "อีกชื่อ" });
    saveStoredTeacherProfile({ ...getStoredTeacherProfile(), avatarPhotoUrl: "data:image/png;base64,AA" });
    assert.deepEqual(getUnconfirmedOfficialFields().sort(), before);
    assert.equal(getUserEnteredTeacherFullName(), "");
    assert.equal(getUserEnteredSchoolName(), "");
    assert.equal(getUserEnteredOfficialField("educationalServiceArea"), "");
    assert.equal(getEnteredTeacherProfile().fullName, "", "edit form still shows it pending");
  });

  it("real confirmation makes the value usable; it stays confirmed after a later rename", () => {
    seedLegacyDemo();
    confirmOfficialProfileFields(["fullName"]);
    assert.equal(getUserEnteredTeacherFullName(), "ครูก้อง ใจดีเลิศ");
    setTeacherProfile({ displayName: "คนใหม่" });
    assert.equal(getUserEnteredTeacherFullName(), "ครูก้อง ใจดีเลิศ");
    assert.equal(getUserEnteredSchoolName(), "", "other fields still pending");
  });

  it("teacher typing the same value explicitly confirms it", () => {
    seedLegacyDemo();
    setTeacherProfile({ displayName: "คนใหม่" });
    saveEnteredTeacherProfile({ fullName: "ครูก้อง ใจดีเลิศ" });
    assert.equal(getUserEnteredTeacherFullName(), "ครูก้อง ใจดีเลิศ");
  });

  it("real clear stays empty and is not resurrected", () => {
    seedLegacyDemo();
    saveEnteredTeacherProfile({ fullName: "" });
    setTeacherProfile({ displayName: "คนใหม่" });
    assert.equal(raw().fullName, "");
    assert.equal(getUserEnteredTeacherFullName(), "");
    assert.ok(!getUnconfirmedOfficialFields().includes("fullName"));
  });

  it("changing the pending value to a different real value counts as entered", () => {
    seedLegacyDemo();
    setTeacherProfile({ displayName: "คนใหม่" });
    saveStoredTeacherProfile({ ...getStoredTeacherProfile(), schoolName: "โรงเรียนจริงใหม่" });
    assert.equal(getUserEnteredSchoolName(), "โรงเรียนจริงใหม่");
  });

  it("renaming the display name never writes the official auth name (full_name) used as plan author", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("src/components/dashboard/HeroTeacherStudio.tsx", "utf8");
    assert.ok(!/full_name:\s*nextProfile\.displayName/.test(src), "display name must not become metadata full_name");
    assert.ok(/display_name:\s*nextProfile\.displayName/.test(src));
  });

  it("names merely containing 'ครู' or 'ใจดีเลิศ' are not treated as demo data", () => {
    // ไม่ตรงกับค่าที่ระบบสร้างให้ชื่อแสดงผลที่บันทึกไว้ → เป็นข้อมูลที่ครูกรอก แม้มีคำว่า "ครู"/"ใจดีเลิศ"
    store.set(KEY, JSON.stringify({ displayName: "แดง", fullName: "ครูมานี ใจดีเลิศ" }));
    assert.equal(getUserEnteredTeacherFullName(), "ครูมานี ใจดีเลิศ", "not guessed from words alone");
    store.set(KEY, JSON.stringify({ displayName: "แดง", fullName: "นายใจดีเลิศ ครูดี" }));
    assert.equal(getUserEnteredTeacherFullName(), "นายใจดีเลิศ ครูดี");
  });
});
