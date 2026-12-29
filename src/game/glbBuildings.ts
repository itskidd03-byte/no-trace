// CC0 GLB building models for the city: the retro town kit plus the second city kit (see public/models/CREDITS.md).
// A model that is not loaded (offline, blocked, old browser) only disables itself: the city then uses its built-in block.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const BUILDING_MODELS = [
  'downtown_office_building', 'downtown_highrise_building', 'seafront_apartment_building', 'low_rise_building',
  'low_rise_building_with_awning', 'house_with_yard_1', 'house_with_yard_2', 'two_storey_house_1', 'two_storey_house_2',
  'two_storey_house_3', 'street_shop_1', 'street_shop_3', 'industrial_warehouse_1', 'industrial_warehouse_2', 'fuel_station',
  // Second CC0 kit (kit-cidade-lowpoly, fetched at build): one building for each public / commercial kind.
  'posto_saude', 'banco', 'galeria_salas', 'hotel', 'aeroporto', 'rodoviaria',
];

interface BuildingProto { scene: THREE.Group; allBox: THREE.Box3; }
const buildingProtos = new Map<string, BuildingProto>();

/** Load every GLB building once. Never rejects: a failed file only disables that model. */
export async function preloadGlbBuildings(): Promise<void> {
  const loader = new GLTFLoader();
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  await Promise.all(BUILDING_MODELS.map((id) => new Promise<void>((resolve) => {
    loader.load(`${base}models/buildings/${id}.glb`, (gltf) => {
      const scene = gltf.scene as THREE.Group;
      scene.updateMatrixWorld(true);
      buildingProtos.set(id, { scene, allBox: new THREE.Box3().setFromObject(scene) });
      resolve();
    }, undefined, (e) => { console.warn('[models] building not loaded:', id, e); resolve(); });
  })));
}
/** [loaded, total] buildings. */
export function buildingCount(): [number, number] { return [buildingProtos.size, BUILDING_MODELS.length]; }

// 'liso' is the plain wall hull of the building kit. Textured hulls (madeira, chapa, janelas, vidro, lona, metal) keep their shipped look.
const WALL_MATS = new Set(['liso']);
const wallMats = new Map<number, THREE.MeshStandardMaterial>();

function wallMaterial(color: number): THREE.MeshStandardMaterial {
  let m = wallMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.24), roughness: 0.88, metalness: 0.02 });
    m.name = 'glb-wall';
    wallMats.set(color, m);
  }
  return m;
}

function pick<T>(arr: T[], n: number): T { return arr[Math.abs(Math.floor(n)) % arr.length]; }

/** Which GLB building model fits this city building, or null when none is loaded. */
export function glbBuildingFor(kind: string, zone: string, h: number, seed: number): string | null {
  if (!buildingProtos.size) return null;
  const kit = (preferred: string): string => (buildingProtos.has(preferred) ? preferred : 'low_rise_building');
  let id: string;
  switch (kind) {
    case 'house':
      id = h >= 8.8 ? pick(['two_storey_house_1', 'two_storey_house_2', 'two_storey_house_3'], seed) : pick(['house_with_yard_1', 'house_with_yard_2'], seed);
      break;
    case 'apartment': id = 'seafront_apartment_building'; break;
    case 'office': id = h >= 22 ? 'downtown_highrise_building' : 'downtown_office_building'; break;
    case 'warehouse': case 'factory': id = pick(['industrial_warehouse_1', 'industrial_warehouse_2'], seed); break;
    case 'gas': id = 'fuel_station'; break;
    // The second kit has one building for each of these kinds; the old low-rise block is the fallback when one is missing.
    case 'clinic': id = kit('posto_saude'); break;
    case 'bank': id = kit('banco'); break;
    case 'dealership': id = kit('galeria_salas'); break;
    case 'airport': id = kit('aeroporto'); break;
    case 'transit': id = kit('rodoviaria'); break;
    case 'hotel': id = h >= 16 ? kit('hotel') : 'low_rise_building'; break;
    case 'police': id = 'low_rise_building'; break;
    default:
      id = zone === 'commercial' && h >= 10.5 ? 'low_rise_building_with_awning' : pick(['street_shop_1', 'street_shop_3'], seed);
  }
  return buildingProtos.has(id) ? id : null;
}

/**
 * Build a building exterior from a GLB model, fitted to the building box.
 * The whole model (awning tips included) fits inside the footprint: its front edge sits just behind z = +d/2,
 * so the game's own door, sign, awning and step (placed at z = +d/2 + 0.1) stay in front of the model.
 * Wall meshes are swapped to a flat palette material so all walls merge into the city palette mesh.
 */
export function createGlbBuildingMesh(id: string, w: number, h: number, d: number, color: number): THREE.Group | null {
  const proto = buildingProtos.get(id); if (!proto) return null;
  const g = proto.scene.clone(true);
  const all = proto.allBox;
  const sx = w / Math.max(0.5, all.max.x - all.min.x);
  const sz = d / Math.max(0.5, all.max.z - all.min.z);
  const sy = h / Math.max(0.5, all.max.y - all.min.y);
  g.scale.set(sx, sy, sz);
  g.position.set(-((all.min.x + all.max.x) / 2) * sx, 0.15 - all.min.y * sy, d / 2 - all.max.z * sz);
  const wallMat = wallMaterial(color);
  g.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    const src = m.material as THREE.MeshStandardMaterial;
    if (!src || Array.isArray(m.material)) return;
    const nm = (src.name || '').toLowerCase();
    if (WALL_MATS.has(nm)) m.material = wallMat;
    else m.material = src; // shared with the prototype (and other copies) so these merge into few draw calls
  });
  g.name = 'glb-building-' + id;
  return g;
}
