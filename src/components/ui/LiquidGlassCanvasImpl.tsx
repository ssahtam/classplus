"use client";

import React, { useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { MeshTransmissionMaterial, RoundedBox, Float } from "@react-three/drei";
import * as THREE from "three";
import type { LiquidGlass3DProps } from "./LiquidGlass";

function GlassSlabMesh({
  roughness = 0.06,
  thickness = 1.2,
  ior = 1.5,
  chromaticAberration = 0.08,
  distortion = 0.3,
  distortionScale = 0.4,
  temporalDistortion = 0.15,
  color = "#ffffff",
}: Omit<LiquidGlass3DProps, "className" | "height">) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    // Interactive mouse tilt dampening
    const targetRotX = (state.pointer.y * Math.PI) / 10;
    const targetRotY = (state.pointer.x * Math.PI) / 10;
    meshRef.current.rotation.x = THREE.MathUtils.damp(meshRef.current.rotation.x, targetRotX, 4, delta);
    meshRef.current.rotation.y = THREE.MathUtils.damp(meshRef.current.rotation.y, targetRotY, 4, delta);
  });

  return (
    <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.4}>
      <RoundedBox ref={meshRef} args={[3.4, 2.2, 0.4]} radius={0.25} smoothness={4}>
        <MeshTransmissionMaterial
          backside
          samples={8}
          resolution={512}
          transmission={0.96}
          roughness={roughness}
          thickness={thickness}
          ior={ior}
          chromaticAberration={chromaticAberration}
          anisotropy={0.15}
          distortion={distortion}
          distortionScale={distortionScale}
          temporalDistortion={temporalDistortion}
          color={color}
          attenuationDistance={0.6}
          attenuationColor="#ffffff"
        />
      </RoundedBox>
    </Float>
  );
}

// Background colorful geometry to showcase the refraction & dispersion
function RefractionBackdrop() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.z += delta * 0.15;
    }
  });

  return (
    <group ref={groupRef} position={[0, 0, -1]}>
      {/* Pastel colorful spheres and torus */}
      <mesh position={[-1.2, 0.6, 0]}>
        <sphereGeometry args={[0.6, 32, 32]} />
        <meshStandardMaterial color="#f472b6" roughness={0.2} metalness={0.1} />
      </mesh>
      <mesh position={[1.3, -0.5, 0]}>
        <sphereGeometry args={[0.7, 32, 32]} />
        <meshStandardMaterial color="#60a5fa" roughness={0.2} metalness={0.1} />
      </mesh>
      <mesh position={[0.2, 0.8, -0.2]}>
        <torusGeometry args={[0.5, 0.2, 16, 32]} />
        <meshStandardMaterial color="#34d399" roughness={0.2} metalness={0.1} />
      </mesh>
      <mesh position={[-0.4, -0.9, -0.1]}>
        <sphereGeometry args={[0.5, 32, 32]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.2} metalness={0.1} />
      </mesh>
    </group>
  );
}

export function LiquidGlassCanvasImpl({
  roughness,
  thickness,
  ior,
  chromaticAberration,
  distortion,
  distortionScale,
  temporalDistortion,
  color,
  className = "w-full h-80",
  height,
}: LiquidGlass3DProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-3xl ${className}`}
      style={height ? { height } : undefined}
    >
      <Canvas
        camera={{ position: [0, 0, 4.5], fov: 45 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <ambientLight intensity={1.2} />
        <directionalLight position={[4, 5, 4]} intensity={2.0} />
        <directionalLight position={[-4, -3, -2]} intensity={0.8} color="#93c5fd" />

        {/* Refracted background shapes */}
        <RefractionBackdrop />

        {/* The Liquid Glass Slab */}
        <GlassSlabMesh
          roughness={roughness}
          thickness={thickness}
          ior={ior}
          chromaticAberration={chromaticAberration}
          distortion={distortion}
          distortionScale={distortionScale}
          temporalDistortion={temporalDistortion}
          color={color}
        />
      </Canvas>
    </div>
  );
}
