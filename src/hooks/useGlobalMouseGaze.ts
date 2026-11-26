"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { calculateMascotDirection, type MascotReaction } from "@/lib/classroom-mascots";

interface PointerCoords {
  x: number;
  y: number;
}

// Global shared state to avoid multiple window listeners
type GazeListener = (target: PointerCoords | null) => void;
const listeners = new Set<GazeListener>();

let globalPointer: PointerCoords | null = null;
let globalFocusTarget: PointerCoords | null = null;
let rafId: number | null = null;
let isInitialized = false;

function notifyListeners() {
  const activeTarget = globalFocusTarget || globalPointer;
  listeners.forEach((listener) => listener(activeTarget));
  rafId = null;
}

function handlePointerMove(e: PointerEvent) {
  globalPointer = { x: e.clientX, y: e.clientY };
  if (!rafId) {
    rafId = requestAnimationFrame(notifyListeners);
  }
}

function handlePointerLeave() {
  globalPointer = null;
  if (!rafId) {
    rafId = requestAnimationFrame(notifyListeners);
  }
}

function initGlobalPointerTracking() {
  if (isInitialized || typeof window === "undefined") return;
  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerleave", handlePointerLeave, { passive: true });
  isInitialized = true;
}

/**
 * Set an explicit global focus target (e.g. active speaker or picked student).
 * When active, all students turn their heads to look at this position!
 */
export function setGlobalGazeFocus(target: PointerCoords | null) {
  globalFocusTarget = target;
  if (!rafId) {
    rafId = requestAnimationFrame(notifyListeners);
  }
}

export interface UseMascotGazeOptions {
  threshold?: number;
  proximityDistance?: number;
  defaultDirection?: number;
}

export interface UseMascotGazeResult {
  direction: number; // 0..8
  normX: number; // -1 (left) to 1 (right)
  normY: number; // -1 (up) to 1 (down)
  distance: number;
  isNearby: boolean;
  angleDeg: number;
  reaction: MascotReaction | null;
}

/**
 * Hook to make any mascot card or avatar track mouse cursor across the entire screen
 */
export function useMascotGaze(
  elementRef: React.RefObject<HTMLElement | null>,
  options: UseMascotGazeOptions = {}
): UseMascotGazeResult {
  const { threshold = 60, proximityDistance = 120, defaultDirection = 4 } = options;

  const [state, setState] = useState<UseMascotGazeResult>({
    direction: defaultDirection,
    normX: 0,
    normY: 0,
    distance: 9999,
    isNearby: false,
    angleDeg: 0,
    reaction: null,
  });

  const lastReactionTime = useRef<number>(0);

  const updateGaze = useCallback(
    (target: PointerCoords | null) => {
      const el = elementRef.current;
      if (!el) return;

      if (!target) {
        setState((prev) =>
          prev.direction === defaultDirection && prev.normX === 0 && prev.normY === 0
            ? prev
            : {
                direction: defaultDirection,
                normX: 0,
                normY: 0,
                distance: 9999,
                isNearby: false,
                angleDeg: 0,
                reaction: null,
              }
        );
        return;
      }

      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = target.x - centerX;
      const dy = target.y - centerY;
      const dist = Math.hypot(dx, dy);

      const dir = calculateMascotDirection(dx, dy, threshold);
      const normX = Math.max(-1, Math.min(1, dx / 350));
      const normY = Math.max(-1, Math.min(1, dy / 350));
      const angleRad = Math.atan2(dy, dx);
      const angleDeg = (angleRad * 180) / Math.PI;

      const isNearby = dist < proximityDistance;

      setState((prev) => {
        if (
          prev.direction === dir &&
          Math.abs(prev.normX - normX) < 0.02 &&
          Math.abs(prev.normY - normY) < 0.02 &&
          prev.isNearby === isNearby &&
          prev.reaction === null
        ) {
          return prev;
        }
        return {
          direction: dir,
          normX,
          normY,
          distance: dist,
          isNearby,
          angleDeg,
          reaction: null,
        };
      });
    },
    [elementRef, threshold, proximityDistance, defaultDirection]
  );

  useEffect(() => {
    initGlobalPointerTracking();
    listeners.add(updateGaze);
    return () => {
      listeners.delete(updateGaze);
    };
  }, [updateGaze]);

  return state;
}
