// 📌 หน้าที่: ตัวละคร Class+ แบบ 3 มิติ ปั้นด้วยโค้ด (three.js) — คู่กับตัว 2 มิติใน lib/class-kid-avatar.ts
// - ลักษณะ (บทบาท สีผิว สีผม สีตา แว่น ทรงผม โบว์) มาจาก kidTraits(id) ตัวเดียวกัน → ครู T01/T02 และนักเรียนหน้าตาตรงกับรูป 2D
// - ผิวแบบดินปั้น (MeshStandardMaterial ด้าน) + เส้นขอบหมึก #2B2A33 แบบ inverted hull ให้เข้ากับธีมเว็บ
// - โครงกระดูกเป็น Group ซ้อนกัน (สะโพก ลำตัว หัว แขน ขา) ขยับด้วย danceClassMascot() — ไม่ต้องโหลดไฟล์โมเดล/ท่าเต้น
// - หน่วย: เท้าอยู่ที่ y=0 สูงราว 125 หน่วย หันหน้าไป +z
import * as THREE from "three";
import { kidTraits } from "@/lib/class-kid-avatar";

const INK = 0x2b2a33;

export interface ClassMascotRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  eyes: THREE.Object3D[];
}

const hex = (c: string) => new THREE.Color(c);
const shade = (c: string, t: number) => hex(c).lerp(new THREE.Color(t < 0 ? 0x000000 : 0xffffff), Math.abs(t));

function clay(color: THREE.ColorRepresentation, roughness = 0.62) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.04 });
}

const inkMat = () => new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

/** mesh + เปลือกหมึกด้านหลัง (ขยายเล็กน้อย) = เส้นขอบแบบการ์ตูน */
function part(geo: THREE.BufferGeometry, mat: THREE.Material, outline = 1.06) {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  if (outline > 1) {
    const hull = new THREE.Mesh(geo, inkMat());
    hull.scale.setScalar(outline);
    g.add(hull);
  }
  return g;
}

function at<T extends THREE.Object3D>(o: T, x: number, y: number, z: number) {
  o.position.set(x, y, z);
  return o;
}

/** วางชิ้นเล็กให้แนบผิวหัว (หันตามเส้นตั้งฉากผิวทรงกลม) */
function onHead(o: THREE.Object3D, center: THREE.Vector3, pos: THREE.Vector3) {
  o.position.copy(pos);
  const n = pos.clone().sub(center).normalize();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  return o;
}

export function buildClassMascot3D(id: string): ClassMascotRig {
  const t = kidTraits(id);
  const teacher = t.role === "teacher-f" || t.role === "teacher-m";
  const female = t.role === "girl" || t.role === "teacher-f";
  const skin = clay(t.skin, 0.7);
  const skinDark = clay(shade(t.skin, -0.18), 0.7);
  const hair = clay(t.hair, 0.45);
  const top = clay(teacher ? "#C9B48A" : "#F7F8FB", 0.66);
  const topDark = clay(teacher ? shade("#C9B48A", -0.18) : "#DDE2EC", 0.66);
  const bottom = clay(teacher ? "#B8A274" : "#25336E", 0.6);
  const gold = clay("#E8B83A", 0.35);
  const shoe = clay(teacher ? "#2B2A33" : "#3A3A46", 0.4);

  const root = new THREE.Group();
  root.name = `class-mascot-${id}`;
  const hips = at(new THREE.Group(), 0, 32, 0);
  root.add(hips);

  // ── ขา + รองเท้า ─────────────────────────────
  const legMat = female || !teacher ? skin : bottom; // ครูชายใส่กางเกงขายาว
  const makeLeg = (x: number) => {
    const pivot = at(new THREE.Group(), x, 0, 0);
    pivot.add(at(part(new THREE.CapsuleGeometry(5.6, 15, 6, 14), legMat), 0, -12, 0));
    const foot = at(part(new THREE.SphereGeometry(6.4, 18, 12), shoe, 1.08), 0, -26.5, 2.4);
    foot.scale.set(1, 0.62, 1.45);
    pivot.add(foot);
    hips.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-7.6);
  const legR = makeLeg(7.6);

  // กระโปรง / กางเกงขาสั้น / สะโพกกางเกง
  if (female) {
    const skirt = at(part(new THREE.CylinderGeometry(14.5, 20, 17, teacher ? 28 : 16, 1), bottom, 1.04), 0, -5.5, 0);
    hips.add(skirt);
  } else {
    hips.add(at(part(new THREE.CylinderGeometry(15, 16.2, teacher ? 8 : 12, 24), bottom, 1.04), 0, teacher ? -1 : -3.5, 0));
  }

  // ── ลำตัว ───────────────────────────────────
  const torso = new THREE.Group();
  hips.add(torso);
  const body = at(part(new THREE.CapsuleGeometry(15.5, 13, 8, 24), top), 0, 17, 0);
  body.scale.set(1, 1, 0.84);
  torso.add(body);
  const front = 15.5 * 0.84; // ผิวหน้าอก (z)
  if (teacher) {
    // กระดุมทอง อินทรธนู ป้ายชื่อ คอปก
    for (const y of [10, 17, 24]) torso.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), gold), 0, y, front + 0.4));
    for (const s of [-1, 1]) {
      const board = at(part(new THREE.BoxGeometry(9, 2, 5.5), gold, 1.12), s * 11.5, 32.2, 0);
      board.rotation.z = s * -0.38;
      torso.add(board);
    }
    torso.add(at(new THREE.Mesh(new THREE.BoxGeometry(7, 1.8, 0.8), clay(INK, 0.5)), 6.5, 23, front - 0.2));
    if (!female) torso.add(at(part(new THREE.CylinderGeometry(15.9, 15.9, 2.6, 28), clay("#4A3A26", 0.4), 1.02), 0, 3.2, 0)); // เข็มขัด
  } else if (female) {
    // คอปกกะลาสีสีกรม + โบว์
    const collar = at(part(new THREE.CylinderGeometry(10.5, 18.6, 9, 28), clay("#25336E", 0.55), 1.03), 0, 29.5, 0);
    collar.scale.z = 0.92;
    const trim = at(new THREE.Mesh(new THREE.TorusGeometry(18.2, 0.55, 6, 40), clay("#FFFFFF", 0.5)), 0, 25.3, 0);
    trim.rotation.x = Math.PI / 2;
    trim.scale.y = 0.9;
    torso.add(trim);
    torso.add(collar);
    const tie = clay(t.bow ?? "#1B6FE0", 0.5);
    for (const s of [-1, 1]) {
      const wing = at(new THREE.Mesh(new THREE.ConeGeometry(2.6, 5, 10), tie), s * 2.6, 24.5, front + 2.2);
      wing.rotation.z = s * Math.PI / 2;
      torso.add(wing);
    }
    torso.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), tie), 0, 24.5, front + 2.6));
  } else {
    // นักเรียนชาย: กระดุม + กระเป๋าเสื้อ
    for (const y of [11, 19]) torso.add(at(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), topDark), 0, y, front + 0.3));
    torso.add(at(new THREE.Mesh(new THREE.BoxGeometry(6.5, 6, 0.8), topDark), 7, 20, front - 0.6));
  }
  if (!female || teacher) {
    for (const s of [-1, 1]) {
      const lapel = at(new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.4, 4.5), topDark), s * 3.6, 31, 9.5);
      lapel.rotation.set(0.5, 0, s * -0.55);
      torso.add(lapel);
    }
  }
  torso.add(at(part(new THREE.CylinderGeometry(5.2, 5.6, 7, 16), skin, 1.05), 0, 35, 0)); // คอ

  // ── แขน ─────────────────────────────────────
  const makeArm = (s: number) => {
    const pivot = at(new THREE.Group(), s * 15.2, 29, 0);
    pivot.add(at(part(new THREE.CapsuleGeometry(4.4, 10, 6, 12), top), 0, -8, 0));
    pivot.add(at(part(new THREE.SphereGeometry(4.9, 16, 12), skin), 0, -18.5, 0.5));
    pivot.rotation.z = s * 0.28;
    torso.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);

  // ── หัว ─────────────────────────────────────
  const head = at(new THREE.Group(), 0, 38.5, 0);
  torso.add(head);
  const hc = new THREE.Vector3(0, 26, 0);
  const R = 27;
  const skull = at(part(new THREE.SphereGeometry(R, 40, 28), skin, 1.035), hc.x, hc.y, hc.z);
  skull.scale.set(1, 0.97, 0.95);
  head.add(skull);
  for (const s of [-1, 1]) {
    const ear = at(part(new THREE.SphereGeometry(5, 14, 10), skin, 1.1), s * 26.2, hc.y - 1, 0);
    ear.scale.set(0.6, 1, 0.8);
    head.add(ear);
  }
  const surf = (x: number, y: number, lift = 0) => {
    const zz = Math.sqrt(Math.max(0, R * R - x * x - y * y)) * 0.95;
    return new THREE.Vector3(x, hc.y + y, zz + lift);
  };

  // ตา: ม่านตาเข้ม + ประกาย 2 จุด
  const eyes: THREE.Object3D[] = [];
  const irisMat = clay(t.iris, 0.25);
  for (const s of [-1, 1]) {
    const eye = onHead(new THREE.Group(), hc, surf(s * 9.6, -1, -0.6));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 14), irisMat);
    ball.scale.set(0.86, 1.15, 0.42);
    eye.add(ball);
    eye.add(at(new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })), 1.4, 1.9, 1.4));
    eye.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })), -1.3, -2.1, 1.3));
    head.add(eye);
    eyes.push(eye);
    // คิ้ว
    const brow = onHead(new THREE.Group(), hc, surf(s * 9.6, 7.6, 0.2));
    const bm = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 4.6, 4, 8), clay(shade(t.hair, 0.08), 0.5));
    bm.rotation.z = Math.PI / 2 + s * 0.12;
    brow.add(bm);
    head.add(brow);
    // แก้ม
    const blush = onHead(
      new THREE.Mesh(new THREE.CircleGeometry(4.4, 20), new THREE.MeshBasicMaterial({ color: 0xf0788a, transparent: true, opacity: 0.42, depthWrite: false })),
      hc,
      surf(s * 15.5, -8, 0.15)
    );
    head.add(blush);
  }
  // จมูก + ปาก (ยิ้ม)
  head.add(onHead(new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 8), skinDark), hc, surf(0, -6.5, 0.2)));
  const mouth = onHead(new THREE.Group(), hc, surf(0, -12, -0.1));
  const smile = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.75, 8, 20, Math.PI), clay("#8E1F2C", 0.4));
  smile.rotation.z = Math.PI;
  mouth.add(smile);
  head.add(mouth);

  // แว่น
  if (t.glasses) {
    const rim = clay(INK, 0.3);
    for (const s of [-1, 1]) {
      const lens = onHead(new THREE.Group(), hc, surf(s * 9.6, -1, 1.2));
      lens.add(new THREE.Mesh(new THREE.TorusGeometry(6.6, 0.75, 8, 28), rim));
      lens.add(new THREE.Mesh(new THREE.CircleGeometry(6.2, 24), new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.18, roughness: 0.1 })));
      head.add(lens);
    }
    const bridge = at(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 6.4, 6), rim), 0, hc.y, surf(0, 0, 1.6).z);
    bridge.rotation.z = Math.PI / 2;
    head.add(bridge);
  }

  // ── ผม ─────────────────────────────────────
  const cap = at(part(new THREE.SphereGeometry(R + 1.4, 40, 20, 0, Math.PI * 2, 0, 1.5), hair, 1.03), hc.x, hc.y, hc.z);
  cap.rotation.x = -0.56; // หน้าผากโผล่ ด้านข้างผมลงมาถึงขมับ
  cap.scale.set(1, 1, 0.97);
  head.add(cap);
  const back = at(part(new THREE.SphereGeometry(R + 1.2, 40, 20, 0, Math.PI * 2, 0, female ? 1.9 : 1.55), hair, 1.03), hc.x, hc.y, hc.z);
  back.rotation.x = -1.25;
  head.add(back);
  // หน้าม้า / ผมปัดข้าง
  const fringe = at(part(new THREE.SphereGeometry(13, 24, 14), hair, 1), female ? -3 : 4, hc.y + 14.5, 16.5);
  fringe.scale.set(female ? 1.6 : 1.45, 0.46, 0.8);
  fringe.rotation.set(-0.35, 0, female ? 0.28 : -0.22);
  head.add(fringe);
  if (t.role === "teacher-f") {
    head.add(at(part(new THREE.SphereGeometry(10.5, 22, 16), hair, 1.05), 0, hc.y + 27, -6)); // มวยผม
  } else if (t.role === "girl") {
    if (t.style === 2) {
      for (const s of [-1, 1]) head.add(at(part(new THREE.SphereGeometry(8.5, 18, 12), hair, 1.06), s * 25, hc.y + 10, -4)); // จุก
    } else {
      const tail = at(part(new THREE.CapsuleGeometry(6, 16, 6, 12), hair, 1.06), 0, hc.y - 4, -27); // หางม้า/ผมยาวด้านหลัง
      tail.rotation.x = 0.35;
      head.add(tail);
    }
    if (t.bow) {
      const bowMat = clay(t.bow, 0.45);
      const bow = at(new THREE.Group(), 15, hc.y + 21, 10);
      for (const s of [-1, 1]) {
        const wing = at(part(new THREE.ConeGeometry(3.4, 6.5, 12), bowMat, 1.1), s * 3.6, 0, 0);
        wing.rotation.z = s * Math.PI / 2;
        bow.add(wing);
      }
      bow.add(new THREE.Mesh(new THREE.SphereGeometry(2, 10, 8), bowMat));
      bow.rotation.set(-0.3, 0.4, 0.3);
      head.add(bow);
    }
  }
  // ไฮไลต์ผม (แถบแสงบนหัว)
  const shine = at(new THREE.Mesh(new THREE.TorusGeometry(15, 1.1, 6, 24, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false })), -2, hc.y + 13, 10);
  shine.rotation.set(-0.9, 0, 0.9);
  head.add(shine);

  return { root, hips, torso, head, armL, armR, legL, legR, eyes };
}

/** ท่าเต้นดิสโก้ (ขยับตามเวลา t วินาที) — เด้งตามจังหวะ ส่ายสะโพก ชูแขนสลับ เตะขา กะพริบตา */
export function danceClassMascot(rig: ClassMascotRig, t: number) {
  const b = t * 7; // ≈ 1.1 จังหวะ/วินาที
  const up = Math.abs(Math.sin(b));
  rig.root.position.y = up * 3.2;
  // ยืด-ยุบเล็กน้อยตอนลงพื้น (คงปริมาตร)
  const sq = 1 + (up - 0.5) * 0.05;
  rig.root.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  rig.root.rotation.y = Math.sin(t * 0.6) * 0.38;
  rig.hips.position.x = Math.sin(b) * 2.4;
  rig.hips.rotation.z = Math.sin(b) * 0.09;
  rig.torso.rotation.z = -Math.sin(b) * 0.15;
  rig.torso.rotation.y = Math.sin(b * 0.5) * 0.22;
  rig.head.rotation.z = Math.sin(b + 0.6) * 0.16;
  rig.head.rotation.x = Math.sin(b * 2) * 0.05;
  const swap = Math.sin(b * 0.5);
  rig.armL.rotation.z = -(0.3 + 2.2 * Math.max(0, swap));
  rig.armR.rotation.z = 0.3 + 2.2 * Math.max(0, -swap);
  rig.armL.rotation.x = Math.sin(b) * 0.25;
  rig.armR.rotation.x = -Math.sin(b) * 0.25;
  rig.legL.rotation.x = -Math.max(0, Math.sin(b)) * 0.4;
  rig.legR.rotation.x = -Math.max(0, -Math.sin(b)) * 0.4;
  const blink = t % 3.4 > 3.28 ? 0.12 : 1; // กะพริบช่วงท้ายรอบ (t=0 ตาเปิด)
  for (const e of rig.eyes) e.scale.y = blink;
}

/** ท่ายืนนิ่ง (หยุดเต้น) */
export function restClassMascot(rig: ClassMascotRig) {
  danceClassMascot(rig, 0);
  for (const e of rig.eyes) e.scale.y = 1;
  rig.armL.rotation.set(0, 0, -0.28);
  rig.armR.rotation.set(0, 0, 0.28);
}
