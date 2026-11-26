"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { motion, AnimatePresence } from "framer-motion";
import { sound } from "@/lib/sound";
import { Sparkles, Loader2, AlertCircle, Camera, Pencil, Check } from "lucide-react";
import { TeacherProfileFrame } from "@/components/character/TeacherProfileFrame";
import { MascotSprite, preloadMascotSprites } from "@/components/classroom/MascotSprite";
import { calculateMascotDirection, type MascotReaction } from "@/lib/classroom-mascots";
import { HEAVY_TEACHER_MODELS } from "@/lib/features";

export type TeacherModelMode = "mascot" | "bust" | "full" | "photo";

export interface SimsTeacher3DProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  showSpeech?: boolean;
  showBadge?: boolean;
  showModelSelector?: boolean;
  defaultModelMode?: TeacherModelMode;
  teacherName?: string;
  initialGender?: "female" | "male";
  onModelSwitch?: (mode: TeacherModelMode) => void;
}

const TEACHER_QUOTES = [
  "สวัสดีค่ะคุณครู! ยินดีต้อนรับสู่ห้องเรียนคุณภาพระดับโปรนะคะ 🌸✨",
  "วันนี้พร้อมลุยคาบเรียนใหม่ 100% นักเรียนรอทำกิจกรรมสนุกๆ อยู่เลยค่ะ 📚",
  "วงล้อสุ่ม 3D และเครื่องมือทำเอกสารทางการ พร้อมใช้งานในคลิกเดียว 🎡",
  "ยินดีที่ได้ร่วมงานและช่วยเหลือคุณครูในทุกๆ วันนะคะ 💖",
  "ระบบสุ่มชื่อและแจกดาวห้องเรียน ออกแบบมาให้ครูไทยใช้ง่ายและรวดเร็วที่สุดค่ะ 🌟",
  "ขอให้คาบสอนวันนี้เต็มไปด้วยรอยยิ้มและความกระตือรือร้นของเด็กๆ นะคะ! 🌈",
];

const CHEER_MESSAGES = [
  "✨ +10 พลังใจคุณครูคนเก่ง!",
  "⭐ ขอให้สอนสนุก มีความสุขทั้งคาบนะคะ!",
  "💖 เป็นกำลังใจให้คุณครูเสมอนะคะ!",
  "🚀 นวัตกรรมห้องเรียนยุคใหม่!",
  "🎉 ยอดเยี่ยมที่สุดเลยค่ะคุณครู!",
];

export function SimsTeacher3D({
  className = "",
  size = "md",
  showSpeech = true,
  showBadge = false,
  showModelSelector = false,
  defaultModelMode = "mascot",
  teacherName = "สมศรี",
  initialGender = "female",
  onModelSwitch,
}: SimsTeacher3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // Model Mode Selection: "mascot", "bust", "full", or "photo" (ค่าเก่า "shinchan" แปลงเป็น "mascot")
  const [modelMode, setModelMode] = useState<TeacherModelMode>(defaultModelMode || "mascot");

  // ครูมาสคอต Class+: T01 (ครูเมย์ - หญิง), T02 (ครูบอส - ชาย)
  const [selectedTeacherId, setSelectedTeacherId] = useState<"T01" | "T02">(
    initialGender === "male" ? "T02" : "T01"
  );
  const [isMounted, setIsMounted] = useState<boolean>(false);

  const [mascotGazeDir, setMascotGazeDir] = useState<number>(4);
  const [mascotReaction, setMascotReaction] = useState<MascotReaction | null>(null);

  useEffect(() => {
    preloadMascotSprites(["T01", "T02"], true);
  }, []);

  // Listen to remote teacher switch events from Seating Chart, Profile Editor, etc.
  useEffect(() => {
    const handleRemoteChange = (e: Event) => {
      const custom = e as CustomEvent<{ teacherId?: "T01" | "T02"; gender?: "male" | "female" }>;
      if (custom.detail?.teacherId === "T01" || custom.detail?.teacherId === "T02") {
        setSelectedTeacherId(custom.detail.teacherId);
      } else if (custom.detail?.gender) {
        setSelectedTeacherId(custom.detail.gender === "male" ? "T02" : "T01");
      }
    };
    window.addEventListener("teacher-mascot-changed", handleRemoteChange);
    window.addEventListener("teacher-gender-changed", handleRemoteChange);
    return () => {
      window.removeEventListener("teacher-mascot-changed", handleRemoteChange);
      window.removeEventListener("teacher-gender-changed", handleRemoteChange);
    };
  }, []);

  useEffect(() => {
    if (initialGender) {
      setSelectedTeacherId(initialGender === "male" ? "T02" : "T01");
    }
  }, [initialGender]);

  useEffect(() => {
    setIsMounted(true);
    if (typeof window !== "undefined") {
      const savedChar = (localStorage.getItem("teacher_selected_mascot_character") ?? localStorage.getItem("teacher_selected_shinchan_character"));
      if (savedChar === "T01" || savedChar === "T02") {
        setSelectedTeacherId(savedChar);
      }
      const savedWelcome = localStorage.getItem("teacher_custom_welcome_message");
      if (savedWelcome) {
        setCustomWelcomeMessage(savedWelcome);
      }
      if (showModelSelector) {
        const saved = localStorage.getItem("teacher_avatar_model_selection");
        if (saved === "shinchan") setModelMode("mascot"); // ค่าเก่า
        else if ((saved === "bust" || saved === "full") && !HEAVY_TEACHER_MODELS) setModelMode("mascot"); // โมเดลหนักปิดอยู่
        else if (saved === "mascot" || saved === "bust" || saved === "full" || saved === "photo") {
          setModelMode(saved as TeacherModelMode);
        }
      }
    }
  }, [showModelSelector]);

  // ตามเมาส์ 9 ทิศ (ตา/หัวมาสคอต)
  useEffect(() => {
    if (modelMode !== "mascot") return;

    const handlePointerMove = (e: MouseEvent) => {
      if (!stageRef.current) return;
      const rect = stageRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height * 0.45;
      const dx = e.clientX - centerX;
      const dy = e.clientY - centerY;
      const dir = calculateMascotDirection(dx, dy, 45);
      setMascotGazeDir(dir);
    };

    window.addEventListener("mousemove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("mousemove", handlePointerMove);
  }, [modelMode]);

  const handleSwitchTeacherId = (id: "T01" | "T02") => {
    setSelectedTeacherId(id);
    if (typeof window !== "undefined") {
      localStorage.setItem("teacher_selected_mascot_character", id);
      try {
        const stored = localStorage.getItem("teacher_profile_v2");
        if (stored) {
          const parsed = JSON.parse(stored);
          parsed.gender = id === "T02" ? "male" : "female";
          parsed.politeParticle = id === "T02" ? "ครับ" : "ค่ะ";
          localStorage.setItem("teacher_profile_v2", JSON.stringify(parsed));
        }
      } catch {
        // ignore
      }
      window.dispatchEvent(
        new CustomEvent("teacher-mascot-changed", { detail: { teacherId: id } })
      );
      window.dispatchEvent(
        new CustomEvent("teacher-gender-changed", {
          detail: { gender: id === "T02" ? "male" : "female" },
        })
      );
      window.dispatchEvent(new Event("teacher-profile-updated"));
    }
    sound.playPop();
  };

  const handleMascotTeacherClick = () => {
    sound.playStarChime();
    setIsJumping(true);
    setTimeout(() => setIsJumping(false), 450);

    const reactionsList: MascotReaction[] = ["delighted", "starstruck", "sparkles", "surprised", "heart"];
    const nextReaction = reactionsList[Math.floor(Math.random() * reactionsList.length)];
    setMascotReaction(nextReaction);
    setTimeout(() => setMascotReaction(null), 2500);

    const msg = CHEER_MESSAGES[Math.floor(Math.random() * CHEER_MESSAGES.length)];
    const newPop = { id: Date.now(), text: msg };
    setCheerPops((prev) => [...prev.slice(-3), newPop]);
    setTimeout(() => {
      setCheerPops((prev) => prev.filter((p) => p.id !== newPop.id));
    }, 1800);
  };

  // Interaction & UI State
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [customWelcomeMessage, setCustomWelcomeMessage] = useState<string>("");
  const [isEditingWelcome, setIsEditingWelcome] = useState<boolean>(false);
  const [editInputMessage, setEditInputMessage] = useState<string>("");
  const [cheerPops, setCheerPops] = useState<{ id: number; text: string }[]>([]);
  const [isJumping, setIsJumping] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [glbLoadError, setGlbLoadError] = useState<string | null>(null);

  const loadRequestIdRef = useRef<number>(0);
  const isInitialMount = useRef<boolean>(true);

  // References for Three.js animation control
  const animRefs = useRef<{
    scene?: THREE.Scene;
    camera?: THREE.PerspectiveCamera;
    renderer?: THREE.WebGLRenderer;
    characterGroup?: THREE.Group;
    modelPivot?: THREE.Group;
    headBone?: THREE.Object3D;
    neckBone?: THREE.Object3D;
    spineBone?: THREE.Object3D;
    mixer?: THREE.AnimationMixer;
    actions?: { [key: string]: THREE.AnimationAction };
    baseY: number;
    jumpProgress: number;
    isJumpingAnim: boolean;
  }>({
    baseY: 0,
    jumpProgress: 0,
    isJumpingAnim: false,
  });

  // ─── Modular Avatar Model Loader (Bust vs Full Body) ───
  const loadAvatarModel = useCallback((mode: TeacherModelMode) => {
    const refs = animRefs.current;
    if (!refs.modelPivot) return;

    const currentReqId = ++loadRequestIdRef.current;

    // 1. Clear previous model & stop mixer
    if (refs.mixer) {
      refs.mixer.stopAllAction();
      refs.mixer.uncacheRoot(refs.mixer.getRoot());
      refs.mixer = undefined;
    }
    refs.actions = undefined;

    while (refs.modelPivot.children.length > 0) {
      const obj = refs.modelPivot.children[0];
      refs.modelPivot.remove(obj);
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry?.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => {
              m.map?.dispose();
              m.dispose();
            });
          } else if (child.material) {
            child.material.map?.dispose();
            child.material.dispose();
          }
        }
      });
    }

    if (mode === "photo" || mode === "mascot") {
      setIsLoading(false);
      setGlbLoadError(null);
      return;
    }

    setIsLoading(true);
    setLoadingProgress(0);
    setGlbLoadError(null);

    const modelPath =
      mode === "bust"
        ? "/models/thai-teacher-bust.glb?v=bust-v1"
        : "/models/thai-teacher.glb?v=relaxed-sides-v9";

    // Adjust camera for optimal model framing
    if (refs.camera) {
      if (mode === "bust") {
        refs.camera.position.set(0, 1.10, 2.60);
        refs.camera.lookAt(0, 0.98, 0);
      } else {
        refs.camera.position.set(0, 1.12, 2.68);
        refs.camera.lookAt(0, 1.00, 0);
      }
    }

    const loader = new GLTFLoader();
    loader.load(
      modelPath,
      (gltf) => {
        if (currentReqId !== loadRequestIdRef.current) return;

        const model = gltf.scene;

        // Rotate model so it faces forward towards camera (+Z)
        model.rotation.y = -Math.PI / 2;
        model.updateMatrixWorld(true);

        // Hide helper meshes (like Icosphere) and tune materials
        model.traverse((child) => {
          if (child.name === "Icosphere") {
            child.visible = false;
          }
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (child.material) {
              child.material.roughness = Math.max(0.42, child.material.roughness || 0.45);
              child.material.metalness = Math.min(0.20, child.material.metalness || 0.05);
              child.material.needsUpdate = true;
            }
          }
        });

        // Compute bounding box strictly on the visible teacher mesh
        const box = new THREE.Box3();
        model.traverse((child) => {
          if (child instanceof THREE.Mesh && child.visible && child.name !== "Icosphere") {
            box.expandByObject(child);
          }
        });

        const sizeVec = box.getSize(new THREE.Vector3());

        // Target height in scene space
        // Bust model (~0.98m tall) -> targetHeight 1.45 gives a majestic, beautifully framed portrait
        // Full model (~0.98m-1.6m tall) -> targetHeight 1.60
        const targetHeight = mode === "bust" ? 1.45 : 1.60;
        const scale = targetHeight / (sizeVec.y || 1);
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);

        // Recompute bounds after scale
        const scaledBox = new THREE.Box3();
        model.traverse((child) => {
          if (child instanceof THREE.Mesh && child.visible && child.name !== "Icosphere") {
            scaledBox.expandByObject(child);
          }
        });
        const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
        const scaledMin = scaledBox.min;

        // Center model horizontally and align base nicely above ground
        model.position.x = -scaledCenter.x;
        model.position.z = -scaledCenter.z;
        const modelY = mode === "bust" ? -scaledMin.y + 0.08 : -scaledMin.y + 0.06;
        model.position.y = modelY;
        refs.baseY = modelY;

        // Detect bones for animations
        let headBone: THREE.Object3D | undefined;
        let neckBone: THREE.Object3D | undefined;
        let spineBone: THREE.Object3D | undefined;

        model.traverse((child) => {
          if (child.name === "Head") headBone = child;
          if (child.name === "Neck") neckBone = child;
          if (child.name === "Spine") spineBone = child;
        });

        refs.headBone = headBone;
        refs.neckBone = neckBone;
        refs.spineBone = spineBone;

        // Initialize Animation Mixer & Clips if animations are available (Full body mode)
        if (gltf.animations && gltf.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(model);
          const actions: { [key: string]: THREE.AnimationAction } = {};

          gltf.animations.forEach((clip) => {
            const action = mixer.clipAction(clip);
            actions[clip.name] = action;
          });

          refs.mixer = mixer;
          refs.actions = actions;

          const wavingAction = actions["Waving"];
          const waiAction = actions["Greeting_Wai"];
          const idleAction = actions["Idle"];

          if (idleAction) {
            idleAction.setLoop(THREE.LoopRepeat, Infinity);
            idleAction.play();
          }

          // Play Waving animation on load to greet the teacher!
          const introAction = wavingAction || waiAction;
          if (introAction) {
            introAction.setLoop(THREE.LoopOnce, 1);
            introAction.clampWhenFinished = true;
            if (idleAction) idleAction.fadeOut(0.1);
            introAction.reset().fadeIn(0.25).play();

            mixer.addEventListener("finished", (e: unknown) => {
              const finishedEvent = e as { action: THREE.AnimationAction };
              if (finishedEvent.action === introAction && idleAction) {
                idleAction.reset().fadeIn(0.4).play();
                introAction.fadeOut(0.4);
              }
            });
          }
        }

        if (refs.modelPivot) {
          refs.modelPivot.add(model);
        }
        setIsLoading(false);
        setGlbLoadError(null);
      },
      (progress) => {
        if (currentReqId !== loadRequestIdRef.current) return;
        if (progress.total > 0) {
          const pct = Math.round((progress.loaded / progress.total) * 100);
          setLoadingProgress(pct);
        }
      },
      (err) => {
        if (currentReqId !== loadRequestIdRef.current) return;
        console.error("Failed to load GLB model:", err);
        setIsLoading(false);
        setGlbLoadError(`ไม่สามารถโหลดไฟล์ 3D ได้ กรุณาตรวจสอบไฟล์ ${modelPath}`);
      }
    );
  }, []);

  // ─── Main Three.js Scene Setup & Render Loop ───
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const width = 460;
    const height = 520;

    // 1. Scene & Transparent Renderer
    const scene = new THREE.Scene();

    // Camera positioned to frame the teacher gracefully
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
    camera.position.set(0, 1.10, 2.60);
    camera.lookAt(0, 0.98, 0);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    // 2. High-End Studio Lighting (Pixar/Cinematic Warm Aesthetics)
    const ambientLight = new THREE.AmbientLight(0xfff5ea, 1.4);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffaed, 2.4);
    keyLight.position.set(2.5, 4.2, 3.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0008;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 1.3);
    fillLight.position.set(-2.5, 2.2, 2.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xfef08a, 2.0);
    rimLight.position.set(0, 3.2, -2.8);
    scene.add(rimLight);

    const frontLight = new THREE.PointLight(0xffedd5, 0.8, 10);
    frontLight.position.set(0, 1.1, 2.2);
    scene.add(frontLight);

    // 3. Character Master Group & Model Pivot
    const characterGroup = new THREE.Group();
    scene.add(characterGroup);

    const modelPivot = new THREE.Group();
    characterGroup.add(modelPivot);

    // Floor Contact Shadow (Soft diffused ambient occlusion)
    const shadowGeo = new THREE.PlaneGeometry(1.6, 0.8);
    const canvasShadow = document.createElement("canvas");
    canvasShadow.width = 128;
    canvasShadow.height = 128;
    const shadowCtx = canvasShadow.getContext("2d")!;
    const grad = shadowCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, "rgba(25, 20, 15, 0.35)");
    grad.addColorStop(0.5, "rgba(25, 20, 15, 0.12)");
    grad.addColorStop(1, "rgba(25, 20, 15, 0)");
    shadowCtx.fillStyle = grad;
    shadowCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(canvasShadow);
    shadowTex.flipY = false;
    const shadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.02;
    characterGroup.add(shadowMesh);

    // Save references
    animRefs.current = {
      ...animRefs.current,
      scene,
      camera,
      renderer,
      characterGroup,
      modelPivot,
    };
    if (typeof window !== "undefined") {
      (window as unknown as { __simsRefs: unknown }).__simsRefs = animRefs.current;
    }

    // 4. Load Initial Model
    loadAvatarModel(modelMode);

    // 5. High-FPS Render Loop with Autonomous Life Engine & Natural Biology
    let frameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);

      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();
      const refs = animRefs.current;

      // 1. Advance Skeletal Animation Mixer
      if (refs.mixer) {
        refs.mixer.update(delta);
      }

      // Torso Gentle Respiration & Natural Posture
      if (refs.characterGroup && !refs.isJumpingAnim) {
        // Human respiration rhythm (~3.2s per breath cycle)
        const breathCycle = Math.sin(elapsed * 1.95);
        const breathHeight = breathCycle * 0.010;

        refs.characterGroup.position.y = breathHeight;
        refs.characterGroup.position.x = 0;
        refs.characterGroup.rotation.z = 0;

        // Subtle realistic chest expansion during inhalation
        if (refs.modelPivot) {
          const expansion = 1 + breathCycle * 0.004;
          refs.modelPivot.scale.set(
            1 - breathCycle * 0.002,
            expansion,
            1 + breathCycle * 0.002
          );
        }
      }

      // Jump Cheer Bounce
      if (refs.isJumpingAnim && refs.characterGroup) {
        refs.jumpProgress += delta * 3.5;
        const jumpY = Math.sin(refs.jumpProgress * Math.PI) * 0.22;
        refs.characterGroup.position.y = Math.max(0, jumpY);
        if (refs.jumpProgress >= 1.0) {
          refs.isJumpingAnim = false;
          refs.jumpProgress = 0;
          refs.characterGroup.position.y = 0;
        }
      }

      const gl = renderer.getContext();
      if (gl && gl.pixelStorei) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      }
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(frameId);
      if (modelPivot) {
        while (modelPivot.children.length > 0) {
          const obj = modelPivot.children[0];
          modelPivot.remove(obj);
          obj.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              child.geometry?.dispose();
              if (Array.isArray(child.material)) {
                child.material.forEach((m) => {
                  m.map?.dispose();
                  m.dispose();
                });
              } else if (child.material) {
                child.material.map?.dispose();
                child.material.dispose();
              }
            }
          });
        }
      }
      renderer.dispose();
    };
  }, []);

  // ─── Reactive Model Switcher Hook ───
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (animRefs.current.modelPivot) {
      loadAvatarModel(modelMode);
    }
  }, [modelMode, loadAvatarModel]);

  const handleSwitchModel = (newMode: TeacherModelMode) => {
    if (newMode === modelMode) return;
    sound.playPop();
    setModelMode(newMode);
    if (typeof window !== "undefined") {
      localStorage.setItem("teacher_avatar_model_selection", newMode);
    }
    onModelSwitch?.(newMode);
  };

  // Click on character to trigger greeting animation (Waving or Wai) & cheer
  const handleCharacterClick = () => {
    sound.playStarChime();
    const refs = animRefs.current;
    refs.isJumpingAnim = true;
    refs.jumpProgress = 0;
    setIsJumping(true);
    setTimeout(() => setIsJumping(false), 350);

    // Play Waving animation on click!
    if (refs.mixer && refs.actions) {
      const wavingAction = refs.actions["Waving"];
      const waiAction = refs.actions["Greeting_Wai"];
      const idleAction = refs.actions["Idle"];
      const targetAnim = wavingAction || waiAction;
      if (targetAnim) {
        targetAnim.setLoop(THREE.LoopOnce, 1);
        targetAnim.clampWhenFinished = true;
        if (idleAction) idleAction.fadeOut(0.2);
        targetAnim.reset().fadeIn(0.2).play();

        const onEnd = (e: unknown) => {
          const finished = e as { action: THREE.AnimationAction };
          if (finished.action === targetAnim && idleAction) {
            idleAction.reset().fadeIn(0.4).play();
            targetAnim.fadeOut(0.4);
            refs.mixer?.removeEventListener("finished", onEnd);
          }
        };
        refs.mixer.addEventListener("finished", onEnd);
      }
    }

    // Spawn floating cheer text
    const msg = CHEER_MESSAGES[Math.floor(Math.random() * CHEER_MESSAGES.length)];
    const newPop = { id: Date.now(), text: msg };
    setCheerPops((prev) => [...prev.slice(-3), newPop]);
    setTimeout(() => {
      setCheerPops((prev) => prev.filter((p) => p.id !== newPop.id));
    }, 1800);
  };

  const handleNextQuote = () => {
    sound.playPop();
    setQuoteIndex((prev) => (prev + 1) % TEACHER_QUOTES.length);
  };

  const sizeClasses = {
    sm: "w-[260px] h-[300px]",
    md: "w-[340px] h-[400px] sm:w-[400px] sm:h-[460px]",
    lg: "w-[420px] h-[480px]",
    xl: "w-[460px] h-[520px]",
  }[size];

  return (
    <div className={`relative flex flex-col items-center select-none ${className}`}>
      {/* Floating Speech Bubble (Editable by Teacher) */}
      {showSpeech && (
        <div className="relative mb-3 flex flex-col items-center">
          {isEditingWelcome ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-[290px] sm:max-w-[330px] rounded-2xl border-2 border-amber-400 bg-white/98 p-3 shadow-xl backdrop-blur-md z-30"
            >
              <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-amber-100 text-xs font-black text-amber-950">
                <span className="flex items-center gap-1.5">
                  <Pencil className="w-3.5 h-3.5 text-amber-600" />
                  แก้ไขข้อความต้อนรับ
                </span>
                {customWelcomeMessage && (
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.removeItem("teacher_custom_welcome_message");
                      setCustomWelcomeMessage("");
                      setEditInputMessage(
                        modelMode === "mascot" && selectedTeacherId === "T02"
                          ? TEACHER_QUOTES[quoteIndex].replace(/ค่ะ/g, "ครับ").replace(/นะคะ/g, "นะครับ")
                          : TEACHER_QUOTES[quoteIndex]
                      );
                      setIsEditingWelcome(false);
                      sound.playPop();
                    }}
                    className="text-[10px] text-amber-600 hover:text-amber-800 underline font-bold cursor-pointer"
                  >
                    คืนค่าเดิม
                  </button>
                )}
              </div>
              <textarea
                value={editInputMessage}
                onChange={(e) => setEditInputMessage(e.target.value)}
                rows={2}
                maxLength={140}
                placeholder="พิมพ์ข้อความต้อนรับของคุณครู..."
                className="w-full resize-none rounded-xl border border-amber-200 bg-amber-50/50 p-2 text-xs font-bold text-slate-800 focus:border-amber-400 focus:outline-none focus:bg-white"
                autoFocus
              />
              <div className="flex items-center justify-end gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingWelcome(false)}
                  className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = editInputMessage.trim();
                    if (trimmed) {
                      localStorage.setItem("teacher_custom_welcome_message", trimmed);
                      setCustomWelcomeMessage(trimmed);
                    }
                    setIsEditingWelcome(false);
                    sound.playStarChime();
                  }}
                  className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 text-xs font-black text-white shadow-xs hover:from-amber-600 hover:to-orange-600 cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  บันทึก
                </button>
              </div>
              <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-0 h-0 border-x-8 border-x-transparent border-t-8 border-t-amber-400" />
              <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-x-7 border-x-transparent border-t-7 border-t-white" />
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                suppressHydrationWarning
                key={isMounted && customWelcomeMessage ? "custom" : quoteIndex}
                initial={{ opacity: 0, y: 10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.95 }}
                transition={{ duration: 0.25 }}
                className="relative max-w-[280px] sm:max-w-[320px] rounded-2xl border-2 border-amber-300 bg-white/95 px-4 py-2.5 text-center shadow-lg backdrop-blur-md group"
              >
                <p
                  suppressHydrationWarning
                  onClick={() => {
                    if (!customWelcomeMessage) handleNextQuote();
                  }}
                  className={`font-playful text-sm sm:text-base font-medium text-amber-950 leading-relaxed pr-3 ${
                    !customWelcomeMessage ? "cursor-pointer" : ""
                  }`}
                  title={!customWelcomeMessage ? "คลิกเพื่อเปลี่ยนประโยคแนะนำ หรือคลิก ✏️ เพื่อพิมพ์เอง" : undefined}
                >
                  “{isMounted
                    ? (customWelcomeMessage || (
                        modelMode === "mascot" && selectedTeacherId === "T02"
                          ? TEACHER_QUOTES[quoteIndex].replace(/ค่ะ/g, "ครับ").replace(/นะคะ/g, "นะครับ")
                          : TEACHER_QUOTES[quoteIndex]
                      ))
                    : TEACHER_QUOTES[quoteIndex]}”
                </p>

                {/* Edit Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditInputMessage(
                      customWelcomeMessage || (
                        modelMode === "mascot" && selectedTeacherId === "T02"
                          ? TEACHER_QUOTES[quoteIndex].replace(/ค่ะ/g, "ครับ").replace(/นะคะ/g, "นะครับ")
                          : TEACHER_QUOTES[quoteIndex]
                      )
                    );
                    setIsEditingWelcome(true);
                  }}
                  className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-md border-2 border-white hover:bg-amber-300 hover:scale-110 transition cursor-pointer"
                  title="แก้ไขข้อความต้อนรับ"
                >
                  <Pencil className="w-3 h-3" />
                </button>

                <div className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-0 h-0 border-x-8 border-x-transparent border-t-8 border-t-amber-300" />
                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-0 h-0 border-x-7 border-x-transparent border-t-7 border-t-white" />
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      )}

      {/* Live Badge Indicator */}
      {showBadge && (
        <div className="mb-2 flex items-center gap-2 font-playful">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-950 shadow-2xs backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
            </span>
            <span>
              {modelMode === "mascot"
                ? "ผู้ช่วยครู มาสคอต Class+"
                : "ผู้ช่วยครู 3D ประจำห้องเรียน"}
            </span>
          </div>

          <div
            suppressHydrationWarning
            className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-white/90 px-2.5 py-0.5 text-xs font-bold text-amber-900 shadow-2xs"
          >
            <Sparkles className="w-3 h-3 text-amber-600" />
            <span suppressHydrationWarning>
              {modelMode === "mascot"
                ? isMounted && selectedTeacherId === "T02"
                  ? "ครูบอส (T02)"
                  : "ครูเมย์ (T01)"
                : "ครูฟ้าใส"}
            </span>
          </div>
        </div>
      )}

      {/* Avatar Mode Switcher Pill (มาสคอต / Bust 3D / Full 3D / Custom Photo Frame) */}
      {showModelSelector && (
        <div className="mb-2 flex flex-wrap items-center justify-center gap-1 rounded-2xl bg-amber-100/85 p-1 border border-amber-300/80 shadow-2xs backdrop-blur-md z-10">
          <button
            type="button"
            onClick={() => handleSwitchModel("mascot")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
              modelMode === "mascot"
                ? "bg-gradient-to-r from-amber-400 to-rose-400 text-white shadow-xs scale-102"
                : "text-amber-800 hover:text-amber-950 hover:bg-white/60"
            }`}
            title="มาสคอตครู Class+ หันตามเมาส์ได้"
          >
            <span className="text-xs">🎨</span>
            <span>มาสคอตครู</span>
          </button>
          {HEAVY_TEACHER_MODELS && (<>
          <button
            type="button"
            onClick={() => handleSwitchModel("bust")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
              modelMode === "bust"
                ? "bg-white text-amber-950 shadow-xs border border-amber-300 scale-102"
                : "text-amber-800 hover:text-amber-950 hover:bg-white/60"
            }`}
            title="โมเดลทรงผมเรียบเนียน ท่ากอดอก คมชัดพิเศษ"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
            <span>ท่ากอดอก (3D)</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchModel("full")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
              modelMode === "full"
                ? "bg-white text-amber-950 shadow-xs border border-amber-300 scale-102"
                : "text-amber-800 hover:text-amber-950 hover:bg-white/60"
            }`}
            title="โมเดลเต็มตัว พร้อมแอนิเมชันโบกมือทักทาย"
          >
            <span className="text-xs">🎬</span>
            <span>เต็มตัว (3D)</span>
          </button>
          </>)}
          <button
            type="button"
            onClick={() => handleSwitchModel("photo")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
              modelMode === "photo"
                ? "bg-white text-amber-950 shadow-xs border border-amber-300 scale-102"
                : "text-amber-800 hover:text-amber-950 hover:bg-white/60"
            }`}
            title="กรอบรูปโปรไฟล์จริงของคุณครู (เพิ่มรูปเองได้)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-600" />
            <span>กรอบรูปครู</span>
          </button>
        </div>
      )}

      {/* GLB Error Alert */}
      {glbLoadError && modelMode !== "photo" && modelMode !== "mascot" && (
        <div className="mb-2 text-[11px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full flex items-center gap-1">
          <AlertCircle className="w-3.5 h-3.5" />
          {glbLoadError}
        </div>
      )}

      {/* Teacher Mascot Stage */}
      {modelMode === "mascot" && (
        <div
          ref={stageRef}
          className="relative flex flex-col items-center justify-center my-auto z-10 select-none"
        >
          {/* Quick Teacher Toggle Pill - Gender Symbols: ♀ หญิง / ♂ ชาย */}
          <div
            suppressHydrationWarning
            onClick={(e) => e.stopPropagation()}
            className="mb-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 p-1 border-2 border-amber-300 shadow-xs backdrop-blur-md z-20"
          >
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => handleSwitchTeacherId("T01")}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer ${
                (isMounted ? selectedTeacherId : initialGender === "male" ? "T02" : "T01") === "T01"
                  ? "bg-gradient-to-r from-pink-500 to-rose-500 text-white shadow-xs scale-102"
                  : "text-slate-600 hover:text-slate-900 hover:bg-pink-50"
              }`}
              title="คุณครูผู้หญิง (♀ หญิง)"
            >
              <span className="text-sm font-bold">♀</span>
              <span>หญิง</span>
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => handleSwitchTeacherId("T02")}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer ${
                (isMounted ? selectedTeacherId : initialGender === "male" ? "T02" : "T01") === "T02"
                  ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-xs scale-102"
                  : "text-slate-600 hover:text-slate-900 hover:bg-sky-50"
              }`}
              title="คุณครูผู้ชาย (♂ ชาย)"
            >
              <span className="text-sm font-bold">♂</span>
              <span>ชาย</span>
            </button>
          </div>

          {/* Interactive Mascot Circular Podium */}
          <div className="relative flex items-center justify-center my-1 pointer-events-none">
            {/* Ambient Animated Glow Aura */}
            <div className="absolute inset-0 -m-4 rounded-full bg-gradient-to-tr from-amber-300/40 via-orange-300/25 to-pink-300/25 blur-2xl animate-pulse pointer-events-none" />

            {/* Outer Golden Ring Frame */}
            <div
              className={`relative ${
                size === "sm"
                  ? "w-[210px] h-[210px]"
                  : size === "lg"
                  ? "w-[290px] h-[290px] sm:w-[320px] sm:h-[320px]"
                  : size === "xl"
                  ? "w-[320px] h-[320px] sm:w-[350px] sm:h-[350px]"
                  : "w-[250px] h-[250px] sm:w-[270px] sm:h-[270px]"
              } rounded-full p-1.5 bg-gradient-to-b from-amber-200 via-amber-300 to-amber-400 shadow-2xl shadow-amber-500/20 ring-4 ring-amber-300/60 flex items-center justify-center`}
            >
              {/* Inner Masked Avatar Stage with Overflow Hidden */}
              <div className="relative w-full h-full rounded-full overflow-hidden bg-gradient-to-b from-amber-100/90 via-orange-50/70 to-rose-100/90 flex items-end justify-center">
                {/* Soft radial light highlight in background */}
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,0.85)_0%,transparent_65%)] pointer-events-none" />

                {/* Animated Teacher Avatar */}
                <motion.div
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                  className="flex items-end justify-center pb-0"
                >
                  <MascotSprite
                    id={selectedTeacherId}
                    direction={mascotGazeDir}
                    reaction={null}
                    size={
                      size === "sm"
                        ? 190
                        : size === "lg"
                        ? 270
                        : size === "xl"
                        ? 300
                        : 235
                    }
                    className="drop-shadow-[0_8px_16px_rgba(217,119,6,0.22)] transition-all"
                  />
                </motion.div>
              </div>
            </div>

            {/* Floor Contact Shadow */}
            <div className="absolute -bottom-3 w-48 h-5 rounded-full bg-amber-950/15 blur-md pointer-events-none" />
          </div>
        </div>
      )}

      {/* Custom Photo Frame Stage */}
      {modelMode === "photo" && (
        <TeacherProfileFrame
          size={size}
          teacherName={teacherName}
          className="my-auto z-10"
        />
      )}

      {/* Main 3D Canvas Stage (Hidden when photo or mascot mode is active to preserve WebGL context) */}
      <div
        className={`${
          modelMode === "photo" || modelMode === "mascot"
            ? "hidden"
            : "relative flex items-center justify-center select-none"
        } ${sizeClasses}`}
      >
        {/* Loading Spinner with Progress */}
        {isLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-amber-50/60 backdrop-blur-xs z-20">
            <Loader2 className="w-8 h-8 text-amber-600 animate-spin mb-2" />
            <span className="text-xs font-black text-amber-900">กำลังโหลดโมเดล 3D...</span>
            {loadingProgress > 0 && (
              <span className="text-[11px] font-bold text-amber-700 mt-1">{loadingProgress}%</span>
            )}
          </div>
        )}

        <canvas ref={canvasRef} className="w-full h-full pointer-events-auto" />

        {/* Floating Cheer Particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {cheerPops.map((pop) => (
            <motion.div
              key={pop.id}
              initial={{ opacity: 1, y: 120, scale: 0.8 }}
              animate={{ opacity: 0, y: -20, scale: 1.15 }}
              transition={{ duration: 1.6, ease: "easeOut" }}
              className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-400 via-rose-500 to-pink-500 px-3.5 py-1 text-xs font-black text-white shadow-xl shadow-rose-500/30"
            >
              {pop.text}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default SimsTeacher3D;
