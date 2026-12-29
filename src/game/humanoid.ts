import * as THREE from 'three';
import type { Appearance, OutfitId } from './types';
import { OUTFIT_COLORS } from './data';
import { SKIN_TONES, HAIR_COLORS } from './data';
import { createGlbHumanoid } from './glbModels';

export type HumanoidStyle = OutfitId | 'inmate' | 'officer' | 'worker' | 'doctor' | 'bartender' | 'clerk'
  // Role outfits: federal agents, tactical units, medical, legal, prison staff and street looks.
  | 'fbi' | 'swat' | 'nurse' | 'lawyer' | 'judge' | 'corrections' | 'gang' | 'homeless' | 'paramedic';
/** Face expressions. The mouth, brows and eyelids move to match. */
export type HumanoidExpression = 'neutral' | 'angry' | 'afraid' | 'downed' | 'pleased';
export type HumanoidPose = 'stand' | 'crouch' | 'sit' | 'lean' | 'work' | 'attack' | 'block'
  // Unarmed combat, hit reactions, takedown holds and finishing moves.
  | 'jabL' | 'cross' | 'hook' | 'uppercut' | 'kick' | 'sweep' | 'push' | 'clinch' | 'knee' | 'elbow' | 'headbutt'
  | 'stagger' | 'blockHit' | 'dodgeP' | 'surrender' | 'choke' | 'choked' | 'slam' | 'stomp' | 'getup'
  // Searching bodies and handling their items.
  | 'searchLow' | 'searchHigh' | 'searchDead' | 'inspect'
  // Role poses: cuffed or restrained, using a console or lock, carrying a box.
  | 'arrest' | 'interact' | 'carry';

// ── Shared geometry cache ───────────────────────────────────────────────
const geoCache = new Map<string, THREE.BufferGeometry>();
function box(): THREE.BufferGeometry {
  if (!geoCache.has('box')) geoCache.set('box', new THREE.BoxGeometry(1, 1, 1));
  return geoCache.get('box')!;
}
function sphere(seg = 10, rings = 8): THREE.BufferGeometry {
  const k = `sph:${seg}:${rings}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(0.5, seg, rings));
  return geoCache.get(k)!;
}
// Sphere section: phi runs around Y (phi = PI/2 faces +Z), theta runs from the top pole down.
function shell(seg: number, rings: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number): THREE.BufferGeometry {
  const k = `sh:${seg}:${rings}:${phiStart.toFixed(2)}:${phiLength.toFixed(2)}:${thetaStart.toFixed(2)}:${thetaLength.toFixed(2)}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(0.5, seg, rings, phiStart, phiLength, thetaStart, thetaLength));
  return geoCache.get(k)!;
}
function cyl(seg = 8, topRatio = 1): THREE.BufferGeometry {
  const k = `cyl:${seg}:${topRatio.toFixed(2)}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(0.5 * topRatio, 0.5, 1, seg));
  return geoCache.get(k)!;
}
// Box whose top face is scaled by kx / kz relative to its bottom face (chest, hips, coat flare).
function taperBox(kx = 1, kz = 1): THREE.BufferGeometry {
  const k = `tb:${kx.toFixed(2)}:${kz.toFixed(2)}`;
  if (!geoCache.has(k)) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0.49) { pos.setX(i, pos.getX(i) * kx); pos.setZ(i, pos.getZ(i) * kz); }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    geoCache.set(k, g);
  }
  return geoCache.get(k)!;
}
function torus(r: number, t: number): THREE.BufferGeometry {
  const k = `tor:${r}:${t}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.TorusGeometry(r, t, 6, 16));
  return geoCache.get(k)!;
}
function hairCap(): THREE.BufferGeometry { return shell(14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52); }
function beardShell(): THREE.BufferGeometry { return shell(12, 6, Math.PI / 2 - 0.46 * Math.PI, 0.92 * Math.PI, 0.54 * Math.PI, 0.36 * Math.PI); }

// ── Vertex-color slots ──────────────────────────────────────────────────
// Every part is baked into one mesh with vertex colors. Outfit slots get new colors in setOutfit.
const SLOT = {
  TOP: 0, BOTTOM: 1, ACCENT: 2, SHOE: 3, CAP: 4,
  SKIN: 5, HAIR: 6, DARK: 7, WHITE: 8, METAL: 9, SCAR: 10, TATTOO: 11, MOUTH: 12, BEARD: 13, GLASS: 14,
  // Role gear slots: main kit (vest, hood, robe), trim (pouches, bandana, reflective stripes) and dark hardware (radio, helmet).
  GEAR_A: 15, GEAR_B: 16, GEAR_C: 17,
} as const;
const SLOT_COUNT = 18;
const SLOT_SHADE: Partial<Record<number, number>> = { [SLOT.METAL]: 0.94 };
const DUMMY = new THREE.MeshBasicMaterial();

function paint(o: THREE.Mesh, slot: number, shade?: number): THREE.Mesh {
  o.userData.slot = slot;
  o.userData.shade = shade ?? SLOT_SHADE[slot] ?? 1;
  o.castShadow = true; o.receiveShadow = false;
  return o;
}

function mesh(g: THREE.BufferGeometry, slot: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, shade?: number): THREE.Mesh {
  const o = new THREE.Mesh(g, DUMMY);
  o.scale.set(sx, sy, sz); o.position.set(x, y, z);
  return paint(o, slot, shade);
}

export interface HumanoidRig {
  group: THREE.Group;
  body: THREE.Group;
  /** Right arm pivot. Held weapons are attached here. */
  armR: THREE.Group;
  height: number;
  eyeHeight: number;
  style: HumanoidStyle;
  readonly pose: HumanoidPose;
  update: (dt: number, speed: number) => void;
  setPose: (pose: HumanoidPose) => void;
  setOutfit: (style: HumanoidStyle, seed?: number) => void;
  setOpacity: (o: number) => void;
  /** Change the face expression (optional; defaults to 'neutral'). */
  setExpression: (expr: HumanoidExpression) => void;
  readonly expression: HumanoidExpression;
  /** Free the per-character geometries and material (call after removing the group). */
  dispose: () => void;
}

// Shared face materials (one GPU material for every character).
const MOUTH_MAT = new THREE.MeshStandardMaterial({ color: 0x4a2624, roughness: 0.86 });
const MOUTH_DARK_MAT = new THREE.MeshStandardMaterial({ color: 0x1c0f0f, roughness: 0.9 });

// ── Pose targets ────────────────────────────────────────────────────────
interface PoseTarget {
  bodyY: number; bodyRX: number; bodyRZ: number;
  legL: number; legR: number; shinL: number; shinR: number; legLz: number; legRz: number;
  armLx: number; armRx: number; armLz: number; armRz: number; headX: number;
}
const POSE_KEYS: (keyof PoseTarget)[] = ['bodyY', 'bodyRX', 'bodyRZ', 'legL', 'legR', 'shinL', 'shinR', 'legLz', 'legRz', 'armLx', 'armRx', 'armLz', 'armRz', 'headX'];
const POSES: Record<HumanoidPose, PoseTarget> = {
  stand: { bodyY: 0, bodyRX: 0, bodyRZ: 0, legL: 0, legR: 0, shinL: 0.03, shinR: 0.03, legLz: 0, legRz: 0, armLx: 0, armRx: 0, armLz: -0.06, armRz: 0.06, headX: 0 },
  // knees bent, hips dropped 0.25 so the feet stay on the ground
  crouch: { bodyY: -0.25, bodyRX: 0.24, bodyRZ: 0, legL: -1.15, legR: -1.15, shinL: 1.32, shinR: 1.32, legLz: -0.06, legRz: 0.06, armLx: -0.42, armRx: -0.42, armLz: -0.12, armRz: 0.12, headX: -0.12 },
  // seated on a 0.5 m bench: hips at 0.48, thighs level, shins down, hands near the lap
  sit: { bodyY: -0.36, bodyRX: 0.05, bodyRZ: 0, legL: -1.52, legR: -1.52, shinL: 1.52, shinR: 1.52, legLz: -0.04, legRz: 0.04, armLx: -0.62, armRx: -0.62, armLz: 0.16, armRz: -0.16, headX: 0 },
  // shoulder against a wall: torso tilted, right hand raised beside the head, left hand on the hip
  lean: { bodyY: 0.03, bodyRX: 0.04, bodyRZ: 0.12, legL: 0.06, legR: 0.14, shinL: 0.06, shinR: 0.2, legLz: -0.04, legRz: 0.1, armLx: -0.28, armRx: -2.15, armLz: -0.4, armRz: 0.32, headX: -0.06 },
  // bent over a task with both arms forward; a small working cycle runs in update()
  work: { bodyY: 0.015, bodyRX: 0.3, bodyRZ: 0, legL: -0.2, legR: -0.12, shinL: 0.34, shinR: 0.26, legLz: 0, legRz: 0, armLx: -0.8, armRx: -0.8, armLz: -0.12, armRz: 0.12, headX: 0.16 },
  // a swing: weight forward, lead arm thrown out, rear arm cocked
  attack: { bodyY: -0.06, bodyRX: 0.26, bodyRZ: 0, legL: -0.5, legR: 0.38, shinL: 0.55, shinR: 0.42, legLz: -0.06, legRz: 0.08, armLx: -1.15, armRx: -2.25, armLz: -0.18, armRz: 0.22, headX: 0.12 },
  // guard stance: forearms up, knees soft
  block: { bodyY: -0.09, bodyRX: 0.14, bodyRZ: 0, legL: -0.42, legR: 0.18, shinL: 0.6, shinR: 0.34, legLz: -0.08, legRz: 0.08, armLx: -1.9, armRx: -1.9, armLz: 0.34, armRz: -0.34, headX: 0.1 },
  // ── Unarmed combat poses ───────────────────────────────────────────────
  jabL: { bodyY: -0.05, bodyRX: 0.2, bodyRZ: -0.12, legL: -0.45, legR: 0.32, shinL: 0.5, shinR: 0.38, legLz: -0.06, legRz: 0.08, armLx: -2.35, armRx: -1.85, armLz: 0.08, armRz: 0.3, headX: 0.1 },
  cross: { bodyY: -0.07, bodyRX: 0.24, bodyRZ: 0.16, legL: -0.4, legR: 0.3, shinL: 0.5, shinR: 0.36, legLz: -0.08, legRz: 0.1, armLx: -1.75, armRx: -2.45, armLz: 0.28, armRz: 0.02, headX: 0.1 },
  hook: { bodyY: -0.08, bodyRX: 0.18, bodyRZ: 0.28, legL: -0.42, legR: 0.3, shinL: 0.55, shinR: 0.36, legLz: -0.1, legRz: 0.1, armLx: -1.7, armRx: -1.7, armLz: -0.55, armRz: 0.95, headX: 0.08 },
  uppercut: { bodyY: -0.2, bodyRX: 0.3, bodyRZ: -0.2, legL: -0.7, legR: 0.2, shinL: 0.9, shinR: 0.55, legLz: -0.08, legRz: 0.1, armLx: -1.6, armRx: -0.7, armLz: 0.3, armRz: 0.12, headX: -0.15 },
  kick: { bodyY: -0.04, bodyRX: -0.16, bodyRZ: 0.06, legL: 0.1, legR: -1.35, shinL: 0.12, shinR: 0.18, legLz: -0.05, legRz: 0.04, armLx: -0.9, armRx: -0.5, armLz: -0.5, armRz: 0.5, headX: 0.06 },
  sweep: { bodyY: -0.42, bodyRX: 0.42, bodyRZ: -0.1, legL: -1.5, legR: -0.5, shinL: 1.6, shinR: 0.2, legLz: -0.1, legRz: 0.85, armLx: -0.7, armRx: -0.9, armLz: -0.45, armRz: 0.35, headX: 0.1 },
  push: { bodyY: -0.08, bodyRX: 0.34, bodyRZ: 0, legL: -0.55, legR: 0.42, shinL: 0.6, shinR: 0.4, legLz: -0.06, legRz: 0.08, armLx: -1.62, armRx: -1.62, armLz: 0.1, armRz: -0.1, headX: 0.14 },
  clinch: { bodyY: -0.1, bodyRX: 0.22, bodyRZ: 0, legL: -0.4, legR: 0.3, shinL: 0.5, shinR: 0.4, legLz: -0.08, legRz: 0.08, armLx: -1.35, armRx: -1.35, armLz: 0.22, armRz: -0.22, headX: 0.12 },
  knee: { bodyY: -0.1, bodyRX: 0.16, bodyRZ: 0.05, legL: -0.2, legR: -1.15, shinL: 0.3, shinR: 1.25, legLz: -0.06, legRz: 0.05, armLx: -1.25, armRx: -1.25, armLz: 0.26, armRz: -0.26, headX: 0.1 },
  elbow: { bodyY: -0.08, bodyRX: 0.2, bodyRZ: 0.3, legL: -0.42, legR: 0.28, shinL: 0.52, shinR: 0.36, legLz: -0.08, legRz: 0.08, armLx: -1.8, armRx: -1.95, armLz: 0.3, armRz: 0.9, headX: 0.12 },
  headbutt: { bodyY: -0.08, bodyRX: 0.4, bodyRZ: 0, legL: -0.5, legR: 0.42, shinL: 0.62, shinR: 0.4, legLz: -0.06, legRz: 0.08, armLx: -0.9, armRx: -0.9, armLz: 0.25, armRz: -0.25, headX: 0.42 },
  // knocked backwards by a blow
  stagger: { bodyY: -0.06, bodyRX: -0.3, bodyRZ: 0.12, legL: 0.24, legR: -0.2, shinL: 0.2, shinR: 0.4, legLz: -0.1, legRz: 0.1, armLx: -0.9, armRx: -1.2, armLz: -0.7, armRz: 0.75, headX: -0.35 },
  // a blow taken on the guard, body turned away
  blockHit: { bodyY: -0.12, bodyRX: 0.02, bodyRZ: 0.1, legL: -0.46, legR: 0.26, shinL: 0.64, shinR: 0.4, legLz: -0.08, legRz: 0.08, armLx: -2.05, armRx: -2.05, armLz: 0.42, armRz: -0.42, headX: 0.2 },
  // slipping a blow to the side
  dodgeP: { bodyY: -0.06, bodyRX: -0.1, bodyRZ: -0.3, legL: -0.3, legR: 0.34, shinL: 0.44, shinR: 0.36, legLz: -0.14, legRz: 0.12, armLx: -1.2, armRx: -1.2, armLz: 0.35, armRz: -0.35, headX: 0.05 },
  // hands up, done fighting
  surrender: { bodyY: -0.04, bodyRX: -0.06, bodyRZ: 0, legL: -0.12, legR: 0.1, shinL: 0.2, shinR: 0.16, legLz: -0.06, legRz: 0.06, armLx: -2.85, armRx: -2.85, armLz: 0.45, armRz: -0.45, headX: -0.12 },
  // standing behind, arm across the neck
  choke: { bodyY: -0.06, bodyRX: 0.16, bodyRZ: 0, legL: -0.3, legR: 0.3, shinL: 0.42, shinR: 0.36, legLz: -0.08, legRz: 0.08, armLx: -1.7, armRx: -1.75, armLz: -0.2, armRz: -0.55, headX: 0.16 },
  // held from behind, hands pulling at the arm
  choked: { bodyY: 0.02, bodyRX: -0.22, bodyRZ: 0.06, legL: -0.12, legR: 0.18, shinL: 0.3, shinR: 0.26, legLz: -0.06, legRz: 0.06, armLx: -2.1, armRx: -2.1, armLz: 0.42, armRz: -0.42, headX: -0.2 },
  // bent low, both arms driving something down (throw or finishing blow)
  slam: { bodyY: -0.28, bodyRX: 0.5, bodyRZ: 0, legL: -0.9, legR: 0.35, shinL: 1.05, shinR: 0.6, legLz: -0.1, legRz: 0.1, armLx: -0.55, armRx: -0.55, armLz: 0.16, armRz: -0.16, headX: 0.3 },
  // boot raised for a stomp
  stomp: { bodyY: -0.02, bodyRX: -0.08, bodyRZ: 0.05, legL: 0.06, legR: -1.25, shinL: 0.1, shinR: 0.5, legLz: -0.05, legRz: 0.04, armLx: -0.6, armRx: -0.7, armLz: -0.45, armRz: 0.45, headX: 0.2 },
  // pushing up from the floor
  getup: { bodyY: -0.44, bodyRX: 0.5, bodyRZ: 0, legL: -1.55, legR: -0.75, shinL: 1.5, shinR: 1.45, legLz: -0.08, legRz: 0.08, armLx: -0.75, armRx: -0.5, armLz: 0.15, armRz: -0.1, headX: 0.25 },
  // ── Searching and handling items ───────────────────────────────────────
  // down on one knee, hunched over someone on the ground, both hands working low
  searchLow: { bodyY: -0.5, bodyRX: 0.62, bodyRZ: 0.05, legL: -1.5, legR: -1.1, shinL: 1.62, shinR: 1.5, legLz: -0.08, legRz: 0.1, armLx: -0.95, armRx: -1.08, armLz: 0.14, armRz: -0.08, headX: 0.4 },
  // kneeling low over someone who is dead or lying flat, one hand braced on the floor
  searchDead: { bodyY: -0.58, bodyRX: 0.8, bodyRZ: 0.08, legL: -1.62, legR: -1.04, shinL: 1.7, shinR: 1.5, legLz: -0.07, legRz: 0.12, armLx: -1.16, armRx: -1.36, armLz: 0.1, armRz: -0.06, headX: 0.54 },
  // standing, bent toward a standing person, hands at their coat and pockets
  searchHigh: { bodyY: -0.1, bodyRX: 0.42, bodyRZ: 0, legL: -0.46, legR: 0.32, shinL: 0.56, shinR: 0.36, legLz: -0.06, legRz: 0.08, armLx: -1.02, armRx: -1.14, armLz: 0.16, armRz: -0.1, headX: 0.3 },
  // holding a small item up near the face and looking it over
  inspect: { bodyY: -0.02, bodyRX: 0.1, bodyRZ: 0.03, legL: -0.1, legR: 0.08, shinL: 0.16, shinR: 0.12, legLz: -0.04, legRz: 0.04, armLx: -1.95, armRx: -1.72, armLz: 0.3, armRz: -0.26, headX: 0.24 },
  // ── Role poses ──────────────────────────────────────────────────────────
  // cuffed or held: chest pushed forward, both hands drawn behind the back, feet apart
  arrest: { bodyY: -0.04, bodyRX: 0.16, bodyRZ: 0, legL: -0.16, legR: 0.14, shinL: 0.24, shinR: 0.2, legLz: -0.08, legRz: 0.08, armLx: 0.42, armRx: 0.42, armLz: -0.3, armRz: 0.3, headX: 0.2 },
  // reaching forward with the right hand to use a panel, console or lock
  interact: { bodyY: -0.01, bodyRX: 0.08, bodyRZ: 0.04, legL: -0.12, legR: 0.08, shinL: 0.18, shinR: 0.12, legLz: -0.04, legRz: 0.04, armLx: -0.14, armRx: -1.32, armLz: -0.04, armRz: -0.06, headX: 0.16 },
  // both arms low in front, holding a box or bundle
  carry: { bodyY: -0.02, bodyRX: 0.07, bodyRZ: 0, legL: -0.08, legR: 0.08, shinL: 0.14, shinR: 0.12, legLz: -0.04, legRz: 0.04, armLx: -0.98, armRx: -0.98, armLz: 0.12, armRz: -0.12, headX: 0.06 },
};

interface BakeItem { geo: THREE.BufferGeometry; slot: number; shade: number; }

/**
 * Create a character. Uses a real rigged GLB person when the style has one loaded (see glbModels.ts);
 * otherwise, and always for the built-in modelled rigs, uses the procedural builder below.
 */
export function createHumanoid(appearance: Appearance, style: HumanoidStyle, seed = 0): HumanoidRig {
  const glb = createGlbHumanoid(appearance, style, seed);
  return glb ?? createHumanoidProcedural(appearance, style, seed);
}

/** Built-in modelled rig. Used for the player, the character creator and the uniformed roles. */
export function createHumanoidProcedural(appearance: Appearance, style: HumanoidStyle, seed = 0): HumanoidRig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // ── One vertex-colored material per character ─────────────────────────
  const palMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.06 });
  const slotColors: number[] = new Array(SLOT_COUNT).fill(0xffffff);
  const recolorables: { attr: THREE.BufferAttribute; slots: Uint8Array; shades: Float32Array }[] = [];
  const hexColor = new THREE.Color();

  const skinColor = SKIN_TONES[Math.max(0, Math.min(SKIN_TONES.length - 1, appearance.skin))];
  const hairColor = HAIR_COLORS[Math.max(0, Math.min(HAIR_COLORS.length - 1, appearance.hairColor))] ?? appearance.hairColor;
  // fixed slots (outfit slots are set in applyStyle)
  slotColors[SLOT.SKIN] = skinColor;
  slotColors[SLOT.HAIR] = hairColor;
  slotColors[SLOT.DARK] = 0x111114;
  slotColors[SLOT.WHITE] = 0xf0ece2;
  slotColors[SLOT.METAL] = 0xd9b45a;
  slotColors[SLOT.SCAR] = 0x8c4b45;
  slotColors[SLOT.TATTOO] = 0x2a3038;
  slotColors[SLOT.MOUTH] = 0x5e302e;
  slotColors[SLOT.BEARD] = new THREE.Color(hairColor).multiplyScalar(appearance.facialHair === 'stubble' ? 0.8 : 0.95).getHex();
  slotColors[SLOT.GLASS] = 0x16161a;

  function applyColors(): void {
    for (const r of recolorables) {
      const arr = r.attr.array as Float32Array;
      for (let i = 0; i < r.slots.length; i++) {
        hexColor.setHex(slotColors[r.slots[i]]);
        const s = r.shades[i];
        arr[i * 3] = hexColor.r * s; arr[i * 3 + 1] = hexColor.g * s; arr[i * 3 + 2] = hexColor.b * s;
      }
      r.attr.needsUpdate = true;
    }
  }

  // Merge source geometries (already in part-local space) into one vertex-colored mesh.
  function mergedPart(items: BakeItem[]): THREE.Mesh {
    let vCount = 0, iCount = 0;
    for (const it of items) {
      const p = it.geo.attributes.position as THREE.BufferAttribute;
      vCount += p.count;
      iCount += it.geo.index ? it.geo.index.count : p.count;
    }
    const pos = new Float32Array(vCount * 3), nrm = new Float32Array(vCount * 3), col = new Float32Array(vCount * 3);
    const slots = new Uint8Array(vCount), shades = new Float32Array(vCount);
    const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    let vo = 0, io = 0;
    for (const it of items) {
      const g = it.geo;
      const p = g.attributes.position as THREE.BufferAttribute;
      const n = g.attributes.normal as THREE.BufferAttribute;
      pos.set(p.array as Float32Array, vo * 3);
      nrm.set(n.array as Float32Array, vo * 3);
      for (let k = 0; k < p.count; k++) { slots[vo + k] = it.slot; shades[vo + k] = it.shade; }
      const ix = g.index;
      if (ix) { for (let k = 0; k < ix.count; k++) idx[io + k] = vo + ix.getX(k); io += ix.count; }
      else { for (let k = 0; k < p.count; k++) idx[io + k] = vo + k; io += p.count; }
      vo += p.count;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    const attr = new THREE.BufferAttribute(col, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', attr);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    recolorables.push({ attr, slots, shades });
    const m = new THREE.Mesh(geo, palMat);
    m.castShadow = true; m.receiveShadow = false;
    return m;
  }

  // Bake a single mesh in place (keeps its own position / rotation / scale and visibility toggle).
  function paintSingle(m: THREE.Mesh): void {
    const item: BakeItem = { geo: m.geometry.clone(), slot: (m.userData.slot as number) ?? SLOT.DARK, shade: (m.userData.shade as number) ?? 1 };
    m.geometry = mergedPart([item]).geometry;
    m.material = palMat;
    m.castShadow = true; m.receiveShadow = false;
  }

  // Matrix of `o` relative to `root` (root's own transform excluded).
  const relTmp = new THREE.Matrix4();
  function relMatrix(o: THREE.Object3D, root: THREE.Object3D, out: THREE.Matrix4): void {
    const chain: THREE.Object3D[] = [];
    let c: THREE.Object3D | null = o;
    while (c && c !== root) { chain.push(c); c = c.parent; }
    out.identity();
    for (let i = chain.length - 1; i >= 0; i--) {
      chain[i].updateMatrix();
      out.multiply(relTmp.copy(chain[i].matrix));
    }
  }

  // Collapse the mesh children of `root` into one mesh under `root`.
  function bakeChildren(root: THREE.Object3D, opts: { directOnly?: boolean; skip?: (m: THREE.Mesh) => boolean } = {}): THREE.Mesh | null {
    const items: BakeItem[] = [];
    const remove: THREE.Mesh[] = [];
    const visit = (o: THREE.Object3D): void => {
      for (const c of [...o.children]) {
        const m = c as THREE.Mesh;
        if (m.isMesh) {
          if (opts.skip?.(m)) continue;
          const geo = m.geometry.clone();
          const rel = new THREE.Matrix4();
          relMatrix(m, root, rel);
          geo.applyMatrix4(rel);
          items.push({ geo, slot: (m.userData.slot as number) ?? SLOT.DARK, shade: (m.userData.shade as number) ?? 1 });
          remove.push(m);
        } else if (!opts.directOnly) visit(c);
      }
    };
    visit(root);
    if (!items.length) return null;
    for (const m of remove) m.removeFromParent();
    if (!opts.directOnly) {
      const prune = (o: THREE.Object3D): void => {
        for (const c of [...o.children]) {
          if ((c as THREE.Mesh).isMesh) continue;
          prune(c);
          if (!c.children.length) c.removeFromParent();
        }
      };
      prune(root);
    }
    const merged = mergedPart(items);
    root.add(merged);
    return merged;
  }

  // ── Proportions ────────────────────────────────────────────────────────
  const w = (appearance.build * 0.3);
  const shoulder = 0.94 + w;
  const heightScale = 0.92 * (0.94 + (appearance.height - 1) * 0.9);
  const gScale = 0.9 + appearance.build * 0.14;
  const [hx, hy, hz] = appearance.faceShape === 'square' ? [1.08, 0.95, 1] : appearance.faceShape === 'long' ? [0.9, 1.1, 0.94] : appearance.faceShape === 'round' ? [1.06, 0.98, 1.04] : [1, 1, 1];

  const hipW = 0.42 * gScale;
  const waistW = 0.46 * gScale;
  const chestBottomW = 0.52 * shoulder * gScale;
  const chestTopW = 0.60 * shoulder * gScale;
  const armX = 0.355 * shoulder * gScale;
  const hipX = 0.115 * gScale;

  // hip pivot: the torso, arms and head lean from the hips; the legs stay planted
  const PIVOT = 0.9;
  const torsoG = new THREE.Group();
  body.add(torsoG);

  // ── Pelvis ─────────────────────────────────────────────────────────────
  body.add(mesh(taperBox(1.07, 1.02), SLOT.BOTTOM, hipW, 0.22, 0.265, 0, 0.85, 0));                       // hips 0.74–0.96

  // ── Belt, torso ────────────────────────────────────────────────────────
  const belt = mesh(box(), SLOT.ACCENT, 0.48 * gScale, 0.065, 0.30, 0, 0.975, 0); torsoG.add(belt);
  torsoG.add(mesh(box(), SLOT.METAL, 0.075, 0.052, 0.03, 0, 0.975, 0.156));                               // buckle

  torsoG.add(mesh(taperBox(chestBottomW / waistW, 1.06), SLOT.TOP, waistW, 0.26, 0.285, 0, 1.09, 0));    // abdomen 0.96–1.22
  torsoG.add(mesh(taperBox(chestTopW / chestBottomW, 1.11), SLOT.TOP, chestBottomW, 0.30, 0.30, 0, 1.37, 0)); // chest 1.22–1.52
  torsoG.add(mesh(taperBox(0.58, 0.72), SLOT.TOP, chestTopW, 0.085, 0.335, 0, 1.562, 0));                // traps / shoulder slope

  const collar = mesh(cyl(10), SLOT.ACCENT, 0.33, 0.07, 0.30, 0, 1.585, 0);
  torsoG.add(collar);

  // Long coat / jacket skirt
  const coat = new THREE.Group();
  coat.add(mesh(taperBox(0.78, 0.84), SLOT.TOP, 0.58 * shoulder * gScale, 0.58, 0.36, 0, 0.70, 0));
  coat.add(mesh(box(), SLOT.BOTTOM, 0.022, 0.52, 0.02, 0, 0.70, 0.168));
  coat.visible = false; torsoG.add(coat);

  // Tie (knot + blade)
  const tie = new THREE.Group();
  tie.add(mesh(taperBox(1.5, 1), SLOT.ACCENT, 0.07, 0.062, 0.035, 0, 1.475, 0.166));
  tie.add(mesh(taperBox(0.72, 1), SLOT.ACCENT, 0.088, 0.34, 0.028, 0, 1.27, 0.162));
  tie.visible = false; torsoG.add(tie);

  // Badge
  const badge = new THREE.Group();
  badge.add(mesh(box(), SLOT.METAL, 0.095, 0.115, 0.024, 0, 0, 0));
  badge.add(mesh(box(), SLOT.DARK, 0.05, 0.055, 0.012, 0, 0.005, 0.014));
  badge.position.set(-0.19 * shoulder * gScale, 1.40, 0.162); badge.visible = false; torsoG.add(badge);

  // Chest tattoo
  if (appearance.tattoo) torsoG.add(mesh(box(), SLOT.TATTOO, 0.125, 0.10, 0.02, -0.13 * shoulder, 1.39, 0.168));

  // Chain with pendant
  const chain = new THREE.Group();
  const chainRing = paint(new THREE.Mesh(torus(0.155, 0.017), DUMMY), SLOT.METAL);
  chainRing.rotation.x = Math.PI / 2 + 0.42; chainRing.position.set(0, 1.49, 0.112); chain.add(chainRing);
  chain.add(mesh(box(), SLOT.METAL, 0.05, 0.06, 0.022, 0, 1.40, 0.168));
  chain.visible = false; torsoG.add(chain);

  // ── Arms ───────────────────────────────────────────────────────────────
  const armW = 0.152 * (0.9 + appearance.build * 0.3);
  const armL = new THREE.Group(); armL.position.set(-armX, 1.47, 0);
  const armR = new THREE.Group(); armR.position.set(armX, 1.47, 0);
  let foreL: THREE.Group | null = null;
  for (const [arm, side] of [[armL, -1], [armR, 1]] as [THREE.Group, number][]) {
    arm.add(mesh(sphere(8, 6), SLOT.TOP, 0.25, 0.23, 0.26, 0, 0, 0));                                  // shoulder cap
    arm.add(mesh(cyl(7, 1.18), SLOT.TOP, armW, 0.31, armW * 1.06, 0, -0.165, 0));                       // upper arm (wider at shoulder)
    arm.add(mesh(sphere(7, 5), SLOT.TOP, 0.15, 0.13, 0.16, 0, -0.32, 0.004));                            // elbow
    const fore = new THREE.Group(); fore.position.set(0, -0.32, 0); fore.rotation.x = -0.16; arm.add(fore);
    fore.add(mesh(cyl(7, 1.2), SLOT.TOP, armW * 0.82, 0.26, armW * 0.86, 0, -0.13, 0));                  // forearm (tapers to wrist)
    fore.add(mesh(cyl(8), SLOT.ACCENT, armW * 0.92, 0.042, armW * 0.96, 0, -0.262, 0));                  // cuff
    fore.add(mesh(sphere(8, 6), SLOT.SKIN, 0.125, 0.165, 0.135, 0, -0.355, 0.012));                      // hand
    fore.add(mesh(sphere(6, 4), SLOT.SKIN, 0.055, 0.085, 0.07, side * -0.056, -0.33, 0.045));            // thumb
    if (side < 0) foreL = fore;
    torsoG.add(arm);
  }
  armL.rotation.z = -0.06; armR.rotation.z = 0.06;

  // Watch on left wrist, tattoo band on right upper arm
  const watch = mesh(cyl(8), SLOT.METAL, 0.135, 0.052, 0.142, 0, -0.256, 0);
  foreL?.add(watch);
  if (appearance.accessory !== 'watch') watch.visible = false;
  if (appearance.tattoo) armR.add(mesh(cyl(7, 1.14), SLOT.TATTOO, armW * 0.92, 0.14, armW * 0.98, 0, -0.14, 0));

  // ── Legs ───────────────────────────────────────────────────────────────
  const legW = 0.215 * (0.9 + appearance.build * 0.22);
  const legL = new THREE.Group(); legL.position.set(-hipX, 0.84, 0);
  const legR = new THREE.Group(); legR.position.set(hipX, 0.84, 0);
  const shinL = new THREE.Group(); shinL.position.set(0, -0.43, 0);
  const shinR = new THREE.Group(); shinR.position.set(0, -0.43, 0);
  for (const [leg, shin] of [[legL, shinL], [legR, shinR]] as [THREE.Group, THREE.Group][]) {
    leg.add(mesh(cyl(7, 0.84), SLOT.BOTTOM, legW, 0.42, legW * 1.08, 0, -0.21, 0));                      // thigh
    leg.add(mesh(sphere(7, 5), SLOT.BOTTOM, legW * 0.92, 0.14, legW * 1.0, 0, -0.43, 0.004));            // knee
    leg.add(shin);
    shin.add(mesh(cyl(7, 0.80), SLOT.BOTTOM, legW * 0.86, 0.35, legW * 0.9, 0, -0.175, 0));              // calf
    shin.add(mesh(cyl(8), SLOT.BOTTOM, legW * 0.9, 0.05, legW * 0.94, 0, -0.345, 0));                    // trouser hem
    shin.add(mesh(box(), SLOT.DARK, legW * 0.98, 0.045, 0.365, 0, -0.402, 0.05));                        // sole
    shin.add(mesh(sphere(9, 6), SLOT.SHOE, legW * 0.94, 0.15, 0.33, 0, -0.36, 0.06));                    // shoe
    if (leg === legR) shin.rotation.x = 0.03;
    body.add(leg);
  }

  // ── Head ───────────────────────────────────────────────────────────────
  const head = new THREE.Group(); head.position.set(0, 1.66, 0);
  torsoG.add(head);
  head.add(mesh(cyl(10), SLOT.SKIN, 0.205, 0.22, 0.205, 0, -0.20, 0));                                   // neck
  head.add(mesh(sphere(14, 12), SLOT.SKIN, 0.46 * hx, 0.52 * hy, 0.46 * hz, 0, 0.06, 0));               // skull
  head.add(mesh(sphere(12, 8), SLOT.SKIN, 0.40 * hx, 0.34 * hy, 0.42 * hz, 0, -0.10, 0.012));           // jaw
  head.add(mesh(sphere(8, 6), SLOT.SKIN, 0.20, 0.13, 0.18, 0, -0.225 * hy, 0.075));                     // chin
  head.add(mesh(taperBox(0.7, 0.8), SLOT.SKIN, 0.07, 0.16, 0.07, 0, 0.035, 0.232));                     // nose bridge
  head.add(mesh(sphere(7, 5), SLOT.SKIN, 0.085, 0.075, 0.085, 0, -0.048, 0.245));                       // nose tip
  for (const sx of [-1, 1]) head.add(mesh(sphere(6, 5), SLOT.SKIN, 0.07, 0.125, 0.09, sx * (0.23 * hx + 0.004), 0.03, -0.01)); // ears

  // Eyes (baked), brows, mouth and eyelids (separate so expressions can move them)
  const eyeY = 0.055;
  for (const sx of [-1, 1]) {
    head.add(mesh(sphere(8, 6), SLOT.WHITE, 0.078, 0.056, 0.04, sx * 0.085, eyeY, 0.202));
    head.add(mesh(sphere(6, 5), SLOT.DARK, 0.036, 0.038, 0.024, sx * 0.085, eyeY - 0.002, 0.218));
  }
  const browMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.78 });
  const browL = new THREE.Mesh(box(), browMat); browL.scale.set(0.10, 0.024, 0.03); browL.position.set(-0.085, 0.112, 0.206);
  const browR = new THREE.Mesh(box(), browMat); browR.scale.set(0.10, 0.024, 0.03); browR.position.set(0.085, 0.112, 0.206);
  const mouth = new THREE.Mesh(box(), MOUTH_MAT); mouth.scale.set(0.115, 0.022, 0.035); mouth.position.set(0, -0.105, 0.212 * hz + 0.008);
  const mouthOpen = new THREE.Mesh(box(), MOUTH_DARK_MAT); mouthOpen.scale.set(0.075, 0.05, 0.028); mouthOpen.position.set(0, -0.112, 0.208 * hz + 0.006); mouthOpen.visible = false;
  const lidL = new THREE.Mesh(box(), skinMat); lidL.scale.set(0.088, 0.064, 0.05); lidL.position.set(-0.085, eyeY, 0.208); lidL.visible = false;
  const lidR = new THREE.Mesh(box(), skinMat); lidR.scale.set(0.088, 0.064, 0.05); lidR.position.set(0.085, eyeY, 0.208); lidR.visible = false;
  const faceBits: THREE.Mesh[] = [browL, browR, mouth, mouthOpen, lidL, lidR];
  for (const m of faceBits) { m.userData.expr = true; m.castShadow = false; m.receiveShadow = false; head.add(m); }

  // Hair
  const hs = appearance.hairStyle;
  if (hs !== 'bald') {
    const buzz = hs === 'buzz' || hs === 'mohawk';
    const vol = buzz ? 1.0 : 1.035;
    const cap = paint(new THREE.Mesh(hairCap(), DUMMY), SLOT.HAIR);
    cap.scale.set(0.472 * vol * hx, 0.535 * vol * hy, 0.472 * vol * hz);
    cap.position.set(0, 0.078, -0.008); cap.rotation.x = -0.24; head.add(cap);
    if (hs === 'short') {
      head.add(mesh(sphere(8, 5), SLOT.HAIR, 0.36 * hx, 0.10, 0.15, 0.02, 0.168, 0.165));               // swept fringe
      for (const sx of [-1, 1]) head.add(mesh(box(), SLOT.HAIR, 0.032, 0.15, 0.085, sx * 0.222 * hx, 0.035, 0.055)); // sideburns
    } else if (hs === 'long') {
      head.add(mesh(taperBox(0.86, 0.72), SLOT.HAIR, 0.47 * hx, 0.62, 0.215, 0, -0.18, -0.145));        // back fall
      for (const sx of [-1, 1]) {
        head.add(mesh(sphere(8, 6), SLOT.HAIR, 0.125, 0.52, 0.24, sx * 0.212 * hx, -0.14, 0.0));         // side strands
        head.add(mesh(box(), SLOT.HAIR, 0.07, 0.30, 0.16, sx * 0.228 * hx, 0.02, 0.045));                // face framing
      }
    } else if (hs === 'bun') {
      head.add(mesh(sphere(9, 7), SLOT.HAIR, 0.26, 0.26, 0.26, 0, 0.285, -0.195));                       // bun
      head.add(mesh(sphere(8, 6), SLOT.HAIR, 0.44 * hx, 0.28, 0.2, 0, 0.10, -0.165));                    // gathered back
      for (const sx of [-1, 1]) head.add(mesh(box(), SLOT.HAIR, 0.032, 0.15, 0.085, sx * 0.222 * hx, 0.035, 0.055));
    } else if (hs === 'mohawk') {
      for (let i = 0; i < 6; i++) {
        const h = i === 0 || i === 5 ? 0.19 : i === 2 || i === 3 ? 0.27 : 0.24;
        head.add(mesh(taperBox(0.55, 0.8), SLOT.HAIR, 0.10, h, 0.115, 0, 0.30 + h / 2, 0.185 - i * 0.075));
      }
    }
  }

  // Facial hair
  const fh = appearance.facialHair;
  if (fh !== 'none') {
    const fhShade = fh === 'stubble' ? 0.8 : 0.95;
    if (fh === 'stubble' || fh === 'beard') {
      const thick = fh === 'beard' ? 1.05 : 1.02;
      const shellMesh = paint(new THREE.Mesh(beardShell(), DUMMY), SLOT.BEARD, fhShade);
      shellMesh.scale.set(0.415 * hx * thick, 0.36 * hy * thick, 0.44 * hz * thick);
      shellMesh.position.set(0, -0.10, 0.012); head.add(shellMesh);
    }
    if (fh === 'beard') {
      for (const sx of [-1, 1]) head.add(mesh(box(), SLOT.BEARD, 0.032, 0.22, 0.09, sx * 0.212 * hx, 0.0, 0.055)); // sideburns
      head.add(mesh(sphere(8, 6), SLOT.BEARD, 0.20, 0.13, 0.16, 0, -0.215 * hy, 0.16));                  // chin volume
    }
    if (fh === 'goatee') head.add(mesh(taperBox(1.15, 0.9), SLOT.BEARD, 0.14, 0.155, 0.065, 0, -0.185, 0.198));
    if (fh === 'mustache' || fh === 'beard' || fh === 'goatee') head.add(mesh(sphere(8, 4), SLOT.BEARD, fh === 'goatee' ? 0.15 : 0.20, 0.05, 0.06, 0, -0.072, 0.226));
  }

  // Glasses
  if (appearance.glasses) {
    for (const sx of [-1, 1]) {
      const ring = paint(new THREE.Mesh(torus(0.06, 0.01), DUMMY), SLOT.GLASS);
      ring.position.set(sx * 0.088, eyeY, 0.236); ring.scale.set(1.2, 0.88, 1); head.add(ring);
      head.add(mesh(box(), SLOT.GLASS, 0.014, 0.014, 0.235, sx * 0.228 * hx, eyeY + 0.01, 0.115));      // temple arm
    }
    head.add(mesh(box(), SLOT.GLASS, 0.06, 0.014, 0.014, 0, eyeY + 0.004, 0.238));
  }
  if (appearance.scar) {
    const sc = mesh(box(), SLOT.SCAR, 0.018, 0.15, 0.026, 0.145 * hx, 0.03, 0.185 * hz);
    sc.rotation.z = -0.2; sc.rotation.y = 0.42; head.add(sc);
  }

  // Guard cap
  const capGroup = new THREE.Group();
  capGroup.add(mesh(cyl(12), SLOT.CAP, 0.55, 0.12, 0.535, 0, 0.25, -0.005));                             // band
  capGroup.add(mesh(cyl(12, 1.08), SLOT.CAP, 0.55, 0.10, 0.535, 0, 0.355, -0.008));                     // crown
  capGroup.add(mesh(cyl(12, 0.94), SLOT.CAP, 0.594, 0.035, 0.578, 0, 0.418, -0.008));                   // top
  capGroup.add(mesh(cyl(12), SLOT.ACCENT, 0.558, 0.032, 0.543, 0, 0.205, -0.005));                      // trim band
  const brim = mesh(sphere(10, 5), SLOT.DARK, 0.34, 0.055, 0.25, 0, 0.212, 0.235); brim.rotation.x = 0.18; capGroup.add(brim);
  const capBadge = mesh(cyl(8), SLOT.METAL, 0.095, 0.026, 0.095, 0, 0.33, 0.265); capBadge.rotation.x = Math.PI / 2; capGroup.add(capBadge);
  capGroup.visible = false; head.add(capGroup);

  // ── Role gear ──────────────────────────────────────────────────────────
  // Every role kit is real geometry built here and toggled by applyStyle: duty belts, armour vests,
  // SWAT helmets, gang hoods and bandanas, judge robes, waistcoats, high-vis stripes and ID cards.
  // Each set is baked to its own vertex-colored mesh so hidden gear costs nothing to draw.
  const gear: Record<string, THREE.Group> = {};
  const gearGroup = (name: string, parent: THREE.Object3D): THREE.Group => {
    const gg = new THREE.Group(); gg.visible = false; parent.add(gg); gear[name] = gg; return gg;
  };
  // Duty belt: radio with antenna, pouches, baton in its loop and a ring of keys (torsoG, torso-space coords)
  {
    const g0 = gearGroup('dutyBelt', torsoG);
    g0.add(mesh(box(), SLOT.GEAR_C, 0.075, 0.115, 0.05, -0.155, 1.0, 0.158));
    g0.add(mesh(cyl(6), SLOT.DARK, 0.02, 0.11, 0.02, -0.18, 1.082, 0.15));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.05, 0.04, 0.012, -0.155, 1.02, 0.186));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.095, 0.105, 0.06, 0.085, 0.985, 0.16));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.06, 0.03, 0.014, 0.085, 0.995, 0.192));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.08, 0.09, 0.06, 0.185, 0.985, 0.125));
    g0.add(mesh(cyl(6), SLOT.DARK, 0.042, 0.28, 0.042, 0.278, 0.83, 0.02));
    g0.add(mesh(cyl(6), SLOT.DARK, 0.05, 0.085, 0.05, 0.278, 0.965, 0.02));
    const ring = paint(new THREE.Mesh(torus(0.032, 0.008), DUMMY), SLOT.METAL); ring.position.set(-0.245, 0.905, 0.07); ring.rotation.y = Math.PI / 2; g0.add(ring);
    g0.add(mesh(box(), SLOT.METAL, 0.02, 0.075, 0.035, -0.245, 0.86, 0.072));
    g0.add(mesh(box(), SLOT.METAL, 0.02, 0.065, 0.03, -0.22, 0.855, 0.07));
    bakeChildren(g0);
  }
  // Body armour vest: padded shell, shoulder straps, belt pouches and front panels
  {
    const g0 = gearGroup('armour', torsoG);
    g0.add(mesh(taperBox(1.04, 1.02), SLOT.GEAR_A, chestTopW * 0.96, 0.36, 0.345, 0, 1.355, 0));
    for (const sx of [-1, 1]) {
      g0.add(mesh(box(), SLOT.GEAR_A, chestTopW * 0.3, 0.055, 0.3, sx * chestTopW * 0.24, 1.555, 0));
      g0.add(mesh(box(), SLOT.GEAR_B, 0.085, 0.1, 0.07, sx * chestTopW * 0.2, 1.2, 0.155));
    }
    g0.add(mesh(box(), SLOT.GEAR_B, 0.15, 0.12, 0.03, -0.1, 1.37, 0.178));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.17, 0.1, 0.03, 0.1, 1.37, 0.178));
    g0.add(mesh(box(), SLOT.GEAR_B, chestTopW * 0.52, 0.05, 0.03, 0, 1.255, 0.174));
    bakeChildren(g0);
  }
  // SWAT helmet: dome, rim, goggles, side rails, headset cups, chin strap and top ridge (head space)
  {
    const g0 = gearGroup('helmet', head);
    g0.add(mesh(shell(12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), SLOT.GEAR_C, 0.58, 0.66, 0.6, 0, 0.075, -0.008));
    g0.add(mesh(cyl(12), SLOT.GEAR_C, 0.575, 0.085, 0.595, 0, 0.045, -0.005));
    g0.add(mesh(box(), SLOT.GEAR_A, 0.46, 0.125, 0.07, 0, 0.09, 0.185));
    g0.add(mesh(box(), SLOT.GLASS, 0.40, 0.085, 0.05, 0, 0.09, 0.218));
    g0.add(mesh(box(), SLOT.GEAR_A, 0.3, 0.06, 0.05, 0, 0.335, 0.06));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.12, 0.035, 0.02, 0, 0.215, 0.245));
    for (const sx of [-1, 1]) {
      g0.add(mesh(box(), SLOT.GEAR_A, 0.035, 0.065, 0.24, sx * 0.283, 0.11, 0.0));
      g0.add(mesh(box(), SLOT.DARK, 0.022, 0.22, 0.03, sx * 0.218, -0.04, 0.055));
      g0.add(mesh(box(), SLOT.GEAR_B, 0.03, 0.12, 0.12, sx * 0.288, 0.06, 0.02));
    }
    bakeChildren(g0);
  }
  // Fedora-style hood for street gangs: covers the back and sides of the head, with drawstrings
  {
    const g0 = gearGroup('hood', torsoG);
    g0.add(mesh(sphere(12, 8), SLOT.GEAR_A, 0.56, 0.56, 0.48, 0, 1.70, -0.15));
    g0.add(mesh(cyl(10), SLOT.GEAR_A, 0.44, 0.17, 0.38, 0, 1.575, -0.05));
    for (const sx of [-1, 1]) g0.add(mesh(box(), SLOT.GEAR_B, 0.016, 0.17, 0.016, sx * 0.055, 1.47, 0.168));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.022, 0.04, 0.022, -0.055, 1.385, 0.168));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.022, 0.04, 0.022, 0.055, 1.385, 0.168));
    bakeChildren(g0);
  }
  // Bandana folded across the forehead with a knot and tails at the back (head space)
  {
    const g0 = gearGroup('bandana', head);
    g0.add(mesh(cyl(12), SLOT.GEAR_B, 0.49 * hx, 0.085, 0.49 * hz, 0, 0.132, 0.0));
    g0.add(mesh(sphere(8, 5), SLOT.GEAR_B, 0.11, 0.1, 0.1, 0, 0.128, -0.245 * hz));
    const t1 = mesh(taperBox(0.7, 1), SLOT.GEAR_B, 0.07, 0.2, 0.03, -0.045, 0.03, -0.258 * hz); t1.rotation.z = 0.2; g0.add(t1);
    const t2 = mesh(taperBox(0.7, 1), SLOT.GEAR_B, 0.07, 0.16, 0.03, 0.05, 0.05, -0.262 * hz); t2.rotation.z = -0.22; g0.add(t2);
    bakeChildren(g0);
  }
  // Knit beanie: dome cap with a folded brim and a small top knot (head space)
  {
    const g0 = gearGroup('beanie', head);
    const dome = paint(new THREE.Mesh(hairCap(), DUMMY), SLOT.GEAR_B);
    dome.scale.set(0.525 * hx, 0.6 * hy, 0.535 * hz); dome.position.set(0, 0.12, -0.006); dome.rotation.x = -0.2; g0.add(dome);
    g0.add(mesh(cyl(12), SLOT.GEAR_C, 0.535 * hx, 0.1, 0.535 * hz, 0, 0.175, -0.004));
    g0.add(mesh(sphere(8, 6), SLOT.GEAR_B, 0.1, 0.1, 0.1, 0, 0.385, -0.03));
    bakeChildren(g0);
  }
  // Judge robe: long skirt down to the ankles and a white collar band
  {
    const g0 = gearGroup('robe', torsoG);
    g0.add(mesh(taperBox(0.78, 0.84), SLOT.TOP, 0.66 * shoulder * gScale, 0.92, 0.4, 0, 0.46, 0));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.06, 0.1, 0.026, -0.045, 1.558, 0.152));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.06, 0.1, 0.026, 0.045, 1.558, 0.152));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.15, 0.045, 0.026, 0, 1.5, 0.158));
    bakeChildren(g0);
  }
  // Waistcoat: two front panels with a centre opening for the tie, plus three buttons
  {
    const g0 = gearGroup('waistcoat', torsoG);
    for (const sx of [-1, 1]) g0.add(mesh(taperBox(1.03, 1.02), SLOT.GEAR_A, chestBottomW * 0.37, 0.52, 0.335, sx * chestBottomW * 0.235, 1.21, 0));
    for (let i = 0; i < 3; i++) g0.add(mesh(sphere(6, 4), SLOT.METAL, 0.035, 0.035, 0.02, 0.062, 1.36 - i * 0.115, 0.168));
    bakeChildren(g0);
  }
  // Paramedic high-vis: two reflective bands around the torso, braces and a red medical pouch with a white cross
  {
    const g0 = gearGroup('highvis', torsoG);
    g0.add(mesh(box(), SLOT.GEAR_A, chestBottomW * 1.01, 0.06, 0.33, 0, 1.235, 0));
    g0.add(mesh(box(), SLOT.GEAR_A, chestTopW * 1.0, 0.06, 0.335, 0, 1.4, 0));
    for (const sx of [-1, 1]) g0.add(mesh(box(), SLOT.GEAR_A, 0.06, 0.33, 0.03, sx * 0.13, 1.33, 0.166));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.13, 0.12, 0.075, 0.225, 0.965, 0.115));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.085, 0.028, 0.014, 0.225, 0.965, 0.158));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.028, 0.085, 0.014, 0.225, 0.965, 0.158));
    g0.add(mesh(box(), SLOT.GEAR_C, 0.05, 0.1, 0.02, -0.19, 1.02, 0.15));
    bakeChildren(g0);
  }
  // Staff ID card on a clip: white card, coloured band, photo block and clip
  {
    const g0 = gearGroup('idCard', torsoG);
    const cx = -0.14 * shoulder * gScale;
    g0.add(mesh(box(), SLOT.GEAR_A, 0.09, 0.12, 0.014, cx, 1.375, 0.168));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.09, 0.035, 0.018, cx, 1.42, 0.168));
    g0.add(mesh(box(), SLOT.DARK, 0.048, 0.05, 0.018, cx - 0.014, 1.385, 0.17));
    g0.add(mesh(box(), SLOT.METAL, 0.035, 0.025, 0.02, cx, 1.445, 0.168));
    bakeChildren(g0);
  }
  // Shoulder and chest patches for police and corrections uniforms
  {
    const g0 = gearGroup('patches', torsoG);
    for (const sx of [-1, 1]) g0.add(mesh(box(), SLOT.GEAR_B, 0.085, 0.08, 0.02, sx * chestTopW * 0.36, 1.485, 0.158));
    g0.add(mesh(box(), SLOT.GEAR_B, 0.17, 0.045, 0.02, chestTopW * 0.2, 1.435, 0.16));
    bakeChildren(g0);
  }
  // FBI earpiece: bud in the ear, wire down the cheek and a collar clip (head space)
  {
    const g0 = gearGroup('earpiece', head);
    g0.add(mesh(sphere(6, 5), SLOT.DARK, 0.06, 0.09, 0.06, -0.235 * hx, 0.03, 0.0));
    const wire = mesh(box(), SLOT.DARK, 0.012, 0.3, 0.014, -0.212 * hx, -0.09, 0.072); wire.rotation.z = 0.05; wire.rotation.x = -0.12; g0.add(wire);
    g0.add(mesh(box(), SLOT.DARK, 0.06, 0.02, 0.02, -0.15 * hx, -0.235, 0.075));
    bakeChildren(g0);
  }
  // Worn patches on a homeless coat
  {
    const g0 = gearGroup('rags', torsoG);
    g0.add(mesh(box(), SLOT.GEAR_A, 0.14, 0.12, 0.02, -0.15, 0.66, 0.186));
    g0.add(mesh(box(), SLOT.GEAR_A, 0.1, 0.14, 0.02, 0.16, 0.56, 0.172));
    g0.add(mesh(box(), SLOT.GEAR_A, 0.11, 0.09, 0.02, 0.12, 1.26, 0.156));
    g0.add(mesh(box(), SLOT.GEAR_A, 0.08, 0.08, 0.02, -0.2, 0.78, 0.168));
    bakeChildren(g0);
  }

  // ── Bake every rigid part into one vertex-colored mesh ─────────────────
  // 16 meshes per character: pelvis, torso, collar, head, cap, armL, armR, watch, legL, legR, shinL, shinR, coat, tie, badge, chain
  paintSingle(collar);
  paintSingle(watch);
  bakeChildren(capGroup);
  bakeChildren(head, { directOnly: true, skip: (m) => !!m.userData.expr });
  bakeChildren(armL, { skip: (m) => m === watch });
  bakeChildren(armR);
  bakeChildren(shinL); bakeChildren(shinR);
  bakeChildren(legL, { directOnly: true }); bakeChildren(legR, { directOnly: true });
  bakeChildren(coat); bakeChildren(tie); bakeChildren(badge); bakeChildren(chain);
  bakeChildren(torsoG, { directOnly: true, skip: (m) => m === collar });
  bakeChildren(body, { directOnly: true });
  // Move the hip pivot into place: everything in torsoG shifts down by PIVOT
  torsoG.position.y = PIVOT;
  for (const c of torsoG.children) c.position.y -= PIVOT;
  // Shoulder twist for stride and swings: the arms and head ride on this inner group.
  const torsionG = new THREE.Group();
  torsoG.add(torsionG);
  torsoG.remove(armL, armR, head);
  torsionG.add(armL, armR, head);

  // Limb gear rides on the baked arms and legs, so it is attached after the bake.
  for (const [arm, side] of [[armL, -1], [armR, 1]] as [THREE.Group, number][]) {
    const gg = new THREE.Group(); gg.visible = false; arm.add(gg); gear[side < 0 ? 'gloveL' : 'gloveR'] = gg;
    gg.add(mesh(sphere(8, 6), SLOT.GEAR_C, 0.155, 0.2, 0.165, 0, -0.668, 0.068));
    gg.add(mesh(cyl(8), SLOT.GEAR_C, armW * 0.94, 0.065, armW * 0.98, 0, -0.59, 0.03));
    bakeChildren(gg);
  }
  for (const [leg, side] of [[legL, -1], [legR, 1]] as [THREE.Group, number][]) {
    const gg = new THREE.Group(); gg.visible = false; leg.add(gg); gear[side < 0 ? 'kneeL' : 'kneeR'] = gg;
    gg.add(mesh(box(), SLOT.GEAR_C, 0.17, 0.17, 0.1, 0, -0.43, 0.085));
    gg.add(mesh(cyl(8), SLOT.GEAR_B, legW * 1.0, 0.055, legW * 1.05, 0, -0.43, 0.0));
    bakeChildren(gg);
  }
  {
    const gg = new THREE.Group(); gg.visible = false; armR.add(gg); gear.foreTat = gg;
    gg.add(mesh(cyl(8), SLOT.TATTOO, armW * 0.84, 0.16, armW * 0.88, 0, -0.47, 0.025));
    gg.add(mesh(cyl(8), SLOT.TATTOO, armW * 0.86, 0.035, armW * 0.9, 0, -0.415, 0.02));
    bakeChildren(gg);
  }

  // ── Animation & style ──────────────────────────────────────────────────
  let phase = Math.random() * Math.PI * 2;
  let amp = 0;
  let breath = Math.random() * Math.PI * 2;
  let workPhase = Math.random() * Math.PI * 2;
  let pose: HumanoidPose = 'stand';
  const cur: PoseTarget = { ...POSES.stand };
  let standW = 1, workW = 0, leanW = 0, crouchW = 0;
  let attackT = 0;
  let expression: HumanoidExpression = 'neutral';

  // ── Face expressions ───────────────────────────────────────────────────
  function applyExpression(e: HumanoidExpression): void {
    expression = e;
    const lid = e === 'downed';
    lidL.visible = lid; lidR.visible = lid;
    mouthOpen.visible = e === 'afraid' || e === 'downed';
    mouth.visible = !mouthOpen.visible;
    switch (e) {
      case 'angry':
        browL.position.y = 0.100; browR.position.y = 0.100;
        browL.rotation.z = -0.32; browR.rotation.z = 0.32;
        mouth.scale.set(0.10, 0.030, 0.035); mouth.position.y = -0.112;
        break;
      case 'afraid':
        browL.position.y = 0.128; browR.position.y = 0.128;
        browL.rotation.z = 0.26; browR.rotation.z = -0.26;
        mouthOpen.scale.set(0.07, 0.056, 0.028);
        break;
      case 'downed':
        browL.position.y = 0.108; browR.position.y = 0.108;
        browL.rotation.z = 0.06; browR.rotation.z = -0.06;
        mouthOpen.scale.set(0.085, 0.036, 0.028); mouthOpen.position.y = -0.112;
        break;
      case 'pleased':
        browL.position.y = 0.118; browR.position.y = 0.118;
        browL.rotation.z = 0.16; browR.rotation.z = -0.16;
        mouth.scale.set(0.135, 0.024, 0.035); mouth.position.y = -0.097;
        break;
      default:
        browL.position.y = 0.112; browR.position.y = 0.112;
        browL.rotation.z = 0.10; browR.rotation.z = -0.10;
        mouth.scale.set(0.115, 0.022, 0.035); mouth.position.y = -0.105;
        mouthOpen.position.y = -0.112;
        break;
    }
  }

  const rig: HumanoidRig = {
    group, body, armR, height: 1.95 * heightScale, eyeHeight: 1.62 * heightScale, style,
    get pose() { return pose; },
    setPose(p) { if (p !== pose && p === 'attack') attackT = 0; pose = p; },
    get expression() { return expression; },
    setExpression(e) { applyExpression(e); },
    update(dt, speed) {
      // blend toward the pose targets
      const k = 1 - Math.exp(-dt * 9);
      const tgt = POSES[pose];
      for (const key of POSE_KEYS) cur[key] += (tgt[key] - cur[key]) * k;
      standW += ((pose === 'stand' ? 1 : 0) - standW) * k;
      workW += ((pose === 'work' ? 1 : 0) - workW) * k;
      leanW += ((pose === 'lean' ? 1 : 0) - leanW) * k;
      crouchW += ((pose === 'crouch' ? 1 : 0) - crouchW) * k;

      const moving = speed > 0.15;
      const target = moving ? Math.min(1.05, 0.35 + speed / 5) * 0.68 : 0;
      amp += (target - amp) * Math.min(1, dt * 9);
      breath += dt * 1.8;
      if (moving) phase += dt * (4.2 + speed * 1.15);
      if (workW > 0.01) workPhase += dt * 5.2;

      const s = Math.sin(phase) * amp;
      const still = 1 - Math.min(1, amp * 3);
      const standIdle = standW * still;
      // crouch: smaller swing, and the trailing knee bends more so the feet stay above the ground
      const swingK = 1 - 0.55 * crouchW;
      const legK = 1 - 0.45 * crouchW;
      const armK = 1 - 0.4 * crouchW;
      const sw = s * swingK;
      // Arms swing wider at a run, and the whole torso leans into fast movement.
      const runK = Math.min(1, Math.max(0, (speed - 2.4) / 3.2));
      const armSwing = 0.82 + runK * 0.38;
      const moveT = Math.min(1, amp * 3);
      // Attack swing: a short wind-up, then the weapon arm drives through and settles.
      let atk = 0;
      if (pose === 'attack') {
        attackT += dt;
        const t = attackT;
        atk = t < 0.07 ? (t / 0.07) * 0.55 : t < 0.20 ? 0.55 - ((t - 0.07) / 0.13) * 1.45 : t < 0.55 ? -0.9 + ((t - 0.20) / 0.35) * 0.9 : 0;
      }

      legL.rotation.x = cur.legL + sw; legR.rotation.x = cur.legR - sw;
      legL.rotation.z = cur.legLz; legR.rotation.z = cur.legRz;
      shinL.rotation.x = cur.shinL + Math.max(0, sw) * 0.58 * legK + Math.max(0, -sw) * 1.9 * crouchW + runK * Math.max(0, sw) * 0.25;
      shinR.rotation.x = cur.shinR + Math.max(0, -sw) * 0.58 * legK + Math.max(0, sw) * 1.9 * crouchW + runK * Math.max(0, -sw) * 0.25;
      armL.rotation.x = cur.armLx - s * armSwing * armK + Math.sin(workPhase) * 0.30 * workW + atk * 0.35 - runK * 0.25;
      armR.rotation.x = cur.armRx + s * armSwing * armK + Math.sin(workPhase + 1.9) * 0.26 * workW + atk * 1.25 - runK * 0.25;
      armL.rotation.z = cur.armLz + Math.sin(breath * 0.45) * 0.02 * standIdle;
      armR.rotation.z = cur.armRz + Math.sin(breath * 0.45 + 0.7) * 0.02 * standIdle - atk * 0.10;
      body.position.y = cur.bodyY + Math.abs(Math.sin(phase)) * 0.03 * amp + Math.sin(breath) * 0.006;
      // Slow weight shift while standing still; a small side-to-side hip sway while walking.
      body.position.x = Math.sin(breath * 0.42) * 0.012 * standIdle + Math.sin(phase) * 0.014 * amp;
      torsoG.rotation.x = cur.bodyRX + amp * 0.07 + runK * 0.11 + atk * 0.16;
      body.rotation.z = cur.bodyRZ + Math.sin(breath * 0.42) * 0.022 * leanW;
      torsoG.rotation.z = Math.sin(phase) * 0.022 * amp + Math.sin(breath * 0.5) * 0.018 * standIdle + atk * 0.10;
      torsionG.rotation.y = Math.sin(phase) * 0.06 * amp * (1 + runK * 0.8) - atk * 0.28;
      head.rotation.y = moving ? Math.sin(phase * 0.5) * 0.03 - Math.sin(phase) * 0.04 * runK : Math.sin(breath * 0.35) * 0.09 * standIdle;
      head.rotation.x = cur.headX + Math.sin(workPhase) * 0.03 * workW + Math.sin(breath * 0.3) * 0.015 * leanW - Math.sin(phase * 2) * 0.015 * moveT;
    },
    setOutfit(newStyle, newSeed = seed) {
      rig.style = newStyle;
      applyStyle(newStyle, newSeed);
    },
    setOpacity(o) {
      palMat.transparent = o < 1; palMat.opacity = o; palMat.depthWrite = o >= 1;
      palMat.needsUpdate = true;
    },
    dispose() {
      group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !m.userData.expr) m.geometry.dispose(); });
      // Face pieces share the cached unit box, so only their own materials are freed.
      palMat.dispose(); browMat.dispose(); skinMat.dispose();
    },
  };

  function applyStyle(s: HumanoidStyle, sd: number): void {
    let top: number, bottom: number, accent: number, shoe: number, cap = 0x162236;
    let capOn = false, badgeOn = false, tieOn = false, coatOn = false, chainOn = false;
    // Role gear colours and which gear sets this style wears.
    let gearA = 0x232a33, gearB = 0x3a4552, gearC = 0x14181d;
    const shown = new Set<string>();
    const show = (...names: string[]): void => { for (const n of names) shown.add(n); };
    switch (s) {
      case 'inmate': ({ top, bottom, accent, shoe } = OUTFIT_COLORS.prison); break;
      case 'officer':
      case 'guard':
        ({ top, bottom, accent, shoe } = OUTFIT_COLORS.guard); capOn = true; badgeOn = true;
        show('dutyBelt', 'armour', 'patches'); gearA = 0x18243a; gearB = 0x2b3a52; gearC = 0x0e1218; break;
      case 'corrections':
        top = 0x3c4654; bottom = 0x2a3039; accent = 0x8e99a6; shoe = 0x111214; capOn = true; badgeOn = true;
        show('dutyBelt', 'armour', 'patches'); gearA = 0x2c333d; gearB = 0x4a5462; gearC = 0x12151a; break;
      case 'fbi':
        top = 0x22252e; bottom = 0x1d2028; accent = 0x8c1f2a; shoe = 0x0d0d10; tieOn = true; badgeOn = true;
        show('dutyBelt', 'armour', 'earpiece'); gearA = 0x161a21; gearB = 0x2a3140; gearC = 0x0b0d10; break;
      case 'swat':
        top = 0x171c24; bottom = 0x141920; accent = 0x2b3440; shoe = 0x0b0c0e;
        show('dutyBelt', 'armour', 'helmet', 'gloveL', 'gloveR', 'kneeL', 'kneeR', 'patches'); gearA = 0x1b222c; gearB = 0x303b49; gearC = 0x0d1015; break;
      case 'nurse':
        top = 0x3f8f9a; bottom = 0x3f8f9a; accent = 0xa8dde2; shoe = 0xf0eee8;
        show('idCard'); gearA = 0xf2f3f0; gearB = 0x2f7fb0; gearC = 0x1b1d21; break;
      case 'paramedic':
        top = 0xc9de3e; bottom = 0x1f2934; accent = 0xe4e8ea; shoe = 0x111111; capOn = true; cap = 0x1d3a5c;
        show('highvis'); gearA = 0xe9edf0; gearB = 0xcf2a2a; gearC = 0xf2f3f0; break;
      case 'lawyer':
        top = 0x2b2f38; bottom = 0x262a32; accent = 0x8a2b36; shoe = 0x101013; tieOn = true;
        show('waistcoat'); gearA = 0x3a404c; gearB = 0x262b33; break;
      case 'judge':
        top = 0x131418; bottom = 0x131418; accent = 0x131418; shoe = 0x0d0d10;
        show('robe'); gearB = 0xe8e6df; break;
      case 'gang': {
        const opts: [number, number, number, number][] = [
          [0x2d3b4e, 0x27313f, 0xb3392f, 0xe6e3dc], [0x3d4a3a, 0x2a3038, 0x2f5fa8, 0x1b1b1d],
          [0x4a3a36, 0x2c2f36, 0x2f7a4a, 0xdcd8cf], [0x2f2f36, 0x24272e, 0xc98a2b, 0xe6e3dc],
        ];
        const o = opts[Math.abs(sd) % opts.length]; top = o[0]; bottom = o[1]; accent = o[2]; shoe = o[3];
        chainOn = true; show('hood', 'bandana', 'foreTat');
        gearA = new THREE.Color(o[0]).multiplyScalar(0.82).getHex(); gearB = o[2]; break;
      }
      case 'homeless':
        top = 0x5c4d3a; bottom = 0x3b4046; accent = 0x8f7f63; shoe = 0x40342a; coatOn = true;
        show('beanie', 'gloveL', 'gloveR', 'rags'); gearA = 0x75674f; gearB = 0x7d3b2f; gearC = 0x2a2420; break;
      case 'doctor': top = 0xdfe1dc; bottom = 0x314250; accent = 0x84a9c4; shoe = 0x2a2622; badgeOn = true; break;
      case 'bartender': top = 0x1d1b22; bottom = 0x16161b; accent = 0xe2dccb; shoe = 0x0f0d0c; tieOn = true; break;
      case 'worker': { const opts = [[0x3f6480, 0x3e4a57, 0xd8b25a, 0x4a3624], [0x8a5a2b, 0x35424c, 0xe1cf52, 0x342a20], [0xb0532b, 0x3a444f, 0xead77d, 0x4b3828], [0x4e6a48, 0x3f434c, 0xd8c27a, 0x2c2621]]; [top, bottom, accent, shoe] = opts[sd % opts.length]; break; }
      case 'clerk': { const opts = [[0x94765c, 0x3a3f4e, 0xead8b5, 0x27221e], [0x4d5d78, 0x2d303a, 0xd7c49d, 0x1d1a18], [0x7b3f4a, 0x262833, 0xe4d2ac, 0x221c19], [0x3d6d62, 0x353b44, 0xe6d5ae, 0x2a231e]]; [top, bottom, accent, shoe] = opts[sd % opts.length]; tieOn = sd % 2 === 0; break; }
      default: {
        const c = OUTFIT_COLORS[s as OutfitId] ?? OUTFIT_COLORS.casual;
        top = c.top; bottom = c.bottom; accent = c.accent; shoe = c.shoe;
        tieOn = s === 'business';
        coatOn = s === 'coat' || s === 'luxury';
        chainOn = s === 'luxury' || (appearance.accessory === 'chain');
      }
    }
    slotColors[SLOT.TOP] = top; slotColors[SLOT.BOTTOM] = bottom; slotColors[SLOT.ACCENT] = accent;
    slotColors[SLOT.SHOE] = shoe; slotColors[SLOT.CAP] = cap;
    slotColors[SLOT.GEAR_A] = gearA; slotColors[SLOT.GEAR_B] = gearB; slotColors[SLOT.GEAR_C] = gearC;
    applyColors();
    capGroup.visible = capOn;
    badge.visible = badgeOn;
    tie.visible = tieOn;
    coat.visible = coatOn;
    chain.visible = chainOn && s !== 'inmate' && s !== 'officer' && s !== 'doctor';
    collar.visible = !tieOn;
    for (const [name, gg] of Object.entries(gear)) gg.visible = shown.has(name);
  }

  rig.setOutfit(style, seed);
  applyExpression('neutral');
  rig.update(0, 0);
  return rig;
}
