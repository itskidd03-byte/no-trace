// CC0 GLB props for building interiors: chairs, boxes, crates, tyres, barrels (see glbProps.ts).
// Thin wrapper around interiors.ts: the room is built exactly as before, then a few real props are added
// on free floor along the walls. Decoration only: no colliders, no interactables, and a prop whose file
// is missing (or not loaded yet) is skipped, so the room keeps its code-built look.
// vite.config.ts points './interiors' imports at this file; it imports the original through a different
// path ('../game/interiors'), so there is no loop.
import * as THREE from 'three';
import { buildInterior as buildBaseInterior, type InteriorRuntime } from '../game/interiors';
import { createGlbProp, hasGlbProp, preloadGlbProps } from './glbProps';

// Start the download while the game boots. Rooms only use props that have already arrived.
preloadGlbProps();

/** Props per room type, in priority order: [model, footprint radius in metres, how many]. */
const ROOM_PROPS: Record<string, [string, number, number][]> = {
  house: [['armchair', 0.5, 1], ['glass_coffee_table', 0.45, 1], ['potted_plant', 0.28, 1]],
  apartment: [['armchair', 0.5, 1], ['potted_plant', 0.28, 1]],
  hotel: [['glass_coffee_table', 0.45, 1], ['armchair', 0.5, 1], ['potted_plant', 0.28, 1]],
  bank: [['rope_stanchion', 0.3, 2], ['potted_plant', 0.28, 1]],
  business: [['rope_stanchion', 0.3, 1], ['office_chair', 0.36, 1], ['potted_plant', 0.28, 1]],
  clinic: [['office_chair', 0.36, 1], ['potted_plant', 0.28, 1]],
  police: [['office_chair', 0.36, 1], ['potted_plant', 0.28, 1]],
  bar: [['bar_stool', 0.26, 3], ['potted_plant', 0.28, 1]],
  restaurant: [['potted_plant', 0.28, 1]],
  store: [['cardboard_box_stack', 0.42, 1], ['cardboard_box', 0.3, 1], ['market_crate_fruit', 0.42, 1]],
  pawn: [['cardboard_box_stack', 0.42, 1], ['cardboard_box', 0.3, 1], ['potted_plant', 0.28, 1]],
  garage: [['tire_rack', 0.62, 1], ['tire_stack_3', 0.38, 1], ['tool_cart', 0.4, 1]],
  dealership: [['wheel_display_stand', 0.5, 1], ['tire_stack_3', 0.38, 1]],
  stash: [['wooden_barrel', 0.34, 2], ['metal_drum_blue', 0.32, 1], ['bottle_crate', 0.32, 1], ['cooler_box', 0.34, 1]],
  gas: [['bottle_crate', 0.32, 1], ['cooler_box', 0.34, 1]],
  transit: [['potted_plant', 0.28, 1]],
  clothing: [['potted_plant', 0.28, 1]],
  gym: [['potted_plant', 0.28, 1]],
};

function hash(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

/** Add a few GLB props to a finished room. Runs once per room build (the room was just created). */
function dressRoom(rt: InteriorRuntime): void {
  const list = ROOM_PROPS[rt.type];
  if (!list || !rt.root || !rt.bounds) return;
  const b = rt.bounds;
  const colliders = rt.colliders.filter((c) => c.enabled !== false);

  // Keep clear of gameplay points: doors and machines (interactables) and the workers who stand in the room.
  const keepOut: { x: number; z: number; r: number }[] = [];
  for (const it of rt.interactables) keepOut.push({ x: it.pos.x, z: it.pos.z, r: 1.5 + (it.radius || 0) });
  for (const w of rt.workers) { const p = w.group.position; keepOut.push({ x: p.x, z: p.z, r: 1.3 }); }

  // Candidate spots: along the four walls (0.66 m in from them) and the corners.
  const inset = 0.66;
  const cands: { x: number; z: number; yaw: number }[] = [];
  for (let x = b.minX + inset; x <= b.maxX - inset + 1e-6; x += 0.7) {
    cands.push({ x, z: b.minZ + inset, yaw: 0 });
    cands.push({ x, z: b.maxZ - inset, yaw: Math.PI });
  }
  for (let z = b.minZ + inset + 0.7; z <= b.maxZ - inset - 0.7 + 1e-6; z += 0.7) {
    cands.push({ x: b.maxX - inset, z, yaw: -Math.PI / 2 });
    cands.push({ x: b.minX + inset, z, yaw: Math.PI / 2 });
  }
  for (const [cx, cz] of [[b.minX + 0.8, b.minZ + 0.8], [b.maxX - 0.8, b.minZ + 0.8], [b.minX + 0.8, b.maxZ - 0.8], [b.maxX - 0.8, b.maxZ - 0.8]]) {
    cands.push({ x: cx, z: cz, yaw: Math.atan2(-cx, -cz) });
  }
  // Deterministic shuffle keyed by the building, so two rooms of the same type get different spots.
  const seed = hash(rt.buildingId || rt.type);
  const shuffled = cands.map((c, i) => ({ c, k: hash(`${seed}:${i}`) })).sort((p, q) => p.k - q.k).map((p) => p.c);

  const placed: { x: number; z: number; r: number }[] = [];
  const isFree = (x: number, z: number, r: number): boolean => {
    if (x < b.minX + 0.4 || x > b.maxX - 0.4 || z < b.minZ + 0.4 || z > b.maxZ - 0.4) return false;
    for (const c of colliders) {
      if (x > c.minX - r - 0.06 && x < c.maxX + r + 0.06 && z > c.minZ - r - 0.06 && z < c.maxZ + r + 0.06) return false;
    }
    for (const k of keepOut) if (Math.hypot(k.x - x, k.z - z) < k.r + r) return false;
    for (const s of placed) if (Math.hypot(s.x - x, s.z - z) < s.r + r + 0.25) return false;
    return true;
  };

  for (const [model, r, count] of list) {
    if (!hasGlbProp(model)) continue;
    let made = 0;
    for (const c of shuffled) {
      if (made >= count) break;
      if (!isFree(c.x, c.z, r)) continue;
      const prop = createGlbProp(model);
      if (!prop) break;
      // Fit the model inside its footprint (some pack models are modelled larger than life).
      const box = new THREE.Box3().setFromObject(prop);
      const size = box.getSize(new THREE.Vector3());
      const widest = Math.max(size.x, size.z, 0.01);
      const scale = widest > r * 1.9 ? (r * 1.9) / widest : 1;
      if (scale !== 1) prop.scale.setScalar(scale);
      prop.position.set(c.x, 0, c.z);
      prop.rotation.y = c.yaw + ((seed + made) % 5) * 0.06 - 0.12;
      prop.name = 'glb-prop-' + model;
      rt.root.add(prop);
      placed.push({ x: c.x, z: c.z, r });
      made++;
    }
  }
}

/** Build the room (unchanged code-built interior) and then dress it with the CC0 GLB props. */
export function buildInterior(b: Parameters<typeof buildBaseInterior>[0], state: Parameters<typeof buildBaseInterior>[1], cb: Parameters<typeof buildBaseInterior>[2]): InteriorRuntime {
  const rt = buildBaseInterior(b, state, cb);
  try { dressRoom(rt); } catch { /* props are optional: never break the room */ }
  return rt;
}
