// 📌 หน้าที่: กันหลายแท็บของบัญชีเดียวส่งซิงค์พร้อมกัน (SYSTEM-13)
// - เบราว์เซอร์: Web Locks API (ifAvailable — แท็บที่ไม่ได้ lock ข้ามรอบนี้) · ไม่มี API = lease ใน localStorage (หมดอายุ 30 วิ)
// - ถึงสองแท็บส่งพร้อมกันได้ server ก็กันทับด้วย version + mutation id (lock แค่ลดงานซ้ำ)
type LockFn = <T>(name: string, fn: () => Promise<T>) => Promise<{ ran: true; value: T } | { ran: false }>;

export function memoryLock(): LockFn {
  const held = new Set<string>();
  return async (name, fn) => {
    if (held.has(name)) return { ran: false };
    held.add(name);
    try {
      return { ran: true, value: await fn() };
    } finally {
      held.delete(name);
    }
  };
}

export function browserLock(): LockFn {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (locks?.request) {
    return async (name, fn) => {
      let out: { ran: true; value: Awaited<ReturnType<typeof fn>> } | { ran: false } = { ran: false };
      await locks.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        out = { ran: true, value: await fn() };
      });
      return out;
    };
  }
  const local = memoryLock();
  return async (name, fn) => {
    const key = `classplus:lock:${name}`;
    const me = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const cur = JSON.parse(window.localStorage.getItem(key) || "null") as { id: string; until: number } | null;
      if (cur && cur.until > Date.now()) return { ran: false };
      window.localStorage.setItem(key, JSON.stringify({ id: me, until: Date.now() + 30_000 }));
      if (JSON.parse(window.localStorage.getItem(key) || "null")?.id !== me) return { ran: false };
    } catch {
      return local(name, fn);
    }
    try {
      return await local(name, fn);
    } finally {
      try {
        if (JSON.parse(window.localStorage.getItem(key) || "null")?.id === me) window.localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
  };
}
