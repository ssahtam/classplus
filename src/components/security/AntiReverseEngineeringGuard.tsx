"use client";

import React, { useEffect, useState } from "react";

/**
 * 🛡️ AntiReverseEngineeringGuard
 * ระบบป้องกันการทำ Reverse Engineering, การแกะโค้ดผ่าน DevTools,
 * การใช้บอท/สกิล AI ดูดหน้าเว็บ (Headless Browser / Playwright / Puppeteer / WebCopier)
 * และการขโมยไฟล์กราฟิก 3D / โครงสร้าง DOM
 *
 * หมายเหตุ: อนุญาตให้คุณครูใช้งานปุ่มพิมพ์ (Ctrl+P) และการคัดลอก/วางข้อความในช่องกรอกข้อมูล (<input>, <textarea>) ได้ตามปกติ 100%
 */
export function AntiReverseEngineeringGuard() {
  const [isAutomatedScraper, setIsAutomatedScraper] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. ปิดกั้น React DevTools Hook ในโหมดใช้งานจริง เพื่อไม่ให้สกิล/เครื่องมือแกะ Component Tree และ Props ได้
    try {
      const win = window as unknown as Record<string, any>;
      if (
        process.env.NODE_ENV === "production" &&
        typeof win.__REACT_DEVTOOLS_GLOBAL_HOOK__ === "object" &&
        win.__REACT_DEVTOOLS_GLOBAL_HOOK__ !== null
      ) {
        for (const key of Object.keys(win.__REACT_DEVTOOLS_GLOBAL_HOOK__)) {
          win.__REACT_DEVTOOLS_GLOBAL_HOOK__[key] =
            typeof win.__REACT_DEVTOOLS_GLOBAL_HOOK__[key] === "function"
              ? () => {}
              : null;
        }
      }
    } catch {
      /* ignore */
    }

    // 2. ตรวจจับบอท / Headless Browser / สกิลดูดเว็บอัตโนมัติ (เฉพาะ Production)
    try {
      const win = window as unknown as Record<string, any>;
      const ua = navigator.userAgent || "";
      const isHeadlessUa = /HeadlessChrome|PhantomJS|Electron|SlimerJS| Nightmare|Playwright|Puppeteer|HTTrack|WebCopier|SiteSucker/i.test(
        ua
      );
      const hasAutomationGlobals = Boolean(
        win._phantom ||
          win.__nightmare ||
          win.callPhantom ||
          win._selenium ||
          win.__webdriver_evaluate ||
          win.__driver_evaluate ||
          win.domAutomation ||
          win.domAutomationController
      );

      if (process.env.NODE_ENV === "production" && (isHeadlessUa || hasAutomationGlobals)) {
        setIsAutomatedScraper(true);
      }
    } catch {
      /* ignore */
    }

    // 3. แสดงคำเตือนด้านลิขสิทธิ์และความปลอดภัยใน Console
    try {
      // eslint-disable-next-line no-console
      console.log(
        "%c⛔ หยุด! ระบบป้องกันการคัดลอกและวิศวกรรมย้อนกลับ (Anti-Reverse Engineering Shield)",
        "color: #e11d48; font-size: 20px; font-weight: 900; text-shadow: 1px 1px 0 #000;"
      );
      // eslint-disable-next-line no-console
      console.log(
        "%cซอฟต์แวร์ โครงสร้างระบบ อัลกอริทึม และทรัพย์สินทางปัญญาทั้งหมดในเว็บไซต์นี้ได้รับการคุ้มครองตามกฎหมาย ห้ามคัดลอก ดัดแปลง ทำซ้ำ หรือใช้เครื่องมืออัตโนมัติ (AI Scraper / Reverse Engineering Tools) เจาะระบบโดยเด็ดขาด",
        "color: #f59e0b; font-size: 13px; font-weight: 700;"
      );
    } catch {
      /* ignore */
    }

    // Helper: ตรวจสอบว่าเป้าหมายเป็นช่องกรอกข้อมูลที่ครูต้องพิมพ์หรือวางข้อความหรือไม่
    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!target || !(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return true;
      if (target.isContentEditable) return true;
      if (target.closest("input, textarea, [contenteditable='true']")) return true;
      return false;
    };

    // 4. บล็อกคลิกขวา (Context Menu) บนหน้าเว็บและรูปภาพ (ยกเว้นในช่องกรอกข้อความเพื่อให้ครูวางข้อความได้)
    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    // 5. บล็อกการลากรูปภาพ 3D / ไอคอน / SVG ออกไปบันทึก (Drag & Drop Theft Prevention)
    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName?.toLowerCase();
      if (tag === "img" || tag === "svg" || tag === "canvas" || tag === "a") {
        // อนุญาตเฉพาะองค์ประกอบที่ตั้งค่า draggable="true" สำหรับเกม/กิจกรรมในห้องเรียน
        if (target.getAttribute("data-allow-drag") === "true") return;
        e.preventDefault();
      }
    };

    // 6. บล็อกคีย์ลัดสำหรับเปิด DevTools, ดู Source Code (Ctrl+U), และบันทึกหน้าเว็บทั้งหน้า (Ctrl+S)
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toUpperCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const alt = e.altKey;

      // F12 (DevTools)
      if (e.key === "F12" || e.keyCode === 123) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Windows/Linux: Ctrl+Shift+I / J / C / K (Inspector, Console, Element Picker)
      // macOS: Cmd+Option+I / J / C / U
      if (
        ctrlOrMeta &&
        (shift || alt) &&
        (key === "I" || key === "J" || key === "C" || key === "K")
      ) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl+U / Cmd+Option+U (View Page Source)
      if (ctrlOrMeta && key === "U") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // Ctrl+S / Cmd+S (Save Complete Webpage HTML)
      if (ctrlOrMeta && key === "S") {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    };

    // 7. ป้องกันการกดเลือกคลุมดำแล้วคัดลอกโครงสร้างหน้าเว็บทั้งหมด (Ctrl+A -> Ctrl+C นอกช่อง Input)
    const handleCopy = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const selection = window.getSelection()?.toString() || "";
      // หากเลือกข้อความสั้นๆ (เช่น คัดลอกรหัสห้อง หรือโค้ด 1 บรรทัด <= 300 ตัวอักษร) อนุญาตให้คัดลอกได้
      // แต่ถ้าคลุมดำทั้งหน้าเว็บเพื่อก๊อปปี้เนื้อหาทั้งหมด (> 600 ตัวอักษรนอกช่อง Input) จะถูกป้องกัน
      if (selection.length > 600) {
        e.preventDefault();
      }
    };

    document.addEventListener("contextmenu", handleContextMenu, { capture: true });
    document.addEventListener("dragstart", handleDragStart, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    document.addEventListener("copy", handleCopy, { capture: true });

    return () => {
      document.removeEventListener("contextmenu", handleContextMenu, { capture: true });
      document.removeEventListener("dragstart", handleDragStart, { capture: true });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      document.removeEventListener("copy", handleCopy, { capture: true });
    };
  }, []);

  if (isAutomatedScraper) {
    return (
      <div className="fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-slate-950 p-6 text-center text-white select-none">
        <div className="max-w-md rounded-3xl border border-rose-500/40 bg-slate-900 p-8 shadow-2xl">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/20 text-3xl">
            🛡️
          </div>
          <h1 className="text-xl font-black text-white">
            ตรวจพบการเข้าถึงด้วยระบบอัตโนมัติ (Automated Scraper Blocked)
          </h1>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            ระบบไม่อนุญาตให้ใช้บอท เครื่องมือคัดลอกเว็บไซต์ หรือสกิลอัตโนมัติในการดึงข้อมูลและวิศวกรรมย้อนกลับ กรุณาเข้าใช้งานผ่านเว็บเบราว์เซอร์ปกติ
          </p>
        </div>
      </div>
    );
  }

  return null;
}
