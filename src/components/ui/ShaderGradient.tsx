"use client";

import React, { Suspense } from "react";
import dynamic from "next/dynamic";

export interface ShaderGradientPreset {
  name: string;
  color1: string;
  color2: string;
  color3: string;
  type?: "plane" | "sphere" | "waterPlane";
  uSpeed?: number;
  uStrength?: number;
  uDensity?: number;
  uFrequency?: number;
  uAmplitude?: number;
  grain?: "on" | "off";
  brightness?: number;
}

export const SHADER_GRADIENT_PRESETS: Record<string, ShaderGradientPreset> = {
  sunset: {
    name: "Warm Sunset",
    color1: "#ff6b6b",
    color2: "#feca57",
    color3: "#ff9ff3",
    type: "waterPlane",
    uSpeed: 0.25,
    uStrength: 2.2,
    uDensity: 1.3,
    grain: "on",
    brightness: 1.1,
  },
  mintFresh: {
    name: "Mint Fresh",
    color1: "#10b981",
    color2: "#06b6d4",
    color3: "#3b82f6",
    type: "plane",
    uSpeed: 0.2,
    uStrength: 1.8,
    uDensity: 1.2,
    grain: "off",
    brightness: 1.2,
  },
  royalPurple: {
    name: "Royal Velvet",
    color1: "#8b5cf6",
    color2: "#ec4899",
    color3: "#3b82f6",
    type: "waterPlane",
    uSpeed: 0.3,
    uStrength: 2.0,
    uDensity: 1.4,
    grain: "on",
    brightness: 1.15,
  },
  classPlusWarm: {
    name: "Class+ Warm Golden",
    color1: "#f59e0b",
    color2: "#fbbf24",
    color3: "#fb7185",
    type: "plane",
    uSpeed: 0.18,
    uStrength: 1.5,
    uDensity: 1.1,
    grain: "off",
    brightness: 1.2,
  },
};

export interface ShaderGradientProps {
  type?: "plane" | "sphere" | "waterPlane";
  animate?: "on" | "off";
  uSpeed?: number;
  uStrength?: number;
  uDensity?: number;
  uFrequency?: number;
  uAmplitude?: number;
  color1?: string;
  color2?: string;
  color3?: string;
  grain?: "on" | "off";
  grainBlending?: number;
  brightness?: number;
  cAzimuthAngle?: number;
  cPolarAngle?: number;
  cDistance?: number;
  cameraZoom?: number;
  lightType?: "3d" | "env";
  envPreset?: "city" | "dawn" | "lobby";
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  preset?: keyof typeof SHADER_GRADIENT_PRESETS;
}

// Lazy load implementation to prevent SSR window/WebGL crashes
const DynamicShaderGradientImpl = dynamic(
  () => import("./ShaderGradientImpl").then((mod) => mod.ShaderGradientImpl),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 bg-gradient-to-br from-amber-100 via-rose-100 to-sky-100 animate-pulse" />
    ),
  }
);

export function ShaderGradient({
  preset,
  className = "w-full h-full",
  style,
  children,
  ...customProps
}: ShaderGradientProps) {
  const presetConfig = preset ? SHADER_GRADIENT_PRESETS[preset] : undefined;

  const resolvedProps = {
    color1: customProps.color1 ?? presetConfig?.color1 ?? "#ff7e5f",
    color2: customProps.color2 ?? presetConfig?.color2 ?? "#feb47b",
    color3: customProps.color3 ?? presetConfig?.color3 ?? "#86a8e7",
    type: customProps.type ?? presetConfig?.type ?? "waterPlane",
    uSpeed: customProps.uSpeed ?? presetConfig?.uSpeed ?? 0.25,
    uStrength: customProps.uStrength ?? presetConfig?.uStrength ?? 2.0,
    uDensity: customProps.uDensity ?? presetConfig?.uDensity ?? 1.2,
    uFrequency: customProps.uFrequency ?? presetConfig?.uFrequency ?? 0,
    uAmplitude: customProps.uAmplitude ?? presetConfig?.uAmplitude ?? 0,
    grain: customProps.grain ?? presetConfig?.grain ?? "on",
    brightness: customProps.brightness ?? presetConfig?.brightness ?? 1.2,
    ...customProps,
  };

  return (
    <div className={`relative overflow-hidden ${className}`} style={style}>
      <Suspense
        fallback={
          <div className="absolute inset-0 bg-gradient-to-br from-amber-100 via-rose-100 to-sky-100 animate-pulse" />
        }
      >
        <DynamicShaderGradientImpl {...resolvedProps} />
      </Suspense>

      {/* Optional Child Overlay Content */}
      {children && <div className="relative z-10 h-full w-full">{children}</div>}
    </div>
  );
}

export default ShaderGradient;
