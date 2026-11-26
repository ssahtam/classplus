"use client";
// 📌 หน้าที่: แอดมินตรวจสลิปโอนเงินที่ระบบตรวจยอดอัตโนมัติไม่ได้ (ไม่มี SlipOK) แล้วอนุมัติ/ปฏิเสธ
// อนุมัติ = server ออก License Key ให้คำสั่งซื้อนั้น; ครูกด "ตรวจสอบสถานะ" ในหน้าชำระเงินเพื่อรับคีย์
import React, { useCallback, useEffect, useState } from "react";

interface PendingOrder {
  orderId: string;
  userEmail: string | null;
  customerName: string;
  tier: string;
  amount: number;
  planName: string;
  transRef: string;
  status: "pending" | "approved" | "rejected";
  licenseKey?: string;
  createdAt: string;
  slipDataUrl?: string;
}

async function callPayment(body: Record<string, unknown>) {
  const res = await fetch("/api/payment", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export function PendingSlipReviewPanel() {
  const [orders, setOrders] = useState<PendingOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const applyList = useCallback((data: { ok?: boolean; orders?: PendingOrder[]; message?: string; error?: string }) => {
    if (data.ok) {
      setOrders(data.orders || []);
      setError(null);
    } else setError(data.message || data.error || "โหลดรายการไม่สำเร็จ");
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      applyList(await callPayment({ action: "list_pending_slips" }));
    } catch {
      setError("เชื่อมต่อระบบไม่ได้");
    } finally {
      setLoading(false);
    }
  }, [applyList]);

  useEffect(() => {
    let alive = true;
    callPayment({ action: "list_pending_slips" })
      .then((data) => alive && applyList(data))
      .catch(() => alive && setError("เชื่อมต่อระบบไม่ได้"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [applyList]);

  const review = async (orderId: string, decision: "approve" | "reject") => {
    setBusyId(orderId);
    try {
      const data = await callPayment({ action: "review_pending_slip", orderId, decision });
      if (!data.ok) setError(data.message || data.error || "บันทึกผลไม่สำเร็จ");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const pending = orders.filter((o) => o.status === "pending");

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="pending-slip-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="pending-slip-title" className="text-base font-black text-slate-900">
            สลิปรอตรวจ ({pending.length})
          </h2>
          <p className="text-xs font-semibold text-slate-500">
            ระบบยังไม่ได้ตั้งค่า SlipOK จึงตรวจยอดอัตโนมัติไม่ได้ — ตรวจยอดและบัญชีผู้รับในแอปธนาคารก่อนกดอนุมัติ
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          {loading ? "กำลังโหลด..." : "รีเฟรช"}
        </button>
      </div>

      {error && <p className="mt-3 rounded-lg bg-rose-50 p-2 text-xs font-bold text-rose-700">{error}</p>}

      {orders.length === 0 ? (
        <p className="mt-4 text-xs font-semibold text-slate-500">ยังไม่มีสลิปที่รอตรวจ</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {orders.map((o) => (
            <li key={o.orderId} className="flex flex-wrap items-start gap-4 rounded-xl border border-slate-200 p-3">
              {o.slipDataUrl && (
                <a href={o.slipDataUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={o.slipDataUrl} alt={`สลิป ${o.orderId}`} className="h-28 w-20 rounded-lg border border-slate-200 object-cover" />
                </a>
              )}
              <div className="min-w-0 flex-1 space-y-0.5 text-xs text-slate-700">
                <p className="font-black text-slate-900">{o.orderId} · {o.planName}</p>
                <p className="tabular-nums">ยอดที่ต้องได้รับ: <b>{o.amount.toLocaleString("th-TH")} บาท</b> · Tier {o.tier}</p>
                <p>ผู้ซื้อ: {o.customerName}{o.userEmail ? ` (${o.userEmail})` : ""}</p>
                <p className="break-all text-slate-500">อ้างอิงสลิป: {o.transRef}</p>
                <p className="text-slate-500">ส่งเมื่อ {new Date(o.createdAt).toLocaleString("th-TH")}</p>
                {o.status !== "pending" && (
                  <p className={o.status === "approved" ? "font-bold text-emerald-700" : "font-bold text-rose-700"}>
                    {o.status === "approved" ? `อนุมัติแล้ว · ${o.licenseKey}` : "ปฏิเสธแล้ว"}
                  </p>
                )}
              </div>
              {o.status === "pending" && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busyId === o.orderId}
                    onClick={() => void review(o.orderId, "approve")}
                    className="min-h-[40px] rounded-xl bg-emerald-600 px-4 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    อนุมัติ + ออกคีย์
                  </button>
                  <button
                    type="button"
                    disabled={busyId === o.orderId}
                    onClick={() => void review(o.orderId, "reject")}
                    className="min-h-[40px] rounded-xl border border-rose-300 bg-white px-4 text-xs font-black text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    ปฏิเสธ
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
