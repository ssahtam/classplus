"use client";

import type { ReactNode } from "react";
import { ClassPlusLogoMark } from "@/components/brand/ClassPlusLogo";

export function AuthPageShell({
  children,
  wide = false,
}: {
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden bg-mesh-teacher px-4 py-10 sm:px-6">
      <div className="pointer-events-none absolute -left-28 -top-32 h-96 w-96 rounded-full bg-[#d9f3df]/80 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[30rem] w-[30rem] rounded-full bg-[#ffe1c7]/70 blur-3xl" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70 blur-3xl" />
      <section
        className={`login-card relative z-10 w-full overflow-hidden rounded-[2rem] border border-white/90 bg-white/95 p-7 shadow-[0_24px_80px_-28px_rgba(71,85,61,0.28)] backdrop-blur sm:p-10 ${
          wide ? "max-w-2xl" : "max-w-md"
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-[#f8cb69] via-[#8ed0a0] to-[#8cc9d8]" />
        {children}
      </section>
    </main>
  );
}

export function AuthPageHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-8 text-center">
      <div className="mx-auto mb-4 flex justify-center">
        <ClassPlusLogoMark size={64} />
      </div>
      <p className="mb-1.5 text-sm font-black tracking-wide text-slate-900">
        Class<span className="text-emerald-600">+</span> • ระบบปฏิบัติการห้องเรียนยุคใหม่
      </p>
      <h1 className="text-3xl font-bold tracking-tight text-[#334b3a] sm:text-[2.1rem]">
        {title}
      </h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#788477]">
        {description}
      </p>
    </header>
  );
}

export const authInputClassName =
  "w-full rounded-2xl border border-[#e4e9df] bg-[#fcfdfb] px-4 py-3.5 text-[#334b3a] outline-none transition placeholder:text-[#b0b9ae] focus:border-[#8fc69a] focus:bg-white focus:ring-4 focus:ring-[#dff1e1]";

export const authButtonClassName =
  "w-full rounded-2xl bg-[#64ad78] px-5 py-4 font-bold text-white shadow-[0_10px_24px_-10px_rgba(62,139,81,0.8)] transition duration-200 hover:-translate-y-0.5 hover:bg-[#539c68] hover:shadow-[0_14px_28px_-12px_rgba(62,139,81,0.85)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#c4e8cb] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0";

export const authLinkClassName =
  "font-bold text-[#4e9562] transition hover:text-[#347848] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a8d5b0]";
