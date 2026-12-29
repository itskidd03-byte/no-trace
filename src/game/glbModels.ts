// Real GLB model library (CC0, pulled from GitHub — see public/models/CREDITS.md).
// Buildings: retro town building kit. Characters: rigged, animated low-poly people.
// If a model is not loaded (offline, blocked, old browser), the game falls back to the built-in procedural models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { HumanoidRig, HumanoidStyle, HumanoidPose, HumanoidExpression } from './humanoid';
import type { Appearance } from './types';

export const BUILDING_MODELS = [
  'downtown_office_building', 'downtown_highrise_building', 'seafront_apartment_building', 'low_rise_building',
  'low_rise_building_with_awning', 'house_with_yard_1', 'house_with_yard_2', 'two_storey_house_1', 'two_storey_house_2',
  'two_storey_house_3', 'street_shop_1', 'street_shop_3', 'industrial_warehouse_1', 'industrial_warehouse_2', 'fuel_station',
  // Second CC0 kit (kit-cidade-lowpoly, fetched at build): one building for each public / commercial kind.
  'posto_saude', 'banco', 'galeria_salas', 'hotel', 'aeroporto', 'rodoviaria',
];

export const CHARACTER_MODELS = [
  'crowd_spectator_man_blue_tshirt', 'crowd_spectator_woman_green_polo', 'crowd_spectator_man_gray_jacket',
  'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_woman_purple_jacket', 'crowd_spectator_man_white_polo',
  'crowd_spectator_woman_pink_tshirt', 'crowd_spectator_man_green_jacket_jeans', 'crowd_spectator_man_white_tshirt_beard',
  'crowd_spectator_man_red_shirt_cap', 'crowd_spectator_man_green_jacket_bald', 'crowd_spectator_man_navy_suit_tie',
  'crowd_spectator_old_woman_navy_blazer', 'crowd_spectator_old_man_straw_hat', 'crowd_spectator_old_man_green_tshirt_cap',
  'crowd_spectator_old_man_blue_polo', 'crowd_spectator_old_woman_headscarf', 'crowd_marshal_man_orange_vest',
  'crowd_marshal_man_red_vest', 'crowd_mechanic_man_navy_overalls', 'crowd_worker_man_light_blue_shirt',
  'crowd_mechanic_woman_orange_overalls', 'rally_driver_man_01', 'rally_driver_man_06', 'rally_driver_man_05', 'farmer_bento',
  // 16 more people from the same CC0 pack (fetched at build): blazers, overalls, chefs, drivers.
  'rally_driver_woman_01', 'co_driver_caetano', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao',
  'team_boss_rosa', 'radio_host_lu', 'driver_academy_head_rafa', 'mentor_zelia', 'head_mechanic_dito', 'co_driver_ines',
  'co_driver_fiona', 'co_driver_lucia', 'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08',
];

interface BuildingProto { scene: THREE.Group; allBox: THREE.Box3; }
interface CharProto { scene: THREE.Group; clips: THREE.AnimationClip[]; height: number; }

const buildingProtos = new Map<string, BuildingProto>();
const charProtos = new Map<string, CharProto>();
let preloadPromise: Promise<void> | null = null;

/** Load every GLB model once. Never rejects: a failed file only disables that model. */
export function preloadGlbModels(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  const loader = new GLTFLoader();
  const base = ((import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL) || './';
  const load = (url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> =>
    new Promise((resolve, reject) => { loader.load(url, (g) => resolve({ scene: g.scene as THREE.Group, animations: g.animations }), undefined, (e) => reject(e)); });
  const jobs: Promise<void>[] = [];
  for (const id of BUILDING_MODELS) {
    jobs.push(load(`${base}models/buildings/${id}.glb`).then((gltf) => {
      const scene = gltf.scene; scene.updateMatrixWorld(true);
      const allBox = new THREE.Box3().setFromObject(scene);
      buildingProtos.set(id, { scene, allBox });
    }).catch((e) => console.warn('[models] building not loaded:', id, e)));
  }
  for (const id of CHARACTER_MODELS) {
    jobs.push(load(`${base}models/characters/${id}.glb`).then((gltf) => {
      const scene = gltf.scene; scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      charProtos.set(id, { scene, clips: gltf.animations, height: Math.max(1.4, box.max.y - box.min.y) });
    }).catch((e) => console.warn('[models] character not loaded:', id, e)));
  }
  preloadPromise = Promise.all(jobs).then(() => {
    console.info(`[models] loaded ${buildingProtos.size}/${BUILDING_MODELS.length} buildings, ${charProtos.size}/${CHARACTER_MODELS.length} characters`);
  });
  return preloadPromise;
}

// ── Buildings ──────────────────────────────────────────────────────────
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

// ── Characters ─────────────────────────────────────────────────────────
// Outfit style -> GLB people that fit that look. Styles with special gear (police, SWAT, medical, legal, guards)
// and the player keep the built-in modelled rigs.
const STYLE_MODELS: Partial<Record<string, string[]>> = {
  inmate: ['rally_driver_man_01', 'rally_driver_woman_01', 'co_driver_caetano'],
  casual: [
    'crowd_spectator_man_blue_tshirt', 'crowd_spectator_woman_green_polo', 'crowd_spectator_man_gray_jacket',
    'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_woman_purple_jacket', 'crowd_spectator_man_white_polo',
    'crowd_spectator_woman_pink_tshirt', 'crowd_spectator_man_green_jacket_jeans', 'crowd_spectator_man_white_tshirt_beard',
    'crowd_spectator_man_red_shirt_cap', 'team_boss_rosa', 'radio_host_lu', 'driver_academy_head_rafa', 'mentor_zelia',
  ],
  street: [
    'crowd_spectator_man_red_shirt_cap', 'crowd_spectator_man_gray_jacket', 'crowd_spectator_man_green_jacket_jeans',
    'crowd_spectator_man_red_tshirt_shorts', 'crowd_spectator_man_white_tshirt_beard', 'crowd_spectator_woman_purple_jacket',
    'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08', 'team_boss_rosa', 'radio_host_lu', 'privateer_team_founder_tiao',
  ],
  business: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'team_director_marta', 'rival_team_owner_augusto', 'privateer_team_founder_tiao'],
  luxury: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_old_woman_navy_blazer', 'crowd_spectator_man_white_polo', 'team_director_marta', 'rival_team_owner_augusto'],
  coat: ['crowd_spectator_man_gray_jacket', 'crowd_spectator_man_green_jacket_bald', 'crowd_spectator_old_woman_navy_blazer', 'mentor_zelia', 'privateer_team_founder_tiao', 'team_director_marta'],
  workwear: [
    'crowd_marshal_man_orange_vest', 'crowd_marshal_man_red_vest', 'crowd_mechanic_man_navy_overalls',
    'crowd_worker_man_light_blue_shirt', 'crowd_mechanic_woman_orange_overalls',
    'head_mechanic_dito', 'co_driver_ines', 'co_driver_fiona', 'co_driver_lucia', 'co_driver_caetano',
  ],
  worker: ['crowd_worker_man_light_blue_shirt', 'crowd_mechanic_man_navy_overalls', 'crowd_marshal_man_orange_vest', 'farmer_bento', 'head_mechanic_dito', 'co_driver_ines', 'co_driver_fiona', 'co_driver_caetano'],
  clerk: ['crowd_spectator_man_white_polo', 'crowd_worker_man_light_blue_shirt', 'crowd_spectator_woman_purple_jacket', 'radio_host_lu', 'driver_academy_head_rafa', 'team_boss_rosa', 'privateer_team_founder_tiao'],
  bartender: ['crowd_spectator_man_navy_suit_tie', 'crowd_spectator_woman_purple_jacket', 'team_boss_rosa', 'rival_team_owner_augusto'],
  homeless: [
    'crowd_spectator_old_man_straw_hat', 'crowd_spectator_old_man_green_tshirt_cap', 'crowd_spectator_old_man_blue_polo',
    'crowd_spectator_old_woman_headscarf', 'farmer_bento',
  ],
  gang: ['rally_driver_man_06', 'crowd_spectator_man_white_tshirt_beard', 'crowd_spectator_man_gray_jacket', 'rally_driver_man_05', 'crowd_spectator_man_red_shirt_cap', 'rival_driver_breno', 'rally_driver_man_07', 'rally_driver_woman_08'],
};

// GLB animation names (from the library, in Portuguese): parado=idle, andar=walk, correr=run, sentar=sit,
// empurrar=push, torcer=cheer, comemorar=celebrate, acenar=wave, apontar=point, pular=jump.
const A_IDLE = 'parado', A_WALK = 'andar', A_RUN = 'correr', A_SIT = 'sentar', A_PUSH = 'empurrar', A_CHEER = 'torcer', A_POINT = 'apontar', A_WAVE = 'acenar';
const POSE_CLIP: Record<string, string> = {
  sit: A_SIT, work: A_PUSH, carry: A_PUSH, push: A_PUSH, attack: A_POINT, interact: A_POINT, inspect: A_POINT, searchHigh: A_POINT,
  surrender: A_CHEER, wave: A_WAVE, point: A_POINT,
};

/** Build a rigged, animated character from a GLB person, or null when this style has no model. */
export function createGlbHumanoid(appearance: Appearance, style: HumanoidStyle, seed = 0): HumanoidRig | null {
  const list = STYLE_MODELS[style];
  if (!list) return null;
  const avail = list.filter((id) => charProtos.has(id));
  if (!avail.length) return null;
  const proto = charProtos.get(pick(avail, seed))!;
  let model: THREE.Group;
  try { model = skeletonClone(proto.scene) as THREE.Group; } catch { return null; }

  const group = new THREE.Group();
  const body = new THREE.Group(); body.name = 'glb-body'; group.add(body);
  const hScale = Math.min(1.12, Math.max(0.86, appearance.height || 1));
  model.scale.setScalar(hScale);
  const mats: THREE.Material[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = false;
    // Skinned meshes move with their bones, so their bind-pose bounds cannot be used for culling.
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    const src = m.material as THREE.Material;
    const cloned = src.clone(); mats.push(cloned); m.material = cloned;
  });
  body.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of proto.clips) actions.set(clip.name, mixer.clipAction(clip));
  const idle = actions.get(A_IDLE) ?? actions.values().next().value as THREE.AnimationAction | undefined;
  if (!idle) return null;

  // Right hand marker: held items (only used for the player rig, which is procedural) would hang here.
  const armR = new THREE.Group(); armR.name = 'armR'; group.add(armR);
  const hand = model.getObjectByName('Mao_D') as THREE.Object3D | null;
  const tmp = new THREE.Vector3();

  let pose: HumanoidPose = 'stand';
  let expression: HumanoidExpression = 'neutral';
  let currentName: string | null = null;
  let currentAction: THREE.AnimationAction | null = null;

  const play = (name: string, timeScale: number): void => {
    if (currentName === name) { if (currentAction) currentAction.timeScale = timeScale; return; }
    const next = actions.get(name) ?? idle;
    next.reset(); next.timeScale = timeScale; next.setLoop(THREE.LoopRepeat, Infinity); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (currentAction && currentAction !== next) next.crossFadeFrom(currentAction, 0.2, false);
    currentAction = next; currentName = name;
  };

  const rig: HumanoidRig = {
    group, body, armR, height: 1.8 * hScale, eyeHeight: 1.68 * hScale, style,
    get pose() { return pose; },
    setPose(p) { pose = p; },
    get expression() { return expression; },
    setExpression(e) { expression = e; },
    update(dt, speed) {
      if (speed > 0.2) {
        if (speed > 2.9) play(A_RUN, Math.min(1.7, Math.max(0.7, speed / 3.3)));
        else play(A_WALK, Math.min(1.9, Math.max(0.6, speed / 1.37)));
      } else {
        play(POSE_CLIP[pose] ?? A_IDLE, 1);
      }
      mixer.update(dt);
      if (hand) { hand.getWorldPosition(tmp); group.worldToLocal(tmp); armR.position.copy(tmp); }
    },
    setOutfit(newStyle, newSeed = seed) {
      rig.style = newStyle; void newSeed;
    },
    setOpacity(o) {
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        mat.transparent = o < 1; mat.opacity = o; mat.depthWrite = o >= 1; mat.needsUpdate = true;
      }
    },
    dispose() {
      mixer.stopAllAction();
      for (const m of mats) m.dispose();
      rig.group.removeFromParent();
    },
  };
  rig.update(0, 0);
  return rig;
}
