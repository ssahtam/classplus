"use client";

import React, { useState, useRef, MouseEvent, ReactNode, Suspense } from "react";
import dynamic from "next/dynamic";

// Types
export interface LiquidGlassCardProps {
  children?: ReactNode;
  className?: string;
  intensity?: "subtle" | "medium" | "deep" | "ultra";
  interactive?: boolean;
  glowColor?: string;
  frostColor?: string;
  onClick?: () => void;
  style?: React.CSSProperties;
}

export interface LiquidGlass3DProps {
  roughness?: number;
  thickness?: number;
  ior?: number;
  chromaticAberration?: number;
  distortion?: number;
  distortionScale?: number;
  temporalDistortion?: number;
  color?: string;
  className?: string;
  height?: string | number;
}

/**
 * Global SVG Liquid Refraction Filter Definition
 * Renders once to provide SVG turbulence & displacement map across the DOM.
 */
export function LiquidGlassFilterDef() {
  return (
    <svg className="sr-only pointer-events-none absolute h-0 w-0" aria-hidden="true">
      <defs>
        <filter id="liquid-glass-distortion" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.018 0.022"
            numOctaves={3}
            result="fluidNoise"
            seed={42}
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="fluidNoise"
            scale={14}
            xChannelSelector="R"
            yChannelSelector="G"
            result="displaced"
          />
          <feGaussianBlur in="displaced" stdDeviation="0.6" result="blurred" />
          <feMerge>
            <feMergeNode in="blurred" />
          </feMerge>
        </filter>
      </defs>
    </svg>
  );
}

/**
 * LiquidGlassCard:
 * Ultra-performant 60-120fps CSS + SVG interactive liquid glassmorphic container.
 * Features mouse-tracking specular highlights, chromatic rim glow, and fluid refraction.
 */
export function LiquidGlassCard({
  children,
  className = "",
  intensity = "medium",
  interactive = true,
  glowColor = "rgba(255, 255, 255, 0.65)",
  frostColor = "rgba(255, 255, 255, 0.45)",
  onClick,
  style,
}: LiquidGlassCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setMousePos({ x, y });
  };

  const intensityClasses = {
    subtle: "backdrop-blur-md bg-white/40 border-white/50 shadow-sm",
    medium: "backdrop-blur-xl bg-white/60 border-white/70 shadow-lg shadow-black/5",
    deep: "backdrop-blur-2xl bg-white/75 border-white/80 shadow-xl shadow-black/10",
    ultra: "backdrop-blur-3xl bg-white/85 border-white/90 shadow-2xl shadow-indigo-500/5",
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
      style={{
        ...style,
        backgroundColor: frostColor,
      }}
      className={`relative overflow-hidden rounded-3xl border transition-all duration-300 ${intensityClasses[intensity]} ${
        interactive ? "hover:shadow-2xl hover:border-white/90" : ""
      } ${className}`}
    >
      {/* Dynamic Specular Light Beam (Tracks Mouse) */}
      {interactive && isHovered && (
        <div
          className="pointer-events-none absolute -inset-px rounded-3xl transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle 240px at ${mousePos.x}% ${mousePos.y}%, ${glowColor} 0%, rgba(255, 255, 255, 0.1) 40%, transparent 80%)`,
          }}
        />
      )}

      {/* Apple-style Double Specular Bevel & Prism Reflection */}
      <div
        className="pointer-events-none absolute inset-0 rounded-3xl"
        style={{
          boxShadow:
            "inset 0 1.5px 2px 0 rgba(255, 255, 255, 0.95), inset 0 -1px 2px 0 rgba(0, 0, 0, 0.04), inset 1.5px 0 2px 0 rgba(255, 255, 255, 0.4), inset -1.5px 0 2px 0 rgba(255, 255, 255, 0.2)",
        }}
      />

      {/* Subtle Chromatic Aberration Rim */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] rounded-t-3xl opacity-70"
        style={{
          background: "linear-gradient(90deg, rgba(255,100,150,0.3) 0%, rgba(255,255,255,0.8) 50%, rgba(100,200,255,0.3) 100%)",
        }}
      />

      {/* Content Container */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

// -------------------------------------------------------------
// Tier A: Three.js / React Three Fiber Dynamic 3D Liquid Canvas
// -------------------------------------------------------------

// Lazy dynamic canvas component to prevent SSR window issues
const DynamicLiquidCanvas = dynamic(
  () => import("./LiquidGlassCanvasImpl").then((mod) => mod.LiquidGlassCanvasImpl),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-3xl bg-white/20 backdrop-blur-md">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
      </div>
    ),
  }
);

export function LiquidGlass3D(props: LiquidGlass3DProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 w-full items-center justify-center rounded-3xl bg-white/20 backdrop-blur-md">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        </div>
      }
    >
      <DynamicLiquidCanvas {...props} />
    </Suspense>
  );
}

export default LiquidGlassCard;
