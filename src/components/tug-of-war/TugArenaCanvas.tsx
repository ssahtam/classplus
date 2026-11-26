import React, { useEffect, useRef } from 'react';
import { TugGameState, CharacterPose, TeamId } from '@/lib/tug-of-war/rules';

interface TugArenaCanvasProps {
  gameState: TugGameState;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'dust' | 'sweat' | 'star' | 'confetti';
  rotation: number;
  vRot: number;
}

const PARTICLE_POOL_SIZE = 96;

export const TugArenaCanvas: React.FC<TugArenaCanvasProps> = ({ gameState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<TugGameState>(gameState);
  const prevFeedbackTimestampRef = useRef<number>(0);

  // Keep latest state in a ref so the 60Hz loop never tears down or restarts on React state updates
  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-allocate Zero-GC Particle Pool
    const pool: PooledParticle[] = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      color: '#FACC15',
      alpha: 1,
      life: 0,
      maxLife: 1,
      kind: 'dust',
      rotation: 0,
      vRot: 0
    }));

    let poolCursor = 0;
    const spawnParticle = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      size: number,
      color: string,
      maxLife: number,
      kind: PooledParticle['kind']
    ) => {
      const p = pool[poolCursor];
      poolCursor = (poolCursor + 1) % PARTICLE_POOL_SIZE;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = vx;
      p.vy = vy;
      p.size = size;
      p.color = color;
      p.alpha = 1;
      p.life = 0;
      p.maxLife = maxLife;
      p.kind = kind;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 8;
    };

    // ResizeObserver + window resize listener for crisp responsive viewport dimensions
    let width = Math.max(320, window.innerWidth || 1024);
    let height = Math.max(480, window.innerHeight || 768);
    const updateSize = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, rect.width || window.innerWidth || 1024);
      height = Math.max(480, rect.height || window.innerHeight || 768);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    window.addEventListener('resize', updateSize);

    // Simulation variables
    let lastTime = performance.now();
    let simTime = 0;
    let hitstopTimer = 0;
    let cameraTrauma = 0;
    let visualFlagPercent = stateRef.current.flagPosition;
    let flagVelocity = 0;
    let redPoseOverrideTimer = 0;
    let bluePoseOverrideTimer = 0;
    let calloutBanner: { text: string; color: string; timer: number; xPct: number } | null = null;
    let sweatEmitAccum = 0;

    let animFrameId = 0;

    // Helper: draw comic wobbly circle/oval
    const drawComicOval = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      fillColor: string,
      lineWidth = 3,
      wobbleSeed = 0
    ) => {
      ctx.save();
      ctx.beginPath();
      const steps = 20;
      for (let i = 0; i <= steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const wobble = Math.sin(angle * 5 + wobbleSeed) * 0.9;
        const px = cx + Math.cos(angle) * (rx + wobble);
        const py = cy + Math.sin(angle) * (ry + wobble);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = '#261A13';
      ctx.stroke();
      ctx.restore();
    };

    // Helper: draw popping anime forehead vein (cross symbol)
    const drawAnimeVein = (x: number, y: number, scale = 1) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      // 4 curved ticks forming an anime vein cross
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.quadraticCurveTo(-2, -2, -2, -6);
      ctx.moveTo(2, -6);
      ctx.quadraticCurveTo(2, -2, 6, -2);
      ctx.moveTo(6, 2);
      ctx.quadraticCurveTo(2, 2, 2, 6);
      ctx.moveTo(-2, 6);
      ctx.quadraticCurveTo(-2, 2, -6, 2);
      ctx.stroke();
      ctx.restore();
    };

    // Helper: draw spinning spiral eye (@_@)
    const drawSpiralEye = (cx: number, cy: number, radius: number, phase: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#261A13';
      ctx.stroke();

      ctx.rotate(phase);
      ctx.beginPath();
      const turns = 2.4;
      const points = 28;
      for (let i = 0; i <= points; i++) {
        const t = i / points;
        const ang = t * Math.PI * 2 * turns;
        const r = t * (radius - 2);
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    // Helper: draw cheering background classmate
    const drawCheeringClassmate = (
      x: number,
      y: number,
      shirtColor: string,
      hatColor: string,
      charIndex: number,
      t: number
    ) => {
      const jump = Math.abs(Math.sin(t * 5.2 + charIndex * 1.3)) * 14;
      const cy = y - jump;
      ctx.save();
      ctx.translate(x, cy);

      // Shadow on ground
      ctx.fillStyle = 'rgba(38, 26, 19, 0.14)';
      ctx.beginPath();
      ctx.ellipse(0, jump + 18, 14 - jump * 0.2, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Little legs
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-5, 8);
      ctx.lineTo(-7, 18);
      ctx.moveTo(5, 8);
      ctx.lineTo(7, 18);
      ctx.stroke();

      // Torso
      drawComicOval(0, 0, 12, 11, shirtColor, 2.5, charIndex);

      // Waving arms with pom-poms
      const armWave = Math.sin(t * 10 + charIndex) * 0.45;
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-20, -14 + armWave * 8);
      ctx.moveTo(10, -2);
      ctx.lineTo(20, -14 - armWave * 8);
      ctx.stroke();

      // Pom-poms
      drawComicOval(-21, -15 + armWave * 8, 6, 6, charIndex % 2 === 0 ? '#FACC15' : '#FB7185', 2);
      drawComicOval(21, -15 - armWave * 8, 6, 6, charIndex % 2 === 0 ? '#FACC15' : '#60A5FA', 2);

      // Potato head
      drawComicOval(0, -17, 13, 11, '#FFE0BD', 2.5, charIndex + 2);
      // Kindergarten cap
      drawComicOval(0, -26, 12, 5, hatColor, 2.2);

      // Thick eyebrows & happy eyes
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#261A13';
      ctx.beginPath();
      ctx.moveTo(-7, -21);
      ctx.lineTo(-2, -20);
      ctx.moveTo(2, -20);
      ctx.lineTo(7, -21);
      ctx.stroke();

      // Bo-chan runny nose easter egg on classmate #2!
      if (charIndex === 2) {
        const boDrop = Math.sin(t * 6) * 3;
        ctx.fillStyle = '#E0F2FE';
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(2 + boDrop * 0.3, -11, 2.5, 5.5, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Big cheering mouth
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.arc(0, -13, 3.5, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    };

    // Helper: วาดเด็กนักเรียน Class+ ที่ดึงเชือก (ตัวละครของเราเอง)
    const drawTugKindergartener = (
      x: number,
      y: number,
      team: TeamId,
      memberIndex: number, // 0 = กัปตัน, 1 = กลาง, 2 = ท้ายเชือก
      pose: CharacterPose,
      t: number,
      scaleFactor = 1
    ) => {
      const dir = team === 'red' ? 1 : -1; // facing center (+1 faces right, -1 faces left)
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scaleFactor, scaleFactor);

      // Compute body tilt and bounce based on pose
      let leanAngle = -dir * 0.24; // default straining backward lean
      let bounceY = Math.sin(t * 9 + memberIndex * 1.4) * 2.5;
      let squashX = 1;
      let squashY = 1;

      if (pose === 'pulling') {
        leanAngle = -dir * 0.52 + Math.sin(t * 22 + memberIndex) * 0.08;
        bounceY = -Math.abs(Math.sin(t * 16 + memberIndex)) * 6;
        squashX = 1.1;
        squashY = 0.92;
      } else if (pose === 'dizzy') {
        // Trip forward toward center!
        leanAngle = dir * 0.44 + Math.sin(t * 7 + memberIndex) * 0.08;
        bounceY = 6 + Math.sin(t * 6) * 2;
        squashX = 1.06;
        squashY = 0.94;
      } else if (pose === 'victory') {
        // Hilarious victory dance wiggle!
        leanAngle = Math.sin(t * 12 + memberIndex * 0.9) * 0.26;
        bounceY = -Math.abs(Math.sin(t * 11 + memberIndex * 0.7)) * 22;
        squashX = 1 + Math.sin(t * 22) * 0.09;
        squashY = 1 - Math.sin(t * 22) * 0.09;
      } else if (pose === 'defeat') {
        leanAngle = dir * 0.32;
        bounceY = 10;
      }

      // Ground shadow
      ctx.fillStyle = 'rgba(38, 26, 19, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 38, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(0, bounceY);
      ctx.rotate(leanAngle);
      ctx.scale(squashX, squashY);

      // Colors per team
      const shirtColor = team === 'red' ? '#EF4444' : '#3B82F6';
      const shortsColor = team === 'red' ? '#FACC15' : '#1E3A8A';
      const shoeColor = team === 'red' ? '#FACC15' : '#FFFFFF';

      // --- LEGS & SHOES ---
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';

      const legSpread = pose === 'pulling' ? 14 : pose === 'victory' ? Math.sin(t * 14) * 12 : 10;
      // Back leg
      ctx.fillStyle = '#FFE0BD';
      ctx.beginPath();
      ctx.moveTo(-8, 12);
      ctx.lineTo(-legSpread - 4, 32);
      ctx.stroke();
      // Front leg
      ctx.beginPath();
      ctx.moveTo(8, 12);
      ctx.lineTo(legSpread + 4, 32);
      ctx.stroke();

      // White socks
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-legSpread - 2, 25);
      ctx.lineTo(-legSpread - 4, 31);
      ctx.moveTo(legSpread + 2, 25);
      ctx.lineTo(legSpread + 4, 31);
      ctx.stroke();

      // Shoes
      drawComicOval(-legSpread - 5, 34, 9, 5, shoeColor, 2.8);
      drawComicOval(legSpread + 5, 34, 9, 5, shoeColor, 2.8);

      // --- SHORTS ---
      drawComicOval(0, 12, 19, 11, shortsColor, 3.2, memberIndex);

      // --- TORSO (SHIRT) ---
      drawComicOval(0, -4, 21, 17, shirtColor, 3.2, memberIndex + 1);

      // Blue Team preppy sailor collar & gold badge
      if (team === 'blue') {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-10, -16);
        ctx.lineTo(0, -6);
        ctx.lineTo(10, -16);
        ctx.stroke();
        // Little gold rose badge
        drawComicOval(dir * 7, -6, 3.5, 3.5, '#FACC15', 1.8);
      } else {
        // Red Team number / star badge
        drawComicOval(dir * 6, -5, 4, 4, '#FACC15', 1.8);
      }

      // --- HEAD (ตัวละครเด็ก Class+ หัวกลม แก้มแดง) ---
      ctx.save();
      ctx.translate(0, -32);

      ctx.fillStyle = '#FFE0BD';
      ctx.strokeStyle = '#2B2A33';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(dir * 2, 0, 19.5, 18.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // แก้มแดงเล็ก ๆ สองข้าง
      ctx.fillStyle = pose === 'pulling' || pose === 'straining' ? 'rgba(217, 51, 72, 0.4)' : 'rgba(251, 113, 133, 0.4)';
      ctx.beginPath();
      ctx.ellipse(dir * 13, 7, 5, 3.4, 0, 0, Math.PI * 2);
      ctx.ellipse(dir * -7, 7, 4.2, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // หูด้านหลัง
      drawComicOval(-dir * 17, 2, 4.5, 6, '#FFE0BD', 2.6);

      // --- HAIR ---
      ctx.fillStyle = '#1C1917';
      ctx.strokeStyle = '#1C1917';
      if (team === 'red') {
        if (memberIndex === 0) {
          // หมวกแก๊ปทีม (สีแดง) ปีกหันไปทางที่ดึง
          ctx.fillStyle = '#D93348';
          ctx.strokeStyle = '#2B2A33';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(dir * 2, -5, 19.5, Math.PI, Math.PI * 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(dir * 18, -6, 10, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#1C1917';
        } else if (memberIndex === 1) {
          // Spiky energetic hair
          ctx.beginPath();
          ctx.moveTo(-18, -12);
          ctx.lineTo(-12, -26);
          ctx.lineTo(-4, -19);
          ctx.lineTo(4, -27);
          ctx.lineTo(10, -18);
          ctx.lineTo(18, -22);
          ctx.lineTo(15, -10);
          ctx.closePath();
          ctx.fill();
        } else {
          // Chubby bowl cut
          ctx.beginPath();
          ctx.arc(-dir * 2, -7, 20.5, Math.PI, Math.PI * 2);
          ctx.fill();
        }
      } else {
        if (memberIndex === 0) {
          // ผมยาวมัดหางม้า
          ctx.beginPath();
          ctx.arc(dir * 2, -6, 20, Math.PI * 1.0, Math.PI * 2.0);
          ctx.fill();
          drawComicOval(-dir * 20, -4, 6, 11, '#1C1917', 2);
          drawComicOval(-dir * 16, -12, 3.2, 3.2, '#F2A516', 1.6);
        } else if (memberIndex === 1) {
          // Neat side-part hair
          ctx.beginPath();
          ctx.arc(-dir * 2, -8, 20, Math.PI * 1.0, Math.PI * 1.95);
          ctx.fill();
        } else {
          // Curly top hair
          drawComicOval(-4, -21, 8, 6, '#1C1917', 2);
          drawComicOval(5, -21, 8, 6, '#1C1917', 2);
        }
      }

      // --- คิ้ว (เส้นบาง ขยับตามท่า) ---
      const browBounce =
        pose === 'pulling'
          ? -3 + Math.sin(t * 25) * 2
          : pose === 'victory'
          ? -4 + Math.sin(t * 16) * 3
          : -1;

      ctx.strokeStyle = '#2B2A33';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Left eyebrow (arched like ^)
      ctx.beginPath();
      ctx.moveTo(dir * -6, -11 + browBounce);
      ctx.lineTo(dir * -1, -16 + browBounce);
      ctx.lineTo(dir * 3, -11 + browBounce);
      ctx.stroke();

      // Right eyebrow
      ctx.beginPath();
      ctx.moveTo(dir * 7, -11 + browBounce);
      ctx.lineTo(dir * 12, -16 + browBounce);
      ctx.lineTo(dir * 16, -11 + browBounce);
      ctx.stroke();

      // --- EYES ---
      if (pose === 'dizzy' || pose === 'defeat') {
        drawSpiralEye(dir * -1, -2, 6.5, t * 10);
        drawSpiralEye(dir * 11, -2, 6.5, -t * 10);
      } else if (pose === 'victory') {
        // Happy squinting arcs (^ ^)
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(dir * -1, -1, 5, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(dir * 11, -1, 5, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        // Big expressive anime eyes with white centers
        drawComicOval(dir * -1, -2, 5.2, 5.6, '#261A13', 2);
        drawComicOval(dir * 11, -2, 5.2, 5.6, '#261A13', 2);
        // Bright white pupil highlights
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(dir * 0, -3, 2.1, 0, Math.PI * 2);
        ctx.arc(dir * 12, -3, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- MOUTH (Gritting teeth, shouting pull, or dizzy wavy mouth) ---
      if (pose === 'straining' || pose === 'pulling') {
        // Huge straining gritting-teeth mouth!
        const mouthW = pose === 'pulling' ? 12 : 10;
        const mouthH = pose === 'pulling' ? 6.5 : 5;
        drawComicOval(dir * 7, 9, mouthW, mouthH, '#FFFFFF', 2.6);
        // Teeth grid lines
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(dir * 7 - mouthW + 2, 9);
        ctx.lineTo(dir * 7 + mouthW - 2, 9);
        for (let tx = -mouthW + 4; tx <= mouthW - 4; tx += 4) {
          ctx.moveTo(dir * 7 + tx, 9 - mouthH + 1);
          ctx.lineTo(dir * 7 + tx, 9 + mouthH - 1);
        }
        ctx.stroke();

        // Popping forehead vein when straining/pulling!
        drawAnimeVein(-dir * 10, -14, pose === 'pulling' ? 1.15 : 0.9 + Math.sin(t * 12) * 0.15);

        // Anime sweat drops next to head
        const sweatY = ((t * 28 + memberIndex * 9) % 14) - 6;
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-dir * 22, -8 + sweatY);
        ctx.quadraticCurveTo(-dir * 26, -1 + sweatY, -dir * 22, 2 + sweatY);
        ctx.quadraticCurveTo(-dir * 18, -1 + sweatY, -dir * 22, -8 + sweatY);
        ctx.fill();
        ctx.stroke();
      } else if (pose === 'dizzy' || pose === 'defeat') {
        // Wavy dizzy mouth + sticking tongue out
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(dir * 1, 10);
        ctx.quadraticCurveTo(dir * 5, 6, dir * 8, 10);
        ctx.quadraticCurveTo(dir * 11, 14, dir * 15, 9);
        ctx.stroke();

        // Orbiting dizzy stars above head
        for (let s = 0; s < 3; s++) {
          const ang = t * 5 + (s * Math.PI * 2) / 3;
          const sx = Math.cos(ang) * 18;
          const sy = -26 + Math.sin(ang) * 5;
          drawComicOval(sx, sy, 4, 4, '#FACC15', 1.8);
        }
      } else if (pose === 'victory') {
        // Giant joyful open laugh mouth ("ฮ่าๆๆ เย้~!")
        ctx.fillStyle = '#E11D48';
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(dir * 8, 6, 8, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Pink tongue inside
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.arc(dir * 8, 10, 4.2, Math.PI, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore(); // end head

      // --- ARMS GRIPPING ROPE (or waving in victory) ---
      ctx.strokeStyle = '#FFE0BD';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      if (pose === 'victory') {
        const wave = Math.sin(t * 16 + memberIndex) * 10;
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-14, -8);
        ctx.lineTo(-26, -28 + wave);
        ctx.moveTo(14, -8);
        ctx.lineTo(26, -28 - wave);
        ctx.stroke();
        drawComicOval(-27, -30 + wave, 6, 6, '#FFE0BD', 2.5);
        drawComicOval(27, -30 - wave, 6, 6, '#FFE0BD', 2.5);
      } else {
        // Reaching forward to grip the tug-of-war rope
        drawComicOval(dir * 15, 2, 6.5, 6.5, '#FFE0BD', 2.8);
        drawComicOval(dir * 23, 4, 6.5, 6.5, '#FFE0BD', 2.8);
      }

      ctx.restore();
    };

    // Main 60Hz Animation Loop
    const renderLoop = (now: number) => {
      animFrameId = requestAnimationFrame(renderLoop);

      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      lastTime = now;
      // Clamp frame delta time per guidelines: Math.min(rawDt, 0.05)
      const dt = Math.min(rawDt, 0.05);

      const state = stateRef.current;
      const isPaused = state.phase === 'paused';

      // Detect new answer feedback event to trigger hitstop, trauma shake, and pooled particles!
      if (
        state.lastFeedback &&
        state.lastFeedback.timestamp !== prevFeedbackTimestampRef.current
      ) {
        prevFeedbackTimestampRef.current = state.lastFeedback.timestamp;
        const fb = state.lastFeedback;
        const flagX = width * 0.16 + (width * 0.68) * (state.flagPosition / 100);
        const ropeY = height * 0.73;

        if (fb.correct) {
          // Heavy event: 0.055s hitstop, camera shake trauma, 22 pooled particles
          hitstopTimer = 0.055;
          cameraTrauma = Math.min(1, cameraTrauma + 0.62);
          if (fb.team === 'red') {
            redPoseOverrideTimer = 1.35;
          } else {
            bluePoseOverrideTimer = 1.35;
          }
          calloutBanner = {
            text:
              fb.team === 'red'
                ? `${state.redTeam.name} ดึงมา 15%!! ฮึ่ยยย!`
                : `${state.blueTeam.name} ดึงมา 15%!! ฮึ่ยยย!`,
            color: fb.team === 'red' ? '#EF4444' : '#2563EB',
            timer: 1.3,
            xPct: state.flagPosition
          };

          for (let i = 0; i < 22; i++) {
            const dir = fb.team === 'red' ? -1 : 1;
            spawnParticle(
              flagX + (Math.random() - 0.5) * 80,
              ropeY + (Math.random() - 0.5) * 30,
              dir * (90 + Math.random() * 190),
              -60 - Math.random() * 140,
              5 + Math.random() * 6,
              i % 2 === 0 ? '#FACC15' : fb.team === 'red' ? '#EF4444' : '#3B82F6',
              0.55 + Math.random() * 0.35,
              i % 3 === 0 ? 'star' : 'dust'
            );
          }
        } else {
          // Wrong answer: team trips forward with spiral eyes & sweat burst
          hitstopTimer = 0.035;
          cameraTrauma = Math.min(1, cameraTrauma + 0.38);
          if (fb.team === 'red') {
            redPoseOverrideTimer = 1.45;
          } else {
            bluePoseOverrideTimer = 1.45;
          }
          const teamCenterX = fb.team === 'red' ? width * 0.25 : width * 0.75;
          calloutBanner = {
            text:
              fb.team === 'red'
                ? `อ๊ะ! ${state.redTeam.name} สะดุดล้ม ตาลาย @_@`
                : `อ๊ะ! ${state.blueTeam.name} สะดุดล้ม ตาลาย @_@`,
            color: '#F59E0B',
            timer: 1.3,
            xPct: fb.team === 'red' ? 25 : 75
          };

          for (let i = 0; i < 16; i++) {
            spawnParticle(
              teamCenterX + (Math.random() - 0.5) * 90,
              ropeY - 30 + (Math.random() - 0.5) * 30,
              (Math.random() - 0.5) * 180,
              -80 - Math.random() * 130,
              5 + Math.random() * 4,
              i % 2 === 0 ? '#38BDF8' : '#FACC15',
              0.6 + Math.random() * 0.3,
              i % 2 === 0 ? 'sweat' : 'star'
            );
          }
        }
      }

      // Advance simulation timers when not paused
      if (!isPaused) {
        if (hitstopTimer > 0) {
          hitstopTimer = Math.max(0, hitstopTimer - dt);
        } else {
          simTime += dt;

          // Spring-damper interpolation for smooth, snappy 15% rope flag pulls
          const targetFlag = state.flagPosition;
          const stiffness = 140;
          const damping = 14;
          const force = (targetFlag - visualFlagPercent) * stiffness;
          flagVelocity = (flagVelocity + force * dt) * Math.exp(-damping * dt);
          visualFlagPercent += flagVelocity * dt;

          if (redPoseOverrideTimer > 0) redPoseOverrideTimer = Math.max(0, redPoseOverrideTimer - dt);
          if (bluePoseOverrideTimer > 0) bluePoseOverrideTimer = Math.max(0, bluePoseOverrideTimer - dt);
          if (calloutBanner) {
            calloutBanner.timer -= dt;
            if (calloutBanner.timer <= 0) calloutBanner = null;
          }

          // Ambient sweat & confetti particles
          sweatEmitAccum += dt;
          if (sweatEmitAccum > 0.22) {
            sweatEmitAccum = 0;
            if (state.phase === 'gameover' && state.winner) {
              // Continuous celebratory confetti burst!
              const winX = state.winner === 'red' ? width * 0.28 : width * 0.72;
              const colors = ['#EF4444', '#FACC15', '#3B82F6', '#10B981', '#EC4899'];
              for (let c = 0; c < 4; c++) {
                spawnParticle(
                  winX + (Math.random() - 0.5) * 260,
                  height * 0.52,
                  (Math.random() - 0.5) * 160,
                  -90 - Math.random() * 140,
                  6 + Math.random() * 4,
                  colors[(c + Math.floor(simTime * 10)) % colors.length],
                  1.2,
                  'confetti'
                );
              }
            } else if (state.phase === 'playing') {
              // Flying anime sweat drops from straining kindergarteners
              const rx = width * 0.26 + (Math.random() - 0.5) * 90;
              const bx = width * 0.74 + (Math.random() - 0.5) * 90;
              spawnParticle(rx, height * 0.68, -45 - Math.random() * 40, -70, 4.5, '#38BDF8', 0.48, 'sweat');
              spawnParticle(bx, height * 0.68, 45 + Math.random() * 40, -70, 4.5, '#38BDF8', 0.48, 'sweat');
            }
          }
        }
      }

      // Decay camera shake in real dt
      cameraTrauma = Math.max(0, cameraTrauma - dt * 1.85);
      const shakeMag = cameraTrauma * cameraTrauma * 14;
      const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      const shakeY = (Math.random() - 0.5) * 2 * shakeMag;

      ctx.save();
      ctx.translate(shakeX, shakeY);

      // 1. WARM COMIC SKY BACKGROUND
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.62);
      skyGrad.addColorStop(0, '#FFF6CC');
      skyGrad.addColorStop(1, '#FFE799');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(-20, -20, width + 40, height + 40);

      // Subtle comic sunburst rays from center horizon
      ctx.save();
      ctx.translate(width * 0.5, height * 0.62);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      const numRays = 16;
      for (let r = 0; r < numRays; r += 2) {
        const a1 = (r / numRays) * Math.PI * 2 + simTime * 0.04;
        const a2 = ((r + 1) / numRays) * Math.PI * 2 + simTime * 0.04;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(width, height), a1, a2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Quirky smiling Sun in upper-left sky
      const sunX = width * 0.1;
      const sunY = height * 0.18;
      drawComicOval(sunX, sunY, 34, 34, '#FACC15', 3, 1);
      ctx.fillStyle = '#261A13';
      ctx.beginPath();
      ctx.arc(sunX - 8, sunY - 4, 3, 0, Math.PI * 2);
      ctx.arc(sunX + 8, sunY - 4, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sunX, sunY + 4, 8, 0, Math.PI);
      ctx.stroke();

      // Puffy comic clouds
      const cloudPositions = [
        { x: (width * 0.22 + simTime * 10) % (width + 120) - 60, y: height * 0.14, s: 1.0 },
        { x: (width * 0.65 + simTime * 7) % (width + 120) - 60, y: height * 0.12, s: 0.9 },
        { x: (width * 0.85 + simTime * 12) % (width + 120) - 60, y: height * 0.2, s: 0.8 }
      ];
      cloudPositions.forEach((c, idx) => {
        drawComicOval(c.x, c.y, 38 * c.s, 20 * c.s, '#FFFFFF', 2.6, idx);
        drawComicOval(c.x - 22 * c.s, c.y + 4 * c.s, 24 * c.s, 15 * c.s, '#FFFFFF', 2.4, idx + 1);
        drawComicOval(c.x + 22 * c.s, c.y + 4 * c.s, 24 * c.s, 15 * c.s, '#FFFFFF', 2.4, idx + 2);
      });

      // 2. อาคารโรงเรียน & ธงงานกีฬาสี
      const horizonY = height * 0.62;

      // Rolling green hills behind school
      ctx.fillStyle = '#86EFAC';
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-20, horizonY);
      ctx.quadraticCurveTo(width * 0.25, horizonY - 55, width * 0.52, horizonY - 12);
      ctx.quadraticCurveTo(width * 0.78, horizonY - 60, width + 20, horizonY);
      ctx.lineTo(width + 20, horizonY + 20);
      ctx.lineTo(-20, horizonY + 20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // อาคารโรงเรียนกลางฉาก
      const schoolW = Math.min(280, width * 0.26);
      const schoolH = 68;
      const schoolX = width * 0.5 - schoolW * 0.5;
      const schoolY = horizonY - schoolH;

      // Building walls
      ctx.fillStyle = '#FFFBEB';
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3;
      ctx.fillRect(schoolX, schoolY, schoolW, schoolH);
      ctx.strokeRect(schoolX, schoolY, schoolW, schoolH);

      // Red-orange comic roof
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(schoolX - 16, schoolY);
      ctx.lineTo(schoolX + 18, schoolY - 26);
      ctx.lineTo(schoolX + schoolW - 18, schoolY - 26);
      ctx.lineTo(schoolX + schoolW + 16, schoolY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // ป้ายโรงเรียน
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(width * 0.5 - 64, schoolY + 8, 128, 22);
      ctx.strokeRect(width * 0.5 - 64, schoolY + 8, 128, 22);
      ctx.fillStyle = '#261A13';
      ctx.font = '700 12px "Mali", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('โรงเรียน Class+', width * 0.5, schoolY + 23);

      // Sports Day Bunting Flags (สองสายธงราวงานกีฬาสี)
      const flagColors = ['#EF4444', '#FACC15', '#3B82F6', '#10B981', '#EC4899', '#F97316'];
      const drawBuntingLine = (x1: number, y1: number, x2: number, y2: number, sag: number) => {
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 + sag, x2, y2);
        ctx.stroke();

        const count = 14;
        for (let i = 1; i < count; i++) {
          const t = i / count;
          const bx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) * 0.5) + t * t * x2;
          const by = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * ((y1 + y2) * 0.5 + sag) + t * t * y2;
          const flutter = Math.sin(simTime * 6 + i) * 3;
          ctx.fillStyle = flagColors[i % flagColors.length];
          ctx.beginPath();
          ctx.moveTo(bx - 9, by);
          ctx.lineTo(bx + 9, by);
          ctx.lineTo(bx + flutter, by + 18);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      };

      drawBuntingLine(0, height * 0.34, width * 0.5, schoolY - 18, 28);
      drawBuntingLine(width * 0.5, schoolY - 18, width, height * 0.34, 28);

      // 3. PLAYGROUND SANDY FIELD & GOAL LINES
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, height);
      groundGrad.addColorStop(0, '#FDE68A');
      groundGrad.addColorStop(1, '#FCD34D');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(-20, horizonY, width + 40, height - horizonY + 40);

      // Horizon ink divider
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-20, horizonY);
      ctx.lineTo(width + 20, horizonY);
      ctx.stroke();

      // Cheering Kindergarten Classmates along the back fence!
      const classmates = [
        { x: width * 0.14, shirt: '#FB7185', hat: '#FACC15' },
        { x: width * 0.28, shirt: '#34D399', hat: '#FACC15' },
        { x: width * 0.41, shirt: '#FBBF24', hat: '#38BDF8' }, // Bo-chan runny nose!
        { x: width * 0.59, shirt: '#A78BFA', hat: '#38BDF8' },
        { x: width * 0.72, shirt: '#60A5FA', hat: '#FACC15' },
        { x: width * 0.86, shirt: '#F87171', hat: '#38BDF8' }
      ];
      classmates.forEach((cm, idx) => {
        drawCheeringClassmate(cm.x, horizonY - 4, cm.shirt, cm.hat, idx, simTime);
      });

      // Tug-of-War Track Coordinates
      const trackLeftX = width * 0.16;
      const trackRightX = width * 0.84;
      const trackSpan = trackRightX - trackLeftX;

      const redGoalX = trackLeftX + trackSpan * (state.redGoalLine / 100);
      const blueGoalX = trackLeftX + trackSpan * (state.blueGoalLine / 100);
      const centerLineX = trackLeftX + trackSpan * 0.5;
      const currentFlagX = trackLeftX + trackSpan * (visualFlagPercent / 100);
      const ropeY = height * 0.75;

      // White chalk lines on playground dirt (Red Goal, Center 50%, Blue Goal)
      const drawChalkLine = (lx: number, color: string, label: string) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.setLineDash([10, 6]);
        ctx.beginPath();
        ctx.moveTo(lx, horizonY + 14);
        ctx.lineTo(lx, height - 18);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label badge on ground
        ctx.fillStyle = '#FFFBEB';
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(lx - 54, height - 42, 108, 24, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#261A13';
        ctx.font = '700 11px "Mali", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, lx, height - 26);
        ctx.restore();
      };

      drawChalkLine(redGoalX, '#EF4444', 'เส้นชัยทีมแดง');
      drawChalkLine(centerLineX, '#FFFFFF', 'จุดกึ่งกลาง');
      drawChalkLine(blueGoalX, '#2563EB', 'เส้นชัยทีมฟ้า');

      // Determine team poses
      const redPose: CharacterPose =
        state.phase === 'gameover'
          ? state.winner === 'red'
            ? 'victory'
            : 'defeat'
          : redPoseOverrideTimer > 0
          ? state.redTeam.pose
          : 'straining';

      const bluePose: CharacterPose =
        state.phase === 'gameover'
          ? state.winner === 'blue'
            ? 'victory'
            : 'defeat'
          : bluePoseOverrideTimer > 0
          ? state.blueTeam.pose
          : 'straining';

      // Character positions move dynamically with the rope flag!
      const flagShiftPx = (visualFlagPercent - 50) * (trackSpan / 100) * 0.42;
      const charScale = Math.max(0.78, Math.min(1.12, width / 1280));
      const spacing = Math.max(54, Math.min(86, width * 0.062));

      const redAnchorBaseX = width * 0.25 + flagShiftPx;
      const blueAnchorBaseX = width * 0.75 + flagShiftPx;

      // 4. DRAW RED TEAM (ทีมเสื้อแดง 3 คน)
      // Member 2 (ท้าย), Member 1 (กลาง), Member 0 (กัปตันด้านหน้า)
      for (let m = 2; m >= 0; m--) {
        const cx = redAnchorBaseX - (m - 1) * spacing;
        const cy = ropeY - 8;
        drawTugKindergartener(cx, cy, 'red', m, redPose, simTime, charScale);
      }

      // 5. DRAW BLUE TEAM (ทีมโทโอรุเสื้อฟ้า - 3 quirky kindergarteners)
      for (let m = 2; m >= 0; m--) {
        const cx = blueAnchorBaseX + (m - 1) * spacing;
        const cy = ropeY - 8;
        drawTugKindergartener(cx, cy, 'blue', m, bluePose, simTime, charScale);
      }

      // 6. DRAW BRAIDED TUG-OF-WAR ROPE & YELLOW CENTER FLAG
      const ropeStartX = redAnchorBaseX - spacing * 1.35;
      const ropeEndX = blueAnchorBaseX + spacing * 1.35;

      ctx.save();
      // Outer thick ink outline of rope
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const ropeSegments = 36;
      for (let i = 0; i <= ropeSegments; i++) {
        const u = i / ropeSegments;
        const rx = ropeStartX + (ropeEndX - ropeStartX) * u;
        const tensionVib =
          Math.sin(u * Math.PI) *
          Math.sin(simTime * 28 + u * 12) *
          (redPose === 'pulling' || bluePose === 'pulling' ? 4.5 : 1.5);
        const ry = ropeY + Math.sin(u * Math.PI) * 5 + tensionVib;
        if (i === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      ctx.stroke();

      // Warm golden hemp interior fill
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 9;
      ctx.stroke();

      // Lighter braided rope highlight dashes
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 7. BRIGHT YELLOW CENTER FLAG ON THE ROPE!
      ctx.save();
      const flagBob = Math.sin(simTime * 14) * 3;
      ctx.translate(currentFlagX, ropeY + flagBob);

      // Red knot tied around the rope
      drawComicOval(0, 0, 9, 10, '#EF4444', 3);

      // Flagpole hanging/standing prominently so everyone sees the Yellow Center Flag clearly
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(0, 26);
      ctx.stroke();

      // Large fluttering Yellow Flag (ธงเหลืองตรงกลาง)
      const waveOffset = Math.sin(simTime * 12) * 5;
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#261A13';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(44 + waveOffset, -34);
      ctx.lineTo(0, -16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lower yellow pennant ribbon below rope knot
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(-12, 6);
      ctx.lineTo(12, 6);
      ctx.lineTo(16 + waveOffset * 0.5, 36);
      ctx.lineTo(0, 28);
      ctx.lineTo(-16 + waveOffset * 0.5, 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Distance indicator pill above the Yellow Flag
      const offsetFromCenter = Math.round(visualFlagPercent - 50);
      const offsetLabel =
        offsetFromCenter === 0
          ? 'ธงกลาง 0%'
          : offsetFromCenter < 0
          ? `แดงนำ ${Math.abs(offsetFromCenter)}%`
          : `ฟ้านำ ${offsetFromCenter}%`;

      ctx.fillStyle = '#261A13';
      ctx.beginPath();
      ctx.roundRect(-44, -76, 88, 22, 6);
      ctx.fill();
      ctx.fillStyle = '#FACC15';
      ctx.font = '700 11px "Mali", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(offsetLabel, 0, -61);
      ctx.restore();

      // 8. UPDATE & RENDER POOLED PARTICLES (Zero-GC)
      for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
        const p = pool[i];
        if (!p.active) continue;

        if (!isPaused && hitstopTimer <= 0) {
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 260 * dt; // gravity
          p.rotation += p.vRot * dt;
          p.alpha = Math.max(0, 1 - p.life / p.maxLife);
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 2;

        if (p.kind === 'sweat') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.65, p.size * 1.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'star') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (p.kind === 'confetti') {
          ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
          ctx.strokeRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        } else {
          // Dust puff
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 1.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 9. COMIC ACTION CALLOUT BANNER ("ฮึ่ยยย!! ดึงมา 15%!")
      if (calloutBanner && calloutBanner.timer > 0) {
        const popScale = Math.min(1, (1.3 - calloutBanner.timer) * 8);
        const bx = trackLeftX + trackSpan * (calloutBanner.xPct / 100);
        const by = ropeY - 125 - (1.3 - calloutBanner.timer) * 18;
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(popScale, popScale);

        ctx.fillStyle = calloutBanner.color;
        ctx.strokeStyle = '#261A13';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.roundRect(-135, -22, 270, 40, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 15px "Mali", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(calloutBanner.text, 0, 4);
        ctx.restore();
      }

      ctx.restore();
    };

    animFrameId = requestAnimationFrame(renderLoop);
    return () => {
      cancelAnimationFrame(animFrameId);
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
      <canvas
        ref={canvasRef}
        data-testid="futaba-arena-canvas"
        className="w-full h-full block"
      />
    </div>
  );
};
