import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VehicleKind } from './types';

export type VehicleModelKind = VehicleKind | 'police' | 'fbi_suv' | 'swat_van' | 'prison_bus' | 'prison_van' | 'ambulance' | 'helicopter';
/** Every kind createVehicleMesh can build (drivable city kinds plus service and emergency vehicles). */
export const MODEL_KINDS: VehicleModelKind[] = ['sedan', 'taxi', 'sports', 'van', 'pickup', 'truck', 'motorcycle', 'bicycle', 'police', 'fbi_suv', 'swat_van', 'prison_bus', 'prison_van', 'ambulance', 'helicopter'];

export interface VehicleMesh {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  /** Front wheels only (local z > 0). Wheel groups use rotation order 'YXZ': y = steer, x = spin. */
  frontWheels: THREE.Object3D[];
  /** Headlight beam cones; hidden by default. The game shows them at night. */
  beams: THREE.Group;
  headMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  headLamp: THREE.PointLight;
  size: { halfW: number; halfL: number };
}

/** Headlight positions [x, y] per vehicle kind (matches the lamp boxes in the builders). */
const HEADLIGHTS: Record<VehicleModelKind, [number, number][]> = {
  sedan: [[-0.60, 0.735], [0.60, 0.735]], taxi: [[-0.60, 0.735], [0.60, 0.735]],
  sports: [[-0.58, 0.66], [0.58, 0.66]], van: [[-0.72, 0.90], [0.72, 0.90]],
  pickup: [[-0.68, 0.92], [0.68, 0.92]], truck: [[-0.84, 1.02], [0.84, 1.02]],
  motorcycle: [[0, 0.96]], bicycle: [[0, 0.98]],
  police: [[-0.62, 0.76], [0.62, 0.76]], fbi_suv: [[-0.70, 0.98], [0.70, 0.98]],
  swat_van: [[-0.78, 1.04], [0.78, 1.04]], prison_bus: [[-0.80, 0.92], [0.80, 0.92]],
  prison_van: [[-0.72, 0.92], [0.72, 0.92]], ambulance: [[-0.72, 0.92], [0.72, 0.92]],
  helicopter: [[0, 0.86]],
};
const BEAM_LEN = 6.5;
const BEAM_TILT = 0.08; // rad, about 4.6 degrees down; keeps the beam axis above the road
let beamGeo: THREE.BufferGeometry | null = null;
function getBeamGeo(): THREE.BufferGeometry {
  if (beamGeo) return beamGeo;
  // Open cone: apex at the origin, open base at z = +BEAM_LEN.
  const geo = new THREE.ConeGeometry(1.55, BEAM_LEN, 10, 1, true);
  geo.translate(0, -BEAM_LEN / 2, 0);
  geo.rotateX(-PI / 2);
  beamGeo = geo;
  return geo;
}

const PI = Math.PI;
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

// ── Shared materials (one GPU material each; paint / lights are per car) ──
const M = {
  tire: new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.94, metalness: 0.02 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1c1f23, roughness: 0.58, metalness: 0.28 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1b2833, roughness: 0.1, metalness: 0.62 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.2, metalness: 0.92 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8a9199, roughness: 0.4, metalness: 0.72 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.86, metalness: 0.08 }),
  plate: new THREE.MeshStandardMaterial({ color: 0xe7e4db, roughness: 0.62, metalness: 0.04 }),
  amber: new THREE.MeshStandardMaterial({ color: 0xffb43c, emissive: 0xff8c1a, emissiveIntensity: 0.7, roughness: 0.35 }),
  white: new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.42, metalness: 0.3 }),
  tint: new THREE.MeshStandardMaterial({ color: 0x0d1317, roughness: 0.08, metalness: 0.7 }),
  red: new THREE.MeshStandardMaterial({ color: 0xff4034, emissive: 0xff1a10, emissiveIntensity: 1.5, roughness: 0.35 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x3d7bff, emissive: 0x1a4aff, emissiveIntensity: 1.5, roughness: 0.35 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd8b24a, roughness: 0.3, metalness: 0.85 }),
  redPaint: new THREE.MeshStandardMaterial({ color: 0xa62a25, roughness: 0.44, metalness: 0.3 }),
};

// ── Geometry kit: collects transformed geometry, merges it by material ──
interface Bucket { cast: THREE.BufferGeometry[]; flat: THREE.BufferGeometry[]; }

class Kit {
  private buckets = new Map<THREE.Material, Bucket>();

  push(geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    let b = this.buckets.get(mat);
    if (!b) { b = { cast: [], flat: [] }; this.buckets.set(mat, b); }
    (cast ? b.cast : b.flat).push(g);
  }

  add(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true): this {
    if (rx || ry || rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    if (x || y || z) geo.translate(x, y, z);
    this.push(geo, mat, cast);
    return this;
  }

  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, cast = true): this {
    return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz, cast);
  }

  /** Cylinder / tube between two points. */
  rod(mat: THREE.Material, r: number, a: [number, number, number], b: [number, number, number], seg = 6, cast = true): this {
    const va = new THREE.Vector3(a[0], a[1], a[2]), vb = new THREE.Vector3(b[0], b[1], b[2]);
    const d = vb.clone().sub(va); const len = d.length();
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const mid = va.add(vb).multiplyScalar(0.5);
    g.translate(mid.x, mid.y, mid.z);
    this.push(g, mat, cast);
    return this;
  }

  /** Cylinder with its axis along X at (x, y, z). */
  xTube(mat: THREE.Material, r: number, len: number, x: number, y: number, z: number, seg = 14, cast = true): this {
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
    g.rotateZ(PI / 2);
    g.translate(x, y, z);
    this.push(g, mat, cast);
    return this;
  }

  build(): { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean }[] {
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean }[] = [];
    for (const [mat, b] of this.buckets) {
      for (const [list, cast] of [[b.cast, true], [b.flat, false]] as const) {
        if (!list.length) continue;
        const geo = mergeGeometries(list, false) ?? list[0];
        out.push({ geo, mat, cast });
        for (const g of list) g.dispose();
      }
    }
    return out;
  }

  finish(parent: THREE.Group): void {
    for (const part of this.build()) {
      const mesh = new THREE.Mesh(part.geo, part.mat);
      mesh.castShadow = part.cast; mesh.receiveShadow = part.cast;
      parent.add(mesh);
    }
  }
}

// ── Shape helpers ───────────────────────────────────────────────────────
/** Side silhouette extruded across the car width. Points are [forwardZ, y], listed rear-bottom → front → top → rear. */
function profile(pts: [number, number][], width: number, bevel = 0.05, taper?: (z: number, y: number) => number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  pts.forEach(([z, y], i) => { if (i === 0) shape.moveTo(z, y); else shape.lineTo(z, y); });
  shape.closePath();
  const depth = Math.max(0.02, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  if (taper) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * taper(pos.getX(i), pos.getY(i)));
    pos.needsUpdate = true;
  }
  g.rotateY(-PI / 2);
  g.computeVertexNormals();
  return g;
}

/** Bar lying in the car's side plane from [z0, y0] to [z1, y1], extruded across `width`. */
function strip(a: [number, number], b: [number, number], thick: number, width: number, bevel = 0.012): THREE.BufferGeometry {
  const dz = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dz, dy) || 1;
  const nz = (-dy / len) * thick / 2, ny = (dz / len) * thick / 2;
  return profile([[a[0] + nz, a[1] + ny], [b[0] + nz, b[1] + ny], [b[0] - nz, b[1] - ny], [a[0] - nz, a[1] - ny]], width, bevel);
}

/** Pillar on one side of the cabin; it leans inward toward the roof by `tilt`. */
function sideBar(kit: Kit, mat: THREE.Material, side: 1 | -1, a: [number, number], b: [number, number], thick: number, width: number, baseX: number, baseY: number, tilt: number): void {
  const g = strip(a, b, thick, width);
  g.translate(0, -baseY, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationZ(side < 0 ? -tilt : tilt));
  g.translate(side * baseX, baseY, 0);
  kit.add(g, mat);
}

/** Curved fender band around a wheel centre (y0, z0); angles in degrees from +Z toward +Y. */
function arcFender(y0: number, z0: number, radius: number, thick: number, width: number, a0: number, a1: number, seg = 8, bevel = 0.012): THREE.BufferGeometry {
  const pts: [number, number][] = [];
  for (let i = 0; i <= seg; i++) { const a = (a0 + (a1 - a0) * i / seg) * PI / 180; pts.push([z0 + Math.cos(a) * (radius + thick), y0 + Math.sin(a) * (radius + thick)]); }
  for (let i = seg; i >= 0; i--) { const a = (a0 + (a1 - a0) * i / seg) * PI / 180; pts.push([z0 + Math.cos(a) * radius, y0 + Math.sin(a) * radius]); }
  return profile(pts, width, bevel);
}

/** Painted fender flare + dark wheel-well liner around each wheel (upper arc only, so nothing dips below the road). */
function wheelArch(kit: Kit, paint: THREE.Material, bodyHalf: number, r: number, axles: number[]): void {
  for (const z of axles) for (const side of [-1, 1] as const) {
    // painted fender flare
    kit.add(arcFender(r, z, r * 1.08, r * 0.17, 0.13, 4, 176, 8, 0.018), paint, side * (bodyHalf - 0.012), 0, 0);
    // dark wheel-well liner tucked behind it
    kit.add(arcFender(r, z, r * 0.99, r * 0.11, 0.07, 0, 180, 8, 0.012), M.trim, side * (bodyHalf + 0.004), 0, 0, 0, 0, 0, false);
  }
}

// ── Wheels (built once per style/size, shared between cars) ─────────────
type WheelStyle = 'std' | 'sport' | 'truck' | 'moto' | 'bike';
interface WheelGeo { dark: THREE.BufferGeometry | null; alloy: THREE.BufferGeometry | null; steel: THREE.BufferGeometry | null; }
const wheelCache = new Map<string, WheelGeo>();

function wheelGeometry(style: WheelStyle, r: number, width: number): WheelGeo {
  const key = `${style}:${r}:${width}`;
  const hit = wheelCache.get(key); if (hit) return hit;
  const kit = new Kit();
  if (style === 'moto' || style === 'bike') {
    const tireR = style === 'moto' ? r * 0.84 : r * 0.88;
    const tube = style === 'moto' ? r * 0.16 : r * 0.115;
    const tire = new THREE.TorusGeometry(tireR, tube, 7, style === 'moto' ? 18 : 20);
    tire.rotateY(PI / 2);
    tire.scale(width / (2 * tube), 1, 1);
    kit.push(tire, M.tire, true);
    const rim = new THREE.TorusGeometry(style === 'moto' ? r * 0.66 : r * 0.76, style === 'moto' ? r * 0.045 : r * 0.03, 5, 16);
    rim.rotateY(PI / 2);
    kit.push(rim, M.chrome, true);
    kit.xTube(M.chrome, r * (style === 'moto' ? 0.13 : 0.11), width * (style === 'moto' ? 1.5 : 1.4), 0, 0, 0, 8);
    const n = style === 'moto' ? 10 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      const spoke = new THREE.BoxGeometry(style === 'moto' ? 0.016 : 0.012, style === 'moto' ? r * 0.028 : r * 0.022, style === 'moto' ? r * 0.58 : r * 0.68);
      spoke.translate(0, 0, style === 'moto' ? r * 0.31 : r * 0.37);
      spoke.rotateX(a);
      kit.push(spoke, M.chrome, true);
    }
  } else {
    kit.xTube(M.tire, r, width, 0, 0, 0, 16);
    kit.xTube(style === 'sport' ? M.steel : M.tire, r * 0.58, width * 0.34, 0, 0, 0, 12);
    for (const sx of [-1, 1]) {
      const lip = new THREE.TorusGeometry(r * 0.62, r * 0.085, 5, 14);
      lip.rotateY(PI / 2);
      lip.translate(sx * (width / 2 - r * 0.05), 0, 0);
      kit.push(lip, M.chrome, true);
    }
    const n = style === 'sport' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2;
      const sp = new THREE.BoxGeometry(width * 0.52, r * (style === 'sport' ? 0.135 : 0.115), r * 0.56);
      sp.translate(0, 0, r * 0.29);
      sp.rotateX(a);
      kit.push(sp, M.chrome, true);
    }
    kit.xTube(M.chrome, r * 0.19, width * 0.86, 0, 0, 0, 10);
  }
  const out: WheelGeo = { dark: null, alloy: null, steel: null };
  for (const p of kit.build()) {
    if (p.mat === M.steel) out.steel = p.geo;
    else if (p.mat === M.tire || p.mat === M.dark) out.dark = p.geo;
    else out.alloy = p.geo;
  }
  wheelCache.set(key, out);
  return out;
}

function addWheel(parent: THREE.Group, wheels: THREE.Object3D[], style: WheelStyle, r: number, width: number, x: number, z: number): void {
  const geo = wheelGeometry(style, r, width);
  const g = new THREE.Group();
  if (geo.dark) { const m = new THREE.Mesh(geo.dark, M.tire); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  if (geo.steel) { const m = new THREE.Mesh(geo.steel, M.steel); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  if (geo.alloy) { const m = new THREE.Mesh(geo.alloy, M.chrome); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  g.rotation.order = 'YXZ';
  g.position.set(x, r, z);
  parent.add(g); wheels.push(g);
}

interface Built { halfW: number; halfL: number; }
type LightMats = { headMat: THREE.Material; tailMat: THREE.Material };

// ── Sedan & taxi ────────────────────────────────────────────────────────
function buildSedan(taxi: boolean, paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.33, tw = 0.24, track = 0.83, axF = 1.34, axR = -1.36, bodyHalf = 0.92;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.45 ? 1 - 0.13 * clamp01((az - 1.45) / 0.7) : 1;
    const tuck = y > 0.80 ? 1 - 0.05 * clamp01((y - 0.80) / 0.16) : 1;
    return end * tuck;
  };
  // three-box body tub: rear panel → boot → cabin base → bonnet → nose
  kit.add(profile([[-2.06, 0.36], [2.00, 0.36], [2.11, 0.50], [2.09, 0.74], [1.98, 0.86], [1.04, 0.95], [-1.62, 0.97], [-2.02, 0.93], [-2.09, 0.68]], 1.84, 0.07, round), paint);
  // glasshouse (windshield, side glass and rear screen in one tapered extrusion)
  const tumble = (_z: number, y: number): number => mix(1, 0.84, clamp01((y - 0.93) / 0.49));
  kit.add(profile([[-1.58, 0.93], [1.00, 0.93], [0.38, 1.42], [-1.04, 1.42]], 1.64, 0.04, tumble), M.glass, 0, 0, 0, 0, 0, 0, false);
  // roof skin
  kit.add(profile([[-1.08, 1.395], [0.42, 1.395], [0.34, 1.445], [-1.00, 1.445]], 1.44, 0.03), paint);
  const tilt = 0.29;
  for (const side of [-1, 1] as const) {
    sideBar(kit, paint, side, [1.00, 0.94], [0.38, 1.42], 0.075, 0.07, 0.83, 0.94, tilt);
    sideBar(kit, paint, side, [-0.30, 0.94], [-0.30, 1.42], 0.09, 0.07, 0.83, 0.94, tilt);
    sideBar(kit, paint, side, [-1.58, 0.94], [-1.04, 1.42], 0.16, 0.07, 0.83, 0.94, tilt * 0.94);
    // beltline trim
    kit.box(M.chrome, 0.02, 0.028, 2.5, side * 0.884, 0.97, -0.30, 0, 0, 0, false);
    // mirrors
    kit.box(paint, 0.14, 0.08, 0.06, side * 0.99, 0.97, 0.74);
    kit.box(M.trim, 0.07, 0.03, 0.05, side * 0.93, 0.96, 0.75, 0, 0, 0, false);
    // door handles and shut lines
    for (const z of [0.18, -0.86]) kit.box(M.chrome, 0.02, 0.028, 0.13, side * (bodyHalf - 0.006), 0.84, z, 0, 0, 0, false);
    for (const z of [0.55, -0.34, -1.30]) kit.box(M.trim, 0.016, 0.38, 0.014, side * (bodyHalf + 0.002), 0.66, z, 0, 0, 0, false);
    // corner indicator and tail wrap
    kit.box(M.amber, 0.08, 0.055, 0.05, side * 0.80, 0.72, 2.06, 0, -side * 0.3, 0, false);
    kit.box(L.tailMat, 0.12, 0.115, 0.06, side * 0.80, 0.82, -2.08, 0, side * 0.3, 0, false);
    if (taxi) for (let i = 0; i < 10; i++) kit.box(i % 2 ? M.trim : M.plate, 0.014, 0.075, 0.15, side * (bodyHalf + 0.005), 0.79, -1.14 + i * 0.235, 0, 0, 0, false);
  }
  // wipers resting at the base of the windscreen and a high-mount brake light
  kit.rod(M.trim, 0.011, [-0.48, 0.962, 0.985], [0.02, 0.978, 1.01], 5, false);
  kit.rod(M.trim, 0.011, [0.08, 0.978, 1.01], [0.54, 0.962, 0.985], 5, false);
  kit.box(L.tailMat, 0.44, 0.028, 0.025, 0, 1.415, -1.045, 0, 0, 0, false);
  // front end
  kit.box(paint, 1.82, 0.20, 0.16, 0, 0.46, 2.10);
  kit.box(M.trim, 1.18, 0.10, 0.06, 0, 0.36, 2.17, 0, 0, 0, false);
  kit.box(M.trim, 0.84, 0.15, 0.05, 0, 0.72, 2.16, 0, 0, 0, false);
  for (const y of [0.665, 0.72, 0.775]) kit.box(M.chrome, 0.80, 0.022, 0.025, 0, y, 2.187, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.34, 0.115, 0.055, side * 0.60, 0.735, 2.155, 0, -side * 0.14, 0, false);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.46, 2.20, 0, 0, 0, false);
  // rear end
  kit.box(paint, 1.82, 0.20, 0.16, 0, 0.50, -2.10);
  kit.box(M.trim, 1.18, 0.10, 0.05, 0, 0.38, -2.19, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.tailMat, 0.38, 0.115, 0.055, side * 0.58, 0.82, -2.17, 0, side * 0.14, 0, false);
  kit.box(M.chrome, 0.86, 0.03, 0.025, 0, 0.84, -2.185, 0, 0, 0, false);
  kit.box(M.plate, 0.46, 0.12, 0.02, 0, 0.62, -2.19, 0, 0, 0, false);
  kit.rod(M.chrome, 0.035, [0.46, 0.30, -2.05], [0.46, 0.30, -2.22], 8);
  kit.rod(M.trim, 0.008, [-0.52, 1.44, -0.92], [-0.62, 1.76, -1.06], 5, false);
  if (taxi) {
    kit.box(M.trim, 0.62, 0.035, 0.26, 0, 1.465, -0.30);
    kit.box(M.amber, 0.56, 0.16, 0.22, 0, 1.56, -0.30, 0, 0, 0, false);
  }
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 0.94, halfL: 2.15 };
}

// ── Sports coupe ────────────────────────────────────────────────────────
function buildSports(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.34, tw = 0.29, track = 0.86, axF = 1.36, axR = -1.36, bodyHalf = 0.94;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.5 ? 1 - 0.13 * clamp01((az - 1.5) / 0.65) : 1;
    const nose = z > 1.6 ? 1 - 0.08 * clamp01((z - 1.6) / 0.5) : 1;
    const tuck = y > 0.70 ? 1 - 0.05 * clamp01((y - 0.70) / 0.14) : 1;
    return end * nose * tuck;
  };
  // low wedge body
  kit.add(profile([[-2.08, 0.28], [2.02, 0.28], [2.14, 0.42], [2.13, 0.60], [2.00, 0.68], [0.90, 0.83], [-1.60, 0.86], [-2.04, 0.85], [-2.12, 0.62]], 1.88, 0.07, round), paint);
  const tumble = (_z: number, y: number): number => mix(1, 0.80, clamp01((y - 0.82) / 0.42));
  kit.add(profile([[-1.42, 0.82], [0.88, 0.82], [0.06, 1.24], [-0.72, 1.24]], 1.62, 0.04, tumble), M.glass, 0, 0, 0, 0, 0, 0, false);
  kit.add(profile([[-0.76, 1.215], [0.10, 1.215], [0.02, 1.265], [-0.68, 1.265]], 1.40, 0.03), paint);
  const tilt = 0.32;
  for (const side of [-1, 1] as const) {
    sideBar(kit, paint, side, [0.88, 0.83], [0.06, 1.24], 0.065, 0.075, 0.79, 0.83, tilt);
    sideBar(kit, paint, side, [-0.25, 0.83], [-0.25, 1.24], 0.075, 0.07, 0.79, 0.83, tilt);
    sideBar(kit, paint, side, [-1.42, 0.83], [-0.72, 1.24], 0.17, 0.075, 0.79, 0.83, tilt * 0.9);
    // side skirt, intake, mirror, shut lines
    kit.box(M.trim, 0.05, 0.11, 2.2, side * (bodyHalf - 0.01), 0.30, -0.02);
    kit.box(M.trim, 0.04, 0.17, 0.62, side * 0.955, 0.60, -0.82);
    kit.box(paint, 0.05, 0.03, 0.66, side * 0.975, 0.70, -0.82, 0, 0, 0, false);
    kit.box(paint, 0.15, 0.07, 0.09, side * 1.0, 0.88, 0.70);
    kit.box(M.trim, 0.06, 0.025, 0.04, side * 0.93, 0.87, 0.72, 0, 0, 0, false);
    for (const z of [0.42, -0.42]) kit.box(M.trim, 0.012, 0.34, 0.014, side * (bodyHalf + 0.002), 0.58, z, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.025, 0.13, side * bodyHalf, 0.72, -0.08, 0, 0, 0, false);
    // swept-back headlights, amber corner, low tail lamps
    kit.box(L.headMat, 0.42, 0.075, 0.06, side * 0.58, 0.66, 2.14, -0.35, -side * 0.14, 0, false);
    kit.box(M.amber, 0.08, 0.05, 0.05, side * 0.80, 0.62, 2.10, 0, -side * 0.3, 0, false);
    kit.box(L.tailMat, 0.24, 0.10, 0.055, side * 0.66, 0.74, -2.19, 0, side * 0.22, 0, false);
    // spoiler post and end plate
    kit.box(M.trim, 0.06, 0.28, 0.12, side * 0.62, 0.95, -1.94);
    kit.box(paint, 0.035, 0.16, 0.42, side * 0.87, 1.10, -1.92);
  }
  // wipers lying along the base of the screen
  kit.rod(M.trim, 0.011, [-0.44, 0.868, 0.868], [0.02, 0.89, 0.895], 5, false);
  kit.rod(M.trim, 0.011, [0.08, 0.89, 0.895], [0.48, 0.868, 0.868], 5, false);
  // front splitter, grille, intakes, hood vent, plate
  kit.box(M.trim, 1.86, 0.06, 0.42, 0, 0.25, 2.03);
  kit.box(M.trim, 1.0, 0.11, 0.05, 0, 0.40, 2.24, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(M.trim, 0.32, 0.10, 0.05, side * 0.60, 0.34, 2.21, 0, -side * 0.25, 0, false);
  kit.box(M.trim, 0.58, 0.035, 0.42, 0, 0.80, 1.42, -0.06);
  kit.box(M.plate, 0.42, 0.10, 0.02, 0, 0.36, 2.28, 0, 0, 0, false);
  // rear wing, diffuser, exhausts, light bar, plate
  kit.box(paint, 1.74, 0.055, 0.36, 0, 1.10, -1.92);
  kit.box(M.trim, 1.52, 0.14, 0.12, 0, 0.34, -2.18);
  for (const side of [-1, 1] as const) kit.rod(M.chrome, 0.048, [side * 0.42, 0.36, -2.06], [side * 0.42, 0.36, -2.26], 8);
  kit.box(L.tailMat, 1.42, 0.065, 0.05, 0, 0.79, -2.21, 0, 0, 0, false);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.58, -2.21, 0, 0, 0, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'sport', r, tw, side * track, z);
  return { halfW: 1.0, halfL: 2.2 };
}

// ── Panel van ───────────────────────────────────────────────────────────
function buildVan(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.40, tw = 0.28, track = 0.90, axF = 1.62, axR = -1.52, bodyHalf = 1.02;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.8 ? 1 - 0.07 * clamp01((az - 1.8) / 0.62) : 1;
    const top = y > 1.55 ? 1 - 0.06 * clamp01((y - 1.55) / 0.55) : 1;
    return end * top;
  };
  // one-box van shell with short nose and tall roof
  kit.add(profile([[-2.36, 0.40], [2.20, 0.40], [2.38, 0.56], [2.38, 0.92], [2.16, 1.14], [1.52, 2.06], [-2.26, 2.10], [-2.38, 1.92], [-2.38, 0.60]], 2.04, 0.07, round), paint);
  // windshield slab on the cab slope
  const wsAng = Math.atan2(2.16 - 1.52, 2.06 - 1.14);
  kit.box(M.glass, 1.70, 1.04, 0.05, 0, 1.64, 1.8975, -wsAng, 0, 0, false);
  for (const side of [-1, 1] as const) {
    // cab side glass + divider + sliding-door rail, seams and handles
    kit.add(profile([[0.86, 1.22], [1.62, 1.22], [1.40, 1.90], [0.86, 1.90]], 0.05, 0.01), M.glass, side * 1.012, 0, 0, 0, 0, 0, false);
    kit.box(M.trim, 0.03, 0.66, 0.06, side * 1.016, 1.56, 0.90, 0, 0, 0, false);
    kit.box(M.trim, 0.015, 0.035, 2.5, side * (bodyHalf + 0.007), 1.13, -0.15, 0, 0, 0, false);
    for (const z of [1.06, 0.42, -0.72, -1.42]) kit.box(M.trim, 0.012, 0.86, 0.014, side * (bodyHalf + 0.004), 0.78, z, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.04, 0.2, side * (bodyHalf + 0.01), 1.19, 0.28, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.04, 0.16, side * (bodyHalf + 0.01), 1.19, 1.22, 0, 0, 0, false);
    // waist rib on the cargo panel
    kit.box(M.trim, 0.012, 0.022, 2.6, side * (bodyHalf + 0.004), 0.84, -0.45, 0, 0, 0, false);
    // mirrors
    kit.box(paint, 0.12, 0.30, 0.10, side * 1.14, 1.46, 1.72);
    kit.box(M.trim, 0.08, 0.04, 0.05, side * 1.06, 1.42, 1.74, 0, 0, 0, false);
    // rear door handles, vertical tail lights, front indicators
    kit.box(M.chrome, 0.16, 0.04, 0.03, side * 0.16, 1.22, -2.47, 0, 0, 0, false);
    kit.box(L.tailMat, 0.15, 0.52, 0.05, side * 0.86, 1.12, -2.455, 0, 0, 0, false);
    kit.box(M.amber, 0.08, 0.08, 0.05, side * 0.86, 0.88, 2.44, 0, -side * 0.35, 0, false);
    // roof rack rail
    kit.box(M.steel, 0.05, 0.06, 2.5, side * 0.74, 2.14, -0.70);
    for (const z of [-1.85, -0.95, -0.05, 0.50]) kit.box(M.trim, 0.09, 0.09, 0.09, side * 0.74, 2.09, z, 0, 0, 0, false);
  }
  // roof rack crossbars
  for (const z of [-1.85, -0.95, -0.05, 0.50]) kit.box(M.steel, 1.52, 0.035, 0.05, 0, 2.15, z, 0, 0, 0, false);
  // rear doors: glass panes, centre seam
  for (const side of [-1, 1] as const) kit.box(M.glass, 0.64, 0.46, 0.04, side * 0.46, 1.64, -2.45, 0, 0, 0, false);
  kit.box(M.trim, 0.025, 1.5, 0.03, 0, 1.28, -2.465, 0, 0, 0, false);
  // front end
  kit.box(M.trim, 1.15, 0.24, 0.05, 0, 0.82, 2.44, 0, 0, 0, false);
  for (const y of [0.76, 0.88]) kit.box(M.chrome, 1.05, 0.03, 0.03, 0, y, 2.47, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.36, 0.18, 0.06, side * 0.72, 0.90, 2.43, 0, -side * 0.12, 0, false);
  kit.box(M.trim, 1.96, 0.26, 0.16, 0, 0.46, 2.40);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.46, 2.49, 0, 0, 0, false);
  kit.box(M.trim, 1.96, 0.22, 0.14, 0, 0.48, -2.42);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 1.02, -2.47, 0, 0, 0, false);
  kit.rod(M.trim, 0.009, [-0.52, 2.06, 1.30], [-0.62, 2.46, 1.44], 5, false);
  // wipers at the base of the windscreen, a high brake light over the doors and an exhaust tip
  kit.rod(M.trim, 0.012, [-0.62, 1.245, 2.20], [-0.04, 1.33, 2.125], 5, false);
  kit.rod(M.trim, 0.012, [0.08, 1.33, 2.125], [0.62, 1.245, 2.20], 5, false);
  kit.box(L.tailMat, 0.34, 0.035, 0.03, 0, 2.05, -2.36, 0, 0, 0, false);
  kit.rod(M.steel, 0.032, [0.55, 0.36, -2.30], [0.55, 0.36, -2.50], 8, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 1.04, halfL: 2.45 };
}

// ── Pickup ──────────────────────────────────────────────────────────────
function buildPickup(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.39, tw = 0.28, track = 0.86, axF = 1.58, axR = -1.55, bodyHalf = 0.97;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.75 ? 1 - 0.09 * clamp01((az - 1.75) / 0.7) : 1;
    const tuck = y > 1.05 ? 1 - 0.04 * clamp01((y - 1.05) / 0.12) : 1;
    return end * tuck;
  };
  // cab + bonnet + bed floor in one silhouette (bed walls are added as separate panels)
  kit.add(profile([[-2.36, 0.48], [2.26, 0.48], [2.43, 0.64], [2.42, 0.96], [2.32, 1.04], [0.94, 1.10], [0.84, 1.13], [-0.55, 0.98], [-2.36, 0.98], [-2.42, 0.80]], 1.94, 0.07, round), paint);
  const tumble = (_z: number, y: number): number => mix(1, 0.86, clamp01((y - 1.12) / 0.66));
  kit.add(profile([[-0.50, 1.13], [0.86, 1.12], [0.42, 1.78], [-0.38, 1.78]], 1.70, 0.035, tumble), M.glass, 0, 0, 0, 0, 0, 0, false);
  kit.add(profile([[-0.42, 1.755], [0.46, 1.755], [0.39, 1.805], [-0.35, 1.805]], 1.50, 0.03), paint);
  const tilt = 0.25;
  for (const side of [-1, 1] as const) {
    sideBar(kit, paint, side, [0.86, 1.13], [0.42, 1.78], 0.075, 0.07, 0.86, 1.12, tilt);
    sideBar(kit, paint, side, [-0.08, 1.13], [-0.08, 1.78], 0.085, 0.07, 0.86, 1.12, tilt);
    sideBar(kit, paint, side, [-0.50, 1.13], [-0.38, 1.78], 0.13, 0.07, 0.86, 1.12, tilt);
    // mirrors, door seams, handle, fuel cap
    kit.box(paint, 0.16, 0.14, 0.08, side * 1.07, 1.24, 0.74);
    kit.box(M.trim, 0.08, 0.035, 0.05, side * 0.99, 1.22, 0.76, 0, 0, 0, false);
    for (const z of [0.62, -0.24]) kit.box(M.trim, 0.012, 0.5, 0.014, side * (bodyHalf + 0.004), 0.88, z, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.03, 0.14, side * (bodyHalf + 0.006), 1.04, 0.20, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.14, 0.14, side * (bodyHalf + 0.006), 0.92, -0.95, 0, 0, 0, false);
    // bed side wall, rail cap, tail lamp, front corner indicator
    kit.box(paint, 0.09, 0.34, 1.86, side * 0.905, 1.12, -1.48);
    kit.box(M.trim, 0.11, 0.035, 1.88, side * 0.905, 1.305, -1.48, 0, 0, 0, false);
    kit.box(L.tailMat, 0.15, 0.32, 0.055, side * 0.82, 0.86, -2.47, 0, side * 0.16, 0, false);
    kit.box(M.amber, 0.08, 0.07, 0.05, side * 0.80, 0.92, 2.47, 0, -side * 0.25, 0, false);
  }
  // open cargo bed: front wall, tailgate, dark floor, rail caps
  kit.box(paint, 1.80, 0.34, 0.09, 0, 1.12, -0.575);
  kit.box(paint, 1.80, 0.34, 0.09, 0, 1.12, -2.37);
  kit.box(M.trim, 1.82, 0.035, 0.12, 0, 1.305, -2.37, 0, 0, 0, false);
  kit.box(M.dark, 1.72, 0.04, 1.72, 0, 1.06, -1.47, 0, 0, 0, false);
  // tailgate seam, handle, plate
  kit.box(M.trim, 1.70, 0.03, 0.03, 0, 1.245, -2.42, 0, 0, 0, false);
  kit.box(M.chrome, 0.34, 0.045, 0.03, 0, 1.16, -2.44, 0, 0, 0, false);
  // roll bar through the bed
  for (const side of [-1, 1] as const) {
    kit.rod(M.steel, 0.048, [side * 0.70, 1.08, -0.70], [side * 0.70, 1.80, -0.70], 8);
    kit.rod(M.steel, 0.04, [side * 0.70, 1.77, -0.74], [side * 0.70, 1.10, -1.12], 8);
  }
  kit.rod(M.steel, 0.048, [-0.72, 1.80, -0.70], [0.72, 1.80, -0.70], 8);
  // front end
  kit.box(M.trim, 1.05, 0.26, 0.05, 0, 0.86, 2.48, 0, 0, 0, false);
  for (const y of [0.80, 0.92]) kit.box(M.chrome, 0.98, 0.035, 0.03, 0, y, 2.51, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.36, 0.20, 0.06, side * 0.68, 0.92, 2.47, 0, -side * 0.12, 0, false);
  kit.box(M.chrome, 1.90, 0.20, 0.20, 0, 0.60, 2.42);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.60, 2.53, 0, 0, 0, false);
  // rear step bumper, plate, exhaust
  kit.box(M.chrome, 1.92, 0.18, 0.20, 0, 0.62, -2.42);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.62, -2.53, 0, 0, 0, false);
  kit.box(M.trim, 1.2, 0.05, 0.03, 0, 0.64, -2.523, 0, 0, 0, false);
  kit.rod(M.chrome, 0.04, [0.5, 0.42, -2.2], [0.5, 0.42, -2.46], 8);
  kit.rod(M.steel, 0.008, [0.48, 1.17, 0.86], [0.48, 1.76, 0.98], 5, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'truck', r, tw, side * track, z);
  return { halfW: 0.99, halfL: 2.5 };
}

// ── Box truck ───────────────────────────────────────────────────────────
function buildTruck(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.48, tw = 0.34, track = 0.97, axF = 1.95;
  // cab
  const round = (z: number, y: number): number => {
    const front = z > 2.2 ? 1 - 0.06 * clamp01((z - 2.2) / 0.56) : 1;
    const top = y > 2.2 ? 1 - 0.05 * clamp01((y - 2.2) / 0.56) : 1;
    return front * top;
  };
  kit.add(profile([[0.78, 0.66], [2.62, 0.66], [2.76, 0.84], [2.74, 1.86], [2.34, 2.72], [0.84, 2.76], [0.78, 2.46]], 2.16, 0.07, round), paint);
  const wsAng = Math.atan2(2.74 - 2.34, 2.72 - 1.86);
  kit.box(M.glass, 1.92, 0.90, 0.05, 0, 2.32, 2.603, -wsAng, 0, 0, false);
  for (const side of [-1, 1] as const) {
    kit.add(profile([[1.18, 1.78], [2.22, 1.78], [2.00, 2.40], [1.28, 2.40]], 0.05, 0.01), M.glass, side * 1.075, 0, 0, 0, 0, 0, false);
    kit.box(M.trim, 0.03, 0.6, 0.05, side * 1.08, 2.09, 1.62, 0, 0, 0, false);
    // door seams and handle
    kit.box(M.trim, 0.014, 1.5, 0.02, side * 1.086, 1.42, 2.22, 0, 0, 0, false);
    kit.box(M.trim, 0.014, 1.5, 0.02, side * 1.086, 1.42, 1.02, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.05, 0.2, side * 1.09, 1.72, 1.12, 0, 0, 0, false);
    // step, mirror arm + housing, amber marker, headlight
    kit.box(M.trim, 0.26, 0.06, 0.5, side * 1.10, 0.74, 2.02);
    kit.rod(M.trim, 0.03, [side * 1.08, 2.10, 2.32], [side * 1.29, 2.12, 2.42], 6);
    kit.box(paint, 0.07, 0.50, 0.24, side * 1.31, 2.10, 2.44);
    kit.box(M.amber, 0.12, 0.07, 0.05, side * 0.92, 2.62, 2.42, 0, 0, 0, false);
    kit.box(L.headMat, 0.30, 0.20, 0.06, side * 0.84, 1.02, 2.82, 0, -side * 0.10, 0, false);
    kit.box(M.amber, 0.12, 0.08, 0.05, side * 0.92, 0.90, 2.83, 0, 0, 0, false);
    // cargo box corner posts, rails, side stitch lines, tail lamp, mud flap
    kit.box(M.trim, 0.07, 2.32, 0.07, side * 1.13, 1.85, -2.62, 0, 0, 0, false);
    kit.box(M.trim, 0.07, 2.32, 0.07, side * 1.13, 1.85, 0.82, 0, 0, 0, false);
    kit.box(M.trim, 2.34, 0.08, 0.08, 0, 3.0, -2.62, 0, 0, 0, false);
    for (const z of [-2.1, -1.3, -0.5, 0.3]) kit.box(M.trim, 0.02, 2.2, 0.035, side * (1.15 + 0.008), 1.85, z, 0, 0, 0, false);
    kit.box(L.tailMat, 0.22, 0.12, 0.05, side * 0.86, 0.84, -2.68, 0, 0, 0, false);
    kit.box(M.trim, 0.44, 0.46, 0.04, side * 0.98, 0.42, -2.72);
    // fuel tank
    kit.rod(M.steel, 0.24, [side * 0.78, 0.72, 0.55], [side * 0.78, 0.72, -0.25], 10);
  }
  // grille, bars, bumper, plate
  kit.box(M.trim, 1.45, 0.60, 0.06, 0, 1.28, 2.82, 0, 0, 0, false);
  for (const y of [1.05, 1.2, 1.35, 1.5]) kit.box(M.chrome, 1.36, 0.055, 0.035, 0, y, 2.858, 0, 0, 0, false);
  kit.box(M.chrome, 2.18, 0.30, 0.22, 0, 0.78, 2.73);
  kit.box(M.plate, 0.46, 0.12, 0.02, 0, 0.78, 2.86, 0, 0, 0, false);
  // chassis, exhaust stack along the cab rear corner
  kit.box(M.trim, 1.5, 0.30, 5.0, 0, 0.72, 0.05);
  kit.rod(M.chrome, 0.06, [1.128, 0.95, 0.95], [1.128, 2.72, 0.95], 8);
  kit.box(M.trim, 0.16, 0.5, 0.16, 1.128, 1.6, 0.95);
  // cargo box (kept at the original size so the dock sign panels still sit on it)
  kit.box(paint, 2.30, 2.30, 3.5, 0, 1.85, -0.90);
  kit.box(M.trim, 2.34, 0.08, 3.54, 0, 3.0, -0.90, 0, 0, 0, false);
  kit.box(M.trim, 2.34, 0.08, 3.54, 0, 0.72, -0.90, 0, 0, 0, false);
  // roll-up rear door and slats
  kit.box(M.dark, 2.06, 2.12, 0.04, 0, 1.83, -2.655, 0, 0, 0, false);
  for (let i = 0; i < 6; i++) kit.box(M.steel, 2.06, 0.03, 0.03, 0, 0.93 + i * 0.36, -2.69, 0, 0, 0, false);
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) kit.box(M.amber, 0.075, 0.05, 0.03, x, 2.92, -2.69, 0, 0, 0, false);
  // rear bumper + plate
  kit.box(M.trim, 2.2, 0.16, 0.12, 0, 0.52, -2.72);
  kit.box(M.plate, 0.46, 0.12, 0.02, 0, 0.86, -2.72, 0, 0, 0, false);
  // front fender flares + six wheels
  for (const side of [-1, 1] as const) kit.add(arcFender(r, axF, r * 1.08, r * 0.17, 0.13, 4, 176, 8, 0.02), paint, side * 1.068, 0, 0);
  for (const z of [axF, -1.62, -2.36]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'truck', r, tw, side * track, z);
  return { halfW: 1.16, halfL: 2.8 };
}

// ── Motorcycle ──────────────────────────────────────────────────────────
function buildMotorcycle(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  addWheel(group, wheels, 'moto', 0.35, 0.14, 0, 0.72);
  addWheel(group, wheels, 'moto', 0.37, 0.18, 0, -0.62);
  // engine: crankcase, cylinder block with fins
  kit.box(M.trim, 0.32, 0.34, 0.46, 0, 0.56, 0.03);
  kit.xTube(M.chrome, 0.15, 0.42, 0, 0.50, -0.04, 10);
  kit.box(M.steel, 0.28, 0.24, 0.28, 0, 0.80, 0.15, -0.2);
  for (let i = 0; i < 3; i++) kit.box(M.trim, 0.33, 0.022, 0.32, 0, 0.735 + i * 0.055, 0.155 + i * 0.011, -0.2);
  // frame tubes
  kit.rod(M.trim, 0.03, [0, 0.98, 0.50], [0, 0.76, 0.12], 6);
  kit.rod(M.trim, 0.03, [0, 0.96, 0.46], [0, 0.90, -0.42], 6);
  kit.rod(M.trim, 0.03, [0, 0.86, 0.44], [0, 0.46, 0.06], 6);
  kit.rod(M.trim, 0.03, [0, 0.88, -0.25], [0, 0.80, -0.72], 6);
  for (const side of [-1, 1] as const) kit.rod(M.steel, 0.028, [side * 0.09, 0.46, -0.08], [side * 0.09, 0.37, -0.62], 6);
  // tank and seat
  const tank = new THREE.SphereGeometry(0.5, 10, 8);
  tank.scale(0.44, 0.34, 0.72);
  kit.add(tank, paint, 0, 0.98, 0.24);
  kit.box(M.trim, 0.08, 0.025, 0.12, 0, 1.155, 0.30, 0, 0, 0, false);
  kit.box(M.dark, 0.28, 0.08, 0.60, 0, 0.94, -0.32);
  kit.box(M.dark, 0.26, 0.07, 0.26, 0, 0.99, -0.58);
  kit.box(paint, 0.24, 0.12, 0.30, 0, 0.97, -0.70, 0.2);
  // fenders
  kit.add(arcFender(0.35, 0.72, 0.395, 0.045, 0.15, 35, 135), paint);
  kit.add(arcFender(0.37, -0.62, 0.42, 0.045, 0.18, 95, 178), paint);
  // forks, sliders, triple clamps
  for (const side of [-1, 1] as const) {
    kit.rod(M.chrome, 0.026, [side * 0.09, 0.35, 0.72], [side * 0.09, 1.06, 0.50], 6);
    kit.rod(M.steel, 0.04, [side * 0.09, 0.35, 0.72], [side * 0.09, 0.78, 0.606], 8);
    // exhaust header + muffler + tip
    kit.rod(M.chrome, 0.035, [side * 0.16, 0.42, 0.12], [side * 0.20, 0.40, -0.50], 6);
    kit.rod(M.chrome, 0.06, [side * 0.21, 0.44, -0.50], [side * 0.21, 0.47, -0.97], 8);
    kit.rod(M.trim, 0.052, [side * 0.21, 0.47, -0.97], [side * 0.21, 0.475, -1.02], 8, false);
    // foot pegs, mirrors, grip
    kit.rod(M.steel, 0.02, [side * 0.16, 0.46, 0.02], [side * 0.35, 0.46, 0.02], 6);
    kit.rod(M.steel, 0.012, [side * 0.24, 1.12, 0.47], [side * 0.32, 1.33, 0.45], 5);
    kit.box(M.trim, 0.13, 0.08, 0.03, side * 0.34, 1.36, 0.455, 0, side * 0.35, 0, false);
    kit.rod(M.dark, 0.033, [side * 0.25, 1.10, 0.48], [side * 0.39, 1.10, 0.44], 8);
    kit.box(M.amber, 0.06, 0.05, 0.04, side * 0.17, 0.84, -0.88, 0, 0, 0, false);
  }
  kit.box(M.trim, 0.26, 0.05, 0.10, 0, 1.05, 0.505);
  kit.box(M.trim, 0.26, 0.05, 0.10, 0, 0.89, 0.555);
  kit.rod(M.chrome, 0.02, [-0.36, 1.10, 0.47], [0.36, 1.10, 0.47], 8);
  // headlamp with chrome bezel, tail light, plate
  kit.rod(M.trim, 0.15, [0, 0.96, 0.58], [0, 0.96, 0.75], 12);
  kit.rod(M.chrome, 0.16, [0, 0.96, 0.745], [0, 0.96, 0.775], 12);
  kit.rod(L.headMat, 0.125, [0, 0.96, 0.775], [0, 0.96, 0.79], 12, false);
  kit.box(paint, 0.26, 0.20, 0.035, 0, 1.09, 0.65, -0.5);
  kit.box(L.tailMat, 0.14, 0.07, 0.05, 0, 0.88, -0.89, 0, 0, 0, false);
  kit.box(M.plate, 0.22, 0.13, 0.02, 0, 0.68, -0.94, 0.25, 0, 0, false);
  return { halfW: 0.45, halfL: 1.1 };
}

// ── Bicycle ─────────────────────────────────────────────────────────────
function buildBicycle(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  addWheel(group, wheels, 'bike', 0.34, 0.05, 0, 0.56);
  addWheel(group, wheels, 'bike', 0.34, 0.05, 0, -0.56);
  // diamond frame
  kit.rod(paint, 0.028, [0, 0.40, -0.06], [0, 0.94, -0.30], 6);
  kit.rod(paint, 0.028, [0, 0.84, 0.42], [0, 0.40, -0.06], 6);
  kit.rod(paint, 0.028, [0, 0.96, 0.40], [0, 0.90, -0.27], 6);
  kit.rod(paint, 0.032, [0, 0.84, 0.42], [0, 1.02, 0.39], 6);
  // seat post, saddle, stem and handlebar with grips
  kit.rod(M.chrome, 0.022, [0, 0.94, -0.30], [0, 1.04, -0.33], 6);
  kit.box(M.dark, 0.14, 0.055, 0.26, 0, 1.06, -0.35);
  kit.box(M.dark, 0.08, 0.045, 0.14, 0, 1.055, -0.20);
  kit.rod(M.chrome, 0.022, [0, 1.02, 0.39], [0, 1.10, 0.42], 6);
  kit.rod(M.chrome, 0.02, [-0.28, 1.10, 0.42], [0.28, 1.10, 0.42], 8);
  for (const side of [-1, 1] as const) {
    kit.rod(M.dark, 0.03, [side * 0.18, 1.10, 0.42], [side * 0.30, 1.10, 0.395], 8);
    // fork legs, chain stays, seat stays
    kit.rod(M.chrome, 0.022, [side * 0.05, 0.90, 0.41], [side * 0.05, 0.34, 0.56], 6);
    kit.rod(paint, 0.02, [side * 0.05, 0.40, -0.06], [side * 0.05, 0.34, -0.56], 6);
    kit.rod(paint, 0.02, [side * 0.03, 0.90, -0.28], [side * 0.05, 0.34, -0.56], 6);
    // rear rack rails and legs
    kit.rod(M.steel, 0.014, [side * 0.07, 0.77, -0.55], [side * 0.07, 0.77, -0.92], 6);
    kit.rod(M.steel, 0.014, [side * 0.07, 0.77, -0.88], [side * 0.07, 0.37, -0.58], 6);
    // crank arms and pedals
    kit.rod(M.chrome, 0.018, [side * 0.07, 0.40, -0.06], [side * 0.10, side > 0 ? 0.27 : 0.53, side > 0 ? 0.04 : -0.16], 6);
    kit.box(M.dark, 0.10, 0.03, 0.08, side * 0.13, side > 0 ? 0.26 : 0.54, side > 0 ? 0.04 : -0.16);
  }
  // chainring and guard
  kit.xTube(M.chrome, 0.095, 0.03, 0.06, 0.40, -0.06, 12);
  kit.box(paint, 0.025, 0.10, 0.5, 0.075, 0.43, -0.31);
  // fenders, basket, headlamp, tail reflector
  kit.add(arcFender(0.34, 0.56, 0.385, 0.03, 0.07, 35, 150), paint);
  kit.add(arcFender(0.34, -0.56, 0.385, 0.03, 0.07, 40, 185), paint);
  kit.box(M.trim, 0.40, 0.24, 0.26, 0, 0.985, 0.70);
  kit.box(M.chrome, 0.42, 0.025, 0.02, 0, 1.115, 0.575, 0, 0, 0, false);
  kit.box(M.chrome, 0.42, 0.025, 0.02, 0, 1.115, 0.825, 0, 0, 0, false);
  kit.rod(M.trim, 0.05, [0, 0.98, 0.80], [0, 0.98, 0.88], 10);
  kit.rod(L.headMat, 0.045, [0, 0.98, 0.88], [0, 0.98, 0.895], 10, false);
  kit.box(L.tailMat, 0.07, 0.05, 0.025, 0, 0.78, -0.94, 0, 0, 0, false);
  return { halfW: 0.32, halfL: 0.95 };
}

// ── Shared cabin interior (dashboard, steering wheel, seats, bench) ─────
function cabinInterior(kit: Kit, floorY: number, halfW: number, dashZ: number, seatZ: number[], bench?: [number, number], wheelX?: number): void {
  const w = halfW - 0.06;
  // dashboard, instrument binnacle, centre console
  kit.box(M.dark, w * 2 - 0.16, 0.24, 0.36, 0, floorY + 0.34, dashZ - 0.20);
  kit.box(M.trim, w * 2 - 0.30, 0.05, 0.12, 0, floorY + 0.48, dashZ - 0.30, 0, 0, 0, false);
  kit.box(M.trim, 0.22, 0.16, 0.60, 0, floorY + 0.12, dashZ - 0.72);
  // steering wheel on the driver's side
  kit.rod(M.trim, 0.02, [wheelX ?? -(w - 0.34), floorY + 0.34, dashZ - 0.34], [wheelX ?? -(w - 0.34), floorY + 0.50, dashZ - 0.62], 6, false);
  const sw = new THREE.TorusGeometry(0.15, 0.022, 6, 12);
  kit.add(sw, M.trim, wheelX ?? -(w - 0.34), floorY + 0.52, dashZ - 0.64, -0.85, 0, 0, false);
  // front seats with head rests
  for (const sz of seatZ) for (const sx of [-1, 1]) {
    const x = sx * (w - 0.32);
    kit.box(M.dark, 0.44, 0.14, 0.46, x, floorY + 0.16, sz);
    kit.box(M.dark, 0.44, 0.50, 0.11, x, floorY + 0.44, sz - 0.24, -0.14);
    kit.box(M.trim, 0.22, 0.15, 0.09, x, floorY + 0.74, sz - 0.31, -0.14, 0, 0, false);
  }
  // rear bench
  if (bench) {
    const [z0, z1] = bench; const cz = (z0 + z1) / 2; const len = Math.abs(z1 - z0);
    kit.box(M.dark, w * 2 - 0.30, 0.15, len, 0, floorY + 0.16, cz);
    kit.box(M.dark, w * 2 - 0.30, 0.46, 0.11, 0, floorY + 0.44, cz - len / 2 + 0.02, -0.12);
    for (const sx of [-1, 1]) kit.box(M.trim, 0.22, 0.14, 0.08, sx * (w - 0.42), floorY + 0.71, cz - len / 2 - 0.04, -0.12, 0, 0, false);
  }
}

// ── Police cruiser ──────────────────────────────────────────────────────
function buildPolice(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.34, tw = 0.25, track = 0.86, axF = 1.40, axR = -1.40, bodyHalf = 0.94;
  const white = M.white;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.45 ? 1 - 0.13 * clamp01((az - 1.45) / 0.7) : 1;
    const tuck = y > 0.80 ? 1 - 0.05 * clamp01((y - 0.80) / 0.16) : 1;
    return end * tuck;
  };
  // white body tub, tinted glasshouse, white roof
  kit.add(profile([[-2.08, 0.36], [2.02, 0.36], [2.13, 0.52], [2.11, 0.76], [2.00, 0.88], [1.06, 0.97], [-1.64, 0.99], [-2.04, 0.95], [-2.11, 0.70]], 1.88, 0.07, round), white);
  const tumble = (_z: number, y: number): number => mix(1, 0.84, clamp01((y - 0.95) / 0.50));
  kit.add(profile([[-1.60, 0.95], [1.02, 0.95], [0.40, 1.45], [-1.06, 1.45]], 1.66, 0.04, tumble), M.tint, 0, 0, 0, 0, 0, 0, false);
  kit.add(profile([[-1.10, 1.425], [0.44, 1.425], [0.36, 1.475], [-1.02, 1.475]], 1.46, 0.03), white);
  // black hood, boot lid and pillar frames
  kit.box(paint, 1.48, 0.05, 0.86, 0, 0.955, 1.50, -0.06);
  kit.box(paint, 1.48, 0.05, 0.60, 0, 1.005, -1.80, 0.02);
  const tilt = 0.29;
  for (const side of [-1, 1] as const) {
    sideBar(kit, white, side, [1.02, 0.96], [0.40, 1.45], 0.075, 0.07, 0.84, 0.96, tilt);
    sideBar(kit, paint, side, [-0.30, 0.96], [-0.30, 1.45], 0.09, 0.07, 0.84, 0.96, tilt);
    sideBar(kit, white, side, [-1.60, 0.96], [-1.06, 1.45], 0.16, 0.07, 0.84, 0.96, tilt * 0.94);
    // black doors with a gold five-point badge on the front door
    kit.box(paint, 0.02, 0.46, 0.98, side * (bodyHalf + 0.006), 0.70, 0.10, 0, 0, 0, false);
    kit.box(paint, 0.02, 0.46, 0.86, side * (bodyHalf + 0.006), 0.70, -0.88, 0, 0, 0, false);
    const star = new THREE.CylinderGeometry(0.105, 0.105, 0.02, 5); star.rotateZ(PI / 2);
    kit.add(star, M.gold, side * (bodyHalf + 0.02), 0.80, -0.10, 0, 0, 0, false);
    // mirrors, handles, shut lines, corner marker, tail lamp
    kit.box(paint, 0.15, 0.08, 0.06, side * 1.0, 0.99, 0.76);
    for (const z of [0.34, -0.40]) kit.box(M.chrome, 0.02, 0.028, 0.13, side * (bodyHalf + 0.012), 0.86, z, 0, 0, 0, false);
    kit.box(M.trim, 0.016, 0.38, 0.014, side * (bodyHalf + 0.012), 0.66, 0.56, 0, 0, 0, false);
    kit.box(M.trim, 0.016, 0.38, 0.014, side * (bodyHalf + 0.012), 0.66, -0.36, 0, 0, 0, false);
    kit.box(M.amber, 0.08, 0.055, 0.05, side * 0.82, 0.74, 2.08, 0, -side * 0.3, 0, false);
    kit.box(L.tailMat, 0.13, 0.12, 0.06, side * 0.82, 0.84, -2.10, 0, side * 0.3, 0, false);
    // A-pillar spotlight
    kit.rod(M.trim, 0.02, [side * 0.88, 0.98, 0.82], [side * 1.04, 1.10, 0.88], 6);
    kit.rod(M.chrome, 0.06, [side * 1.04, 1.10, 0.88], [side * 1.04, 1.11, 1.00], 10);
    kit.rod(L.headMat, 0.05, [side * 1.04, 1.11, 1.00], [side * 1.04, 1.11, 1.015], 10, false);
    // push bar upright and brace
    kit.rod(M.trim, 0.035, [side * 0.52, 0.50, 2.28], [side * 0.52, 1.00, 2.24], 7);
    kit.rod(M.trim, 0.028, [side * 0.52, 0.74, 2.28], [side * 0.52, 0.78, 2.06], 6);
  }
  // push bar cross bars
  kit.rod(M.trim, 0.035, [-0.55, 0.58, 2.29], [0.55, 0.58, 2.29], 7);
  kit.rod(M.trim, 0.035, [-0.55, 0.96, 2.25], [0.55, 0.96, 2.25], 7);
  // wipers, high brake light
  kit.rod(M.trim, 0.011, [-0.48, 0.982, 1.005], [0.02, 0.998, 1.03], 5, false);
  kit.rod(M.trim, 0.011, [0.08, 0.998, 1.03], [0.54, 0.982, 1.005], 5, false);
  kit.box(L.tailMat, 0.44, 0.028, 0.025, 0, 1.445, -1.065, 0, 0, 0, false);
  // front end: bumper, grille, headlights, plate
  kit.box(paint, 1.84, 0.20, 0.16, 0, 0.48, 2.11);
  kit.box(M.trim, 1.10, 0.12, 0.05, 0, 0.74, 2.18, 0, 0, 0, false);
  for (const y of [0.68, 0.74, 0.80]) kit.box(M.chrome, 1.06, 0.022, 0.025, 0, y, 2.202, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.34, 0.115, 0.055, side * 0.60, 0.76, 2.17, 0, -side * 0.14, 0, false);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.48, 2.215, 0, 0, 0, false);
  // rear end
  kit.box(paint, 1.84, 0.20, 0.16, 0, 0.50, -2.11);
  kit.box(M.plate, 0.46, 0.12, 0.02, 0, 0.62, -2.20, 0, 0, 0, false);
  kit.box(M.chrome, 0.86, 0.03, 0.025, 0, 0.84, -2.19, 0, 0, 0, false);
  // roof light bar: bar, feet, centre speaker, red and blue lenses, alley lamps
  for (const sx of [-0.42, 0.42]) kit.box(M.trim, 0.10, 0.07, 0.34, sx, 1.50, -0.38);
  kit.box(M.trim, 1.36, 0.045, 0.32, 0, 1.555, -0.38);
  kit.box(M.red, 0.56, 0.11, 0.24, -0.37, 1.63, -0.38, 0, 0, 0, false);
  kit.box(M.blue, 0.56, 0.11, 0.24, 0.37, 1.63, -0.38, 0, 0, 0, false);
  kit.box(M.plate, 0.10, 0.11, 0.25, 0, 1.63, -0.38, 0, 0, 0, false);
  for (const sx of [-0.72, 0.72]) kit.box(M.plate, 0.09, 0.06, 0.10, sx, 1.60, -0.20, 0, 0, 0, false);
  // whip antenna
  kit.rod(M.trim, 0.010, [-0.66, 1.46, -0.98], [-0.70, 2.08, -1.12], 5, false);
  // cabin: dash, wheel, front seats, rear bench, steel partition
  cabinInterior(kit, 0.40, 0.84, 1.00, [0.34, -0.86], [-1.18, -0.70]);
  for (let i = -2; i <= 2; i++) kit.rod(M.steel, 0.018, [i * 0.22, 0.94, -0.34], [i * 0.22, 1.44, -0.34], 5, false);
  kit.rod(M.steel, 0.022, [-0.46, 1.20, -0.34], [0.46, 1.20, -0.34], 5, false);
  wheelArch(kit, white, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 0.96, halfL: 2.2 };
}

// ── FBI SUV ──────────────────────────────────────────────────────────────
function buildFbiSuv(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.41, tw = 0.29, track = 0.94, axF = 1.64, axR = -1.62, bodyHalf = 1.02;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.9 ? 1 - 0.07 * clamp01((az - 1.9) / 0.6) : 1;
    const top = y > 1.7 ? 1 - 0.06 * clamp01((y - 1.7) / 0.36) : 1;
    return end * top;
  };
  kit.add(profile([[-2.38, 0.44], [2.30, 0.44], [2.46, 0.62], [2.44, 1.06], [2.28, 1.24], [1.30, 1.34], [-2.30, 1.34], [-2.42, 1.10], [-2.42, 0.62]], 2.04, 0.07, round), paint);
  const tumble = (_z: number, y: number): number => mix(1, 0.86, clamp01((y - 1.32) / 0.66));
  kit.add(profile([[-2.26, 1.30], [1.28, 1.30], [0.72, 1.98], [-2.14, 1.98]], 1.84, 0.045, tumble), M.tint, 0, 0, 0, 0, 0, 0, false);
  kit.add(profile([[-2.18, 1.955], [0.76, 1.955], [0.68, 2.01], [-2.10, 2.01]], 1.64, 0.03), paint);
  const tilt = 0.24;
  for (const side of [-1, 1] as const) {
    sideBar(kit, paint, side, [1.28, 1.31], [0.72, 1.98], 0.075, 0.07, 0.94, 1.31, tilt);
    for (const z of [0.10, -0.98]) sideBar(kit, paint, side, [z, 1.31], [z, 1.98], 0.085, 0.07, 0.94, 1.31, tilt);
    sideBar(kit, paint, side, [-2.26, 1.31], [-2.14, 1.98], 0.17, 0.07, 0.94, 1.31, tilt * 0.85);
    // running board, roof rail, mirrors, handles, seams
    kit.box(M.trim, 0.17, 0.06, 2.1, side * (bodyHalf + 0.04), 0.39, -0.02);
    for (const z of [-1.0, 0.2]) kit.box(M.steel, 0.05, 0.05, 0.08, side * 0.80, 2.04, z, 0, 0, 0, false);
    kit.box(M.steel, 0.05, 0.055, 2.5, side * 0.80, 2.08, -0.70);
    kit.box(paint, 0.14, 0.20, 0.09, side * 1.13, 1.44, 1.06);
    for (const z of [0.62, -0.42, -1.46]) kit.box(M.chrome, 0.02, 0.032, 0.15, side * (bodyHalf + 0.012), 1.18, z, 0, 0, 0, false);
    for (const z of [1.06, 0.52, -0.48, -1.40]) kit.box(M.trim, 0.014, 0.70, 0.014, side * (bodyHalf + 0.008), 0.92, z, 0, 0, 0, false);
    // corner marker, tail lamp, government plate strip
    kit.box(M.amber, 0.08, 0.07, 0.05, side * 0.88, 0.94, 2.44, 0, -side * 0.3, 0, false);
    kit.box(L.tailMat, 0.15, 0.34, 0.05, side * 0.88, 1.08, -2.44, 0, side * 0.16, 0, false);
    // low-profile roof light bar lenses
    kit.box(M.red, 0.44, 0.055, 0.16, side * 0.34, 2.045, -0.30, 0, 0, 0, false);
    // long whip antennas
    kit.rod(M.trim, 0.010, [side * 0.70, 2.0, -2.0], [side * 0.74, 2.55, -2.2], 5, false);
  }
  kit.box(M.trim, 1.06, 0.035, 0.20, 0, 2.02, -0.30);
  kit.box(M.blue, 0.16, 0.055, 0.16, 0, 2.045, -0.30, 0, 0, 0, false);
  for (const z of [-1.85, -0.95, -0.05, 0.50]) kit.box(M.steel, 1.56, 0.035, 0.05, 0, 2.095, z, 0, 0, 0, false);
  // wipers, high brake light
  kit.rod(M.trim, 0.012, [-0.60, 1.36, 1.27], [-0.02, 1.44, 1.20], 5, false);
  kit.rod(M.trim, 0.012, [0.08, 1.44, 1.20], [0.62, 1.36, 1.27], 5, false);
  kit.box(L.tailMat, 0.34, 0.035, 0.03, 0, 1.96, -2.32, 0, 0, 0, false);
  // front end: grille, bumper, headlights, plate
  kit.box(M.trim, 1.20, 0.26, 0.05, 0, 0.94, 2.47, 0, 0, 0, false);
  for (const y of [0.86, 0.94, 1.02]) kit.box(M.chrome, 1.10, 0.03, 0.03, 0, y, 2.50, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.36, 0.15, 0.06, side * 0.72, 0.98, 2.46, 0, -side * 0.12, 0, false);
  kit.box(M.trim, 2.02, 0.24, 0.16, 0, 0.50, 2.44);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.50, 2.53, 0, 0, 0, false);
  // rear: bumper, plate, hinges, step
  kit.box(M.trim, 2.02, 0.22, 0.14, 0, 0.50, -2.44);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 1.02, -2.48, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(M.trim, 0.05, 0.26, 0.03, side * 0.92, 1.30, -2.44, 0, 0, 0, false);
  // cabin: dash, wheel, two rows of seats and a cargo bench
  cabinInterior(kit, 0.48, 0.92, 1.28, [0.46, -0.62], [-1.86, -1.22]);
  kit.box(M.trim, 0.90, 0.22, 0.30, 0.20, 0.80, -2.02, 0, 0, 0, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 1.05, halfL: 2.5 };
}

// ── SWAT armored van ─────────────────────────────────────────────────────
function buildSwatVan(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.46, tw = 0.32, track = 1.00, axF = 1.78, axR = -1.72, bodyHalf = 1.10;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 2.0 ? 1 - 0.06 * clamp01((az - 2.0) / 0.6) : 1;
    const top = y > 2.0 ? 1 - 0.07 * clamp01((y - 2.0) / 0.4) : 1;
    return end * top;
  };
  // heavy slab-sided hull with a sloped windscreen and armoured roof
  kit.add(profile([[-2.58, 0.44], [2.36, 0.44], [2.56, 0.66], [2.52, 1.22], [2.24, 1.40], [1.66, 2.26], [-2.46, 2.36], [-2.60, 2.14], [-2.60, 0.64]], 2.22, 0.06, round), paint);
  const wsAng = Math.atan2(1.66 - 2.24, 2.26 - 1.40);
  kit.box(M.tint, 1.62, 0.74, 0.06, 0, 1.88, 1.955, -wsAng, 0, 0, false);
  // windscreen armour slats
  for (const y of [1.66, 1.88, 2.10]) kit.box(M.dark, 1.46, 0.055, 0.07, 0, y, 2.10 - (y - 1.66) * 0.05, -wsAng, 0, 0, false);
  for (const side of [-1, 1] as const) {
    // sloped side armour plates and rivet strips
    kit.box(M.dark, 0.07, 0.90, 2.9, side * (bodyHalf + 0.02), 1.18, -0.85);
    kit.box(M.dark, 0.07, 0.60, 1.10, side * (bodyHalf + 0.02), 1.80, 1.05, 0, 0, side * 0.0);
    for (const z of [-2.2, -1.3, -0.4, 0.5, 1.35]) kit.box(M.steel, 0.03, 0.80, 0.05, side * (bodyHalf + 0.065), 1.20, z, 0, 0, 0, false);
    // narrow armoured viewports with hinged covers
    for (const z of [0.86, -0.18, -1.22]) {
      kit.box(M.tint, 0.04, 0.16, 0.42, side * (bodyHalf + 0.035), 1.56, z, 0, 0, 0, false);
      kit.box(M.trim, 0.05, 0.22, 0.50, side * (bodyHalf + 0.012), 1.72, z, 0, 0, 0, false);
      kit.box(M.steel, 0.03, 0.03, 0.46, side * (bodyHalf + 0.05), 1.49, z, 0, 0, 0, false);
    }
    // cab door seams and grab handle, mirrors on arms, side steps
    for (const z of [1.50, 0.66]) kit.box(M.trim, 0.016, 0.96, 0.02, side * (bodyHalf + 0.05), 0.94, z, 0, 0, 0, false);
    kit.box(M.chrome, 0.03, 0.05, 0.22, side * (bodyHalf + 0.07), 1.24, 1.42, 0, 0, 0, false);
    kit.rod(M.trim, 0.025, [side * (bodyHalf - 0.04), 1.48, 1.92], [side * (bodyHalf + 0.26), 1.52, 2.00], 6);
    kit.box(paint, 0.08, 0.34, 0.18, side * (bodyHalf + 0.30), 1.52, 2.00);
    kit.box(M.trim, 0.22, 0.07, 1.30, side * (bodyHalf + 0.10), 0.36, 1.10);
    // roof marker lamps, tail lamp and mud flap
    kit.box(M.amber, 0.10, 0.06, 0.10, side * 0.86, 2.40, 1.62, 0, 0, 0, false);
    kit.box(L.tailMat, 0.16, 0.30, 0.05, side * 0.92, 0.98, -2.60, 0, 0, 0, false);
    kit.box(M.trim, 0.42, 0.44, 0.04, side * 0.98, 0.44, -2.64);
  }
  // roof hatch with hinge, roof vents, equipment rails and a stowed ladder
  kit.box(M.dark, 0.92, 0.07, 0.92, 0, 2.405, -0.35);
  kit.xTube(M.steel, 0.045, 0.96, 0, 2.43, -0.82, 8);
  kit.box(M.steel, 0.10, 0.05, 0.30, 0, 2.44, -0.05, 0, 0, 0, false);
  kit.box(M.dark, 0.54, 0.10, 0.54, 0, 2.40, 0.62);
  for (const side of [-1, 1] as const) kit.box(M.steel, 0.05, 0.06, 3.4, side * 0.78, 2.42, -1.55);
  for (let i = 0; i < 6; i++) kit.box(M.steel, 0.42, 0.035, 0.05, 0, 2.365, -2.95 + i * 0.52, 0, 0, 0, false);
  kit.rod(M.trim, 0.012, [0.88, 2.36, -2.6], [0.92, 2.95, -2.85], 5, false);
  // heavy front bumper, bull bar, grille, headlights, plate
  kit.box(M.dark, 2.16, 0.30, 0.30, 0, 0.56, 2.52);
  for (const side of [-1, 1] as const) {
    kit.rod(M.dark, 0.045, [side * 0.60, 0.50, 2.70], [side * 0.60, 1.20, 2.62], 7);
    kit.rod(M.dark, 0.04, [side * 0.60, 0.86, 2.68], [side * 0.60, 0.90, 2.42], 6);
    kit.box(L.headMat, 0.32, 0.16, 0.06, side * 0.78, 1.06, 2.56, 0, -side * 0.10, 0, false);
    kit.box(M.red, 0.12, 0.08, 0.05, side * 0.78, 0.88, 2.57, 0, 0, 0, false);
  }
  kit.rod(M.dark, 0.045, [-0.64, 0.62, 2.70], [0.64, 0.62, 2.70], 7);
  kit.rod(M.dark, 0.045, [-0.64, 1.14, 2.63], [0.64, 1.14, 2.63], 7);
  kit.box(M.trim, 1.12, 0.34, 0.05, 0, 1.04, 2.57, 0, 0, 0, false);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.58, 2.72, 0, 0, 0, false);
  // roof light bar (red and blue)
  kit.box(M.trim, 1.30, 0.05, 0.30, 0, 2.42, 0.10);
  kit.box(M.red, 0.46, 0.09, 0.24, -0.38, 2.49, 0.10, 0, 0, 0, false);
  kit.box(M.blue, 0.46, 0.09, 0.24, 0.38, 2.49, 0.10, 0, 0, 0, false);
  // rear: armored doors, small viewports, tow hooks, plate
  kit.box(M.trim, 2.10, 0.22, 0.16, 0, 0.52, -2.58);
  kit.box(M.trim, 0.03, 1.6, 0.03, 0, 1.40, -2.615, 0, 0, 0, false);
  for (const side of [-1, 1] as const) {
    kit.box(M.tint, 0.40, 0.20, 0.04, side * 0.42, 1.86, -2.60, 0, 0, 0, false);
    kit.box(M.trim, 0.48, 0.26, 0.05, side * 0.42, 1.98, -2.585, 0, 0, 0, false);
    kit.rod(M.steel, 0.04, [side * 0.5, 0.44, -2.62], [side * 0.5, 0.44, -2.78], 6);
  }
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.98, -2.63, 0, 0, 0, false);
  // interior: cab seats, dash, wheel, rear bench and gear racks
  cabinInterior(kit, 0.52, 1.00, 2.22, [1.18, 0.20], undefined);
  kit.box(M.dark, 1.86, 0.16, 0.60, 0, 0.68, -0.60);
  kit.box(M.dark, 1.86, 0.50, 0.12, 0, 0.96, -0.94, -0.10);
  for (const side of [-1, 1] as const) {
    kit.box(M.steel, 0.10, 0.90, 2.6, side * 0.94, 1.42, -1.72, 0, 0, 0, false);
    for (const z of [-0.75, -1.55, -2.35]) kit.box(M.dark, 0.22, 0.36, 0.62, side * 0.78, 1.20, z, 0, 0, 0, false);
  }
  // shield rack at the rear doors
  for (let i = -1; i <= 1; i++) kit.box(M.dark, 0.36, 0.62, 0.05, i * 0.42, 1.46, -2.44, 0, 0, 0, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'truck', r, tw, side * track, z);
  return { halfW: 1.18, halfL: 2.72 };
}

// ── Prison transport bus ────────────────────────────────────────────────
function buildPrisonBus(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.47, tw = 0.31, track = 1.00, axF = 3.05, axR = -2.85, bodyHalf = 1.14, HL = 4.55, floorY = 0.62, roofY = 2.86;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > HL - 0.5 ? 1 - 0.06 * clamp01((az - (HL - 0.5)) / 0.5) : 1;
    const top = y > roofY - 0.2 ? 1 - 0.07 * clamp01((y - (roofY - 0.2)) / 0.3) : 1;
    return end * top;
  };
  // long bus shell: low skirt, window band and roof dome
  kit.add(profile([[-HL, 0.44], [HL - 0.12, 0.44], [HL, 0.70], [HL, 1.04], [HL - 0.14, 1.24], [HL - 0.34, 2.74], [HL - 0.86, roofY], [-HL + 0.30, roofY], [-HL, 2.70], [-HL, 0.70]], 2.26, 0.06, round), paint);
  // window band as one long dark strip per side, with a centre exit door
  for (const side of [-1, 1] as const) {
    kit.box(M.tint, 0.05, 0.86, HL * 2 - 2.0, side * (bodyHalf + 0.012), 2.02, -0.20, 0, 0, 0, false);
    // black window frames between bays
    for (let i = 0; i < 8; i++) kit.box(M.trim, 0.06, 0.96, 0.12, side * (bodyHalf + 0.018), 2.02, -HL + 1.0 + i * 1.06, 0, 0, 0, false);
    // steel bars across every window
    for (let z = -HL + 0.8; z <= HL - 1.2; z += 0.26) kit.rod(M.steel, 0.016, [side * (bodyHalf + 0.05), 1.60, z], [side * (bodyHalf + 0.05), 2.44, z], 5, false);
    kit.box(M.steel, 0.02, 0.03, HL * 2 - 1.8, side * (bodyHalf + 0.05), 1.62, -0.20, 0, 0, 0, false);
    kit.box(M.steel, 0.02, 0.03, HL * 2 - 1.8, side * (bodyHalf + 0.05), 2.42, -0.20, 0, 0, 0, false);
    // side stripes, skirt rub rail, luggage bay doors, wheel arch flares
    kit.box(M.trim, 0.02, 0.08, HL * 2 - 0.6, side * (bodyHalf + 0.02), 1.42, 0, 0, 0, 0, false);
    kit.box(paint === M.white ? M.redPaint : M.trim, 0.02, 0.10, HL * 2 - 0.6, side * (bodyHalf + 0.02), 1.26, 0, 0, 0, 0, false);
    kit.box(M.trim, 0.04, 0.10, HL * 2 - 0.6, side * (bodyHalf + 0.02), 0.56, 0, 0, 0, 0, false);
    for (const z of [-1.2, 0.6, 2.2]) {
      kit.box(M.trim, 0.02, 0.52, 1.30, side * (bodyHalf + 0.012), 0.86, z, 0, 0, 0, false);
      kit.box(M.chrome, 0.03, 0.04, 0.20, side * (bodyHalf + 0.03), 1.00, z + 0.45, 0, 0, 0, false);
    }
    // mirrors on arms, amber markers, tail lamps
    kit.rod(M.trim, 0.025, [side * bodyHalf, 2.20, HL - 0.34], [side * (bodyHalf + 0.28), 2.22, HL - 0.16], 6);
    kit.box(paint, 0.08, 0.42, 0.20, side * (bodyHalf + 0.32), 2.22, HL - 0.14);
    kit.box(M.amber, 0.05, 0.07, 0.12, side * (bodyHalf + 0.03), 0.80, HL - 0.30, 0, 0, 0, false);
    kit.box(L.tailMat, 0.06, 0.30, 0.16, side * (bodyHalf - 0.16), 1.02, -HL + 0.02, 0, 0, 0, false);
    // roof marker lamps
    kit.box(M.amber, 0.10, 0.06, 0.10, side * 0.86, roofY + 0.03, HL - 0.62, 0, 0, 0, false);
    kit.box(M.amber, 0.10, 0.05, 0.10, side * 0.86, roofY + 0.06, 0.0, 0, 0, 0, false);
  }
  // roof: emergency hatches, vents and a rear ladder (not on a school bus)
  for (const z of [2.2, -0.6, -2.8]) {
    kit.box(M.trim, 0.62, 0.06, 0.62, 0, roofY + 0.04, z);
    kit.xTube(M.steel, 0.035, 0.64, 0, roofY + 0.07, 0, 8);
  }
  for (const z of [1.0, -1.8]) kit.box(M.dark, 0.42, 0.12, 0.42, 0, roofY + 0.06, z);
  for (const side of [-1, 1] as const) kit.rod(M.steel, 0.025, [side * 0.34, 0.60, -HL - 0.05], [side * 0.34, roofY + 0.10, -HL + 0.06], 6);
  for (let y = 0.8; y < roofY; y += 0.34) kit.rod(M.steel, 0.02, [-0.34, y, -HL - 0.02], [0.34, y, -HL - 0.02], 5, false);
  // windscreen, destination blind, wipers
  kit.box(M.tint, 1.94, 1.16, 0.06, 0, 2.06, HL - 0.25, Math.atan2(0.20, 1.50), 0, 0, false);
  kit.box(M.trim, 1.96, 0.14, 0.08, 0, 2.70, HL - 0.36);
  kit.box(M.amber, 1.50, 0.13, 0.04, 0, 2.70, HL - 0.30, 0, 0, 0, false);
  kit.rod(M.trim, 0.013, [-0.56, 1.52, HL - 0.20], [0.02, 1.62, HL - 0.28], 5, false);
  kit.rod(M.trim, 0.013, [0.10, 1.62, HL - 0.28], [0.62, 1.52, HL - 0.20], 5, false);
  // front: bumper, grille, headlights, plate, entry step
  kit.box(M.trim, 2.22, 0.28, 0.18, 0, 0.56, HL + 0.01);
  kit.box(M.trim, 1.30, 0.22, 0.05, 0, 0.90, HL + 0.02, 0, 0, 0, false);
  for (const y of [0.84, 0.90, 0.96]) kit.box(M.chrome, 1.22, 0.028, 0.03, 0, y, HL + 0.05, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.34, 0.18, 0.06, side * 0.80, 0.94, HL - 0.02, 0, -side * 0.12, 0, false);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.56, HL + 0.10, 0, 0, 0, false);
  // rear: engine grille, tail lamps, bumper
  for (let i = 0; i < 5; i++) kit.box(M.trim, 1.40, 0.05, 0.03, 0, 1.00 + i * 0.14, -HL - 0.01, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.tailMat, 0.18, 0.24, 0.05, side * 0.86, 0.86, -HL - 0.02, 0, 0, 0, false);
  kit.box(M.trim, 2.22, 0.20, 0.14, 0, 0.52, -HL - 0.04);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 1.78, -HL - 0.03, 0, 0, 0, false);
  // centre exit door frame (right side)
  kit.box(M.trim, 0.07, 2.05, 0.10, bodyHalf + 0.03, 1.58, -1.55);
  kit.box(M.trim, 0.07, 2.05, 0.10, bodyHalf + 0.03, 1.58, -0.37);
  kit.box(M.trim, 0.07, 0.10, 1.28, bodyHalf + 0.03, 2.60, -0.96);
  kit.box(M.tint, 0.05, 0.80, 0.50, bodyHalf + 0.02, 2.02, -1.22, 0, 0, 0, false);
  kit.box(M.tint, 0.05, 0.80, 0.50, bodyHalf + 0.02, 2.02, -0.70, 0, 0, 0, false);
  // interior: driver area and rows of forward-facing benches either side of the aisle
  cabinInterior(kit, floorY, 0.96, HL - 0.95, [HL - 1.95], undefined);
  for (let i = 0; i < 7; i++) for (const side of [-1, 1] as const) {
    const z = HL - 3.0 - i * 0.96;
    kit.box(M.dark, 0.74, 0.14, 0.86, side * 0.68, floorY + 0.18, z);
    kit.box(M.dark, 0.74, 0.48, 0.10, side * 0.68, floorY + 0.46, z - 0.40, -0.12);
    kit.box(M.trim, 0.70, 0.04, 0.04, side * 0.68, floorY + 0.74, z - 0.44, 0, 0, 0, false);
  }
  kit.box(M.trim, 0.42, 0.10, 6.6, 0, floorY + 0.34, -0.4, 0, 0, 0, false);
  // driver partition with a small barred doorway
  for (let i = -2; i <= 2; i++) kit.rod(M.steel, 0.022, [i * 0.36, floorY + 0.5, HL - 1.45], [i * 0.36, roofY - 0.2, HL - 1.45], 6, false);
  kit.rod(M.steel, 0.026, [-0.9, floorY + 1.5, HL - 1.45], [0.9, floorY + 1.5, HL - 1.45], 6, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'truck', r, tw, side * track, z);
  return { halfW: 1.18, halfL: HL + 0.15 };
}

// ── Prison transport van ────────────────────────────────────────────────
function buildPrisonVan(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.40, tw = 0.28, track = 0.90, axF = 1.62, axR = -1.52, bodyHalf = 1.02;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.8 ? 1 - 0.07 * clamp01((az - 1.8) / 0.62) : 1;
    const top = y > 1.72 ? 1 - 0.05 * clamp01((y - 1.72) / 0.40) : 1;
    return end * top;
  };
  // tall cargo shell with a short bonnet
  kit.add(profile([[-2.38, 0.40], [2.20, 0.40], [2.38, 0.56], [2.38, 0.92], [2.16, 1.14], [1.52, 2.12], [-2.26, 2.18], [-2.38, 2.00], [-2.38, 0.60]], 2.04, 0.07, round), paint);
  const wsAng = Math.atan2(1.52 - 2.16, 2.12 - 1.14);
  kit.box(M.glass, 1.70, 1.04, 0.05, 0, 1.66, 1.8975, -wsAng, 0, 0, false);
  for (const side of [-1, 1] as const) {
    // cab glass and release door (no side windows in the rear cage)
    kit.add(profile([[0.86, 1.22], [1.62, 1.22], [1.40, 1.90], [0.86, 1.90]], 0.05, 0.01), M.glass, side * 1.012, 0, 0, 0, 0, 0, false);
    kit.box(M.trim, 0.03, 0.66, 0.06, side * 1.016, 1.56, 0.90, 0, 0, 0, false);
    // small barred observation windows along the cage
    for (const z of [0.05, -1.05]) {
      kit.box(M.tint, 0.04, 0.34, 0.46, side * (bodyHalf + 0.012), 1.70, z, 0, 0, 0, false);
      kit.box(M.trim, 0.05, 0.42, 0.54, side * (bodyHalf + 0.004), 1.70, z, 0, 0, 0, false);
      for (const dz of [-0.15, 0, 0.15]) kit.rod(M.steel, 0.014, [side * (bodyHalf + 0.045), 1.50, z + dz], [side * (bodyHalf + 0.045), 1.90, z + dz], 5, false);
    }
    // stripe, seams, handles, sliding rail, step
    kit.box(M.trim, 0.015, 0.10, 2.5, side * (bodyHalf + 0.008), 1.12, -0.15, 0, 0, 0, false);
    kit.box(M.redPaint, 0.03, 0.09, 2.3, side * (bodyHalf + 0.008), 0.98, -0.15, 0, 0, 0, false);
    for (const z of [1.06, 0.42, -0.72, -1.42]) kit.box(M.trim, 0.012, 0.86, 0.014, side * (bodyHalf + 0.004), 0.78, z, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.04, 0.2, side * (bodyHalf + 0.01), 1.19, 0.28, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.04, 0.16, side * (bodyHalf + 0.01), 1.19, 1.22, 0, 0, 0, false);
    kit.box(M.trim, 0.10, 0.07, 1.2, side * (bodyHalf + 0.06), 0.38, 0.75);
    // mirrors, vertical tail lamps, indicators
    kit.box(paint, 0.12, 0.30, 0.10, side * 1.14, 1.46, 1.72);
    kit.box(M.trim, 0.08, 0.04, 0.05, side * 1.06, 1.42, 1.74, 0, 0, 0, false);
    kit.box(L.tailMat, 0.15, 0.52, 0.05, side * 0.86, 1.12, -2.455, 0, 0, 0, false);
    kit.box(M.amber, 0.08, 0.08, 0.05, side * 0.86, 0.88, 2.44, 0, -side * 0.35, 0, false);
  }
  // roof: vent, marker lamps, antenna
  kit.box(M.dark, 0.56, 0.12, 0.56, 0, 2.22, -0.60);
  for (const z of [0.2, -1.4]) kit.box(M.amber, 0.12, 0.06, 0.10, 0, 2.21, z, 0, 0, 0, false);
  kit.rod(M.trim, 0.010, [0.70, 2.14, 1.00], [0.74, 2.70, 1.12], 5, false);
  // rear doors: barred window, hinges, handles, centre seam
  for (const side of [-1, 1] as const) {
    kit.box(M.tint, 0.46, 0.40, 0.04, side * 0.44, 1.84, -2.44, 0, 0, 0, false);
    for (const dx of [-0.14, 0, 0.14]) kit.rod(M.steel, 0.014, [side * 0.44 + dx, 1.62, -2.47], [side * 0.44 + dx, 2.06, -2.47], 5, false);
    kit.box(L.tailMat, 0.10, 0.26, 0.05, side * 0.90, 1.30, -2.45, 0, 0, 0, false);
  }
  kit.box(M.trim, 0.025, 1.6, 0.03, 0, 1.28, -2.465, 0, 0, 0, false);
  kit.box(M.chrome, 0.16, 0.04, 0.03, -0.16, 1.22, -2.49, 0, 0, 0, false);
  kit.box(M.chrome, 0.16, 0.04, 0.03, 0.16, 1.22, -2.49, 0, 0, 0, false);
  // front end
  kit.box(M.trim, 1.15, 0.24, 0.05, 0, 0.82, 2.44, 0, 0, 0, false);
  for (const y of [0.76, 0.88]) kit.box(M.chrome, 1.05, 0.03, 0.03, 0, y, 2.47, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.36, 0.18, 0.06, side * 0.72, 0.90, 2.43, 0, -side * 0.12, 0, false);
  kit.box(M.trim, 1.96, 0.26, 0.16, 0, 0.46, 2.40);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.46, 2.49, 0, 0, 0, false);
  kit.box(M.trim, 1.96, 0.22, 0.14, 0, 0.48, -2.42);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 1.02, -2.47, 0, 0, 0, false);
  kit.rod(M.trim, 0.012, [-0.62, 1.245, 2.20], [-0.04, 1.33, 2.125], 5, false);
  kit.rod(M.trim, 0.012, [0.08, 1.33, 2.125], [0.62, 1.245, 2.20], 5, false);
  // interior: cab seats and dash, rear cage benches, barrier bars and mesh frame
  cabinInterior(kit, 0.46, 0.92, 1.52, [0.90], undefined);
  for (const side of [-1, 1] as const) {
    kit.box(M.dark, 0.56, 0.14, 1.90, side * 0.66, 0.74, -1.05);
    kit.box(M.dark, 0.56, 0.44, 0.10, side * 0.66, 1.00, -2.00, -0.10);
  }
  for (let i = -2; i <= 2; i++) kit.rod(M.steel, 0.020, [i * 0.30, 0.80, 0.30], [i * 0.30, 2.02, 0.30], 6, false);
  kit.rod(M.steel, 0.024, [-0.70, 1.42, 0.30], [0.70, 1.42, 0.30], 6, false);
  wheelArch(kit, paint, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 1.04, halfL: 2.48 };
}

// ── Ambulance ──────────────────────────────────────────────────────────
function buildAmbulance(paint: THREE.Material, kit: Kit, group: THREE.Group, wheels: THREE.Object3D[], L: LightMats): Built {
  const r = 0.40, tw = 0.28, track = 0.92, axF = 1.66, axR = -1.56, bodyHalf = 1.04, whit = M.white;
  const round = (z: number, y: number): number => {
    const az = Math.abs(z);
    const end = az > 1.9 ? 1 - 0.06 * clamp01((az - 1.9) / 0.6) : 1;
    const top = y > 2.0 ? 1 - 0.06 * clamp01((y - 2.0) / 0.35) : 1;
    return end * top;
  };
  // tall box body with a dropped cab nose, painted white
  kit.add(profile([[-2.46, 0.42], [2.24, 0.42], [2.42, 0.58], [2.42, 0.94], [2.18, 1.16], [1.58, 2.30], [-2.34, 2.44], [-2.46, 2.26], [-2.46, 0.62]], 2.06, 0.07, round), whit);
  const wsAng = Math.atan2(1.58 - 2.18, 2.30 - 1.16);
  kit.box(M.glass, 1.72, 1.08, 0.05, 0, 1.71, 1.925, -wsAng, 0, 0, false);
  // red stripes high and low on the box, and a medical cross on each side
  for (const side of [-1, 1] as const) {
    kit.add(profile([[0.86, 1.24], [1.66, 1.24], [1.42, 1.94], [0.86, 1.94]], 0.05, 0.01), M.glass, side * 1.03, 0, 0, 0, 0, 0, false);
    kit.box(M.trim, 0.03, 0.70, 0.06, side * 1.034, 1.58, 0.90, 0, 0, 0, false);
    kit.box(M.redPaint, 0.022, 0.16, 2.5, side * (bodyHalf + 0.012), 1.32, -0.20, 0, 0, 0, false);
    kit.box(M.redPaint, 0.022, 0.14, 2.3, side * (bodyHalf + 0.012), 0.82, -0.20, 0, 0, 0, false);
    // cross: one vertical and one horizontal bar on a white door panel
    kit.box(M.redPaint, 0.026, 0.52, 0.17, side * (bodyHalf + 0.02), 1.78, -1.28, 0, 0, 0, false);
    kit.box(M.redPaint, 0.026, 0.17, 0.52, side * (bodyHalf + 0.02), 1.78, -1.28, 0, 0, 0, false);
    // side doors, seams, handles, step
    kit.box(M.trim, 0.014, 0.92, 0.016, side * (bodyHalf + 0.01), 1.10, 0.52, 0, 0, 0, false);
    kit.box(M.trim, 0.014, 0.92, 0.016, side * (bodyHalf + 0.01), 1.10, -0.72, 0, 0, 0, false);
    kit.box(M.chrome, 0.02, 0.04, 0.20, side * (bodyHalf + 0.02), 1.26, 1.16, 0, 0, 0, false);
    kit.box(M.trim, 0.10, 0.07, 1.20, side * (bodyHalf + 0.06), 0.38, 0.90);
    // mirrors, lamps, roof-side marker
    kit.box(whit, 0.12, 0.30, 0.10, side * 1.16, 1.50, 1.76);
    kit.box(M.trim, 0.08, 0.04, 0.05, side * 1.08, 1.46, 1.78, 0, 0, 0, false);
    kit.box(L.tailMat, 0.15, 0.54, 0.05, side * 0.86, 1.14, -2.53, 0, 0, 0, false);
    kit.box(M.amber, 0.08, 0.08, 0.05, side * 0.86, 0.90, 2.48, 0, -side * 0.35, 0, false);
    kit.box(M.redPaint, 0.05, 0.08, 0.32, side * (bodyHalf + 0.012), 2.36, -1.60, 0, 0, 0, false);
  }
  // roof light bar: bar, red lenses, clear centre, feet
  for (const sx of [-0.48, 0.48]) kit.box(M.trim, 0.10, 0.07, 0.30, sx, 2.36 + 0.0, 1.42);
  kit.box(M.trim, 1.44, 0.05, 0.30, 0, 2.40, 1.42);
  kit.box(M.red, 0.52, 0.10, 0.24, -0.42, 2.48, 1.42, 0, 0, 0, false);
  kit.box(M.red, 0.52, 0.10, 0.24, 0.42, 2.48, 1.42, 0, 0, 0, false);
  kit.box(M.white, 0.26, 0.10, 0.24, 0, 2.48, 1.42, 0, 0, 0, false);
  // roof vent + small antenna
  kit.box(M.dark, 0.50, 0.10, 0.50, 0, 2.455, -0.60);
  kit.rod(M.trim, 0.010, [0.72, 2.40, 0.90], [0.76, 2.92, 1.04], 5, false);
  // rear doors: windows, red stripe, hinges, handles, step bumper
  for (const side of [-1, 1] as const) {
    kit.box(M.glass, 0.60, 0.42, 0.04, side * 0.46, 1.86, -2.44, 0, 0, 0, false);
    kit.box(M.redPaint, 0.62, 0.10, 0.03, side * 0.46, 1.48, -2.45, 0, 0, 0, false);
    kit.box(M.trim, 0.05, 0.30, 0.04, side * 0.92, 1.30, -2.44, 0, 0, 0, false);
    kit.box(M.trim, 0.16, 0.34, 0.06, side * 0.94, 0.70, -2.52);
  }
  kit.box(M.trim, 0.025, 1.7, 0.03, 0, 1.42, -2.465, 0, 0, 0, false);
  kit.box(M.chrome, 0.16, 0.04, 0.03, -0.16, 1.28, -2.49, 0, 0, 0, false);
  kit.box(M.chrome, 0.16, 0.04, 0.03, 0.16, 1.28, -2.49, 0, 0, 0, false);
  // front end
  kit.box(M.trim, 1.15, 0.24, 0.05, 0, 0.84, 2.48, 0, 0, 0, false);
  for (const y of [0.78, 0.90]) kit.box(M.chrome, 1.05, 0.03, 0.03, 0, y, 2.51, 0, 0, 0, false);
  for (const side of [-1, 1] as const) kit.box(L.headMat, 0.36, 0.18, 0.06, side * 0.72, 0.92, 2.47, 0, -side * 0.12, 0, false);
  kit.box(M.trim, 1.98, 0.26, 0.16, 0, 0.47, 2.44);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 0.47, 2.53, 0, 0, 0, false);
  kit.box(M.trim, 1.98, 0.22, 0.14, 0, 0.50, -2.48);
  kit.box(M.plate, 0.44, 0.11, 0.02, 0, 1.04, -2.54, 0, 0, 0, false);
  kit.rod(M.trim, 0.012, [-0.62, 1.265, 2.20], [-0.04, 1.35, 2.125], 5, false);
  kit.rod(M.trim, 0.012, [0.08, 1.35, 2.125], [0.62, 1.265, 2.20], 5, false);
  kit.box(L.tailMat, 0.34, 0.035, 0.03, 0, 2.40, -2.38, 0, 0, 0, false);
  // interior: cab dash, seats, steering wheel; patient compartment stretcher, cabinets, oxygen bottle, bench
  cabinInterior(kit, 0.46, 0.94, 1.56, [0.92], undefined);
  // stretcher on a wheeled frame
  kit.box(whit, 0.66, 0.07, 1.86, 0.30, 1.02, -1.22);
  kit.box(M.redPaint, 0.60, 0.05, 0.40, 0.30, 1.08, -1.86, 0, 0, 0, false);
  for (const z of [-0.42, -2.02]) kit.rod(M.steel, 0.025, [0.02, 0.72, z], [0.74, 0.72, z], 6);
  for (const [sx, z] of [[0.06, -0.42], [0.60, -0.42], [0.06, -2.02], [0.60, -2.02]] as [number, number][]) kit.rod(M.steel, 0.02, [sx, 0.72, z], [sx, 0.96, z], 6);
  // wall cabinets and oxygen bottle on the left wall, bench on the right
  for (const z of [-0.80, 0.20]) kit.box(M.white, 0.36, 0.52, 0.96, -0.72, 1.80, z);
  for (const z of [-0.42, -1.62]) kit.box(M.trim, 0.02, 0.05, 0.30, -0.53, 1.80, z, 0, 0, 0, false);
  kit.rod(M.steel, 0.11, [-0.70, 0.72, -1.96], [-0.70, 1.22, -1.96], 10);
  kit.rod(M.trim, 0.05, [-0.70, 1.22, -1.96], [-0.70, 1.32, -1.96], 8);
  kit.box(M.dark, 0.44, 0.14, 0.72, 0.72, 0.90, -0.40);
  wheelArch(kit, whit, bodyHalf, r, [axF, axR]);
  for (const z of [axF, axR]) for (const side of [-1, 1] as const) addWheel(group, wheels, 'std', r, tw, side * track, z);
  return { halfW: 1.06, halfL: 2.56 };
}

// ── Helicopter ──────────────────────────────────────────────────────────
function buildHelicopter(paint: THREE.Material, kit: Kit, group: THREE.Group, _wheels: THREE.Object3D[], L: LightMats): Built {
  // cabin pod
  const body = new THREE.SphereGeometry(1, 16, 12);
  body.scale(1.04, 1.02, 1.80); kit.add(body, paint, 0, 1.62, 0.70);
  // lower belly skid frame
  kit.box(paint, 0.90, 0.30, 2.80, 0, 0.86, 0.55);
  // tinted cockpit bubble facing forward
  const cap = new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, PI * 0.56);
  cap.scale(0.94, 0.90, 1.10); kit.add(cap, M.tint, 0, 1.64, 1.62, PI / 2, 0, 0, false);
  // nose stripe and chin
  kit.box(M.white, 0.62, 0.10, 1.90, 0, 2.02, 1.55, 0.10, 0, 0, false);
  kit.box(M.trim, 0.52, 0.18, 0.30, 0, 0.80, 2.18);
  // side stripes, door frames with handles, steps, side windows
  for (const side of [-1, 1] as const) {
    kit.box(M.white, 0.03, 0.13, 2.6, side * 0.965, 1.46, 0.30, 0, 0, 0, false);
    kit.box(M.redPaint, 0.03, 0.07, 2.2, side * 0.94, 1.28, 0.30, 0, 0, 0, false);
    kit.box(M.trim, 0.035, 0.86, 0.05, side * 0.96, 1.66, 0.92, 0, 0, 0, false);
    kit.box(M.trim, 0.035, 0.86, 0.05, side * 0.96, 1.66, -0.10, 0, 0, 0, false);
    kit.box(M.chrome, 0.03, 0.035, 0.16, side * 0.99, 1.72, 0.74, 0, 0, 0, false);
    kit.box(M.tint, 0.03, 0.34, 0.42, side * 0.95, 1.98, 0.42, 0, 0, 0, false);
    kit.box(M.trim, 0.04, 0.06, 1.30, side * 0.86, 0.62, 0.30);
    kit.box(M.steel, 0.05, 0.05, 0.06, side * 0.86, 0.80, 0.70, 0, 0, 0, false);
    kit.box(M.steel, 0.05, 0.05, 0.06, side * 0.86, 0.80, -0.10, 0, 0, 0, false);
    // navigation lights
    kit.box(side < 0 ? M.red : M.blue, 0.06, 0.06, 0.10, side * 1.20, 1.62, 0.05, 0, 0, 0, false);
    // engine air intake and exhaust
    kit.box(M.dark, 0.16, 0.22, 0.50, side * 0.46, 2.52, 0.20, 0, 0, 0, false);
    kit.rod(M.steel, 0.055, [side * 0.34, 2.56, -0.95], [side * 0.40, 2.72, -1.30], 7);
  }
  // engine housing and mast fairing on the roof
  kit.box(paint, 0.92, 0.44, 1.95, 0, 2.55, -0.30);
  kit.box(M.dark, 0.70, 0.16, 0.34, 0, 2.60, 0.70, -0.20);
  kit.rod(M.dark, 0.18, [0, 2.40, 0.10], [0, 3.00, 0.30], 10);
  kit.add(new THREE.CylinderGeometry(0.14, 0.20, 0.22, 10), M.steel, 0, 3.06, 0.30);
  // tail boom, fin, stabiliser
  kit.rod(paint, 0.22, [0, 1.70, -0.70], [0, 2.00, -2.60], 10);
  kit.rod(paint, 0.13, [0, 2.00, -2.55], [0, 2.16, -4.75], 10);
  kit.add(profile([[-4.55, 1.94], [-5.08, 2.02], [-5.20, 3.06], [-4.76, 3.08]], 0.16, 0.02), paint);
  kit.box(M.redPaint, 1.42, 0.055, 0.48, 0, 2.06, -4.46);
  kit.box(M.trim, 0.16, 0.24, 0.24, 0, 1.84, -4.70);
  kit.box(L.tailMat, 0.06, 0.08, 0.06, 0, 3.08, -4.92, 0, 0, 0, false);
  kit.box(M.white, 0.03, 0.10, 1.40, 0.135, 2.08, -3.30, 0, 0, 0, false);
  kit.box(M.white, 0.03, 0.10, 1.40, -0.135, 2.08, -3.30, 0, 0, 0, false);
  // landing skids with front upturns, cross tubes and steps
  for (const side of [-1, 1] as const) {
    kit.rod(M.steel, 0.055, [side * 0.92, 0.10, -1.35], [side * 0.92, 0.10, 2.05], 8);
    kit.rod(M.steel, 0.055, [side * 0.92, 0.10, 2.05], [side * 0.92, 0.46, 2.48], 8);
    kit.rod(M.steel, 0.04, [side * 0.92, 0.10, 1.15], [side * 0.70, 0.80, 1.15], 7);
    kit.rod(M.steel, 0.04, [side * 0.92, 0.10, -0.55], [side * 0.70, 0.80, -0.55], 7);
    kit.rod(M.steel, 0.035, [side * 0.92, 0.18, 0.40], [side * 0.92, 0.18, 0.95], 6);
  }
  kit.rod(M.steel, 0.04, [-0.92, 0.12, 1.15], [0.92, 0.12, 1.15], 7);
  kit.rod(M.steel, 0.04, [-0.92, 0.12, -0.55], [0.92, 0.12, -0.55], 7);
  // searchlight under the nose, with lens
  kit.rod(M.trim, 0.035, [0, 0.78, 1.86], [0, 0.70, 2.08], 6);
  kit.rod(M.trim, 0.13, [0, 0.66, 2.06], [0, 0.62, 2.34], 12);
  kit.rod(M.chrome, 0.14, [0, 0.625, 2.30], [0, 0.62, 2.36], 12, false);
  kit.rod(L.headMat, 0.11, [0, 0.62, 2.36], [0, 0.62, 2.375], 12, false);
  kit.rod(M.trim, 0.012, [0.42, 2.74, -1.05], [0.48, 3.42, -1.28], 5, false);
  // cockpit interior: two seats, dash, cyclic sticks, collective levers
  for (const sx of [-0.42, 0.42]) {
    kit.box(M.dark, 0.46, 0.14, 0.46, sx, 0.98, 1.02);
    kit.box(M.dark, 0.46, 0.58, 0.11, sx, 1.32, 0.80, -0.12);
    kit.box(M.trim, 0.22, 0.15, 0.09, sx, 1.66, 0.74, -0.12, 0, 0, false);
    kit.rod(M.trim, 0.022, [sx, 1.06, 1.22], [sx * 0.8, 1.40, 1.30], 6, false);
    kit.rod(M.trim, 0.02, [sx * 1.5, 1.02, 0.86], [sx * 1.5, 1.30, 1.26], 6, false);
  }
  kit.box(M.dark, 1.20, 0.22, 0.30, 0, 1.44, 1.76);
  kit.box(M.trim, 1.00, 0.05, 0.10, 0, 1.57, 1.66, 0, 0, 0, false);
  kit.box(M.trim, 1.40, 0.06, 1.50, 0, 0.92, 0.05);
  // rear cabin bench and kit bag behind the seats
  kit.box(M.dark, 1.20, 0.16, 0.46, 0, 1.02, -0.30);
  kit.box(M.dark, 1.20, 0.48, 0.10, 0, 1.30, -0.54, -0.10);
  kit.box(M.trim, 0.50, 0.30, 0.36, 0.42, 0.88, -1.10);

  // ── Main rotor (separate group so it can spin) ──
  const rotor = new THREE.Group(); rotor.name = 'rotor'; rotor.position.set(0, 3.16, 0.30);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.16, 12), M.steel); hub.castShadow = true; rotor.add(hub);
  const capMat = M.trim;
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 4.70), capMat);
    blade.position.set(0, 0.04, 2.62); blade.rotation.x = 0.06; blade.castShadow = true;
    const holder = new THREE.Group(); holder.rotation.y = i * PI / 2; holder.add(blade);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 0.34), M.amber); tip.position.set(0, 0.04, 5.05); holder.add(tip);
    const root = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.07, 0.30), M.steel); root.position.set(0, 0.04, 0.34); holder.add(root);
    rotor.add(holder);
  }
  group.add(rotor); group.userData.rotor = rotor;
  // ── Tail rotor (spins around X on the left of the fin) ──
  const tailRotor = new THREE.Group(); tailRotor.name = 'tailRotor'; tailRotor.position.set(-0.24, 2.56, -4.86);
  const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 8), M.steel); tHub.rotation.z = PI / 2; tailRotor.add(tHub);
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.70, 0.15), capMat); blade.rotation.x = i * PI / 2 + 0.4; blade.castShadow = true; tailRotor.add(blade);
  }
  group.add(tailRotor); group.userData.tailRotor = tailRotor;
  return { halfW: 1.42, halfL: 5.20 };
}

// ── Public factory ──────────────────────────────────────────────────────
export function createVehicleMesh(kind: VehicleModelKind, color: string | number, accent?: string): VehicleMesh {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.42 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffe3a8, emissiveIntensity: 0.9, roughness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8f1b16, emissive: 0xff2a1c, emissiveIntensity: 0.5, roughness: 0.4 });
  const L: LightMats = { headMat, tailMat };
  const kit = new Kit();
  const wheels: THREE.Object3D[] = [];
  let built: Built;
  switch (kind) {
    case 'sports': built = buildSports(paint, kit, group, wheels, L); break;
    case 'van': built = buildVan(paint, kit, group, wheels, L); break;
    case 'pickup': built = buildPickup(paint, kit, group, wheels, L); break;
    case 'truck': built = buildTruck(paint, kit, group, wheels, L); break;
    case 'motorcycle': built = buildMotorcycle(paint, kit, group, wheels, L); break;
    case 'bicycle': built = buildBicycle(paint, kit, group, wheels, L); break;
    case 'taxi': built = buildSedan(true, paint, kit, group, wheels, L); break;
    case 'police': built = buildPolice(paint, kit, group, wheels, L); break;
    case 'fbi_suv': built = buildFbiSuv(paint, kit, group, wheels, L); break;
    case 'swat_van': built = buildSwatVan(paint, kit, group, wheels, L); break;
    case 'prison_bus': built = buildPrisonBus(paint, kit, group, wheels, L); break;
    case 'prison_van': built = buildPrisonVan(paint, kit, group, wheels, L); break;
    case 'ambulance': built = buildAmbulance(paint, kit, group, wheels, L); break;
    case 'helicopter': built = buildHelicopter(paint, kit, group, wheels, L); break;
    default: built = buildSedan(accent === 'taxi', paint, kit, group, wheels, L); break;
  }
  kit.finish(group);

  const frontWheels = wheels.filter((w) => w.position.z > 0.05);

  // Headlight beam cones (hidden until the game turns them on at night).
  const beams = new THREE.Group(); beams.name = 'beams'; beams.visible = false;
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const lamps = HEADLIGHTS[kind] ?? HEADLIGHTS.sedan;
  const bGeo = getBeamGeo();
  for (const [lx, ly] of lamps) {
    const b = new THREE.Mesh(bGeo, beamMat);
    b.position.set(lx, ly, built.halfL + 0.03); b.rotation.x = BEAM_TILT;
    b.castShadow = false; b.receiveShadow = false; b.frustumCulled = false;
    beams.add(b);
  }
  group.add(beams);

  const headLamp = new THREE.PointLight(0xffe4b5, 0, 15, 1.6);
  headLamp.position.set(0, 0.9, built.halfL + 1.0);
  group.add(headLamp);

  // soft contact shadow
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(Math.max(built.halfW * 1.25, built.halfL * 0.45), 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  blob.rotation.x = -PI / 2; blob.position.y = 0.025; blob.scale.set(1, 1.6, 1); group.add(blob);

  return { group, wheels, frontWheels, beams, headMat, tailMat, headLamp, size: { halfW: built.halfW, halfL: built.halfL } };
}

export const DEFAULT_TRAFFIC_COLORS = ['#7a2e2a', '#2e4a6a', '#c8c5bd', '#3f4448', '#6d7c5a', '#a37a2b', '#4a3a55', '#7f8a90', '#b25b2a'];
