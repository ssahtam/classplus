// Usage: npx tsx --test src/lib/room-context/location-search.test.ts
// SYSTEM-5A: ผู้ฟัง URL ของหน้าเดิม — ส่งต่อ argument เดิม (history.state ของ Next), แจ้งเมื่อ push/replace/popstate
import { test } from "node:test";
import assert from "node:assert/strict";
import { subscribeLocationSearch } from "./location-search";

type Call = { method: string; args: unknown[] };
const calls: Call[] = [];
const popListeners: Array<() => void> = [];
const fakeWindow = {
  location: { search: "?room=a1" },
  history: {
    state: { __NA: true, tree: "next-internal" } as unknown,
    pushState(...args: unknown[]) {
      calls.push({ method: "pushState", args });
      fakeWindow.location.search = new URL(String(args[2]), "http://x").search;
    },
    replaceState(...args: unknown[]) {
      calls.push({ method: "replaceState", args });
      fakeWindow.location.search = new URL(String(args[2]), "http://x").search;
    },
  },
  addEventListener(type: string, fn: () => void) {
    if (type === "popstate") popListeners.push(fn);
  },
};
(globalThis as unknown as { window: unknown }).window = fakeWindow;

// ติดตั้งแบบ lazy ตอน subscribe ครั้งแรก — fake window ด้านบนพร้อมก่อนแล้ว
const tick = () => new Promise((r) => setTimeout(r, 0));

test("pushState/replaceState: argument เดิมถูกส่งต่อครบ (history.state ของ Next ไม่ถูกแก้) และผู้ฟังได้รับแจ้ง", async () => {
  let notified = 0;
  const off = subscribeLocationSearch(() => notified++);
  const nextState = fakeWindow.history.state;
  fakeWindow.history.pushState(nextState, "", "/dashboard/gradebook?room=a2");
  await tick();
  assert.equal(notified, 1);
  assert.equal(calls.at(-1)!.args[0], nextState, "same state object");
  assert.equal(fakeWindow.location.search, "?room=a2");
  fakeWindow.history.replaceState(nextState, "", "/dashboard/gradebook?room=a1");
  await tick();
  assert.equal(notified, 2);
  off();
});

test("popstate (Back/Forward) แจ้งผู้ฟัง · หลายครั้งใน tick เดียวรวมเป็นครั้งเดียว · ยกเลิกแล้วไม่ถูกเรียก", async () => {
  let notified = 0;
  const off = subscribeLocationSearch(() => notified++);
  for (const fn of popListeners) fn();
  fakeWindow.history.pushState(null, "", "/x?room=b");
  await tick();
  assert.equal(notified, 1);
  off();
  for (const fn of popListeners) fn();
  await tick();
  assert.equal(notified, 1);
});

test("ติดตั้งครั้งเดียว: subscribe ซ้ำไม่ห่อ history ซ้อน", async () => {
  const before = fakeWindow.history.pushState;
  const off1 = subscribeLocationSearch(() => {});
  const off2 = subscribeLocationSearch(() => {});
  assert.equal(fakeWindow.history.pushState, before);
  assert.equal(popListeners.length, 1);
  off1();
  off2();
});
