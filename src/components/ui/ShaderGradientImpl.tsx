"use client";

import React from "react";
import { ShaderGradientCanvas, ShaderGradient as CoreShaderGradient } from "@shadergradient/react";
import type { ShaderGradientProps } from "./ShaderGradient";

export function ShaderGradientImpl({
  type = "waterPlane",
  animate = "on",
  uSpeed = 0.25,
  uStrength = 2.0,
  uDensity = 1.2,
  uFrequency = 0,
  uAmplitude = 0,
  color1 = "#ff7e5f",
  color2 = "#feb47b",
  color3 = "#86a8e7",
  grain = "on",
  grainBlending = 0.5,
  brightness = 1.2,
  cAzimuthAngle = 180,
  cPolarAngle = 90,
  cDistance = 3.6,
  cameraZoom = 1,
  lightType = "3d",
  envPreset = "city",
}: ShaderGradientProps) {
  return (
    <div className="absolute inset-0 h-full w-full pointer-events-none">
      <ShaderGradientCanvas
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
        pixelDensity={1}
        fov={45}
      >
        <CoreShaderGradient
          control="props"
          type={type}
          animate={animate}
          uSpeed={uSpeed}
          uStrength={uStrength}
          uDensity={uDensity}
          uFrequency={uFrequency}
          uAmplitude={uAmplitude}
          color1={color1}
          color2={color2}
          color3={color3}
          grain={grain}
          grainBlending={grainBlending}
          brightness={brightness}
          cAzimuthAngle={cAzimuthAngle}
          cPolarAngle={cPolarAngle}
          cDistance={cDistance}
          cameraZoom={cameraZoom}
          lightType={lightType}
          envPreset={envPreset}
          reflection={0.1}
          wireframe={false}
        />
      </ShaderGradientCanvas>
    </div>
  );
}
