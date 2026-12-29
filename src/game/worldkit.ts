import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteTexture, signTexture, facadeTexture, type FacadeZone } from './textures';

export interface Collider {
  minX: number; maxX: number; minZ: number; maxZ: number;
  cam?: boolean; enabled?: boolean; id?: string; tag?: string; nav?: boolean;
}

export interface Interactable {
  id: string;
  label: string;
  pos: THREE.Vector3;
  radius: number;
  action: () => void | Promise<void>;
  active?: () => boolean;
  maxY?: number;
  /** Marks runtime-generated entries (drops, vehicle trunks) so they can be refreshed or removed. */
  tag?: 'drop' | 'trunk';
}

export interface Bounds { minX: number; maxX: number; minZ: number; maxZ: number; }

export interface LampDef { x: number; y: number; z: number; color: number; intensity: number; distance: number; }

export interface WorldCallbacks { action: (name: string, data?: string) => void | Promise<void>; }

export interface ModeData {
  key: string;
  root: THREE.Group;
  colliders: Collider[];
  interactables: Interactable[];
  nav: NavGrid;
  bounds: Bounds;
  lamps: LampDef[];
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function std(color: number, roughness = 0.85, metalness = 0.0, map?: THREE.Texture | null, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const key = `${color}:${roughness}:${metalness}:${map?.uuid ?? ''}:${JSON.stringify(extra)}`;
  if (!map && matCache.has(key)) return matCache.get(key)!;
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, map: map ?? null, ...extra });
  if (!map) matCache.set(key, m);
  return m;
}

export function boxMesh(w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

export function planeMesh(w: number, d: number, x: number, y: number, z: number, mat: THREE.Material, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = receive;
  return m;
}

export function planeMat(color: number, map?: THREE.Texture, repX = 1, repY = 1, roughness = 0.92): THREE.MeshStandardMaterial {
  let m = map?.clone() ?? null;
  if (m) { m.needsUpdate = true; m.repeat.set(repX, repY); m.wrapS = THREE.RepeatWrapping; m.wrapT = THREE.RepeatWrapping; }
  return new THREE.MeshStandardMaterial({ color, map: m, roughness, metalness: 0.02 });
}

export function addCollider(colliders: Collider[], minX: number, maxX: number, minZ: number, maxZ: number, opts: Partial<Collider> = {}): Collider {
  const c: Collider = { minX, maxX, minZ, maxZ, cam: opts.cam ?? true, enabled: opts.enabled ?? true, id: opts.id, tag: opts.tag, nav: opts.nav ?? true };
  colliders.push(c);
  return c;
}

export interface DoorGap { center: number; width: number; }

export function wallZ(group: THREE.Group, colliders: Collider[], z: number, x1: number, x2: number, h: number, t: number, mat: THREE.Material, opts: { door?: DoorGap; cam?: boolean; tag?: string; nav?: boolean; baseY?: number; collide?: boolean } = {}): void {
  const a = Math.min(x1, x2), b = Math.max(x1, x2);
  const baseY = opts.baseY ?? 0;
  const segs: [number, number][] = [];
  if (opts.door) {
    const d0 = opts.door.center - opts.door.width / 2, d1 = opts.door.center + opts.door.width / 2;
    if (d0 > a) segs.push([a, d0]);
    if (d1 < b) segs.push([d1, b]);
    // lintel over the door
    const lintel = boxMesh(opts.door.width, h - 2.3, t, opts.door.center, baseY + 2.3 + (h - 2.3) / 2, z, mat);
    group.add(lintel);
  } else segs.push([a, b]);
  for (const [s0, s1] of segs) {
    group.add(boxMesh(s1 - s0, h, t, (s0 + s1) / 2, baseY + h / 2, z, mat));
    if (opts.collide !== false) addCollider(colliders, s0, s1, z - t / 2, z + t / 2, { cam: opts.cam, tag: opts.tag, nav: opts.nav });
  }
}

export function wallX(group: THREE.Group, colliders: Collider[], x: number, z1: number, z2: number, h: number, t: number, mat: THREE.Material, opts: { door?: DoorGap; cam?: boolean; tag?: string; nav?: boolean; baseY?: number; collide?: boolean } = {}): void {
  const a = Math.min(z1, z2), b = Math.max(z1, z2);
  const baseY = opts.baseY ?? 0;
  const segs: [number, number][] = [];
  if (opts.door) {
    const d0 = opts.door.center - opts.door.width / 2, d1 = opts.door.center + opts.door.width / 2;
    if (d0 > a) segs.push([a, d0]);
    if (d1 < b) segs.push([d1, b]);
    const lintel = boxMesh(t, h - 2.3, opts.door.width, x, baseY + 2.3 + (h - 2.3) / 2, opts.door.center, mat);
    group.add(lintel);
  } else segs.push([a, b]);
  for (const [s0, s1] of segs) {
    group.add(boxMesh(t, h, s1 - s0, x, baseY + h / 2, (s0 + s1) / 2, mat));
    if (opts.collide !== false) addCollider(colliders, x - t / 2, x + t / 2, s0, s1, { cam: opts.cam, tag: opts.tag, nav: opts.nav });
  }
}

export function addSign(group: THREE.Group, text: string, x: number, y: number, z: number, w: number, h: number, rotY: number, bg = '#17191c', fg = '#e5ae49', sub = ''): void {
  const tex = signTexture(text, bg, fg, sub);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY;
  group.add(m);
}

export function addSkyLamp(group: THREE.Group, x: number, z: number, height = 5.5, color = 0xffd9a0): THREE.PointLight {
  const poleMat = std(0x30343a, 0.6, 0.5);
  const g = new THREE.Group(); g.position.set(x, 0, z); group.add(g);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, cast = true): THREE.Mesh => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = cast; g.add(m); return m; };
  put(new THREE.CylinderGeometry(0.3, 0.42, 0.36, 8), std(0x3a3f45, 0.85), 0, 0.18, 0);
  put(new THREE.CylinderGeometry(0.07, 0.11, height - 0.34, 8), poleMat, 0, 0.34 + (height - 0.34) / 2, 0);
  put(new THREE.CylinderGeometry(0.11, 0.14, 0.24, 8), poleMat, 0, height - 0.06, 0);
  const arm = put(new THREE.BoxGeometry(1.3, 0.08, 0.1), poleMat, 0.58, height + 0.03, 0); arm.rotation.z = 0.05;
  const brace = put(new THREE.BoxGeometry(0.75, 0.05, 0.06), poleMat, 0.3, height - 0.24, 0); brace.rotation.z = -0.55;
  put(new THREE.BoxGeometry(0.66, 0.15, 0.32), poleMat, 1.1, height - 0.02, 0);
  put(new THREE.BoxGeometry(0.52, 0.28, 0.24), poleMat, 1.1, height + 0.1, 0);
  const lampMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.4 });
  put(new THREE.BoxGeometry(0.5, 0.06, 0.22), lampMat, 1.1, height - 0.13, 0, false);
  const light = new THREE.PointLight(color, 0, 24, 1.7);
  light.position.set(x + 1.1, height - 0.4, z);
  g.add(light);
  return light;
}

export function addTree(group: THREE.Group, colliders: Collider[] | null, x: number, z: number, scale = 1): void {
  const trunkMat = std(0x5b4130, 0.95);
  const leafA = std(0x3d6238, 0.92);
  const leafB = std(0x50783f, 0.92);
  const leafC = std(0x33552c, 0.95);
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); group.add(g);
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number): THREE.Mesh => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = true; g.add(m); return m; };
  put(new THREE.CylinderGeometry(0.34, 0.48, 0.42, 7), trunkMat, 0, 0.21, 0);
  put(new THREE.CylinderGeometry(0.16, 0.3, 3.3, 7), trunkMat, 0, 1.95, 0);
  const b1 = put(new THREE.CylinderGeometry(0.06, 0.11, 1.5, 6), trunkMat, 0.42, 3.35, 0.16); b1.rotation.z = -0.8; b1.rotation.x = 0.25;
  const b2 = put(new THREE.CylinderGeometry(0.06, 0.11, 1.4, 6), trunkMat, -0.38, 3.2, -0.2); b2.rotation.z = 0.82; b2.rotation.x = -0.2;
  const blobs: [number, number, number, number, THREE.MeshStandardMaterial][] = [
    [0, 4.45, 0, 2.0, leafA], [0.95, 3.75, 0.4, 1.45, leafB], [-0.9, 3.9, -0.45, 1.5, leafC], [0.15, 5.25, -0.2, 1.35, leafA], [-0.35, 5.75, 0.3, 0.9, leafB],
  ];
  blobs.forEach(([ox, oy, oz, r, m], i) => { const b = put(new THREE.IcosahedronGeometry(r, 1), m, ox, oy, oz); b.rotation.set(0.3 * i, 0.8 * i, 0.2 * i); });
  if (colliders) addCollider(colliders, x - 0.35, x + 0.35, z - 0.35, z + 0.35, { cam: true, tag: 'tree' });
}

// ── Low-poly prop builders ──────────────────────────────────────────────
/**
 * Collapse the direct mesh children of `parent` into one mesh per material.
 * Cuts draw calls for assembled models. Child groups keep their own transform.
 */
export function mergeStatic(parent: THREE.Object3D, skip?: (m: THREE.Mesh) => boolean): void {
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Mesh[] = [];
  const tmp = new THREE.Matrix4();
  for (const child of [...parent.children]) {
    const m = child as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || m.userData.noMerge || skip?.(m)) continue;
    const src = m.geometry;
    const geo = src.index ? src.toNonIndexed() : src.clone();
    geo.applyMatrix4(tmp.multiplyMatrices(inv, m.matrixWorld));
    if (geo.getAttribute('color')) geo.deleteAttribute('color');
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const keep = new THREE.BufferGeometry();
    keep.setAttribute('position', geo.getAttribute('position'));
    keep.setAttribute('normal', geo.getAttribute('normal'));
    keep.setAttribute('uv', geo.getAttribute('uv'));
    const list = buckets.get(m.material as THREE.Material) ?? [];
    list.push(keep); buckets.set(m.material as THREE.Material, list);
    remove.push(m);
  }
  if (!remove.length) return;
  for (const m of remove) parent.remove(m);
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

/** Deep-merge every mesh under `parent` (at any depth) into one mesh per material. */
export function mergeTree(parent: THREE.Object3D, skip?: (m: THREE.Mesh) => boolean): void {
  parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(parent.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const remove: THREE.Mesh[] = [];
  const tmp = new THREE.Matrix4();
  const visit = (o: THREE.Object3D): void => {
    for (const c of [...o.children]) {
      if (c.userData.noMerge) continue;
      const m = c as THREE.Mesh;
      if (!m.isMesh) { visit(c); continue; }
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || m.userData.noMerge || skip?.(m)) continue;
      const src = m.geometry;
      const geo = src.index ? src.toNonIndexed() : src.clone();
      geo.applyMatrix4(tmp.multiplyMatrices(inv, m.matrixWorld));
      if (geo.getAttribute('color')) geo.deleteAttribute('color');
      if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
      if (!geo.getAttribute('normal')) geo.computeVertexNormals();
      const keep = new THREE.BufferGeometry();
      keep.setAttribute('position', geo.getAttribute('position'));
      keep.setAttribute('normal', geo.getAttribute('normal'));
      keep.setAttribute('uv', geo.getAttribute('uv'));
      const list = buckets.get(m.material as THREE.Material) ?? [];
      list.push(keep); buckets.set(m.material as THREE.Material, list);
      remove.push(m);
    }
  };
  visit(parent);
  if (!remove.length) return;
  for (const m of remove) m.removeFromParent();
  const prune = (o: THREE.Object3D): void => {
    for (const c of [...o.children]) {
      if (!(c as THREE.Group).isGroup) continue;
      prune(c);
      if (!c.children.length) o.remove(c);
    }
  };
  prune(parent);
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

// Shared materials for the cell props so whole cell blocks merge into a few meshes.
const PM = {
  frame: std(0x2b2f34, 0.55, 0.65),
  mattress: std(0xa9a394, 0.96),
  blanket: std(0x6d685f, 0.98),
  sheet: std(0xd2cec2, 0.95),
  stripe: std(0x8a6a4e, 0.95),
  locker: std(0x4a5a4a, 0.85),
  lockerTop: std(0x3b4a3c, 0.8),
  brass: std(0xc9aa5a, 0.35, 0.7),
  porcelain: std(0xd9d6ce, 0.45, 0.05),
  seat: std(0xcfcbc2, 0.5),
  dark: std(0x1b1d20, 0.5),
  chrome: std(0xb9bdc2, 0.3, 0.8),
  basin: std(0x8f9497, 0.4, 0.3),
};

export function createBunkBed(): THREE.Group {
  const g = new THREE.Group();
  const frame = PM.frame, mattress = PM.mattress, blanket = PM.blanket, sheet = PM.sheet, stripe = PM.stripe;
  const put = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, cast = true): THREE.Mesh => { const m = boxMesh(w, h, d, x, y, z, mat, cast); g.add(m); return m; };
  // corner posts with rounded caps
  for (const xx of [-0.47, 0.47]) for (const zz of [-1.0, 1.0]) {
    put(0.08, 2.12, 0.08, xx, 1.06, zz, frame);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), frame); cap.position.set(xx, 2.15, zz); cap.castShadow = true; g.add(cap);
  }
  // end boards
  for (const zz of [-1.0, 1.0]) {
    for (const yy of [0.42, 1.32, 2.04]) put(0.94, 0.07, 0.05, 0, yy, zz, frame);
    for (let i = 0; i < 3; i++) put(0.045, 0.62, 0.04, -0.2 + i * 0.2, 0.87, zz, frame);
  }
  // bunks
  for (const yy of [0.46, 1.36]) {
    put(0.99, 0.07, 2.04, 0, yy - 0.02, 0, frame);
    put(0.9, 0.15, 1.94, 0, yy + 0.09, 0, mattress);
    put(0.78, 0.05, 1.15, 0, yy + 0.19, 0.32, blanket);
    put(0.78, 0.06, 0.14, 0, yy + 0.195, -0.18, stripe);
    put(0.52, 0.1, 0.32, 0, yy + 0.185, -0.76, sheet);
  }
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 8), sheet); roll.rotation.z = Math.PI / 2; roll.position.set(0, 1.545, -0.76); roll.castShadow = true; g.add(roll);
  // guard rail on the open side of the top bunk
  put(0.05, 0.42, 0.05, 0.43, 1.56, -0.55, frame); put(0.05, 0.42, 0.05, 0.43, 1.56, 0.55, frame);
  put(0.05, 0.05, 1.15, 0.43, 1.76, 0, frame);
  for (const zz of [-0.3, 0, 0.3]) put(0.035, 0.4, 0.035, 0.43, 1.56, zz, frame);
  // ladder at the foot end
  for (const xx of [-0.24, 0.24]) put(0.05, 1.8, 0.05, xx, 0.93, 1.05, frame);
  for (let i = 0; i < 4; i++) put(0.48, 0.04, 0.05, 0, 0.3 + i * 0.42, 1.05, frame);
  // footlocker under the lower bunk
  put(0.66, 0.3, 0.42, 0, 0.17, -0.34, PM.locker);
  put(0.68, 0.05, 0.44, 0, 0.345, -0.34, PM.lockerTop);
  put(0.07, 0.08, 0.03, 0, 0.27, -0.12, PM.brass);
  mergeStatic(g);
  return g;
}

export function createCellToilet(): THREE.Group {
  const g = new THREE.Group();
  const porcelain = PM.porcelain, seat = PM.seat, dark = PM.dark, chrome = PM.chrome;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  // tank against the wall (local -Z)
  g.add(boxMesh(0.42, 0.46, 0.17, 0, 0.72, -0.2, porcelain));
  g.add(boxMesh(0.46, 0.05, 0.21, 0, 0.975, -0.2, seat));
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 10), chrome, 0.1, 1.005, -0.2);
  g.add(boxMesh(0.1, 0.03, 0.04, -0.14, 0.9, -0.11, chrome));
  // pedestal and bowl
  add(new THREE.CylinderGeometry(0.13, 0.18, 0.3, 10), porcelain, 0, 0.15, 0.04);
  add(new THREE.CylinderGeometry(0.21, 0.16, 0.2, 12), porcelain, 0, 0.36, 0.08);
  add(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 12), dark, 0, 0.455, 0.08);
  const ring = add(new THREE.TorusGeometry(0.185, 0.042, 6, 16), seat, 0, 0.475, 0.08); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 1.12, 1);
  const lid = add(new THREE.TorusGeometry(0.19, 0.032, 6, 16), seat, 0, 0.7, -0.085); lid.rotation.x = Math.PI / 2; lid.scale.set(1, 1.1, 1);
  mergeStatic(g);
  return g;
}

export function createWallSink(): THREE.Group {
  const g = new THREE.Group();
  const porcelain = PM.porcelain, chrome = PM.chrome;
  g.add(boxMesh(0.12, 0.42, 0.1, 0, 0.6, 0.06, porcelain));
  g.add(boxMesh(0.48, 0.14, 0.34, 0, 0.8, 0.19, porcelain));
  g.add(boxMesh(0.38, 0.03, 0.24, 0, 0.875, 0.2, PM.basin));
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), chrome); pipe.position.set(0, 0.95, 0.07); g.add(pipe);
  g.add(boxMesh(0.035, 0.035, 0.16, 0, 1.04, 0.14, chrome));
  g.add(boxMesh(0.05, 0.04, 0.1, 0, 0.99, 0.03, chrome));
  mergeStatic(g);
  return g;
}

export function createWasher(): THREE.Group {
  const g = new THREE.Group();
  const body = std(0xd9d6ce, 0.55, 0.25);
  const trim = std(0x9aa0a6, 0.45, 0.5);
  const dark = std(0x30353b, 0.45, 0.4);
  const glass = std(0x2b343c, 0.12, 0.5, null, { transparent: true, opacity: 0.72 });
  g.add(boxMesh(0.95, 1.02, 0.92, 0, 0.53, -0.02, body));
  g.add(boxMesh(0.97, 0.1, 0.96, 0, 1.06, -0.02, trim));
  const panel = boxMesh(0.97, 0.16, 0.06, 0, 0.935, 0.455, trim); panel.rotation.x = -0.24; g.add(panel);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 8, 20), trim); ring.position.set(0, 0.55, 0.46); ring.castShadow = true; g.add(ring);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 18), glass); drum.rotation.x = Math.PI / 2; drum.position.set(0, 0.55, 0.45); g.add(drum);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), dark); dial.rotation.x = Math.PI / 2; dial.position.set(0.3, 0.96, 0.44); g.add(dial);
  g.add(boxMesh(0.18, 0.07, 0.02, 0.02, 0.96, 0.47, std(0x1b232a, 0.4, 0.1, null, { emissive: 0x2c7a5a, emissiveIntensity: 0.8 })));
  g.add(boxMesh(0.22, 0.08, 0.02, -0.28, 0.96, 0.47, dark));
  mergeStatic(g);
  return g;
}

export function createGuardTower(height = 7.2, searchYaw = 0): THREE.Group {
  const g = new THREE.Group();
  const steel = std(0x2a2d31, 0.55, 0.65);
  const panel = std(0x50565e, 0.7, 0.3);
  const concrete = std(0x8f8c84, 0.92);
  const wood = std(0x8c7a63, 0.85);
  const topY = 0.34 + height;            // top of the legs / underside of the deck
  const deckY = topY + 0.13;             // deck centre
  const floorY = topY + 0.26;            // cabin floor
  const railY = floorY + 1.28;
  // footings, legs, cross braces
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
    g.add(boxMesh(0.52, 0.34, 0.52, lx * 1.05, 0.17, lz * 1.05, concrete));
    g.add(boxMesh(0.2, height, 0.2, lx * 1.02, 0.34 + height / 2, lz * 1.02, steel));
  }
  const braceLen = Math.hypot(2.04, height * 0.62);
  const braceAng = Math.atan2(2.04, height * 0.62);
  for (let s = 0; s < 4; s++) {
    const face = new THREE.Group(); face.rotation.y = s * Math.PI / 2; g.add(face);
    for (const dir of [-1, 1]) {
      const b = boxMesh(0.06, braceLen, 0.06, 0, 0.34 + height * 0.5, 1.02, steel);
      b.rotation.z = dir * braceAng; face.add(b);
    }
    mergeStatic(face);
  }
  // deck
  g.add(boxMesh(3.7, 0.26, 3.7, 0, deckY, 0, wood));
  g.add(boxMesh(3.8, 0.08, 3.8, 0, deckY - 0.17, 0, steel));
  // cabin posts, panels, rails
  for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as [number, number][]) g.add(boxMesh(0.14, 1.34, 0.14, lx, floorY + 0.67, lz, steel));
  for (let s = 0; s < 4; s++) {
    const face = new THREE.Group(); face.rotation.y = s * Math.PI / 2; g.add(face);
    face.add(boxMesh(2.92, 0.8, 0.09, 0, floorY + 0.44, 1.48, panel));
    face.add(boxMesh(3.0, 0.1, 0.12, 0, railY, 1.48, steel));
    for (const xx of [-0.5, 0.5]) face.add(boxMesh(0.07, 0.44, 0.07, xx, floorY + 1.05, 1.48, steel));
    mergeStatic(face);
  }
  // roof slab and hipped cap
  g.add(boxMesh(3.95, 0.13, 3.95, 0, railY + 0.09, 0, wood));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 0.9, 4), std(0x3a3f45, 0.75, 0.25));
  roof.rotation.y = Math.PI / 4; roof.position.set(0, railY + 0.6, 0); roof.castShadow = true; g.add(roof);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), steel); finial.position.set(0, railY + 1.08, 0); g.add(finial);
  // ladder on the local +Z face
  for (const xx of [-0.24, 0.24]) g.add(boxMesh(0.06, height - 0.2, 0.06, xx, 0.3 + (height - 0.2) / 2, 1.16, steel));
  for (let ry = 0.6; ry < topY - 0.1; ry += 0.42) g.add(boxMesh(0.48, 0.045, 0.05, 0, ry, 1.16, steel));
  // searchlight on the roof, pointing along local +X before searchYaw
  const sl = new THREE.Group(); sl.position.set(0, railY + 1.32, 0.95); sl.rotation.y = searchYaw; g.add(sl);
  sl.userData.noMerge = true; sl.userData.baseYaw = searchYaw; g.userData.searchlight = sl;
  sl.add(boxMesh(0.1, 0.42, 0.1, 0, -0.19, 0, steel));
  sl.add(boxMesh(0.3, 0.08, 0.36, 0, 0.03, 0, steel));
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.44, 12), std(0x3f454c, 0.5, 0.45)); drum.rotation.z = Math.PI / 2; drum.position.set(0.06, 0.24, 0); drum.castShadow = true; sl.add(drum);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12), std(0xffe8be, 0.35, 0.05, null, { emissive: 0xffe8be, emissiveIntensity: 1.8 })); lens.rotation.z = Math.PI / 2; lens.position.set(0.29, 0.24, 0); sl.add(lens);
  mergeStatic(sl);
  mergeStatic(g);
  return g;
}

export function facadeMaterial(zone: FacadeZone, color: number, w: number, h: number): THREE.MeshStandardMaterial {
  const tex = facadeTexture(zone).clone();
  tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, Math.round(w / 5)), Math.max(1, Math.round(h / 5)));
  return new THREE.MeshStandardMaterial({ color, map: tex, roughness: zone === 'downtown' ? 0.4 : 0.82, metalness: zone === 'downtown' ? 0.25 : 0.03 });
}

// ── Collision helpers ───────────────────────────────────────────────────
export function pointInCollider(x: number, z: number, c: Collider, pad = 0): boolean {
  return x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad;
}

export function collides(colliders: Collider[], x: number, z: number, r: number, ignoreCameraOnly = false): Collider | null {
  for (const c of colliders) {
    if (c.enabled === false) continue;
    if (ignoreCameraOnly && c.cam) continue;
    if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return c;
  }
  return null;
}

/** Resolve a circle against colliders, returning the corrected position. */
export function resolveCircle(colliders: Collider[], x: number, z: number, r: number): { x: number; z: number } {
  for (let iter = 0; iter < 3; iter++) {
    let hit = false;
    for (const c of colliders) {
      if (c.enabled === false) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nx, dz = z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          x = nx + (dx / d) * r; z = nz + (dz / d) * r;
        } else {
          // Center is inside the box: push out along the shallowest side.
          const dl = x - c.minX, dr = c.maxX - x, du = z - c.minZ, dd = c.maxZ - z;
          const m = Math.min(dl, dr, du, dd);
          if (m === dl) x = c.minX - r; else if (m === dr) x = c.maxX + r; else if (m === du) z = c.minZ - r; else z = c.maxZ + r;
        }
      }
    }
    if (!hit) break;
  }
  return { x, z };
}

/** 2D ray vs. collider for camera clipping and guard sight. Returns nearest t in [0,1]. */
export function raycast2D(colliders: Collider[], x0: number, z0: number, x1: number, z1: number, pad = 0, camOnly = false): number {
  const dx = x1 - x0, dz = z1 - z0;
  let best = 1;
  for (const c of colliders) {
    if (c.enabled === false) continue;
    if (camOnly && !c.cam) continue;
    const minX = c.minX - pad, maxX = c.maxX + pad, minZ = c.minZ - pad, maxZ = c.maxZ + pad;
    if (x0 > minX && x0 < maxX && z0 > minZ && z0 < maxZ) continue;
    let tmin = 0, tmax = 1;
    if (Math.abs(dx) < 1e-9) { if (x0 < minX || x0 > maxX) continue; }
    else {
      let t1 = (minX - x0) / dx, t2 = (maxX - x0) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-9) { if (z0 < minZ || z0 > maxZ) continue; }
    else {
      let t1 = (minZ - z0) / dz, t2 = (maxZ - z0) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin >= 0 && tmin < best) best = tmin;
  }
  return best;
}

// ── Navigation grid (A*) ────────────────────────────────────────────────
export class NavGrid {
  cols: number; rows: number; cell: number; ox: number; oz: number;
  blocked: Uint8Array;
  constructor(bounds: Bounds, cell: number, colliders: Collider[], margin = 0.4) {
    this.cell = cell; this.ox = bounds.minX; this.oz = bounds.minZ;
    this.cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    this.blocked = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const x = this.ox + (c + 0.5) * cell, z = this.oz + (r + 0.5) * cell;
      let b = 0;
      for (const col of colliders) {
        if (col.enabled === false || col.nav === false) continue;
        if (x > col.minX - margin && x < col.maxX + margin && z > col.minZ - margin && z < col.maxZ + margin) { b = 1; break; }
      }
      this.blocked[r * this.cols + c] = b;
    }
  }
  inBounds(x: number, z: number): boolean {
    return x >= this.ox && x < this.ox + this.cols * this.cell && z >= this.oz && z < this.oz + this.rows * this.cell;
  }
  private cellOf(x: number, z: number): [number, number] {
    return [Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.ox) / this.cell))), Math.max(0, Math.min(this.rows - 1, Math.floor((z - this.oz) / this.cell)))];
  }
  private center(c: number, r: number): [number, number] {
    return [this.ox + (c + 0.5) * this.cell, this.oz + (r + 0.5) * this.cell];
  }
  isBlocked(x: number, z: number): boolean {
    if (!this.inBounds(x, z)) return true;
    const [c, r] = this.cellOf(x, z);
    return this.blocked[r * this.cols + c] === 1;
  }
  nearestFree(x: number, z: number, maxRadius = 8): [number, number] {
    if (!this.isBlocked(x, z)) return [x, z];
    for (let rad = 1; rad <= maxRadius; rad++) {
      for (let dr = -rad; dr <= rad; dr++) for (let dc = -rad; dc <= rad; dc++) {
        if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
        const [cc, rr] = this.cellOf(x, z); const c = cc + dc, r = rr + dr;
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
        if (!this.blocked[r * this.cols + c]) return this.center(c, r);
      }
    }
    return [x, z];
  }
  findPath(sx: number, sz: number, tx: number, tz: number, smooth = true): [number, number][] {
    [sx, sz] = this.nearestFree(sx, sz, 4);
    [tx, tz] = this.nearestFree(tx, tz, 10);
    const [sc, sr] = this.cellOf(sx, sz); const [tc, tr] = this.cellOf(tx, tz);
    if (sc === tc && sr === tr) return [[tx, tz]];
    const N = this.cols * this.rows;
    const g = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const start = sr * this.cols + sc, goal = tr * this.cols + tc;
    const heap: number[] = [start]; const f = new Float32Array(N).fill(Infinity);
    const h = (i: number): number => {
      const c = i % this.cols, r = (i / this.cols) | 0;
      const dx = Math.abs(c - tc), dz = Math.abs(r - tr);
      return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    g[start] = 0; f[start] = h(start);
    const push = (i: number): void => {
      heap.push(i); let k = heap.length - 1;
      while (k > 0) { const p = (k - 1) >> 1; if (f[heap[p]] <= f[heap[k]]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
    };
    const pop = (): number => {
      const top = heap[0]; const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last; let k = 0;
        for (;;) {
          const l = k * 2 + 1, r = l + 1; let m = k;
          if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l;
          if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r;
          if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
        }
      }
      return top;
    };
    let found = false; let guard = 0;
    while (heap.length && guard++ < N * 4) {
      const cur = pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === goal) { found = true; break; }
      const c = cur % this.cols, r = (cur / this.cols) | 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dc && !dr) continue;
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
        const ni = nr * this.cols + nc;
        if (this.blocked[ni] || closed[ni]) continue;
        if (dc && dr) {
          if (this.blocked[r * this.cols + nc] || this.blocked[nr * this.cols + c]) continue;
          const pad = this.cell * 0.22;
          if (this.collidesAdjusted(this.center(nc, nr)[0], this.center(nc, nr)[1], pad)) continue;
        }
        const step = dc && dr ? Math.SQRT2 : 1;
        const ng = g[cur] + step;
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; f[ni] = ng + h(ni); push(ni); }
      }
    }
    if (!found) return [[tx, tz]];
    const cells: [number, number][] = [];
    let cur = goal;
    while (cur !== -1) { const c = cur % this.cols, r = (cur / this.cols) | 0; cells.push(this.center(c, r)); cur = came[cur]; }
    cells.reverse();
    cells[cells.length - 1] = [tx, tz];
    if (!smooth) return cells.slice(1);
    // line-of-sight smoothing
    const out: [number, number][] = [];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !this.los(cells[i][0], cells[i][1], cells[j][0], cells[j][1])) j--;
      out.push(cells[j]); i = j;
    }
    if (!out.length) out.push([tx, tz]);
    return out;
  }
  private collidesAdjusted(x: number, z: number, _pad: number): boolean {
    // Extra clearance when cutting corners diagonally.
    return this.isBlocked(x, z);
  }
  los(x0: number, z0: number, x1: number, z1: number): boolean {
    const dist = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(dist / (this.cell * 0.45)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.isBlocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
    }
    return true;
  }
}

export function makeConcreteMat(base = '#7d7b75', seed = 7, repX = 1, repY = 1): THREE.MeshStandardMaterial {
  return planeMat(0xffffff, concreteTexture(base, seed), repX, repY, 0.94);
}
