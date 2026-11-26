"use client";

// 📌 หน้าที่: เวทีมาสคอตเต้น 3D (วงล้อ/ระเบิดเวลา) — 2026-11-22 เปลี่ยนจากไฟล์ dance.fbx (4.8 MB, ตัวละครภายนอก)
// เป็นครู Class+ ปั้นด้วยโค้ด `lib/three/class-mascot-3d.ts` (ตัวเดียวกับรูป 2D: T01 ครูหญิง / T02 ครูชาย ตามที่ครูเลือกไว้)

import React, { useEffect, useRef, useState, useCallback, useSyncExternalStore } from "react";
import * as THREE from "three";
import { buildClassMascot3D, danceClassMascot, restClassMascot } from "@/lib/three/class-mascot-3d";
import { classKidDataUrl } from "@/lib/class-kid-avatar";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, Play, Pause } from "lucide-react";
import { sound } from "@/lib/sound";

export interface DancingMascot3DProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "fullscreen";
  autoPlay?: boolean;
  showSpeech?: boolean;
  speechText?: string;
  showControls?: boolean;
  onDanceCheer?: () => void;
}

const FUNNY_CHEER_LINES = [
  "วู้ฮู้! ยินดีด้วยน้าาาา! 💃🎉",
  "เต้นฉลองหน่อยเร้วววว โยว่ๆ! 🕺✨",
  "เก่งมากกกก ขอเสียงปรบมือหน่อยจ้า 👏🔥",
  "ตอบถูกแบบนี้ ครูขอเต้นโชว์เลย! 🥳💖",
  "สเต็ปนี้ยกให้เป็นคนเก่งประจำคาบ! 🌟🕺",
];

function releaseMeshes(root: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}

// มือถือ/แท็บเล็ตจอเล็ก หรือผู้ใช้ขอลดการเคลื่อนไหว → ใช้ตัวละคร 2D เด้งตามจังหวะแทน WebGL (ประหยัดแบต/เครื่องไม่ร้อน)
const LITE_QUERY = "(pointer: coarse) and (max-width: 1024px), (prefers-reduced-motion: reduce)";
function subscribeLite(cb: () => void) {
  const mq = window.matchMedia(LITE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const getLite = () => window.matchMedia(LITE_QUERY).matches;
const getReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ครูที่เลือกไว้ในห้องเรียน (T01 ครูหญิง / T02 ครูชาย)
function subscribeTeacher(cb: () => void) {
  window.addEventListener("teacher-mascot-changed", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("teacher-mascot-changed", cb);
    window.removeEventListener("storage", cb);
  };
}
function getTeacherId() {
  try {
    const saved = localStorage.getItem("teacher_selected_mascot_character") ?? localStorage.getItem("teacher_selected_shinchan_character");
    return saved === "T02" ? "T02" : "T01";
  } catch {
    return "T01";
  }
}

export function DancingMascot3D({
  className = "",
  size = "md",
  autoPlay = true,
  showSpeech = true,
  speechText,
  showControls = true,
  onDanceCheer,
}: DancingMascot3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [speed, setSpeed] = useState<number>(1.0);
  const [isLoading] = useState(false); // ตัวละครสร้างในเครื่องทันที ไม่มีไฟล์ให้รอโหลด
  const lite = useSyncExternalStore(subscribeLite, getLite, () => false);
  const reducedMotion = useSyncExternalStore(subscribeLite, getReducedMotion, () => false);
  const teacherId = useSyncExternalStore(subscribeTeacher, getTeacherId, () => "T01");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentQuote, setCurrentQuote] = useState(
    speechText || FUNNY_CHEER_LINES[0]
  );
  const [cheerBursts, setCheerBursts] = useState<{ id: number; text: string }[]>(
    []
  );

  // Three.js internal references
  const animRefs = useRef<{
    renderer?: THREE.WebGLRenderer;
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    model?: THREE.Group;

    frameId?: number;
  }>({});

  // Cycle funny quote on click
  const triggerCheer = useCallback(() => {
    sound.playPop();
    const nextQuote =
      speechText ||
      FUNNY_CHEER_LINES[Math.floor(Math.random() * FUNNY_CHEER_LINES.length)];
    setCurrentQuote(nextQuote);

    const burstId = Date.now();
    setCheerBursts((prev) => [
      ...prev.slice(-3),
      { id: burstId, text: nextQuote },
    ]);
    setTimeout(() => {
      setCheerBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 2000);

    onDanceCheer?.();
  }, [speechText, onDanceCheer]);

  const playback = useRef({ isPlaying, speed });
  useEffect(() => {
    playback.current = { isPlaying, speed };
  }, [isPlaying, speed]);

  const togglePlay = () => {
    sound.playTick();
    setIsPlaying(value => !value);
  };

  const toggleSpeed = () => {
    sound.playTick();
    setSpeed(value => value === 1 ? 1.5 : value === 1.5 ? 0.75 : 1);
  };

  useEffect(() => {
    if (speechText) {
      setCurrentQuote(speechText);
    }
  }, [speechText]);

  // Initialize Three.js scene and build the Class+ teacher
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (lite || !canvas || !container) return;

    const width = container.clientWidth || 320;
    const height = container.clientHeight || 360;

    // 1. Scene
    const scene = new THREE.Scene();
    scene.background = null; // transparent

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 1000);
    camera.position.set(0, 100, 310);
    camera.lookAt(0, 72, 0);

    // 3. Renderer with soft Clay tone & anti-aliasing
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: "default",
      });
    } catch {
      setLoadError("อุปกรณ์นี้แสดงตัวละคร 3D ไม่ได้");
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // 4. Clay Lighting (Warm ambient + golden key + soft teal rim light)
    const ambientLight = new THREE.AmbientLight(0xfff7ed, 1.35);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffedd5, 1.8);
    dirLight.position.set(60, 160, 100);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.bias = -0.001;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.0);
    rimLight.position.set(-60, 100, -80);
    scene.add(rimLight);

    const floorLight = new THREE.DirectionalLight(0xfef3c7, 0.5);
    floorLight.position.set(0, -30, 60);
    scene.add(floorLight);

    // 5. Soft Clay Floor Pedestal / Contact Shadow
    const podiumGeo = new THREE.CylinderGeometry(45, 52, 6, 48);
    const podiumMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.4,
      metalness: 0.05,
    });
    const podium = new THREE.Mesh(podiumGeo, podiumMat);
    podium.position.set(0, -3, 0);
    podium.receiveShadow = true;
    scene.add(podium);

    // Soft Shadow Ring under pedestal
    const shadowGeo = new THREE.RingGeometry(0, 65, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, -5.9, 0);
    scene.add(shadowMesh);

    // 6. Clock & Animation Mixer
    let lastFrame = performance.now();
    let danceTime = 0;
    animRefs.current = { renderer, scene, camera };

    // 7. ตัวละครครู Class+ (ครูที่เลือกไว้ในห้องเรียน)
    const rig = buildClassMascot3D(teacherId);
    restClassMascot(rig);
    scene.add(rig.root);
    animRefs.current.model = rig.root;
    canvas.dataset.mascotModel = teacherId;

    // 8. Render loop
    const render = () => {
      animRefs.current.frameId = requestAnimationFrame(render);
      const now = performance.now();
      const delta = Math.min((now - lastFrame) / 1000, 0.1);
      lastFrame = now;
      if (playback.current.isPlaying) {
        const step = delta * playback.current.speed;
        danceTime += step;
        danceClassMascot(rig, danceTime);
      }

      renderer.render(scene, camera);
    };

    render();

    // 9. Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newWidth = entry.contentRect.width;
        const newHeight = entry.contentRect.height;
        if (newWidth > 0 && newHeight > 0) {
          camera.aspect = newWidth / newHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(newWidth, newHeight);
        }
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (animRefs.current.frameId) {
        cancelAnimationFrame(animRefs.current.frameId);
      }
      releaseMeshes(scene);
      dirLight.shadow.dispose();
      renderer.dispose();
      animRefs.current = {};
      scene.clear();
    };
  }, [lite, teacherId]);

  // Dimension classes
  const sizeClasses = {
    sm: "h-48 w-44",
    md: "h-64 w-60 sm:h-72 sm:w-68",
    lg: "h-80 w-72 sm:h-96 sm:w-84",
    fullscreen: "h-full w-full min-h-[300px]",
  }[size];

  return (
    <div
      ref={containerRef}
      className={`relative select-none flex flex-col items-center justify-center ${sizeClasses} ${className}`}
    >
      {lite ? (
        /* มือถือ: ตัวละคร 2D เด้งตามจังหวะ (ไม่ใช้ WebGL) */
        <motion.img
          src={classKidDataUrl(teacherId, { reaction: isPlaying ? "delighted" : null })}
          alt="มาสคอตเต้น"
          data-mascot-model={teacherId}
          data-mascot-lite="true"
          draggable={false}
          onClick={triggerCheer}
          title="แตะที่ตัวละครเพื่อส่งเสียงเชียร์!"
          className="h-[78%] w-auto cursor-pointer object-contain"
          style={{ transformOrigin: "50% 100%" }}
          animate={
            isPlaying && !reducedMotion
              ? { y: [0, -9, 0], rotate: [-5, 5, -5], scaleY: [0.96, 1.03, 0.96] }
              : { y: 0, rotate: 0, scaleY: 1 }
          }
          transition={isPlaying && !reducedMotion ? { duration: 0.9 / speed, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
        />
      ) : (
        /* 3D Canvas */
        <canvas
          ref={canvasRef}
          role="img" aria-label="มาสคอตเต้นสามมิติ"
          className="h-full w-full touch-none cursor-pointer"
          onClick={triggerCheer}
          title="แตะที่ตัวละครเพื่อส่งเสียงเชียร์!"
        />
      )}

      {/* Floating Speech Bubble */}
      <AnimatePresence>
        {showSpeech && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={triggerCheer}
            className="absolute -top-3 z-30 max-w-[200px] cursor-pointer rounded-2xl border-2 border-amber-300 bg-white/95 px-3 py-1.5 text-center shadow-soft-md backdrop-blur-md transition-transform hover:scale-105 active:scale-95"
          >
            <p className="text-xs font-black text-slate-800 line-clamp-2">
              {currentQuote}
            </p>
            {/* Bubble Tail */}
            <div className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-amber-300 bg-white" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cheer Burst Floating Hearts/Sparkles */}
      <AnimatePresence>
        {cheerBursts.map((burst) => (
          <motion.div
            key={burst.id}
            initial={{ opacity: 1, y: 0, scale: 0.8 }}
            animate={{ opacity: 0, y: -45, scale: 1.2 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            className="pointer-events-none absolute -top-8 z-40 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-3 py-1 text-xs font-black text-white shadow-lg"
          >
            ✨ ฮูเร่! 💃
          </motion.div>
        ))}
      </AnimatePresence>

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-amber-50/80 backdrop-blur-xs">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-amber-500 border-t-transparent" />
          <p className="mt-2 text-xs font-bold text-amber-800 animate-pulse">
            กำลังเตรียมตัวละครเต้น 3D...
          </p>
        </div>
      )}

      {/* Error Fallback */}
      {loadError && !isLoading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-amber-50/90 p-4 text-center">
          <div className="h-12 w-12 rounded-2xl bg-amber-200/80 p-2">
            <img
              src="/icons/3d-clay/lion-trans.png"
              alt="Mascot"
              className="h-full w-full object-contain animate-bounce"
            />
          </div>
          <p className="mt-2 text-xs font-bold text-amber-900">
            มาสคอตเต้นฉลองพร้อมลุย! 🕺🎉
          </p>
        </div>
      )}

      {/* Mini 3D Clay Control Bar */}
      {showControls && !isLoading && !loadError && (
        <div className="absolute bottom-1 z-30 flex items-center gap-1.5 rounded-full border border-amber-200/80 bg-white/90 px-2 py-1 shadow-soft-sm backdrop-blur-md">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-amber-800 hover:bg-amber-200 active:scale-90 transition-transform"
            title={isPlaying ? "หยุดเต้นชั่วคราว" : "เต้นต่อเลย!"}
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleSpeed}
            className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-mono font-black text-orange-700 hover:bg-orange-100 active:scale-95 transition-transform tabular-nums"
            title="ปรับความเร็วการเต้น"
          >
            {speed}x
          </button>

          <button
            type="button"
            onClick={triggerCheer}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-rose-50 text-rose-600 hover:bg-rose-100 active:scale-90 transition-transform"
            title="ส่งเสียงเชียร์!"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
