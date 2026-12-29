// Real GLB car models (CC0, pulled from GitHub — see public/models/CREDITS.md).
// Five ordinary street vehicle kinds (sedan, taxi, sports, van, pickup) use a CC0 car from
// `kayquer/rally-cars-low-poly-3d-models` when it is loaded. Every other kind, and any car that is
// not loaded (offline, blocked, old browser), keeps the built-in procedural model in vehicleModel.ts.
// The cars arrive with: +Z = front, wheels on the ground at y = 0, separate wheel nodes
// (Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR), lamp materials (Headlights, Taillights) and a baked
// ground-shadow quad (Shadow, removed because the game adds its own contact shadow).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { VehicleModelKind } from './vehicleModel';

export interface GlbVehicleFit { halfW: number; halfL: number }

export interface GlbVehicle {
  group: THREE.Group;
  /** All four wheels (wheel groups with rotation order 'YXZ': y = steer, x = spin). */
  wheels: THREE.Object3D[];
  /** Front wheels only (local z > 0). */
  frontWheels: THREE.Object3D[];
  /** Footprint of the kind: the same half width / half length as the procedural vehicle it replaces. */
  size: GlbVehicleFit;
  headMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
}

// Car file name -> main paint colour baked into its body texture (used to pick the car that best
// matches the colour the game asks for).
const CARS: Record<string, string> = {
  street_hatchback_brigadeiro: '#b8bac2',
  street_hatchback_fosforo: '#f0f0eb',
  street_hatchback_cocada: '#4080cc',
  street_hatchback_lampejo: '#1a3880',
  street_hatchback_jujuba: '#73bf33',
  street_hatchback_rastilho: '#c71212',
  street_hatchback_polvora: '#f2c71a',
  street_wagon_rapadura: '#b89461',
  street_coupe_dengo: '#d94d14',
  street_minivan_pudim: '#d99938',
  rally_van_borralho: '#595961',
  rally_pickup_chapadao: '#f4e5ca',
};

// Vehicle kind -> cars to choose from. Only plain street kinds are listed: police, fbi_suv, swat_van,
// prison_bus, prison_van, ambulance, helicopter, truck, motorcycle and bicycle keep the procedural build.
const KIND_CARS: Partial<Record<VehicleModelKind, string[]>> = {
  sedan: ['street_hatchback_brigadeiro', 'street_hatchback_fosforo', 'street_hatchback_cocada', 'street_hatchback_lampejo',
    'street_hatchback_jujuba', 'street_hatchback_rastilho', 'street_wagon_rapadura'],
  taxi: ['street_hatchback_polvora'],
  sports: ['street_coupe_dengo'],
  van: ['rally_van_borralho', 'street_minivan_pudim'],
  pickup: ['rally_pickup_chapadao'],
};

// Footprint of the procedural vehicle each kind replaces (see the `return { halfW, halfL }` lines in vehicleModel.ts).
const KIND_FIT: Partial<Record<VehicleModelKind, GlbVehicleFit>> = {
  sedan: { halfW: 0.94, halfL: 2.15 }, taxi: { halfW: 0.94, halfL: 2.15 }, sports: { halfW: 1.0, halfL: 2.2 },
  van: { halfW: 1.04, halfL: 2.45 }, pickup: { halfW: 0.99, halfL: 2.5 },
};

const WHEEL_NAMES = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'];

interface CarProto { scene: THREE.Group; box: THREE.Box3; headMat: THREE.MeshStandardMaterial; tailMat: THREE.MeshStandardMaterial; }
const protos = new Map<string, CarProto>();
let preloadPromise: Promise<void> | null = null;

/** Lamp material of a car: the texture glows (emissive) so the game can dim or brighten it at night. */
function lampMaterial(mat: THREE.MeshStandardMaterial | undefined, intensity: number, fallbackColor: number): THREE.MeshStandardMaterial {
  if (mat && mat.map) {
    mat.emissive = new THREE.Color(0xffffff);
    mat.emissiveMap = mat.map;
    mat.emissiveIntensity = intensity;
    mat.needsUpdate = true;
    return mat;
  }
  return mat ?? new THREE.MeshStandardMaterial({ color: fallbackColor, emissive: fallbackColor, emissiveIntensity: intensity, roughness: 0.3 });
}

function prepare(scene: THREE.Group): CarProto {
  const shadow = scene.getObjectByName('Shadow');
  if (shadow) shadow.removeFromParent();
  let head: THREE.MeshStandardMaterial | undefined;
  let tail: THREE.MeshStandardMaterial | undefined;
  scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = false;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat || Array.isArray(m.material)) return;
    const nm = (mat.name || '').toLowerCase();
    if (nm === 'headlights' && !head) head = mat;
    else if (nm === 'taillights' && !tail) tail = mat;
  });
  for (const n of WHEEL_NAMES) { const w = scene.getObjectByName(n); if (w) w.rotation.order = 'YXZ'; }
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  return { scene, box, headMat: lampMaterial(head, 0.8, 0xfff2cf), tailMat: lampMaterial(tail, 0.5, 0xff3a28) };
}

/** Load every car once. Never rejects: a failed file only keeps the procedural model for that kind. */
export function preloadGlbVehicles(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  const names = Object.keys(CARS);
  const jobs: Promise<void>[] = names.map((name) => new Promise<THREE.Group>((resolve, reject) => {
    loader.load(`${base}models/vehicles/${name}.glb`, (g) => resolve(g.scene as THREE.Group), undefined, (e) => reject(e));
  }).then((scene) => { protos.set(name, prepare(scene)); })
    .catch((e) => console.warn('[vehicles] car not loaded:', name, e)));
  preloadPromise = Promise.all(jobs).then(() => {
    console.info(`[vehicles] loaded ${protos.size}/${names.length} cars`);
  });
  return preloadPromise;
}

// Start at import: the cars load in the background, so they are normally ready before the first
// vehicle is built (and the caller can also `await preloadGlbVehicles()` before building the world).
void preloadGlbVehicles();

/**
 * Fresh copy of one car, centred on x / z with its wheels on y = 0 and facing +Z.
 * With `fit`, the car is scaled evenly so it fills the footprint of the vehicle kind it replaces.
 */
export function createGlbVehicle(name: string, fit?: GlbVehicleFit): THREE.Group | null {
  const proto = protos.get(name); if (!proto) return null;
  const box = proto.box;
  const size = box.getSize(new THREE.Vector3());
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  // Fit by length; the width limit also keeps the mirrors inside the parking space of the kind.
  const k = fit
    ? Math.min((fit.halfL * 2) / Math.max(0.5, size.z), (fit.halfW * 2 + 0.26) / Math.max(0.5, size.x))
    : 1;
  const inner = proto.scene.clone(true);
  inner.scale.setScalar(k);
  inner.position.set(-cx * k, -box.min.y * k, -cz * k);
  const g = new THREE.Group(); g.name = 'glb-vehicle-' + name;
  g.add(inner);
  return g;
}

const SIGN_BASE = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7, metalness: 0.1 });
const SIGN_GLOW = new THREE.MeshStandardMaterial({ color: 0xffc23a, emissive: 0xffb020, emissiveIntensity: 0.9, roughness: 0.4 });

/** Taxi roof sign: a small amber box on the roof, as on the procedural cab. */
function addTaxiSign(group: THREE.Group): void {
  const box = new THREE.Box3().setFromObject(group);
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.26), SIGN_BASE);
  base.position.set(0, box.max.y + 0.02, 0.02);
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.2), SIGN_GLOW);
  glow.position.set(0, box.max.y + 0.105, 0.02);
  base.castShadow = true; glow.castShadow = true;
  group.add(base, glow);
}

/** Pick the car of this kind whose paint is closest to `color`, and fit it to the kind's footprint. */
export function createGlbVehicleFor(kind: VehicleModelKind, color: string | number): GlbVehicle | null {
  const names = KIND_CARS[kind]; const fit = KIND_FIT[kind];
  if (!names || !fit) return null;
  const avail = names.filter((n) => protos.has(n));
  if (!avail.length) return null;
  const want = new THREE.Color().set(color as THREE.ColorRepresentation);
  let best = avail[0]; let bestD = Infinity;
  for (const n of avail) {
    const c = new THREE.Color(CARS[n] ?? '#ffffff');
    const dr = c.r - want.r, dg = c.g - want.g, db = c.b - want.b;
    const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
    if (d < bestD) { bestD = d; best = n; }
  }
  const group = createGlbVehicle(best, fit); if (!group) return null;
  const wheels: THREE.Object3D[] = [];
  for (const n of WHEEL_NAMES) { const w = group.getObjectByName(n); if (w) wheels.push(w); }
  if (!wheels.length) return null;
  const frontWheels = wheels.filter((w) => w.position.z > 0.05);
  if (kind === 'taxi') addTaxiSign(group);
  const proto = protos.get(best)!;
  return { group, wheels, frontWheels, size: { halfW: fit.halfW, halfL: fit.halfL }, headMat: proto.headMat, tailMat: proto.tailMat };
}
