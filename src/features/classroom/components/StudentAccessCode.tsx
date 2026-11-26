"use client";

import { useEffect, useRef, useState } from "react";

type Props = { roomId: string; pin: string; studentId: string; name: string };

export function StudentAccessCode({ roomId, pin: initialPin, studentId, name }: Props) {
  const [available, setAvailable] = useState(false);
  const [pin, setPin] = useState(initialPin);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [code, setCode] = useState("");
  const sending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/student/access-code?room=" + encodeURIComponent(roomId), { signal: controller.signal, cache: "no-store" })
      .then(async res => {
        if (!res.ok) return;
        const data = await res.json();
        if (!controller.signal.aborted && data.enabled === true) {
          setPin(data.pin ?? initialPin);
          setAvailable(true);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [roomId, initialPin]);

  async function issue() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/student/access-code", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId, studentId, pin }) });
      if (!res.ok) {
        setMessage(res.status === 409 ? "PIN ห้องเปลี่ยนแล้ว ปิดบัตรนักเรียนแล้วเปิดใหม่เพื่อใช้ PIN ล่าสุด" :
          res.status === 401 || res.status === 403 ? "กรุณาตรวจบัญชีครูและห้องที่เลือก" :
          "ยังยืนยันการออกรหัสไม่ได้ หากลองใหม่ให้ใช้รหัสที่แสดงครั้งล่าสุด");
        return;
      }
      const result = await res.json();
      if (result.pin !== pin || !/^[0-9A-F]{4}(?:-[0-9A-F]{4}){2}$/.test(result.code)) throw new Error();
      setCode(result.code);
    } catch {
      setMessage("ยังยืนยันการออกรหัสไม่ได้ หากลองใหม่ให้ใช้รหัสที่แสดงครั้งล่าสุด");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (!available) return null;
  if (!open) return <button type="button" className="mt-2 rounded-lg border px-3 py-2 text-sm" onClick={() => setOpen(true)}>รหัสเข้าห้องของนักเรียน</button>;
  return <section aria-label="รหัสเข้าห้องของนักเรียน" className="mt-3 space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-900">
    <p className="font-bold">{name} · PIN ห้อง {pin}</p>
    {code ? <p>รหัสส่วนตัว <strong className="select-all font-mono tracking-widest">{code}</strong></p> :
      <p>เมื่อออกรหัสใหม่ รหัสเดิมจะหมดอายุและนักเรียนต้องเข้าใหม่ทุกเครื่อง</p>}
    {message && <p role="alert">{message}</p>}
    {code && <a href="/student/homework" className="block underline" target="_blank" rel="noreferrer">หน้าการบ้านสำหรับนักเรียน</a>}
    <div className="flex justify-center gap-2">
      {!code && <button type="button" disabled={busy} onClick={issue} className="rounded-lg bg-slate-900 px-3 py-2 text-white">{busy ? "กำลังออกรหัส…" : "ยืนยันออกรหัส"}</button>}
      <button type="button" disabled={busy} className="rounded-lg border px-3 py-2" onClick={() => { setOpen(false); setCode(""); setMessage(""); }}>{code ? "ซ่อนรหัส" : "ยกเลิก"}</button>
    </div>
  </section>;
}
