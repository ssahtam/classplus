"use client";

// 📌 หน้าที่: ส่งต่อรหัสบัญชีที่ยืนยันแล้วจาก Server (supabase.auth.getUser ใน dashboard layout) ไปยัง Client Components
// DOC-6: ใช้เป็นหลักฐานตัวตนเดียวสำหรับแยกข้อมูลรายบัญชี ห้ามใช้ชื่อแสดงผลหรืออีเมลใน local profile แทน

import React, { createContext, useContext } from "react";

const AUTH_USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

/** คืนรหัสบัญชีที่ใช้ได้ หรือ null เมื่อไม่มีตัวตนที่ยืนยันได้ */
export function normalizeAuthUserId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return AUTH_USER_ID_PATTERN.test(trimmed) ? trimmed : null;
}

const AuthIdentityContext = createContext<string | null>(null);

export function AuthIdentityProvider({
  userId,
  children,
}: {
  userId: string | null;
  children: React.ReactNode;
}) {
  return (
    <AuthIdentityContext.Provider value={normalizeAuthUserId(userId)}>
      {children}
    </AuthIdentityContext.Provider>
  );
}

/** รหัสบัญชีที่ยืนยันแล้ว (null = ไม่ทราบตัวตน ห้ามอ่าน/เขียนข้อมูลรายบัญชี) */
export function useAuthUserId(): string | null {
  return useContext(AuthIdentityContext);
}
