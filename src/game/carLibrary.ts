// Loads the 20 dealer car models (carList.ts) from public/models/vehicles/<id>.glb and builds a
// VehicleMesh for one model. Same GLB layout as glbVehicles.ts: +Z front, wheels at y = 0, wheel nodes
// Wheel_FL/FR/RL/RR, lamp materials Headlights/Taillights, a Shadow quad (removed) and rotation order YXZ.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { VehicleMesh } from './vehicleModel';
import { CAR_MODELS, CAR_TYPE_BY_ID, type CarTypeDef } from './carList';

interface CarProto { scene: THREE.Group; box: THREE.Box3; headMat: THREE.MeshStandardMaterial; tailMat: THREE.MeshStandardMaterial; }
const protos = new Map<string, CarProto>();
const WHEEL_NAMES = ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR'];
let preload: Promise<void> | null = null;

function lamp(mat: THREE.MeshStandardMaterial | undefined, intensity: number, fallback: number): THREE.MeshStandardMaterial {
  if (mat && mat.map) {
    mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = intensity; mat.needsUpdate = true;
    return mat;
  }
  return mat ?? new THREE.MeshStandardMaterial({ color: fallback, emissive: fallback, emissiveIntensity: intensity, roughness: 0.3 });
}

function prepare(scene: THREE.Group): CarProto {
  const shadow = scene.getObjectByName('Shadow'); if (shadow) shadow.removeFromParent();
  let head: THREE.MeshStandardMaterial | undefined; let tail: THREE.MeshStandardMaterial | undefined;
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
  return { scene, box: new THREE.Box3().setFromObject(scene), headMat: lamp(head, 0.8, 0xfff2cf), tailMat: lamp(tail, 0.5, 0xff3a28) };
}

/** Load all 20 car models once. Never rejects: a missing file keeps the fallback body for that model. */
export function preloadCarLibrary(): Promise<void> {
  if (preload) return preload;
  const loader = new GLTFLoader();
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  const jobs = CAR_MODELS.map((m) => new Promise<THREE.Group>((resolve, reject) => {
    loader.load(`${base}models/vehicles/${m.id}.glb`, (g) => resolve(g.scene as THREE.Group), undefined, (e) => reject(e));
  }).then((scene) => { protos.set(m.id, prepare(scene)); })
    .catch((e) => console.warn('[cars] model not loaded:', m.id, e)));
  preload = Promise.all(jobs).then(() => { console.info(`[cars] loaded ${protos.size}/${CAR_MODELS.length} car models`); });
  return preload;
}

export function isCarModelReady(id: string): boolean { return protos.has(id); }
export function loadedCarModels(): string[] { return CAR_MODELS.filter((m) => protos.has(m.id)).map((m) => m.id); }

let beamGeo: THREE.BufferGeometry | null = null;
function getBeamGeo(): THREE.BufferGeometry {
  if (beamGeo) return beamGeo;
  const geo = new THREE.ConeGeometry(1.55, 6.5, 10, 1, true);
  geo.translate(0, -3.25, 0); geo.rotateX(-Math.PI / 2); beamGeo = geo; return geo;
}

/** Fresh mesh of one library car, scaled evenly to the footprint of its type, facing +Z. */
export function createCarModelMesh(id: string): VehicleMesh | null {
  const model = CAR_MODELS.find((m) => m.id === id); if (!model) return null;
  const proto = protos.get(id); if (!proto) return null;
  const t: CarTypeDef = CAR_TYPE_BY_ID[model.type];
  const size = proto.box.getSize(new THREE.Vector3());
  const cx = (proto.box.min.x + proto.box.max.x) / 2, cz = (proto.box.min.z + proto.box.max.z) / 2;
  const k = Math.min((t.halfL * 2) / Math.max(0.5, size.z), (t.halfW * 2 + 0.26) / Math.max(0.5, size.x));
  const inner = proto.scene.clone(true);
  inner.scale.setScalar(k); inner.position.set(-cx * k, -proto.box.min.y * k, -cz * k);
  const body = new THREE.Group(); body.name = 'car-body-' + id; body.add(inner);
  const group = new THREE.Group(); group.name = 'nt:car_' + id; group.add(body);

  const wheels: THREE.Object3D[] = [];
  for (const n of WHEEL_NAMES) { const w = group.getObjectByName(n); if (w) wheels.push(w); }
  const frontWheels = wheels.filter((w) => w.position.z > 0.05);

  // Headlight beams (shown at night by the game) and one point light in front of the car.
  const beams = new THREE.Group(); beams.name = 'beams'; beams.visible = false;
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  for (const [lx, ly] of t.lights) {
    const b = new THREE.Mesh(getBeamGeo(), beamMat);
    b.position.set(lx, ly, t.halfL + 0.03); b.rotation.x = 0.08; b.castShadow = false; b.receiveShadow = false; b.frustumCulled = false;
    beams.add(b);
  }
  group.add(beams);
  const headLamp = new THREE.PointLight(0xffe4b5, 0, 15, 1.6); headLamp.position.set(0, 0.9, t.halfL + 1.0); group.add(headLamp);

  // Soft contact shadow under the car.
  const blob = new THREE.Mesh(new THREE.CircleGeometry(Math.max(t.halfW * 1.25, t.halfL * 0.45), 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; blob.scale.set(1, 1.6, 1); group.add(blob);

  return { group, wheels, frontWheels, beams, headMat: proto.headMat, tailMat: proto.tailMat, headLamp, size: { halfW: t.halfW, halfL: t.halfL } };
}
