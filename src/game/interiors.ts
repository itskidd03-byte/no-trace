import * as THREE from 'three';
import {
  addCollider, addSign, boxMesh, planeMat, std, wallX, wallZ, type Collider, type Interactable, type LampDef, type WorldCallbacks,
} from './worldkit';
import { concreteTexture, woodTexture, sidewalkTexture, paperTexture, signTexture, glowTexture, metalTexture, checkerTexture, tileTexture, cssColor } from './textures';
import * as HD from './homedesign';
import { createFurniturePiece } from './furnitureRender';
import { createHumanoid, type HumanoidRig, type HumanoidStyle } from './humanoid';
import { BUSINESS_TYPES, CLOTHING_CATALOG, EMPLOYEE_NAMES, FURNITURE, ITEM_DEFS, NPC_BY_ID, VEHICLE_CATALOG } from './data';
import { createVehicleMesh } from './vehicleModel';
import type { BuildingDef, BusinessState, FurnitureDef, GameState } from './types';
import { PREMISE_BY_BUILDING, makeCameraModel } from './cameras';
import { STASH_BY_BUILDING } from './crimeSim';
import {
  createWardrobe, createMedicineCabinet, createToolbox, createSafe, decalPlane, stainTexture, tallyTexture, createPendantLamp, createPottedPlant, createCoatRack, createWallClock,
  createRadioProp, createVendingMachineModel, createWaterCoolerModel, createPayphoneModel, createGurneyModel, createWheelchairModel, createMedCabinetModel,
  createWorkbenchModel, createWeaponRackModel, createLockerBank, createEvidenceLockerModel, createArcadeModel, createStorageToteModel, createDuffelBagModel,
} from './props';
import { createEquipmentMesh } from './equipment';

export interface InteriorRuntime {
  root: THREE.Group;
  colliders: Collider[];
  interactables: Interactable[];
  lamps: LampDef[];
  workers: HumanoidRig[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  buildingId: string;
  type: string;
}

interface ShellCfg { wall: number; floor: 'tile' | 'wood' | 'concrete' | 'dark' | 'carpet' | 'checker'; W: number; D: number; light?: number; }

const SHELLS: Record<string, ShellCfg> = {
  apartment: { wall: 0xb7ad9c, floor: 'wood', W: 13, D: 10 },
  house: { wall: 0xc2b6a0, floor: 'wood', W: 16, D: 12 },
  restaurant: { wall: 0x9a6a52, floor: 'wood', W: 15, D: 11, light: 0xffd2a0 },
  clothing: { wall: 0xc5b8ae, floor: 'wood', W: 14, D: 11 },
  garage: { wall: 0x737b80, floor: 'concrete', W: 18, D: 13, light: 0xe2f0ff },
  dealership: { wall: 0xbfc7cf, floor: 'tile', W: 18, D: 12, light: 0xe6f2ff },
  bank: { wall: 0x9a9589, floor: 'checker', W: 16, D: 11 },
  police: { wall: 0x9b9a91, floor: 'tile', W: 15, D: 11, light: 0xe2eeff },
  clinic: { wall: 0xc7cdc8, floor: 'tile', W: 14, D: 11, light: 0xe6f4f8 },
  business: { wall: 0x9a9b99, floor: 'carpet', W: 16, D: 12, light: 0xf0eadc },
  store: { wall: 0xc1b39d, floor: 'tile', W: 14, D: 11 },
  bar: { wall: 0x3e2a31, floor: 'dark', W: 16, D: 12, light: 0xff9b7a },
  hotel: { wall: 0x9c8f7e, floor: 'carpet', W: 13, D: 10 },
  gas: { wall: 0xb5b8b6, floor: 'tile', W: 12, D: 10, light: 0xe6f2ff },
  transit: { wall: 0xa8a59c, floor: 'tile', W: 16, D: 12, light: 0xe4eef4 },
  pawn: { wall: 0x8f7d68, floor: 'wood', W: 14, D: 11 },
  gym: { wall: 0x70767a, floor: 'dark', W: 16, D: 12, light: 0xe4f0f6 },
  stash: { wall: 0x4a4038, floor: 'dark', W: 15, D: 11, light: 0xffb070 },
};

const WORKER_POS: Record<string, [number, number, number]> = {
  restaurant: [-1.8, 0, 0], clothing: [0, 0, -Math.PI / 2], garage: [0, 0, 0], dealership: [0, 0, 0], bank: [-2.2, 0, 0],
  clinic: [-2.0, 0, 0], hotel: [0, 0, 0], gas: [0.8, 0, 0], transit: [0, 0, 0], pawn: [0, 0, 0], bar: [-1.6, 0, 0],
};

// Each home gets its own palette so two apartments never look the same inside.
const HOME_PALETTES = [
  { wall: 0xb7ad9c, floor: '#7c5b3d', tint: 0xa8845e, sofa: 0x555d63, rug: 0x756a61, bed: 0x7b6a58, kitchen: 0x8f7c65 },
  { wall: 0x9fae9f, floor: '#6f6247', tint: 0x9a8b66, sofa: 0x4f5a4a, rug: 0x5f6b58, bed: 0x5f6f7a, kitchen: 0x7a8a78 },
  { wall: 0xb9a58f, floor: '#7d5434', tint: 0xa26e45, sofa: 0x6a4a3e, rug: 0x7a5445, bed: 0x8a5a48, kitchen: 0x8a6a52 },
  { wall: 0xa9b0bf, floor: '#6b6457', tint: 0x95907f, sofa: 0x3f4a5c, rug: 0x4d556a, bed: 0x4a5568, kitchen: 0x7b808a },
];
function strHash(s: string): number { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

/** Floor material for a build-menu floor style. */
function homeFloorMat(s: HD.DesignStyle, W: number, D: number): THREE.Material {
  const rx = Math.round(W / 2.6), rz = Math.round(D / 2.6);
  if (s.kind === 'wood') return planeMat(s.a, woodTexture(s.hex ?? '#8a6238'), rx, rz, 0.82);
  if (s.kind === 'concrete') return planeMat(s.a, concreteTexture(s.hex ?? '#8a8a85', 67), Math.round(W / 4), Math.round(D / 4), 0.9);
  if (s.kind === 'checker') return planeMat(0xffffff, checkerTexture(s.hex ?? '#d8d4c8', cssColor(s.b)), Math.round(W / 1.8), Math.round(D / 1.8), 0.78);
  return planeMat(0xffffff, tileTexture(s.hex ?? '#b5714e', cssColor(s.b)), Math.round(W / 1.8), Math.round(D / 1.8), 0.78);
}

export function buildInterior(b: BuildingDef, state: GameState, cb: WorldCallbacks): InteriorRuntime {
  const type = b.interior || 'store';
  const cfg = SHELLS[type] || SHELLS.store;
  const homePal = (type === 'apartment' || type === 'house') ? HOME_PALETTES[strHash(b.id) % HOME_PALETTES.length] : null;
  const homeProp0 = (type === 'apartment' || type === 'house') ? state.properties.find((p) => p.buildingId === b.id) : undefined;
  const hdStyle = homeProp0 ? HD.designOf(homeProp0) : null;
  const W = cfg.W, D = cfg.D, hw = W / 2, hd = D / 2;
  const root = new THREE.Group(); root.name = 'interior:' + b.id;
  const colliders: Collider[] = [];
  const interactables: Interactable[] = [];
  const lamps: LampDef[] = [];
  const workers: HumanoidRig[] = [];
  const addI = (id: string, label: string, x: number, z: number, radius: number, action: string, data?: string): void => {
    interactables.push({ id, label, pos: new THREE.Vector3(x, 1.1, z), radius, action: () => cb.action(action, data) });
  };

  const iw = hdStyle && hdStyle.interiorWall.id !== 'base' ? hdStyle.interiorWall : null;
  const wallMat = std(iw ? iw.a : homePal ? homePal.wall : cfg.wall, 0.93);
  const trimMat = std(iw ? iw.b : new THREE.Color(cfg.wall).multiplyScalar(0.62).getHex(), 0.85);
  const ceilMat = std(0x26272b, 0.95);
  const floorMats: Record<ShellCfg['floor'], THREE.Material> = {
    tile: planeMat(0xd0cec6, sidewalkTexture(), Math.round(W / 2.5), Math.round(D / 2.5), 0.78),
    wood: planeMat(homePal ? homePal.tint : 0xa8845e, woodTexture(homePal ? homePal.floor : '#7c5b3d'), Math.round(W / 2.6), Math.round(D / 2.6), 0.82),
    concrete: planeMat(0x93928d, concreteTexture('#6b6a66', 61), Math.round(W / 4), Math.round(D / 4), 0.94),
    dark: planeMat(0x4c4740, concreteTexture('#3d3832', 63), Math.round(W / 3), Math.round(D / 3), 0.92),
    carpet: planeMat(0x6d655d, sidewalkTexture(), Math.round(W / 2.5), Math.round(D / 2.5), 0.98),
    checker: planeMat(0xb9b5aa, sidewalkTexture(), Math.round(W / 2.2), Math.round(D / 2.2), 0.72),
  };
  const floorMat = hdStyle && hdStyle.floor.id !== 'base' ? homeFloorMat(hdStyle.floor, W, D) : floorMats[cfg.floor];
  const glassMat = std(0x9bb4c0, 0.1, 0.4, null, { transparent: true, opacity: 0.38 });
  const darkMetal = std(0x2a2d31, 0.55, 0.6);
  const metal = std(0x7d8389, 0.42, 0.72);
  const woodMat = planeMat(0x9a7d5e, woodTexture('#705238'), 1, 1, 0.82);
  const woodDark = planeMat(0x6e5a46, woodTexture('#55412f'), 1, 1, 0.86);
  const whiteMat = std(0xe0ddd5, 0.75);
  const warmLight = (color = 0xffe0b0, intensity = 2.2): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });

  // ── Shell ──────────────────────────────────────────────────────────────
  const T = 0.26, H = 3.3;
  wallZ(root, colliders, -hd, -hw, hw, H, T, wallMat, { cam: true });
  wallZ(root, colliders, hd, -hw, hw, H, T, wallMat, { cam: true });
  wallX(root, colliders, -hw, -hd, hd, H, T, wallMat, { cam: true });
  wallX(root, colliders, hw, -hd, hd, H, T, wallMat, { cam: true });
  root.add(planeMeshLocal(W, D, 0, 0.01, 0, floorMat));
  root.add(boxMesh(W + 0.5, 0.18, D + 0.5, 0, H + 0.09, 0, ceilMat, false, true));
  // baseboards
  root.add(boxMesh(W, 0.22, 0.08, 0, 0.12, -hd + 0.17, trimMat, false));
  root.add(boxMesh(W, 0.22, 0.08, 0, 0.12, hd - 0.17, trimMat, false));
  root.add(boxMesh(0.08, 0.22, D, -hw + 0.17, 0.12, 0, trimMat, false));
  root.add(boxMesh(0.08, 0.22, D, hw - 0.17, 0.12, 0, trimMat, false));
  // wainscot panelling from the home computer: a panelled lower half on every wall
  if (iw && iw.wain) {
    const wainMat = std(iw.wain, 0.9);
    const yb = 0.67, wh = 1.02, wt = 0.05, wo = 0.16;
    const seg = (w: number, d: number, x: number, z: number): void => {
      root.add(boxMesh(w, wh, d, x, yb, z, wainMat, false));
    };
    seg(W - 0.3, wt, 0, -hd + wo - 0.025);
    root.add(boxMesh(W - 0.3, 0.07, 0.09, 0, yb + wh / 2 + 0.03, -hd + wo + 0.02, trimMat, false));
    const sw = hw - 1.3;
    for (const sx of [-1, 1]) {
      seg(sw, wt, sx * (hw + 1.0) / 2, hd - wo + 0.025);
      root.add(boxMesh(sw, 0.07, 0.09, sx * (hw + 1.0) / 2, yb + wh / 2 + 0.03, hd - wo - 0.02, trimMat, false));
      seg(wt, D - 0.3, sx * (hw - wo + 0.025), 0);
      root.add(boxMesh(0.09, 0.07, D - 0.3, sx * (hw - wo - 0.02), yb + wh / 2 + 0.03, 0, trimMat, false));
    }
  }
  // window(s) on the north wall
  const isNight = state.time.minutes >= 1200 || state.time.minutes < 340;
  const winColor = isNight ? 0x1c2a40 : 0x9fc3dd;
  const winMat = new THREE.MeshStandardMaterial({ color: winColor, emissive: winColor, emissiveIntensity: isNight ? 0.4 : 1.1, roughness: 0.2 });
  for (const wx of type === 'garage' || type === 'dealership' || type === 'transit' ? [0] : [-W * 0.3, W * 0.3]) {
    if (wx === 0) {
      root.add(boxMesh(6.0, 0.12, 0.36, 0, 2.55, -hd + 0.22, darkMetal, false));
      for (let k = -2; k <= 2; k++) root.add(boxMesh(0.07, 2.5, 0.07, k * 1.3, 1.3, -hd + 0.24, darkMetal, false));
      continue;
    }
    root.add(boxMesh(2.8, 1.5, 0.06, wx, 1.95, -hd + 0.18, winMat, false));
    root.add(boxMesh(3.05, 0.12, 0.14, wx, 2.74, -hd + 0.2, trimMat, false));
    root.add(boxMesh(3.05, 0.12, 0.14, wx, 1.16, -hd + 0.2, trimMat, false));
    root.add(boxMesh(0.1, 1.6, 0.14, wx, 1.95, -hd + 0.2, trimMat, false));
  }
  // exit door on the south wall
  root.add(boxMesh(2.1, 2.75, 0.14, 0, 1.37, hd - 0.15, std(0x272c31, 0.6, 0.3), false));
  root.add(boxMesh(1.8, 2.5, 0.12, 0, 1.25, hd - 0.2, std(0x3a4148, 0.5, 0.35), false));
  root.add(boxMesh(0.07, 0.4, 0.1, 0.65, 1.25, hd - 0.27, std(0xc9aa5a, 0.3, 0.7), false));
  addI('exit', 'Exit to the street', 0, hd - 1.15, 2.0, 'exit_interior');
  // ceiling fixtures and light definitions
  const lc = cfg.light ?? 0xffd9a8;
  for (const lx of [-W * 0.25, W * 0.25]) {
    root.add(boxMesh(1.2, 0.07, 0.3, lx, H - 0.06, 0, warmLight(lc, 2.0), false));
  }
  lamps.push({ x: -W * 0.22, y: H - 0.5, z: 0, color: lc, intensity: 22, distance: 18 });
  lamps.push({ x: W * 0.22, y: H - 0.5, z: 0, color: lc, intensity: 20, distance: 18 });

  // ── Room dressing shared by every interior type ─────────────────────────
  {
    const home = type === 'apartment' || type === 'house';
    const officey = home || type === 'hotel' || type === 'bank' || type === 'business' || type === 'police' || type === 'clinic';
    const lush = officey || type === 'restaurant' || type === 'dealership' || type === 'bar';
    const lampCol = type === 'bar' || type === 'stash' ? 0xffb070 : type === 'clinic' || type === 'garage' ? 0xdfeeff : (cfg.light ?? 0xffd9a8);
    // hanging pendant lamps over the room (cord, cone shade and a glowing bulb)
    for (const [px, pz, drop] of [[-W * 0.24, D * 0.13, 0.8], [W * 0.24, -D * 0.12, 0.7]] as [number, number, number][]) {
      const lamp = createPendantLamp(lampCol, drop);
      lamp.position.set(px, H - 0.02, pz); root.add(lamp);
    }
    // window sills and a blind box under each framed window on the north wall
    if (!(type === 'garage' || type === 'dealership' || type === 'transit')) {
      for (const wx of [-W * 0.3, W * 0.3]) {
        root.add(boxMesh(3.25, 0.08, 0.28, wx, 1.08, -hd + 0.3, trimMat, false));
        root.add(boxMesh(2.9, 0.14, 0.12, wx, 2.68, -hd + 0.26, trimMat, false));
        // curtain panels either side for homes and offices
        if (officey) {
          const cur = std(type === 'clinic' ? 0xd6e3e6 : type === 'police' ? 0x5c6a78 : 0x8a7a64, 0.96, 0, null, { side: THREE.DoubleSide });
          for (const sx of [-1, 1]) root.add(boxMesh(0.42, 1.62, 0.05, wx + sx * 1.28, 1.95, -hd + 0.25, cur, false));
        }
      }
    }
    // wall clock just right of the exit door
    const clock = createWallClock(0.27); clock.position.set(2.08, 2.5, hd - 0.2); clock.rotation.y = Math.PI; root.add(clock);
    // doormat in front of the exit
    const matCol = type === 'police' || type === 'bank' || type === 'business' ? 0x3a4148 : type === 'bar' || type === 'stash' ? 0x3a2a2c : 0x6a5a48;
    root.add(planeMeshLocal(2.2, 1.05, 0, 0.024, hd - 1.05, std(matCol, 0.99)));
    // coat rack beside the door and potted plants in the entrance corners
    if (lush && type !== 'police') {
      const rack = createCoatRack(); rack.position.set(-2.05, 0, hd - 0.55); rack.rotation.y = 0.4; root.add(rack);
      addCollider(colliders, -2.3, -1.8, hd - 0.8, hd - 0.3, { cam: false });
      const p1 = createPottedPlant(0.95); p1.position.set(hw - 0.8, 0, hd - 0.8); root.add(p1);
      addCollider(colliders, hw - 1.08, hw - 0.52, hd - 1.08, hd - 0.52, { cam: false });
    }
    if (lush) {
      const p2 = createPottedPlant(0.8); p2.position.set(-hw + 0.8, 0, hd - 0.8); root.add(p2);
      addCollider(colliders, -hw + 0.55, -hw + 1.05, hd - 1.05, hd - 0.55, { cam: false });
    }
    // damp stains on the older rooms
    if (type === 'stash' || type === 'bar' || type === 'pawn' || type === 'garage') {
      root.add(decalPlane(stainTexture(3), 1.8, 2.2, -hw + 1.9, 1.5, -hd + 0.2, 0, 0.7));
      root.add(decalPlane(stainTexture(6, '52,46,38'), 1.5, 2.0, hw - 2.2, 1.5, -hd + 0.2, 0, 0.65));
    }
  }

  // worker NPCs
  const wInfo = WORKER_POS[type];
  const workerIds = b.workers ?? [];
  workerIds.forEach((id, idx) => {
    const def = NPC_BY_ID[id];
    if (!def) return;
    // A dead worker is never at their post. The place is quieter and the absence is noticed.
    if (state.expansion.crime?.npcs?.[id] && !state.expansion.crime.npcs[id].alive) return;
    const rig = createHumanoid(def.appearance, def.outfit as HumanoidStyle, idx * 17 + id.length);
    let wx = wInfo ? wInfo[0] + (idx - (workerIds.length - 1) / 2) * 2.2 : -2;
    let wz = wInfo ? wInfo[1] : -1;
    if (type === 'restaurant' || type === 'bank' || type === 'bar' || type === 'hotel' || type === 'transit' || type === 'pawn' || type === 'gas' || type === 'clinic') wz = -hd + 1.15;
    if (type === 'clothing') { wx = hw - 1.4; wz = -1.5 + idx * 2; }
    if (type === 'garage') { wx = -4.5 - idx * 1.8; wz = hd - 2.8; }
    if (type === 'dealership') { wx = 2.2 - idx * 1.8; wz = -1.0; }
    let wyaw = wInfo ? wInfo[2] : 0;
    if (type === 'clothing') wyaw = -Math.PI / 2;
    if (type === 'garage') wyaw = Math.PI;
    if (type === 'dealership') wyaw = 0;
    rig.group.position.set(wx, 0, wz); rig.group.rotation.y = wyaw; root.add(rig.group); workers.push(rig);
    interactables.push({ id: 'talk_' + id, label: 'Talk to ' + def.name, pos: new THREE.Vector3(wx, 1.2, wz), radius: 2.9, action: () => cb.action('talk_npc', id) });
  });

  // Work station, if the player has a job here.
  const job = state.jobs[b.id];
  if (job) {
    const ws: Record<string, [number, number]> = {
      restaurant: [1.6, -hd + 2.9], clothing: [1.8, 0.6], garage: [-1.2, 1.6], dealership: [4.4, hd - 3.2], bank: [4.8, 1.2],
      clinic: [-2.0, 0.6], hotel: [2.2, -hd + 2.6], gas: [2.6, -hd + 2.6], transit: [2.2, -hd + 2.6], pawn: [-2.2, -hd + 2.6], bar: [1.8, -hd + 2.9],
    };
    const [sx, sz] = ws[type] ?? [2, -hd + 2.8];
    addI('work_city', `Work shift — ${job.title} (${job.shiftHours}h, $${job.wage})`, sx, sz, 2.1, 'work_city', b.id);
  }

  const addWorkerCollider = (wx: number, wz: number, w: number, d: number): void => {
    addCollider(colliders, wx - w / 2, wx + w / 2, wz - d / 2, wz + d / 2, { cam: false });
  };

  // ── Residences ─────────────────────────────────────────────────────────
  if (type === 'apartment' || type === 'house') {
    const prop = state.properties.find((p) => p.buildingId === b.id);
    const owned = new Set(prop?.furniture ?? []);
    const pal = homePal ?? HOME_PALETTES[0];
    // Styles chosen on the home computer (all null when the option is "as built").
    const bd = hdStyle && hdStyle.bedroom.id !== 'base' ? hdStyle.bedroom : null;
    const ks = hdStyle && hdStyle.kitchen.id !== 'base' ? hdStyle.kitchen : null;
    const bs = hdStyle && hdStyle.bathroom.id !== 'base' ? hdStyle.bathroom : null;
    const ds = hdStyle && hdStyle.dining.id !== 'base' ? hdStyle.dining : null;
    const os = hdStyle && hdStyle.office.id !== 'base' ? hdStyle.office : null;
    // Four floor plans, not recolours: the bed corner, bathroom side, kitchen run,
    // living nook, desk wall and container spots move from one home to the next.
    type HomeLayout = {
      bed: 'NW' | 'NE' | 'SW' | 'SE'; bath: -1 | 1; kitchenX: number; livingX: number; tvX: number;
      desk: 'SW' | 'SE'; deskZ: number; wardrobeX: number; toolboxX: number; plantX: number; plantZ: number; bathLow: boolean;
    };
    const HOME_LAYOUTS: HomeLayout[] = [
      { bed: 'NW', bath: -1, kitchenX: -0.5, livingX: 1.7, tvX: 2.2, desk: 'SE', deskZ: hd - 1.7, wardrobeX: hw - 3.0, toolboxX: -hw + 2.45, plantX: hw - 0.9, plantZ: -hd + 1.0, bathLow: false },
      { bed: 'NE', bath: 1, kitchenX: 0.5, livingX: -1.7, tvX: -2.2, desk: 'SW', deskZ: hd - 1.7, wardrobeX: -hw + 3.0, toolboxX: hw - 2.45, plantX: -hw + 0.9, plantZ: -hd + 1.0, bathLow: false },
      { bed: 'SE', bath: -1, kitchenX: 1.8, livingX: -2.2, tvX: -2.2, desk: 'SW', deskZ: hd - 1.5, wardrobeX: (hw - 1.1) / 2, toolboxX: -hw + 2.45, plantX: hw - 0.6, plantZ: hd - 0.5, bathLow: true },
      { bed: 'SW', bath: 1, kitchenX: -1.8, livingX: 2.2, tvX: 2.2, desk: 'SE', deskZ: hd - 1.5, wardrobeX: -(hw - 1.1) / 2, toolboxX: hw - 2.45, plantX: -hw + 0.6, plantZ: hd - 0.5, bathLow: true },
    ];
    const ly = HOME_LAYOUTS[(strHash(b.id) >>> 16) % HOME_LAYOUTS.length];
    const bedX = (ly.bed === 'NW' || ly.bed === 'SW') ? -hw + 1.25 : hw - 1.25;
    const bedNorth = ly.bed === 'NW' || ly.bed === 'NE';
    const bedZ = bedNorth ? -hd + 2.2 : hd - 2.2;
    const bedHead = bedNorth ? -1 : 1;
    // bed, in its own group so a south-corner bed turns around to face the room
    const bed = new THREE.Group(); bed.position.set(bedX, 0, bedZ); bed.rotation.y = bedNorth ? 0 : Math.PI; root.add(bed);
    // Bedroom style: frame colour, bedding, blanket and the shape of the headboard.
    const bKind = bd ? (bd.kind ?? 'basic') : owned.has('bedframe') ? 'wood' : 'basic';
    const bFrame = std(bd ? bd.a : owned.has('bedframe') ? 0x9a7448 : 0x2a2d31, 0.8);
    const bDuvet = std(bd ? bd.b : 0xd8d2c5, 0.94);
    const bBlanket = std(bd ? bd.c : pal.bed, 0.94);
    const bGold = std(0xc9aa5a, 0.32, 0.72);
    const bPillow = std(bd ? 0xf4f0e8 : 0xf0ece2, 0.94);
    const lowBed = bKind === 'platform' || bKind === 'tatami';
    if (lowBed) bed.add(boxMesh(2.0, 0.2, 2.5, 0, 0.1, 0.06, bFrame));
    bed.add(boxMesh(1.7, lowBed ? 0.22 : 0.32, 2.2, 0, lowBed ? 0.31 : 0.2, 0, bKind === 'basic' ? darkMetal : bFrame));
    bed.add(boxMesh(1.58, 0.2, 2.06, 0, 0.5, 0, std(0xe6e0d4, 0.94)));
    bed.add(boxMesh(1.56, 0.1, 1.45, 0, 0.6, 0.32, bDuvet));
    bed.add(boxMesh(1.6, 0.07, 0.56, 0, 0.665, 0.74, bBlanket));
    if (bKind === 'basic' || bKind === 'wood') {
      bed.add(boxMesh(bKind === 'wood' ? 1.85 : 1.6, bKind === 'wood' ? 1.05 : 0.5, 0.1, 0, bKind === 'wood' ? 0.82 : 0.35, -1.1, bKind === 'wood' ? bFrame : darkMetal));
    } else {
      for (const px of [-0.4, 0.4]) bed.add(boxMesh(0.72, 0.14, 0.42, px, 0.65, -0.74, bPillow));
    }
    if (bKind === 'glam' || bKind === 'canopy' || bKind === 'deco') bed.add(boxMesh(0.42, 0.3, 0.12, 0, 0.78, -0.42, bBlanket));
    if (bKind === 'wood') {
      bed.add(boxMesh(0.12, 0.62, 2.25, -0.88, 0.48, 0, bFrame)); bed.add(boxMesh(0.12, 0.62, 2.25, 0.88, 0.48, 0, bFrame));
      bed.add(boxMesh(1.95, 0.14, 0.14, 0, 1.38, -1.1, bFrame));
    } else if (bKind === 'headboard') {
      bed.add(boxMesh(1.9, 1.3, 0.12, 0, 0.92, -1.12, bFrame));
      bed.add(boxMesh(1.4, 0.62, 0.05, 0, 0.98, -1.05, std(new THREE.Color(bd ? bd.a : 0x9a7448).multiplyScalar(0.72).getHex(), 0.8)));
      bed.add(boxMesh(1.9, 0.55, 0.1, 0, 0.42, 1.12, bFrame));
      for (const sx of [-0.9, 0.9]) bed.add(boxMesh(0.12, 0.6, 0.12, sx, 0.6, -1.12, bFrame));
    } else if (bKind === 'brass') {
      for (const sx of [-0.9, 0.9]) {
        bed.add(boxMesh(0.07, 1.34, 0.07, sx, 0.8, -1.12, bFrame));
        const fin = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), bFrame); fin.position.set(sx, 1.52, -1.12); bed.add(fin);
        bed.add(boxMesh(0.07, 1.02, 0.07, sx, 0.62, 1.12, bFrame));
        const fin2 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), bFrame); fin2.position.set(sx, 1.16, 1.12); bed.add(fin2);
      }
      bed.add(boxMesh(1.86, 0.05, 0.05, 0, 1.4, -1.12, bFrame)); bed.add(boxMesh(1.86, 0.05, 0.05, 0, 0.74, -1.12, bFrame));
      bed.add(boxMesh(1.86, 0.05, 0.05, 0, 1.06, 1.12, bFrame));
      for (const sx of [-0.6, -0.3, 0, 0.3, 0.6]) bed.add(boxMesh(0.035, 0.66, 0.035, sx, 1.07, -1.12, bFrame));
      for (const sx of [-0.6, -0.3, 0, 0.3, 0.6]) bed.add(boxMesh(0.035, 0.32, 0.035, sx, 0.9, 1.12, bFrame));
    } else if (bKind === 'fourposter' || bKind === 'canopy') {
      for (const sx of [-0.9, 0.9]) for (const sz of [-1.1, 1.1]) bed.add(boxMesh(0.12, 2.3, 0.12, sx, 1.15, sz, bFrame));
      for (const sx of [-0.9, 0.9]) bed.add(boxMesh(0.09, 0.11, 2.32, sx, 2.26, 0, bFrame));
      for (const sz of [-1.1, 1.1]) bed.add(boxMesh(1.92, 0.11, 0.09, 0, 2.26, sz, bFrame));
      bed.add(boxMesh(1.8, 1.1, 0.1, 0, 0.78, -1.12, bFrame));
      if (bKind === 'canopy') {
        bed.add(boxMesh(2.0, 0.07, 2.4, 0, 2.32, 0, bBlanket));
        for (const sx of [-0.86, 0.86]) { bed.add(boxMesh(0.18, 1.9, 0.2, sx, 1.3, -1.02, bDuvet)); bed.add(boxMesh(0.18, 1.5, 0.2, sx, 1.5, 1.02, bDuvet)); }
        bed.add(boxMesh(1.5, 0.34, 0.05, 0, 2.14, 1.14, bDuvet));
      }
    } else if (bKind === 'platform') {
      bed.add(boxMesh(2.02, 0.98, 0.14, 0, 0.68, -1.2, bFrame));
      for (const yy of [0.42, 0.68, 0.94]) bed.add(boxMesh(1.7, 0.035, 0.03, 0, yy, -1.12, bGold));
    } else if (bKind === 'tatami') {
      bed.add(boxMesh(1.9, 0.62, 0.1, 0, 0.55, -1.14, bFrame));
      bed.add(boxMesh(2.3, 2.3, 0.06, 0, 1.15, -1.38, bFrame));
      for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) bed.add(boxMesh(0.86, 0.6, 0.02, -0.5 + i, 0.5 + j * 0.66, -1.34, std(0xece6d8, 0.9), false));
      for (const gx of [-1.05, -0.5, 0.5, 1.05]) bed.add(boxMesh(0.04, 2.2, 0.04, gx, 1.15, -1.32, bFrame, false));
      for (const gy of [0.2, 0.86, 1.52, 2.2]) bed.add(boxMesh(2.24, 0.04, 0.04, 0, gy, -1.32, bFrame, false));
    } else if (bKind === 'deco') {
      bed.add(boxMesh(2.02, 0.52, 0.12, 0, 0.46, -1.14, bFrame));
      bed.add(boxMesh(1.7, 0.52, 0.12, 0, 0.98, -1.14, bFrame));
      bed.add(boxMesh(1.34, 0.44, 0.12, 0, 1.46, -1.14, bFrame));
      bed.add(boxMesh(2.04, 0.04, 0.03, 0, 0.73, -1.07, bGold)); bed.add(boxMesh(1.72, 0.04, 0.03, 0, 1.25, -1.07, bGold)); bed.add(boxMesh(1.36, 0.04, 0.03, 0, 1.69, -1.07, bGold));
      bed.add(boxMesh(2.02, 0.52, 0.1, 0, 0.42, 1.12, bFrame)); bed.add(boxMesh(2.04, 0.04, 0.03, 0, 0.69, 1.06, bGold));
    } else if (bKind === 'glam') {
      bed.add(boxMesh(2.06, 1.5, 0.16, 0, 1.02, -1.16, bFrame));
      for (const px of [-0.62, 0, 0.62]) bed.add(boxMesh(0.56, 1.3, 0.05, px, 1.02, -1.07, std(new THREE.Color(bd ? bd.a : 0xe6dfd2).multiplyScalar(0.9).getHex(), 0.9)));
      for (const px of [-0.62, -0.2, 0.2, 0.62]) for (const py of [0.6, 1.04, 1.46]) bed.add(boxMesh(0.05, 0.05, 0.05, px, py, -1.04, bGold));
      bed.add(boxMesh(2.1, 0.05, 0.06, 0, 1.79, -1.12, bGold));
      for (const sx of [-0.93, 0.93]) for (const sz of [-1.05, 1.05]) bed.add(boxMesh(0.08, 0.16, 0.08, sx, 0.08, sz, bGold));
    }
    addWorkerCollider(bedX, bedZ, 1.75, 2.25);
    addI('home_bed', 'Bed', bedX, bedZ - bedHead * 1.45, 1.8, 'sleep_home');
    // kitchenette along the north wall, shifted left, centre or right per plan
    const kx = ly.kitchenX, kz = -hd + 0.62;
    // Kitchen style: cabinet colour, worktop and upper units.
    const kCab = std(ks ? ks.a : pal.kitchen, 0.8);
    const kTop = std(ks ? ks.b : 0xd0cec6, 0.5, 0.15);
    const kUp = std(ks ? ks.c : 0x9b8973, 0.82);
    const kFront = ks ? std(new THREE.Color(ks.a).multiplyScalar(0.72).getHex(), 0.85) : woodDark;
    root.add(boxMesh(4.8, 0.9, 0.66, kx, 0.45, kz, kCab));
    root.add(boxMesh(4.95, 0.08, 0.75, kx, 0.93, kz, kTop));
    root.add(boxMesh(4.8, 0.65, 0.35, kx, 2.35, -hd + 0.48, kUp));
    if (ks) {
      root.add(boxMesh(4.8, 0.36, 0.03, kx, 1.16, -hd + 0.165, std(new THREE.Color(ks.c).lerp(new THREE.Color(0xffffff), 0.35).getHex(), 0.5)));
      for (const ux of [-1.55, 0, 1.55]) root.add(boxMesh(0.03, 0.6, 0.04, kx + ux, 2.35, -hd + 0.67, kFront, false));
    }
    const sink = boxMesh(0.72, 0.07, 0.45, kx + 1.2, 0.95, kz, std(0x6d787e, 0.3, 0.65)); root.add(sink);
    const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 6), metal); faucet.position.set(kx + 1.2, 1.12, kz - 0.15); root.add(faucet);
    for (const bx of [-0.7, 0.0]) { const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 12), std(0x1d1f22, 0.5, 0.5)); burner.position.set(kx + bx, 0.98, kz); root.add(burner); }
    // drawer fronts and knobs on the kitchen units; the drawers hold loot
    for (const dx of [kx - 2.0, kx - 1.3, kx + 0.45, kx + 1.9]) {
      root.add(boxMesh(0.62, 0.2, 0.03, dx, 0.66, kz + 0.345, kFront));
      root.add(boxMesh(0.62, 0.24, 0.03, dx, 0.36, kz + 0.345, kFront));
      const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), metal); kn.rotation.x = Math.PI / 2; kn.position.set(dx, 0.66, kz + 0.375); root.add(kn);
    }
    addWorkerCollider(kx, kz, 4.9, 0.7);
    // fridge in the corner on the toolbox side
    const frSign = ly.toolboxX < 0 ? -1 : 1;
    const frX = frSign * (hw - 1.05);
    root.add(boxMesh(0.95, 1.95, 0.85, frX, 0.98, -hd + 0.9, std(0xc9ccca, 0.4, 0.45)));
    root.add(boxMesh(0.05, 1.0, 0.06, frX + frSign * 0.45, 1.35, -hd + 0.43, darkMetal));
    addWorkerCollider(frX, -hd + 0.9, 0.98, 0.88);
    addI('fridge', 'Fridge', frX, -hd + 1.9, 1.7, 'fridge');
    // home catalog tablet on counter
    const tablet = boxMesh(0.55, 0.04, 0.38, kx - 0.8, 1.0, kz + 0.06, darkMetal); root.add(tablet);
    root.add(boxMesh(0.46, 0.01, 0.3, kx - 0.8, 1.025, kz + 0.06, warmLight(0x7fc6e0, 1.0), false));
    addI('home_catalog', 'Home catalog', kx - 0.8, kz + 1.0, 1.8, 'home_catalog');
    addI('home_safehouse', 'Safehouse upgrades', -1.7, hd - 1.7, 2.0, 'safehouse_upgrade', b.id);
    // Home computer on the south wall: run the build menu from here once the place is yours.
    if (prop) {
      const pcX = ly.wardrobeX > 0 ? Math.min(1.95, Math.max(1.55, ly.wardrobeX - 1.2)) : 1.95;
      const pcZ = hd - 0.5;
      root.add(boxMesh(0.95, 0.05, 0.5, pcX, 0.74, pcZ, woodDark));
      for (const sx of [-0.42, 0.42]) root.add(boxMesh(0.05, 0.72, 0.46, pcX + sx, 0.36, pcZ, darkMetal));
      root.add(boxMesh(0.2, 0.42, 0.42, pcX + 0.33, 0.975, pcZ, std(0x2a2d31, 0.55, 0.5)));
      root.add(boxMesh(0.62, 0.38, 0.045, pcX - 0.08, 1.05, pcZ + 0.06, std(0x1b1d20, 0.5, 0.5)));
      root.add(boxMesh(0.56, 0.32, 0.02, pcX - 0.08, 1.05, pcZ + 0.035, warmLight(0x7fc6e0, 0.9), false));
      root.add(boxMesh(0.08, 0.2, 0.08, pcX - 0.08, 0.86, pcZ + 0.08, darkMetal));
      root.add(boxMesh(0.4, 0.03, 0.14, pcX - 0.08, 0.78, pcZ - 0.12, darkMetal));
      addWorkerCollider(pcX, pcZ, 1.0, 0.52);
      addI('home_design', 'Home design computer', pcX, hd - 1.3, 1.9, 'home_design', b.id);
    }
    // security monitor on the kitchen wall once the place is yours
    if (prop) {
      root.add(boxMesh(0.52, 0.34, 0.06, kx + 1.9, 1.55, -hd + 0.3, darkMetal, false));
      root.add(boxMesh(0.44, 0.26, 0.02, kx + 1.9, 1.55, -hd + 0.34, warmLight(0x7fc6e0, 0.9), false));
      addI('security_monitor', 'Security monitor', kx + 1.9, -hd + 1.2, 1.8, 'security_monitor', 'prop:' + prop.id);
    }
    // shower stall & toilet, on the west or east wall
    const bath = ly.bath;
    const shX = bath * (hw - 0.95), shZ = ly.bathLow ? 0.6 : 1.2;
    root.add(boxMesh(1.3, 0.12, 1.4, shX, 0.07, shZ, whiteMat));
    root.add(boxMesh(0.05, 2.1, 1.3, shX - bath * 0.65, 1.1, shZ, glassMat, false));
    root.add(boxMesh(1.3, 2.1, 0.05, shX, 1.1, shZ + 0.68, glassMat, false));
    // Bathroom style: tile colour behind the shower, a tiled wall panel, a mat and a vanity.
    const bTile = bs ? std(bs.a, 0.7) : null;
    const bFix = bs ? std(bs.c, 0.4, 0.72) : metal;
    root.add(boxMesh(1.3, 2.2, 0.06, shX, 1.12, shZ - 0.68, bTile ?? std(0xbcb9b2, 0.7)));
    if (bs) {
      root.add(boxMesh(0.04, 2.3, 1.6, bath * (hw - 0.15), 1.2, shZ, std(new THREE.Color(bs.a).multiplyScalar(0.85).getHex(), 0.7), false));
      root.add(boxMesh(0.85, 0.025, 1.2, shX - bath * 1.05, 0.03, shZ + 0.3, std(bs.b, 0.98), false));
    }
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 6), bFix); pipe.position.set(shX + bath * 0.45, 1.7, shZ - 0.58); root.add(pipe);
    addI('home_shower', 'Shower', shX - bath * 1.0, shZ + 0.3, 1.7, 'shower_home');
    const tX = bath * (hw - 0.78), tZ = ly.bathLow ? 2.6 : 3.35;
    root.add(boxMesh(0.44, 0.42, 0.55, tX, 0.21, tZ, whiteMat));
    root.add(boxMesh(0.48, 0.07, 0.52, tX, 0.46, tZ, std(0xd3cfc6, 0.5)));
    root.add(boxMesh(0.42, 0.46, 0.16, tX, 0.72, tZ + 0.39, whiteMat));
    addI('home_toilet', 'Toilet', tX - bath * 0.6, tZ, 1.5, 'toilet');
    // living nook rug. Loose furniture pieces are placed further down, on free floor.
    const livX = ly.livingX, livZ = -hd + 2.8;
    root.add(planeMeshLocal(3.8, 2.8, livX, 0.025, livZ, std(ds ? new THREE.Color(pal.rug).lerp(new THREE.Color(ds.b), 0.35).getHex() : pal.rug, 0.98)));
    const deskRight = ly.desk === 'SE' ? 1 : -1;
    const dskX = deskRight * (hw - 1.3), dskZ = ly.deskZ;
    if (owned.has('desk') || owned.has('safe')) {
      if (owned.has('desk') && !os) {
        root.add(boxMesh(1.8, 0.1, 0.8, dskX, 0.78, dskZ, woodMat));
        for (const xx of [-0.8, 0.8]) root.add(boxMesh(0.08, 0.74, 0.7, dskX + xx, 0.38, dskZ, darkMetal));
        root.add(boxMesh(0.95, 0.26, 0.55, dskX, 0.96, dskZ - 0.05, darkMetal));
        root.add(boxMesh(0.82, 0.2, 0.02, dskX, 1.0, dskZ + 0.24, warmLight(0x7fc6e0, 0.8), false));
        root.add(boxMesh(0.46, 0.08, 0.46, dskX, 0.48, dskZ + 0.75, woodDark));
        addWorkerCollider(dskX, dskZ, 1.85, 0.85);
      }
      if (owned.has('safe')) {
        const sfX = ly.bathLow ? dskX - deskRight * 1.7 : deskRight * (hw - 0.66);
        const sfZ = ly.bathLow ? dskZ : hd - 3.8;
        const sf = createSafe(); sf.position.set(sfX, 0, sfZ); root.add(sf);
        addWorkerCollider(sfX, sfZ, 0.9, 0.85);
        addI('home_box_safe', 'Open safe', sfX - deskRight * 0.75, sfZ, 1.7, 'container', `home:${b.id}:safe|safe|safe|${prop?.level ?? 0}`);
      }
    }
    // ── Lootable home containers: every home has its own rolled contents ──
    const homeBox = (what: string, label: string, kind: string, x: number, z: number): void => {
      addI('home_box_' + what, label, x, z, 1.75, 'container', `home:${b.id}:${what}|${label.replace(/^(Search|Open) /, '')}|${kind}|${prop?.level ?? 0}`);
    };
    homeBox('drawer', 'Search kitchen drawers', 'drawer', kx - 1.5, kz + 1.15);
    homeBox('toolbox', 'Search toolbox', 'toolbox', ly.toolboxX, -hd + 1.55);
    homeBox('medicine', 'Search medicine cabinet', 'medicine', bath * (hw - 1.0), tZ);
    homeBox('wardrobe', 'Open wardrobe', 'wardrobe', ly.wardrobeX, hd - 1.25);
    // models: toolbox by the fridge side, wardrobe on the south wall, medicine cabinet over the toilet
    const tb = createToolbox(); tb.position.set(ly.toolboxX, 0, -hd + 0.8); tb.rotation.y = ly.toolboxX < 0 ? 0.4 : -0.4; root.add(tb);
    addCollider(colliders, ly.toolboxX - 0.26, ly.toolboxX + 0.26, -hd + 0.62, -hd + 0.96, { cam: false });
    const wd = createWardrobe(); wd.position.set(ly.wardrobeX, 0, hd - 0.46); wd.rotation.y = Math.PI; root.add(wd);
    addCollider(colliders, ly.wardrobeX - 0.64, ly.wardrobeX + 0.64, hd - 0.78, hd - 0.14, { cam: false });
    const med = createMedicineCabinet(); med.position.set(bath * (hw - 0.14), 1.6, tZ); med.rotation.y = bath > 0 ? -Math.PI / 2 : Math.PI / 2; root.add(med);

    // ── Dining room style: rug, sideboard, hutch and a hanging lamp ──────
    const dinX = -bath * (hw - 2.4), dinZ = 0.4;
    if (ds) {
      root.add(planeMeshLocal(3.4, 2.6, dinX, 0.022, dinZ, std(ds.b, 0.97)));
      const sbX = -bath * (hw - 0.33), sbZ = 0.4;
      const sbWood = std(ds.a, 0.8);
      const sbDark = std(new THREE.Color(ds.a).multiplyScalar(0.7).getHex(), 0.85);
      const sbTop = std(ds.kind === 'marble' ? 0xe9e7e2 : ds.c, 0.45, 0.1);
      const brass = std(0xc9aa5a, 0.3, 0.75);
      root.add(boxMesh(0.5, 0.84, 1.8, sbX, 0.46, sbZ, sbWood));
      root.add(boxMesh(0.58, 0.06, 1.9, sbX, 0.91, sbZ, sbTop));
      for (const sz of [-0.44, 0.44]) {
        root.add(boxMesh(0.03, 0.62, 0.8, sbX - bath * 0.265, 0.48, sbZ + sz, sbDark));
        root.add(boxMesh(0.04, 0.12, 0.04, sbX - bath * 0.285, 0.48, sbZ + sz + (sz < 0 ? 0.3 : -0.3), brass));
      }
      root.add(boxMesh(0.24, 1.0, 1.5, sbX, 1.98, sbZ, sbWood));
      root.add(boxMesh(0.05, 0.8, 1.28, sbX - bath * 0.12, 1.98, sbZ, ds.kind === 'glass' || ds.kind === 'marble' ? std(0xa8c4d4, 0.12, 0.4, null, { emissive: 0x2b3d48, emissiveIntensity: 0.25 }) : sbTop));
      for (const sy of [1.5, 1.98, 2.46]) root.add(boxMesh(0.3, 0.04, 1.54, sbX, sy, sbZ, sbWood));
      addWorkerCollider(sbX, sbZ, 0.62, 1.9);
      root.add(boxMesh(0.03, 0.5, 0.03, dinX, 2.85, dinZ, darkMetal));
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 12, 1, true), warmLight(0xffe0b0, 1.5)); shade.position.set(dinX, 2.44, dinZ); root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), warmLight(0xffe6c0, 2.2)); bulb.position.set(dinX, 2.3, dinZ); root.add(bulb);
      lamps.push({ x: dinX, y: 2.2, z: dinZ, color: 0xffd9a8, intensity: 9, distance: 9 });
    }
    // The round dining table: styled colours when a dining room is chosen, plain wood otherwise.
    if (owned.has('dining')) {
      const topMat = ds ? std(ds.c, 0.75) : woodMat;
      const legMat = ds ? std(new THREE.Color(ds.c).multiplyScalar(0.55).getHex(), 0.6, 0.3) : darkMetal;
      const seatMat = ds ? std(ds.c, 0.85) : woodDark;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.09, 18), topMat); top.position.set(dinX, 0.78, dinZ); top.castShadow = true; root.add(top);
      root.add(boxMesh(0.16, 0.74, 0.16, dinX, 0.38, dinZ, legMat));
      root.add(boxMesh(0.7, 0.06, 0.7, dinX, 0.03, dinZ, legMat));
      for (const cx of [dinX - 1.3, dinX + 1.3]) {
        root.add(boxMesh(0.48, 0.08, 0.48, cx, 0.48, dinZ, seatMat));
        root.add(boxMesh(0.48, 0.55, 0.07, cx, 0.78, dinZ + (cx < dinX ? -0.22 : 0.22), seatMat));
        for (const lx of [-0.19, 0.19]) for (const lz of [-0.19, 0.19]) root.add(boxMesh(0.05, 0.46, 0.05, cx + lx, 0.24, dinZ + lz, legMat));
      }
      addWorkerCollider(dinX, dinZ, 3.4, 2.0);
    }

    // ── Office room style: desk, chair, wall shelf and a rug at the desk wall ──
    if (os) {
      const oM = std(os.a, 0.78), oD = std(new THREE.Color(os.a).multiplyScalar(0.68).getHex(), 0.82), oC = std(os.c, 0.6, 0.25);
      const oBrass = std(0xc9aa5a, 0.3, 0.75);
      root.add(planeMeshLocal(2.7, 2.0, dskX - deskRight * 0.4, 0.024, dskZ - 0.9, std(new THREE.Color(os.a).lerp(new THREE.Color(0x000000), 0.55).getHex(), 0.97)));
      root.add(boxMesh(1.95, 0.06, 0.85, dskX, 0.77, dskZ, oM));
      for (const sx of [-0.9, 0.9]) root.add(boxMesh(0.07, 0.74, 0.78, dskX + sx, 0.37, dskZ, oD));
      root.add(boxMesh(1.8, 0.5, 0.05, dskX, 0.5, dskZ + 0.36, oD));
      root.add(boxMesh(0.44, 0.6, 0.68, dskX + deskRight * 0.58, 0.44, dskZ, oC));
      for (const yy of [0.3, 0.5]) root.add(boxMesh(0.36, 0.035, 0.035, dskX + deskRight * 0.58, yy, dskZ - 0.36, oBrass));
      root.add(boxMesh(0.72, 0.02, 0.42, dskX - deskRight * 0.22, 0.81, dskZ - 0.06, std(0x2a2d31, 0.9)));
      root.add(boxMesh(0.52, 0.36, 0.05, dskX - deskRight * 0.25, 1.07, dskZ + 0.3, std(0x1b1d20, 0.5, 0.4)));
      root.add(boxMesh(0.46, 0.3, 0.02, dskX - deskRight * 0.25, 1.07, dskZ + 0.265, warmLight(0x7fc6e0, 0.7), false));
      root.add(boxMesh(0.08, 0.14, 0.08, dskX - deskRight * 0.25, 0.87, dskZ + 0.3, darkMetal));
      root.add(boxMesh(0.26, 0.3, 0.22, dskX + deskRight * 0.36, 0.95, dskZ - 0.05, std(os.b, 0.6, 0.2)));
      // chair
      root.add(boxMesh(0.64, 0.1, 0.62, dskX, 0.47, dskZ - 0.98, std(os.b, 0.82)));
      root.add(boxMesh(0.64, 0.72, 0.12, dskX, 0.92, dskZ - 1.26, std(os.b, 0.82)));
      root.add(boxMesh(0.1, 0.4, 0.1, dskX, 0.2, dskZ - 0.98, darkMetal));
      root.add(boxMesh(0.58, 0.05, 0.58, dskX, 0.04, dskZ - 0.98, darkMetal));
      addWorkerCollider(dskX, dskZ, 2.0, 0.9);
      addWorkerCollider(dskX, dskZ - 0.98, 0.7, 0.7);
      if (os.kind === 'library') {
        for (const sy of [1.7, 2.14]) root.add(boxMesh(1.9, 0.06, 0.26, dskX, sy, hd - 0.22, oM));
        for (let r = 0; r < 2; r++) for (let k = 0; k < 14; k++) root.add(boxMesh(0.1, 0.32, 0.18, dskX - 0.82 + k * 0.126, 1.9 + r * 0.44, hd - 0.22, std([0x7a352c, 0x2f4d6b, 0x48623f, 0x8a6c2f, 0x5c3b5c][(k + r) % 5], 0.9), false));
      } else {
        root.add(boxMesh(0.94, 0.64, 0.05, dskX, 1.98, hd - 0.2, oC, false));
        root.add(boxMesh(0.8, 0.5, 0.02, dskX, 1.98, hd - 0.225, std(0xd8d2c5, 0.9), false));
        root.add(boxMesh(0.5, 0.3, 0.02, dskX - 0.05, 1.96, hd - 0.235, std(os.b, 0.9), false));
      }
    }

    // ── Furniture store pieces: each one finds free floor space near its room ──
    type Occ = { x0: number; x1: number; z0: number; z1: number };
    const occ: Occ[] = colliders.map((c) => ({ x0: c.minX, x1: c.maxX, z0: c.minZ, z1: c.maxZ }));
    for (const it of interactables) {
      const r = Math.min(0.85, Math.max(0.45, it.radius * 0.45));
      occ.push({ x0: it.pos.x - r, x1: it.pos.x + r, z0: it.pos.z - r, z1: it.pos.z + r });
    }
    occ.push({ x0: -0.85, x1: 0.85, z0: 0.6, z1: hd - 1.6 });   // a clear walk from the door into the room
    const hitOcc = (x0: number, x1: number, z0: number, z1: number, m = 0.06): boolean => occ.some((o) => x0 < o.x1 + m && x1 > o.x0 - m && z0 < o.z1 + m && z1 > o.z0 - m);
    const FURN_SKIP = new Set(['bedframe', 'desk', 'dining', 'safe']);
    const anchors: Record<string, [number, number]> = { living: [livX, livZ], bedroom: [bedX, bedZ], kitchen: [kx, kz + 1.2], bathroom: [shX - bath * 1.5, shZ + 0.5], office: [dskX, dskZ - 0.8] };
    let flatN = 0;
    for (const f of FURNITURE) {
      if (!owned.has(f.id) || !f.model || FURN_SKIP.has(f.id)) continue;
      const fw = f.w ?? 1, fd = f.d ?? 0.6;
      const [ax0, az0] = anchors[f.room ?? 'living'] ?? [0, 0];
      const spec = { model: f.model, a: f.a ?? 0x8a8a8a, b: f.b ?? 0x6a6a6a, c: f.c ?? 0x444444, w: fw, d: fd };
      if (f.flat) {
        const off = flatN % 2 ? 0.4 : -0.3; flatN++;
        const rx2 = Math.max(-hw + fw / 2 + 0.3, Math.min(hw - fw / 2 - 0.3, ax0 + off));
        const rz2 = Math.max(-hd + fd / 2 + 0.3, Math.min(hd - fd / 2 - 0.3, az0 + off));
        const piece = createFurniturePiece(spec); piece.position.set(rx2, 0, rz2); root.add(piece);
        continue;
      }
      let spot: { x: number; z: number; yaw: number } | null = null;
      if (f.wall) {
        type WallC = { x: number; z: number; yaw: number; x0: number; x1: number; z0: number; z1: number; d2: number };
        const cands: WallC[] = [];
        const addWall = (x: number, z: number, yaw: number, x0: number, x1: number, z0: number, z1: number): void => {
          cands.push({ x, z, yaw, x0, x1, z0, z1, d2: (x - ax0) ** 2 + (z - az0) ** 2 });
        };
        const half = fw / 2 + 0.12;
        for (let t = -hw + half + 0.1; t <= hw - half - 0.1 + 0.001; t += 0.4) {
          // keep the north wall clear of the two windows
          if (Math.abs(t - W * 0.3) > half + 0.6 && Math.abs(t + W * 0.3) > half + 0.6) addWall(t, -hd + 0.06, 0, t - half, t + half, -hd, -hd + 0.55);
          addWall(t, hd - 0.06, Math.PI, t - half, t + half, hd - 0.55, hd);
        }
        for (let t = -hd + half + 0.1; t <= hd - half - 0.1 + 0.001; t += 0.4) {
          addWall(-hw + 0.06, t, Math.PI / 2, -hw, -hw + 0.55, t - half, t + half);
          addWall(hw - 0.06, t, -Math.PI / 2, hw - 0.55, hw, t - half, t + half);
        }
        cands.sort((p, q) => p.d2 - q.d2);
        for (const c of cands) if (!hitOcc(c.x0, c.x1, c.z0, c.z1, 0.02)) { spot = { x: c.x, z: c.z, yaw: c.yaw }; break; }
      } else {
        const pts: { x: number; z: number; d2: number }[] = [];
        for (let x = -hw + 0.3; x <= hw - 0.3 + 0.001; x += 0.35) for (let z = -hd + 0.3; z <= hd - 0.3 + 0.001; z += 0.35) {
          pts.push({ x, z, d2: (x - ax0) ** 2 + (z - az0) ** 2 });
        }
        pts.sort((p, q) => p.d2 - q.d2);
        for (const pt of pts) {
          // Face away from the closest wall when near one; open floor faces the door side.
          const cn = pt.z + hd, cs = hd - pt.z, cw = pt.x + hw, ce = hw - pt.x;
          const mn = Math.min(cn, cs, cw, ce);
          const yaw = mn > 1.25 ? 0 : mn === cn ? 0 : mn === cs ? Math.PI : mn === cw ? Math.PI / 2 : -Math.PI / 2;
          const rot = yaw === Math.PI / 2 || yaw === -Math.PI / 2;
          const hx = rot ? fd / 2 : fw / 2, hz = rot ? fw / 2 : fd / 2;
          if (Math.abs(pt.x) + hx > hw - 0.32 || Math.abs(pt.z) + hz > hd - 0.32) continue;
          if (hitOcc(pt.x - hx, pt.x + hx, pt.z - hz, pt.z + hz)) continue;
          spot = { x: pt.x, z: pt.z, yaw }; break;
        }
      }
      if (!spot) continue;
      const piece = createFurniturePiece(spec);
      piece.position.set(spot.x, 0, spot.z); piece.rotation.y = spot.yaw; root.add(piece);
      if (!f.wall) {
        const rot = spot.yaw === Math.PI / 2 || spot.yaw === -Math.PI / 2;
        const hx = rot ? fd / 2 : fw / 2, hz = rot ? fw / 2 : fd / 2;
        addCollider(colliders, spot.x - hx + 0.05, spot.x + hx - 0.05, spot.z - hz + 0.05, spot.z + hz - 0.05, { cam: false });
        occ.push({ x0: spot.x - hx, x1: spot.x + hx, z0: spot.z - hz, z1: spot.z + hz });
      }
    }
  }

  // ── Restaurant ─────────────────────────────────────────────────────────
  if (type === 'restaurant') {
    const cx = -1.25, cz = -hd + 2.15;
    root.add(boxMesh(7.5, 1.02, 0.82, cx, 0.51, cz, woodDark));
    root.add(boxMesh(7.75, 0.09, 0.96, cx, 1.06, cz, std(0x39332e, 0.35, 0.2)));
    addWorkerCollider(cx, cz, 7.5, 0.85);
    // back shelves & kitchen pass
    root.add(boxMesh(6.5, 0.08, 0.55, cx, 2.2, -hd + 0.56, woodMat));
    for (let i = 0; i < 9; i++) root.add(boxMesh(0.28, 0.34 + (i % 3) * 0.1, 0.3, cx - 2.8 + i * 0.7, 2.4, -hd + 0.56, std([0x9b5a3a, 0x6d7b4c, 0xb4a16d, 0x74504a][i % 4], 0.85)));
    root.add(boxMesh(1.0, 0.36, 0.6, cx + 2.6, 1.28, cz, darkMetal));
    root.add(boxMesh(0.84, 0.24, 0.04, cx + 2.6, 1.34, cz + 0.33, warmLight(0x7fc6e0, 0.7), false));
    const menusTex = paperTexture(['#TODAY', 'Soup of the day', 'Roast chicken plate', 'House noodles', 'Grilled cheese', 'Coffee & pie', 'Ask about specials'], '#1f2a24', '#e8dfc6', 256, 256);
    const menu = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1.1), new THREE.MeshStandardMaterial({ map: menusTex, roughness: 0.85 })); menu.position.set(-3.4, 2.25, -hd + 0.17); root.add(menu);
    addI('order_food', 'Order food', 0.9, -hd + 3.1, 2.0, 'restaurant_buy', b.id);
    // tables
    const table = (tx: number, tz: number, r: number): void => {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 16), woodMat); top.position.set(tx, 0.76, tz); top.castShadow = true; root.add(top);
      root.add(boxMesh(0.14, 0.72, 0.14, tx, 0.37, tz, darkMetal));
      root.add(boxMesh(0.5, 0.03, 0.5, tx, 0.36, tz, darkMetal));
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const px = tx + Math.cos(a) * (r + 0.55), pz = tz + Math.sin(a) * (r + 0.55);
        root.add(boxMesh(0.48, 0.08, 0.48, px, 0.47, pz, woodDark));
        root.add(boxMesh(0.48, 0.55, 0.07, px + (pz > tz ? 0.1 : -0.1), 0.76, pz + (Math.abs(px - tx) > 0.2 ? 0 : (pz > tz ? 0.22 : -0.22)), woodDark));
        for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]] as [number, number][]) root.add(boxMesh(0.05, 0.45, 0.05, px + lx, 0.23, pz + lz, darkMetal));
      }
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 8), warmLight(0xffc98a, 1.8)); candle.position.set(tx, 0.9, tz); root.add(candle);
      addWorkerCollider(tx, tz, r * 2 + 0.9, r * 2 + 0.9);
    };
    table(-4.8, -0.4, 0.72); table(-4.6, 3.0, 0.72); table(4.9, -0.4, 0.72); table(4.7, 3.0, 0.72);
    // pendant lights
    for (const [lx, lz] of [[-4.7, -0.4], [4.8, 1.2]] as [number, number][]) {
      const cord = boxMesh(0.03, 1.1, 0.03, lx, 2.7, lz, darkMetal, false); root.add(cord);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.3, 10, 1, true), std(0x8f5c33, 0.8, 0.2, null, { side: THREE.DoubleSide })); shade.position.set(lx, 2.1, lz); root.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), warmLight(0xffd49a, 2.4)); bulb.position.set(lx, 2.02, lz); root.add(bulb);
    }
    // wall art & plants
    for (const [ax, az, aw, col] of [[-hw + 0.2, 0.8, 2.0, 0xb06a48], [hw - 0.2, 1.4, 2.2, 0x4f6f7a]] as [number, number, number, number][]) {
      const art = boxMesh(0.06, 1.0, aw, ax, 1.9, az, std(col, 0.8)); root.add(art);
    }
  }

  // ── Clothing store ─────────────────────────────────────────────────────
  if (type === 'clothing') {
    const wallColors = [0x7a3d3a, 0x39556b, 0x556e4e, 0xa5853c, 0x4e3c58, 0xbcb3a2, 0x2e2f33, 0x9a5a3a];
    const rack = (rx: number, rz: number, rot: number, len = 3.2): void => {
      const g = new THREE.Group(); g.position.set(rx, 0, rz); g.rotation.y = rot; root.add(g);
      for (const xx of [-len / 2, len / 2]) { g.add(boxMesh(0.06, 1.75, 0.06, xx, 0.87, 0, metal)); g.add(boxMesh(0.08, 0.08, 0.65, xx, 0.04, 0, darkMetal)); }
      g.add(boxMesh(len, 0.05, 0.05, 0, 1.72, 0, metal));
      const n = Math.floor(len / 0.34);
      for (let i = 0; i < n; i++) {
        const x = -len / 2 + 0.25 + i * ((len - 0.5) / (n - 1));
        const c = wallColors[i % wallColors.length];
        g.add(boxMesh(0.26, 0.55, 0.16, x, 1.34, 0, std(c, 0.9)));
        g.add(boxMesh(0.05, 0.3, 0.05, x, 1.73, 0, std(0x5b4a3a, 0.8)));
      }
      const alongX = Math.abs(Math.cos(rot)) > 0.5;
      addCollider(colliders, rx - (alongX ? len / 2 : 0.35), rx + (alongX ? len / 2 : 0.35), rz - (alongX ? 0.35 : len / 2), rz + (alongX ? 0.35 : len / 2), { cam: false });
    };
    rack(-hw + 1.0, -1.4, Math.PI / 2, 3.8); rack(-hw + 1.0, 2.2, Math.PI / 2, 3.2);
    rack(0.2, -hd + 1.5, 0, 4.2); rack(0.2, 3.4, 0, 4.2);
    // counter east side
    root.add(boxMesh(0.72, 1.02, 3.8, 4.4, 0.51, -1.5, woodDark));
    root.add(boxMesh(0.86, 0.08, 4.0, 4.4, 1.06, -1.5, std(0xd8d5cd, 0.4, 0.15)));
    addWorkerCollider(4.4, -1.5, 0.78, 3.9);
    root.add(boxMesh(0.5, 0.36, 0.06, 4.33, 1.34, -0.6, darkMetal));
    root.add(boxMesh(0.4, 0.26, 0.02, 4.29, 1.34, -0.57, warmLight(0x7fc6e0, 0.7), false));
    addSign(root, 'Threadline', 4.99, 2.65, -1.5, 2.8, 0.68, -Math.PI / 2, '#1a1a1c', '#e2b35a', 'Clothing');
    addI('clothing_shop', 'Browse the racks', -1.4, 0.4, 2.3, 'clothing_shop');
    // mirror & fitting rooms on the west end
    root.add(boxMesh(0.06, 2.1, 1.6, -hw + 0.2, 1.55, 4.0, std(0x9fb6c5, 0.08, 0.85)));
    // shoes display
    for (let i = 0; i < 4; i++) root.add(boxMesh(2.8, 0.06, 0.4, -3.1, 0.5 + i * 0.42, -hd + 0.6, woodMat));
    for (let i = 0; i < 8; i++) root.add(boxMesh(0.34, 0.16, 0.24, -4.2 + (i % 4) * 0.7, 0.62 + Math.floor(i / 4) * 0.84, -hd + 0.55, std(wallColors[i % wallColors.length], 0.8)));
  }

  // ── Auto garage ────────────────────────────────────────────────────────
  if (type === 'garage') {
    const carX = -4.0, carZ = -1.0;
    // two-post lift + vehicle
    for (const pz of [carZ - 1.4, carZ + 1.4]) for (const px of [carX - 1.35, carX + 1.35]) {
      root.add(boxMesh(0.26, 2.7, 0.3, px, 1.35, pz, std(0xd6ad33, 0.6, 0.4)));
      addWorkerCollider(px, pz, 0.3, 0.34);
    }
    root.add(boxMesh(2.9, 0.16, 0.26, carX, 0.25, carZ - 1.4, darkMetal)); root.add(boxMesh(2.9, 0.16, 0.26, carX, 0.25, carZ + 1.4, darkMetal));
    const vm = createVehicleMesh('sedan', '#6f7a82'); vm.group.position.set(carX, 0.55, carZ); vm.group.rotation.y = Math.PI / 2; root.add(vm.group);
    addCollider(colliders, carX - 2.25, carX + 2.25, carZ - 1.05, carZ + 1.05, { cam: false });
    // service desk (worker stands north of it)
    root.add(boxMesh(3.0, 1.02, 0.8, -4.4, 0.51, hd - 1.25, woodDark));
    root.add(boxMesh(3.2, 0.08, 0.94, -4.4, 1.06, hd - 1.25, std(0x36383c, 0.4, 0.2)));
    addWorkerCollider(-4.4, hd - 1.25, 3.0, 0.82);
    root.add(boxMesh(0.56, 0.38, 0.06, -3.6, 1.3, hd - 1.45, darkMetal));
    root.add(boxMesh(0.46, 0.28, 0.02, -3.6, 1.3, hd - 1.41, warmLight(0x7fc6e0, 0.7), false));
    addI('garage_service', 'Service counter', -1.5, hd - 2.8, 2.2, 'garage_service');
    // red tool chest
    root.add(boxMesh(1.7, 1.15, 0.65, hw - 1.2, 0.58, -hd + 0.7, std(0xa3312a, 0.55, 0.35)));
    for (let i = 0; i < 4; i++) root.add(boxMesh(1.5, 0.03, 0.02, hw - 1.2, 0.25 + i * 0.24, -hd + 1.04, metal));
    addWorkerCollider(hw - 1.2, -hd + 0.7, 1.75, 0.7);
    // workbench along east wall
    root.add(boxMesh(0.95, 0.12, 4.2, hw - 0.75, 0.92, 1.4, woodMat));
    root.add(boxMesh(0.85, 0.86, 4.0, hw - 0.75, 0.44, 1.4, darkMetal));
    root.add(boxMesh(0.5, 0.32, 0.5, hw - 0.75, 1.15, 0.2, metal));
    addWorkerCollider(hw - 0.75, 1.4, 1.0, 4.25);
    // tyre stack & oil drums
    for (let i = 0; i < 4; i++) { const tyre = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12), std(0x17191b, 0.85)); tyre.position.set(0.2, 0.15 + i * 0.29, hd - 1.2); root.add(tyre); }
    addWorkerCollider(0.2, hd - 1.2, 0.9, 0.9);
    for (const [ox, oz] of [[1.8, hd - 1.1], [2.7, hd - 1.3]] as [number, number][]) { const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.0, 10), std([0x3e5b6b, 0x7d3a2e][ox > 2 ? 1 : 0], 0.6, 0.4)); drum.position.set(ox, 0.5, oz); drum.castShadow = true; root.add(drum); addWorkerCollider(ox, oz, 0.8, 0.8); }
    // noticeboard & sign
    addSign(root, 'Ironworks Garage', 2.2, 2.75, hd - 0.19, 3.4, 0.75, Math.PI, '#17191c', '#e2b35a', 'Repairs · Service · Tyres');
    root.add(boxMesh(1.8, 1.2, 0.06, 4.4, 1.9, -hd + 0.18, std(0xd9d2c2, 0.9)));
    // rolling door on north side
    root.add(boxMesh(5.4, 2.75, 0.1, -4.0, 1.4, -hd + 0.19, std(0x676e74, 0.55, 0.45)));
    for (let i = 0; i < 9; i++) root.add(boxMesh(5.3, 0.04, 0.12, -4.0, 0.25 + i * 0.3, -hd + 0.24, darkMetal, false));
  }

  // ── Dealership showroom ────────────────────────────────────────────────
  if (type === 'dealership') {
    addSign(root, 'Apex Motors', 2.2, 2.7, -hd + 0.19, 3.2, 0.78, 0, '#17191c', '#e0ad48', 'New & Used');
    const display = (vx: number, vz: number, kind: 'sedan' | 'sports', color: string, yaw: number): void => {
      const vm = createVehicleMesh(kind, color); vm.group.position.set(vx, 0, vz); vm.group.rotation.y = yaw; root.add(vm.group);
      addCollider(colliders, vx - 2.0, vx + 2.0, vz - 2.0, vz + 2.0, { cam: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.55, 28), std(0xc8b16a, 0.6, 0.25)); ring.rotation.x = -Math.PI / 2; ring.position.set(vx, 0.03, vz); root.add(ring);
    };
    display(-6.0, -0.7, 'sedan', '#3d5f86', 0.45);
    display(-1.7, -0.1, 'sports', '#a52f2b', -0.35);
    // sales desk
    root.add(boxMesh(3.1, 1.02, 0.8, 2.6, 0.51, 0.35, woodDark));
    root.add(boxMesh(3.3, 0.08, 0.94, 2.6, 1.06, 0.35, std(0xd3d2cd, 0.4, 0.15)));
    addWorkerCollider(2.6, 0.35, 3.1, 0.82);
    root.add(boxMesh(0.6, 0.4, 0.06, 3.3, 1.3, 0.62, darkMetal));
    root.add(boxMesh(0.5, 0.3, 0.02, 3.3, 1.3, 0.66, warmLight(0x7fc6e0, 0.7), false));
    addI('vehicle_shop', 'Apex sales terminal', 4.8, 1.5, 2.2, 'vehicle_shop');
    // feature wall & stands
    root.add(boxMesh(0.08, 2.1, 3.2, hw - 0.2, 1.55, -2.8, std(0x2f3f52, 0.6, 0.2)));
    addSign(root, 'Drive Something New', hw - 0.26, 2.2, -2.8, 2.7, 0.72, -Math.PI / 2, '#1a2028', '#e0ad48');
    for (let i = 0; i < 3; i++) { root.add(boxMesh(0.5, 1.15, 0.5, hw - 1.2, 0.58, -0.6 + i * 1.2, std(0x9c9890, 0.7))); root.add(boxMesh(0.3, 0.1, 0.3, hw - 1.2, 1.22, -0.6 + i * 1.2, std([0x2e4a6a, 0x7a2e2a, 0x444444][i], 0.35, 0.5))); }
    addWorkerCollider(hw - 1.2, 0.6, 0.65, 3.2);
    // potted plants flanking entrance
    for (const px of [-1.0, 1.0]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 10), std(0x4c5056, 0.7)); pot.position.set(px * 3.0, 0.25, hd - 1.1); root.add(pot); const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), std(0x4c7447, 0.92)); bush.position.set(px * 3.0, 0.85, hd - 1.1); root.add(bush); }
  }

  // ── Bank ───────────────────────────────────────────────────────────────
  if (type === 'bank') {
    const cz = -hd + 2.2;
    root.add(boxMesh(9.2, 1.08, 0.86, 0, 0.54, cz, woodDark));
    root.add(boxMesh(9.45, 0.1, 1.02, 0, 1.12, cz, std(0xd7d3c8, 0.3, 0.2)));
    addWorkerCollider(0, cz, 9.2, 0.9);
    for (const gx of [-3.4, -1.2, 1.0, 3.2]) {
      root.add(boxMesh(1.8, 0.06, 0.06, gx, 1.85, cz - 0.15, metal, false));
      root.add(boxMesh(0.05, 0.75, 0.05, gx - 0.88, 1.5, cz - 0.15, metal, false));
      root.add(boxMesh(0.05, 0.75, 0.05, gx + 0.88, 1.5, cz - 0.15, metal, false));
      root.add(boxMesh(1.8, 0.68, 0.03, gx, 1.5, cz - 0.15, glassMat, false));
    }
    addSign(root, 'First Ledger', 0, 2.75, -hd + 0.2, 5.0, 0.85, 0, '#17191c', '#e2b35a', 'Personal · Business · Loans');
    addI('bank_terminal', 'Bank terminal', 2.6, -hd + 3.2, 2.0, 'bank_terminal');
    // vault door west side
    const vault = new THREE.Group(); vault.position.set(-hw + 0.55, 1.55, 1.6); root.add(vault);
    vault.add(boxMesh(0.3, 2.5, 2.7, 0, 0, 0, std(0x4d535a, 0.55, 0.45)));
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.2, 20), std(0x33383e, 0.5, 0.55)); dial.rotation.z = Math.PI / 2; dial.position.set(0.22, 0.15, 0); vault.add(dial);
    for (let i = 0; i < 4; i++) vault.add(boxMesh(0.08, 0.08, 1.35, 0.3, -0.55 + i * 0.42, 0, metal));
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 16), metal); wheel.rotation.y = Math.PI / 2; wheel.position.set(0.4, 0.15, 0); vault.add(wheel);
    addWorkerCollider(-hw + 0.65, 1.6, 0.6, 2.7);
    // waiting bench & aisle ropes
    root.add(boxMesh(3.4, 0.1, 0.6, 4.9, 0.5, 2.4, woodMat)); root.add(boxMesh(3.4, 0.55, 0.09, 4.9, 0.82, 2.72, woodMat));
    addWorkerCollider(4.9, 2.5, 3.4, 0.7);
    addSign(root, 'Teller', -2.2, 2.45, -hd + 0.18, 1.5, 0.45, 0, '#d9cba8', '#3b2f22');
    for (const sx of [-4.6, -1.8, 1.0]) { root.add(boxMesh(0.08, 1.0, 0.08, sx, 0.5, -hd + 3.5, std(0xb5964a, 0.4, 0.6))); root.add(boxMesh(0.08, 1.0, 0.08, sx, 0.5, -hd + 4.7, std(0xb5964a, 0.4, 0.6))); }
    root.add(boxMesh(0.05, 0.05, 2.2, -4.6, 0.92, -hd + 4.1, std(0x7a2e2a, 0.8)));
  }

  // ── Clinic ─────────────────────────────────────────────────────────────
  if (type === 'clinic') {
    const cz = -hd + 2.15;
    root.add(boxMesh(4.2, 1.0, 0.8, -2.1, 0.5, cz, std(0x9b8973, 0.82)));
    root.add(boxMesh(4.4, 0.08, 0.94, -2.1, 1.04, cz, std(0xd8d6cf, 0.5)));
    addWorkerCollider(-2.1, cz, 4.2, 0.84);
    addSign(root, 'St. Anne\'s Clinic', -2.0, 2.65, -hd + 0.19, 3.6, 0.72, 0, '#f0efe9', '#2f7a52', 'Walk-in care');
    // reception chairs
    for (let i = 0; i < 3; i++) { const cxp = 2.4 + i * 0.72; root.add(boxMesh(0.6, 0.08, 0.55, cxp, 0.46, hd - 2.2, std(0x4b6d7a, 0.85))); root.add(boxMesh(0.6, 0.58, 0.08, cxp, 0.74, hd - 1.95, std(0x4b6d7a, 0.85))); root.add(boxMesh(0.08, 0.44, 0.5, cxp - 0.28, 0.24, hd - 2.2, darkMetal)); root.add(boxMesh(0.08, 0.44, 0.5, cxp + 0.28, 0.24, hd - 2.2, darkMetal)); }
    addWorkerCollider(3.1, hd - 2.15, 2.3, 0.65);
    // treatment cot (east)
    const cotX = 3.9, cotZ = -0.6;
    root.add(boxMesh(1.05, 0.12, 2.15, cotX, 0.52, cotZ, darkMetal));
    root.add(boxMesh(0.96, 0.18, 2.04, cotX, 0.67, cotZ, std(0xe1eff0, 0.88)));
    root.add(boxMesh(0.74, 0.06, 1.15, cotX, 0.79, cotZ + 0.32, std(0x8fb6b8, 0.9)));
    root.add(boxMesh(0.58, 0.12, 0.36, cotX, 0.8, cotZ - 0.78, std(0xf2f1ec, 0.9)));
    for (const zz of [-0.95, 0.95]) for (const xx of [-0.44, 0.44]) root.add(boxMesh(0.05, 0.55, 0.05, cotX + xx, 0.27, cotZ + zz, darkMetal));
    addWorkerCollider(cotX, cotZ, 1.1, 2.2);
    addI('clinic_heal', 'Treatment cot', cotX - 1.45, cotZ, 2.0, 'clinic_heal');
    // partitions & privacy curtain
    root.add(boxMesh(0.06, 2.3, 2.6, 1.9, 1.2, -0.8, std(0xaec0bc, 0.85)));
    root.add(boxMesh(0.04, 1.9, 1.9, 1.92, 1.55, -3.6, std(0xbfd1cd, 0.92, 0, null, { transparent: true, opacity: 0.7 }), false));
    // medicine cabinet along east wall
    root.add(boxMesh(0.5, 1.15, 2.4, hw - 0.45, 1.8, 2.2, std(0xd4d7d4, 0.55, 0.15)));
    for (let i = 0; i < 4; i++) { root.add(boxMesh(0.05, 0.28, 0.34, hw - 0.73, 1.55 + (i % 2) * 0.5, 1.5 + i * 0.45, std([0xd5e4e6, 0xd8b06a, 0xc98a7e, 0xb9d0a5][i], 0.5))); }
    addWorkerCollider(hw - 0.45, 2.2, 0.55, 2.4);
    addSign(root, '+', hw - 0.2, 2.7, -2.2, 0.85, 0.85, -Math.PI / 2, '#e7ece8', '#2f7a52');
  }

  // ── Business premises ──────────────────────────────────────────────────
  if (type === 'business') {
    const biz = state.businesses.find((x) => x.buildingId === b.id);
    // manager desk and computer
    const dx = 4.7, dz = hd - 2.8;
    root.add(boxMesh(2.9, 1.02, 1.0, dx, 0.51, dz, woodDark));
    root.add(boxMesh(3.1, 0.09, 1.14, dx, 1.07, dz, std(0x30343a, 0.4, 0.2)));
    addWorkerCollider(dx, dz, 2.95, 1.05);
    root.add(boxMesh(0.95, 0.62, 0.07, dx, 1.42, dz - 0.18, darkMetal));
    root.add(boxMesh(0.84, 0.5, 0.02, dx, 1.42, dz - 0.13, warmLight(0x7fc6e0, 0.9), false));
    root.add(boxMesh(0.4, 0.05, 0.5, dx + 0.8, 1.14, dz + 0.1, std(0x25282c, 0.5)));
    addI('business_computer', 'Business computer', dx, dz + 1.3, 2.1, 'business_computer', b.id);
    // security console beside the business computer
    if (biz) {
      root.add(boxMesh(0.5, 0.34, 0.06, dx - 1.35, 1.42, dz - 0.18, darkMetal, false));
      root.add(boxMesh(0.42, 0.26, 0.02, dx - 1.35, 1.42, dz - 0.13, warmLight(0x7fc6e0, 0.9), false));
      addI('security_monitor', 'Security console', dx - 1.35, dz + 1.3, 1.9, 'security_monitor', 'biz:' + biz.id);
    }
    // office chair in front of desk
    root.add(boxMesh(0.56, 0.1, 0.56, dx, 0.48, dz + 1.9, std(0x2f3338, 0.8)));
    root.add(boxMesh(0.56, 0.62, 0.1, dx, 0.82, dz + 2.16, std(0x2f3338, 0.8)));
    root.add(boxMesh(0.09, 0.44, 0.09, dx, 0.24, dz + 1.9, darkMetal));
    // meeting table
    root.add(boxMesh(3.2, 0.1, 1.5, -2.8, 0.78, 0.2, woodMat));
    for (const xx of [-1.3, 1.3]) root.add(boxMesh(0.14, 0.74, 0.9, -2.8 + xx, 0.38, 0.2, darkMetal));
    for (let i = 0; i < 4; i++) {
      const cx = -4.0 + (i % 2) * 2.4, cz = -0.85 + Math.floor(i / 2) * 2.1;
      root.add(boxMesh(0.5, 0.08, 0.5, cx, 0.48, cz, std(0x46505c, 0.85)));
      root.add(boxMesh(0.5, 0.55, 0.07, cx, 0.78, cz + (cz < 0.2 ? -0.22 : 0.22), std(0x46505c, 0.85)));
      for (const lx of [-0.2, 0.2]) root.add(boxMesh(0.05, 0.45, 0.4, cx + lx, 0.23, cz, darkMetal));
    }
    addWorkerCollider(-2.8, 0.2, 4.0, 3.6);
    // cabinets on north wall
    for (let i = 0; i < 4; i++) {
      root.add(boxMesh(0.85, 1.85, 0.6, -6.2 + i * 0.9, 0.94, -hd + 0.52, std(0x666c71, 0.65, 0.3)));
      root.add(boxMesh(0.03, 0.05, 0.26, -6.2 + i * 0.9, 1.2, -hd + 0.84, metal));
    }
    addWorkerCollider(-4.85, -hd + 0.55, 3.7, 0.65);
    // whiteboard
    root.add(boxMesh(3.4, 1.5, 0.07, -3.0, 1.9, -hd + 0.2, std(0xe6e3dc, 0.6)));
    root.add(boxMesh(3.5, 0.08, 0.14, -3.0, 1.1, -hd + 0.24, darkMetal));
    // branding / equipment based on business state
    if (biz) {
      addSign(root, biz.name, 1.8, 2.65, -hd + 0.2, 4.0, 0.82, 0, '#17191c', '#e2b35a', BUSINESS_TYPES.find((t) => t.id === biz.type)?.name ?? '');
      if (biz.logo) {
        const logoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide });
        const logoMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), logoMat);
        logoMesh.position.set(hw - 0.2, 2.2, -1.2); logoMesh.rotation.y = -Math.PI / 2; root.add(logoMesh);
        new THREE.TextureLoader().load(biz.logo, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; logoMat.map = tex; logoMat.needsUpdate = true; });
      }
      // equipment along west wall
      for (let i = 0; i < biz.equipmentLevel; i++) {
        root.add(boxMesh(0.75, 1.25, 1.1, -hw + 0.65, 0.63, -hd + 2.2 + i * 1.25, std([0x59646d, 0x6f5d4d, 0x4f6358][i % 3], 0.55, 0.35)));
        root.add(boxMesh(0.05, 0.3, 0.5, -hw + 1.04, 0.95, -hd + 2.2 + i * 1.25, warmLight(0x7fd2e8, 0.7), false));
        addWorkerCollider(-hw + 0.65, -hd + 2.2 + i * 1.25, 0.8, 1.15);
      }
      for (let i = 0; i < biz.decorLevel; i++) {
        const px = 1.6 + i * 1.7, pz = -hd + 1.2;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.5, 10), std(0x8a6a55, 0.85)); pot.position.set(px, 0.25, pz); root.add(pot);
        const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), std(0x4c774a, 0.92)); leaves.position.set(px, 0.9, pz); leaves.scale.y = 1.35; root.add(leaves);
        addWorkerCollider(px, pz, 0.5, 0.5);
      }
      if (biz.decorLevel > 0) { root.add(boxMesh(2.2, 1.3, 0.06, 4.6, 1.95, -hd + 0.2, std([0x7a4e3a, 0x3e5a6b, 0x896a3a][biz.decorLevel % 3], 0.75))); }
    } else {
      addSign(root, 'For Lease', 1.8, 2.65, -hd + 0.2, 3.0, 0.72, 0, '#e6dfcd', '#7c2b21', b.name);
    }
  }

  // ── Generic store / showroom / laundromat ──────────────────────────────
  if (type === 'store') {
    const isFurniture = b.id === 'hearth_home';
    const isLaundry = b.kind === 'laundromat';
    if (isLaundry) {
      const drumCols = [0xbabfc2, 0x8d959a, 0xcfd3d2];
      for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) {
        const mx = -hw + 1.15 + i * 1.35, mz = -hd + 1.2 + row * 4.0;
        root.add(boxMesh(1.12, 1.2, 1.05, mx, 0.6, mz, std(drumCols[(i + row) % 3], 0.45, 0.35)));
        const door = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 14), std(0x3a444c, 0.2, 0.5)); door.rotation.x = Math.PI / 2; door.position.set(mx, 0.68, mz + 0.55); root.add(door);
        root.add(boxMesh(0.5, 0.14, 0.04, mx, 1.06, mz + 0.55, warmLight(0x7fc6e0, 0.6), false));
        addWorkerCollider(mx, mz, 1.15, 1.1);
      }
      for (let i = 0; i < 3; i++) { root.add(boxMesh(0.9, 0.9, 1.4, hw - 0.8, 0.45, -2.2 + i * 1.7, std(0x9aa0a4, 0.6))); }
      addSign(root, 'Bay Street Laundromat', 0, 2.7, -hd + 0.2, 4.6, 0.78, 0, '#17313a', '#a9dbe8', 'Wash · Dry · Fold');
      addI('laundry_machine', 'Washing machines', -0.4, -hd + 2.6, 2.2, 'shop_buy', b.id);
    } else if (isFurniture) {
      // showroom pieces
      root.add(boxMesh(2.4, 0.48, 0.95, -3.8, 0.3, -1.8, std(0x5b646c, 0.82))); root.add(boxMesh(2.4, 0.62, 0.26, -3.8, 0.72, -1.36, std(0x5b646c, 0.82)));
      root.add(boxMesh(2.2, 1.1, 1.7, -4.4, 0.65, 1.4, std(0xd8d2c5, 0.94))); root.add(boxMesh(1.9, 0.35, 1.75, -4.4, 1.32, 1.4, std(0x5f6f7a, 0.9))); root.add(boxMesh(1.95, 1.45, 0.14, -4.4, 0.85, 0.5, woodMat));
      addWorkerCollider(-4.1, -1.7, 2.6, 1.1); addWorkerCollider(-4.4, 1.4, 2.3, 1.9);
      const dtop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 18), woodMat); dtop.position.set(1.0, 0.78, 0.6); root.add(dtop); root.add(boxMesh(0.16, 0.74, 0.16, 1.0, 0.38, 0.6, darkMetal));
      for (const [cx, cz] of [[-0.4, 0.6], [2.4, 0.6]] as [number, number][]) { root.add(boxMesh(0.52, 0.08, 0.52, cx, 0.48, cz, woodDark)); root.add(boxMesh(0.52, 0.58, 0.07, cx + (cx < 1 ? -0.23 : 0.23), 0.78, cz, woodDark)); }
      addWorkerCollider(1.0, 0.6, 3.7, 2.2);
      // lamps & plants
      for (const lx of [3.8, 5.4]) { root.add(boxMesh(0.06, 1.6, 0.06, lx, 0.8, -hd + 1.4, metal)); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.36, 10, 1, true), warmLight(0xffd49a, 1.4)); sh.position.set(lx, 1.75, -hd + 1.4); root.add(sh); }
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.55, 10), std(0x8a6a55, 0.85)); pot.position.set(5.9, 0.28, 2.6); root.add(pot); const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), std(0x4c774a, 0.92)); leaves.position.set(5.9, 1.1, 2.6); leaves.scale.y = 1.5; root.add(leaves); addWorkerCollider(5.9, 2.6, 0.65, 0.65);
      addSign(root, 'Hearth & Home', 0, 2.75, -hd + 0.2, 5.2, 0.85, 0, '#2a221c', '#e2b35a', 'Furniture for real rooms');
      addI('showroom_catalog', 'Furniture catalog', 0.4, 3.2, 2.2, 'furniture_show_catalog');
      addWorkerCollider(0, -hd + 0.55, 6.2, 0.65);
      root.add(boxMesh(6.0, 0.95, 0.6, 0, 0.48, -hd + 0.55, woodDark)); root.add(boxMesh(6.1, 0.08, 0.7, 0, 1.0, -hd + 0.55, std(0xd6d0c5, 0.4)));
    } else {
      // checkout counter north-east
      const cx = 4.1, cz = -hd + 1.25;
      root.add(boxMesh(3.7, 1.02, 0.8, cx, 0.51, cz, woodDark));
      root.add(boxMesh(3.85, 0.08, 0.94, cx, 1.06, cz, std(0xd6d2c8, 0.45)));
      addWorkerCollider(cx, cz, 3.7, 0.84);
      root.add(boxMesh(0.56, 0.4, 0.08, cx + 0.9, 1.32, cz + 0.05, darkMetal)); root.add(boxMesh(0.46, 0.3, 0.02, cx + 0.9, 1.32, cz + 0.1, warmLight(0x7fc6e0, 0.7), false));
      addI('checkout', 'Checkout', cx - 0.5, -hd + 2.45, 2.0, 'shop_buy', b.id);
      // west wall shelving
      root.add(boxMesh(0.55, 2.3, 6.2, -hw + 0.5, 1.15, 0.4, std(0x7b6a57, 0.84)));
      for (let r = 0; r < 5; r++) {
        root.add(boxMesh(0.62, 0.06, 6.1, -hw + 0.5, 0.44 + r * 0.45, 0.4, darkMetal));
        for (let k = 0; k < 13; k++) root.add(boxMesh(0.3, 0.26 + ((k + r) % 3) * 0.05, 0.3, -hw + 0.72, 0.6 + r * 0.45 + ((k + r) % 2) * 0.02, -2.3 + k * 0.44, std([0xb6603b, 0xd0a64f, 0x527b89, 0x6c8852, 0xb4a08a, 0x8c4b52][(k + r * 2) % 6], 0.85)));
      }
      addWorkerCollider(-hw + 0.55, 0.4, 0.65, 6.2);
      // centre gondolas
      // Shifted west so the doorway at x = 0 stays clear (the player spawns there).
      for (const gz of [1.2, 3.2]) {
        root.add(boxMesh(3.6, 1.55, 0.5, -2.3, 0.78, gz, std(0x84735f, 0.85)));
        for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) root.add(boxMesh(0.3, 0.3, 0.2, -3.9 + k * 0.45, 0.45 + r * 0.45, gz + (r % 2 ? -0.33 : 0.33), std([0xd0a64f, 0x527b89, 0xb6603b, 0x6c8852, 0xc9c2b0][(k + r) % 5], 0.85)));
        addWorkerCollider(-2.3, gz, 3.6, 0.55);
      }
      addSign(root, b.name, -1.6, 2.65, -hd + 0.2, 4.8, 0.8, 0, '#1a1c1e', '#e2b35a', b.kind === 'pharmacy' ? 'Health & home' : b.kind === 'market' ? 'Groceries & essentials' : 'Open late');
    }
  }

  // ── Bar ────────────────────────────────────────────────────────────────
  if (type === 'bar') {
    const cz = -hd + 2.35;
    // back bar shelves
    root.add(boxMesh(8.8, 2.5, 0.45, -1.2, 1.35, -hd + 0.48, std(0x2a1d20, 0.7)));
    for (let r = 0; r < 3; r++) {
      root.add(boxMesh(8.6, 0.06, 0.55, -1.2, 0.85 + r * 0.62, -hd + 0.62, woodMat));
      for (let k = 0; k < 16; k++) root.add(boxMesh(0.11, 0.26 + ((k + r) % 3) * 0.06, 0.11, -5.2 + k * 0.53, 1.02 + r * 0.62, -hd + 0.62, std([0x7f9a4a, 0xB7792f, 0x6a2d3a, 0x9a8a6a, 0x3d5b6e][(k + r * 2) % 5], 0.25, 0.2, null, { transparent: true, opacity: 0.85 })));
    }
    addWorkerCollider(-1.2, -hd + 0.55, 8.8, 0.55);
    addSign(root, 'The Velvet Room', -1.0, 2.75, -hd + 0.22, 5.8, 0.92, 0, '#1b1016', '#ff8f9f', 'Cocktails · Late');
    // counter
    root.add(boxMesh(8.4, 1.06, 0.9, -1.2, 0.53, cz, std(0x3b2329, 0.55, 0.15)));
    root.add(boxMesh(8.65, 0.1, 1.06, -1.2, 1.11, cz, std(0x1b1517, 0.32, 0.25)));
    addWorkerCollider(-1.2, cz, 8.4, 0.95);
    // brass foot rail & stools
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 8.0, 6), std(0xc09a4a, 0.35, 0.75)); rail.rotation.z = Math.PI / 2; rail.position.set(-1.2, 0.28, cz + 0.62); root.add(rail);
    for (let i = 0; i < 5; i++) {
      const sx = -4.8 + i * 1.55;
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.11, 12), std(0x5f2d35, 0.8)); seat.position.set(sx, 0.72, cz + 0.95); root.add(seat);
      root.add(boxMesh(0.07, 0.7, 0.07, sx, 0.36, cz + 0.95, darkMetal));
    }
    addI('bar_counter', 'Bar counter', 1.4, -hd + 3.55, 2.0, 'bar_drink');
    // booths along east side
    const boothCol = std(0x6d2d38, 0.86);
    for (const bz of [-1.5, 1.1, 3.5]) {
      root.add(boxMesh(2.2, 0.1, 0.95, 5.9, 0.76, bz, woodDark));
      root.add(boxMesh(0.16, 0.72, 0.7, 5.9, 0.36, bz, darkMetal));
      for (const s of [-1, 1]) {
        const zz = bz + s * 0.95;
        root.add(boxMesh(2.9, 0.46, 0.62, 5.85, 0.32, zz, boothCol));
        root.add(boxMesh(2.9, 0.88, 0.2, 5.85, 0.8, zz + s * 0.31, boothCol));
      }
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.14, 8), warmLight(0xffb07a, 1.8)); candle.position.set(5.9, 0.9, bz); root.add(candle);
      addWorkerCollider(5.85, bz, 2.95, 2.5);
    }
    // small stage south-west
    root.add(boxMesh(3.8, 0.24, 2.6, -5.3, 0.12, 3.3, std(0x2a2022, 0.75)));
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 6), darkMetal); mic.position.set(-5.2, 0.98, 3.0); root.add(mic);
    const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), metal); micHead.position.set(-5.2, 1.78, 3.0); root.add(micHead);
    root.add(boxMesh(0.06, 0.1, 0.5, -5.2, 0.26, 3.0, darkMetal));
    for (const sx of [-6.75, -3.85]) root.add(boxMesh(0.55, 1.15, 0.5, sx, 0.8, 4.2, std(0x141416, 0.7)));
    for (const zz of [2.2, 2.7, 3.2, 3.7, 4.2]) root.add(boxMesh(0.08, 2.1, 0.42, -hw + 0.2, 2.0, zz, std([0x5b1f2b, 0x742638, 0x4a1924][Math.round(zz * 3) % 3], 0.92)));
    root.add(boxMesh(3.9, 0.22, 0.1, -5.3, 3.2, 4.55, std(0xb58c46, 0.4, 0.5)));
    addWorkerCollider(-5.3, 3.3, 3.8, 2.6);
    addSign(root, 'Live', -5.3, 2.85, 4.52, 1.8, 0.48, Math.PI, '#1b1016', '#ff9daa');
  }

  // ── Hotel lobby ────────────────────────────────────────────────────────
  if (type === 'hotel') {
    const cz = -hd + 2.15;
    root.add(boxMesh(4.8, 1.05, 0.86, -0.4, 0.52, cz, woodDark));
    root.add(boxMesh(5.0, 0.09, 1.0, -0.4, 1.09, cz, std(0xcab98f, 0.35, 0.25)));
    addWorkerCollider(-0.4, cz, 4.8, 0.9);
    // key cubbies
    root.add(boxMesh(4.8, 2.2, 0.36, -0.4, 1.5, -hd + 0.5, std(0x56483b, 0.8)));
    for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) {
      root.add(boxMesh(0.38, 0.4, 0.3, -2.2 + k * 0.46, 0.9 + r * 0.5, -hd + 0.64, std(0x3a3029, 0.85), false));
      if ((k + r * 2) % 3 === 0) root.add(boxMesh(0.06, 0.2, 0.05, -2.2 + k * 0.46, 0.95 + r * 0.5, -hd + 0.82, std(0xc6a457, 0.35, 0.7), false));
    }
    addWorkerCollider(-0.4, -hd + 0.55, 4.8, 0.5);
    addI('rent_room', 'Reception', 1.9, -hd + 3.15, 1.9, 'rent_room', b.id);
    addSign(root, b.name, -0.4, 2.75, hd - 0.19, 4.6, 0.82, Math.PI, '#1b1a19', '#e2b35a', 'Reception');
    // bell on counter
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(0xc9a655, 0.3, 0.8)); bell.position.set(-2.0, 1.15, cz); root.add(bell);
    // lobby sofa & plant
    root.add(boxMesh(2.8, 0.46, 0.95, 3.4, 0.32, 1.3, std(0x6d4e3d, 0.84))); root.add(boxMesh(2.8, 0.62, 0.26, 3.4, 0.74, 1.75, std(0x6d4e3d, 0.84)));
    for (const xx of [-1.4, 1.4]) root.add(boxMesh(0.25, 0.6, 0.95, 3.4 + xx, 0.56, 1.3, std(0x6d4e3d, 0.84)));
    addWorkerCollider(3.4, 1.4, 3.1, 1.0);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.55, 10), std(0x8a6a55, 0.85)); pot.position.set(-hw + 0.9, 0.28, 2.0); root.add(pot);
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), std(0x4c774a, 0.92)); leaves.position.set(-hw + 0.9, 1.1, 2.0); leaves.scale.y = 1.6; root.add(leaves); addWorkerCollider(-hw + 0.9, 2.0, 0.65, 0.65);
    // luggage cart
    root.add(boxMesh(0.8, 0.08, 1.6, -4.9, 0.3, -1.3, woodDark)); root.add(boxMesh(0.06, 1.8, 0.06, -4.9, 1.05, -2.05, std(0xc09a4a, 0.35, 0.75))); root.add(boxMesh(0.8, 0.06, 0.06, -4.9, 1.92, -2.05, std(0xc09a4a, 0.35, 0.75)));
    addWorkerCollider(-4.9, -1.3, 0.9, 1.7);
    for (const [px, pz] of [[-hw + 0.25, -hd + 1.0], [hw - 0.25, -hd + 1.0], [-hw + 0.25, hd - 1.0], [hw - 0.25, hd - 1.0]] as [number, number][]) {
      const sconce = boxMesh(0.08, 0.28, 0.16, px, 2.0, pz, warmLight(0xffd49a, 2.2), false); root.add(sconce);
    }
  }

  // ── Gas station shop ───────────────────────────────────────────────────
  if (type === 'gas') {
    const cz = -hd + 1.95;
    root.add(boxMesh(4.6, 1.02, 0.82, 1.0, 0.51, cz, std(0x7d7a72, 0.6, 0.25)));
    root.add(boxMesh(4.8, 0.08, 0.96, 1.0, 1.06, cz, std(0xdad6cc, 0.4)));
    addWorkerCollider(1.0, cz, 4.6, 0.86);
    root.add(boxMesh(0.56, 0.4, 0.07, 2.2, 1.3, cz, darkMetal)); root.add(boxMesh(0.46, 0.3, 0.02, 2.2, 1.3, cz + 0.06, warmLight(0x7fc6e0, 0.7), false));
    addSign(root, 'Fuel Stop 24', 0.4, 2.65, -hd + 0.2, 4.6, 0.8, 0, '#1a1c1f', '#e2b35a', 'Snacks · Coffee · Fuel');
    addI('shop_counter', 'Shop counter', 2.5, -hd + 3.0, 1.9, 'shop_buy', b.id);
    // shelves along west wall
    root.add(boxMesh(0.55, 2.2, 5.4, -hw + 0.5, 1.1, 0.6, std(0x6f6d67, 0.8)));
    for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++) root.add(boxMesh(0.3, 0.3, 0.3, -hw + 0.72, 0.55 + r * 0.5, -1.6 + k * 0.48, std([0xc86a3a, 0xd8b14a, 0x4f7f99, 0x6f8b4c, 0xb4a08a][(k + r) % 5], 0.85)));
    addWorkerCollider(-hw + 0.55, 0.6, 0.65, 5.5);
    // drinks fridge on east wall
    root.add(boxMesh(0.72, 2.25, 2.6, hw - 0.5, 1.13, 1.2, std(0x48555f, 0.4, 0.35)));
    root.add(boxMesh(0.05, 1.8, 2.3, hw - 0.88, 1.25, 1.2, std(0x7ea6ba, 0.12, 0.4, null, { transparent: true, opacity: 0.65 }), false));
    for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) root.add(boxMesh(0.14, 0.28, 0.14, hw - 0.78, 0.55 + r * 0.43, 0.2 + k * 0.36, std([0xc6483a, 0x3f7fa5, 0xd3b13e, 0x5e8a4a][(k + r) % 4], 0.3, 0.1)));
    addWorkerCollider(hw - 0.5, 1.2, 0.78, 2.65);
    // coffee machine
    root.add(boxMesh(0.7, 0.85, 0.6, 4.2, 1.5, -hd + 0.6, std(0x2f3338, 0.45, 0.5)));
  }

  // ── Transit hall ───────────────────────────────────────────────────────
  if (type === 'transit') {
    const cz = -hd + 2.2;
    root.add(boxMesh(7.4, 1.04, 0.86, 0, 0.52, cz, std(0x5b6065, 0.6, 0.35)));
    root.add(boxMesh(7.65, 0.09, 1.0, 0, 1.08, cz, std(0xd0cec6, 0.4)));
    addWorkerCollider(0, cz, 7.4, 0.9);
    for (const gx of [-2.2, 0, 2.2]) { root.add(boxMesh(0.06, 0.72, 0.06, gx, 1.45, cz - 0.1, metal, false)); }
    addSign(root, b.name === 'Cross County Airfield' ? 'Cross County Airfield' : 'Central Transit Hub', 0, 2.75, -hd + 0.2, 6.2, 0.86, 0, '#17191c', '#e2b35a', b.name === 'Cross County Airfield' ? 'Charter & county services' : 'Buses · Tickets · Timetables');
    addI('ticket_counter', 'Ticket counter', 2.7, -hd + 3.25, 1.95, 'transit_menu');
    // timetable boards
    const lines = b.name === 'Cross County Airfield'
      ? ['#COUNTY AIRFIELD', 'Charter flights — by arrangement', 'Airfield shuttle: on request', 'Baggage limit: 20 kg', 'Runway 09/27 · 1,100 m', '', 'Weather line: 555-0142']
      : ['#CENTRAL TRANSIT', 'Route 1 — Prison Road', 'Route 2 — West End', 'Route 3 — Downtown', 'Route 4 — Dockside', 'Route 5 — Southside Loop', 'Route 6 — County Line', '', 'Buses every 20 minutes'];
    const tt = paperTexture(lines, '#eae3d0', '#2b2822', 512, 512);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.6), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.85 })); board.position.set(-hw + 0.21, 1.75, -1.2); board.rotation.y = Math.PI / 2; root.add(board);
    for (const zz of [-1.2, 1.4, 3.3]) {
      root.add(boxMesh(4.6, 0.1, 0.6, -4.4, 0.5, zz, std(0x7c8085, 0.6, 0.3)));
      root.add(boxMesh(4.6, 0.62, 0.1, -4.4, 0.82, zz + 0.3, std(0x7c8085, 0.6, 0.3)));
      addWorkerCollider(-4.4, zz, 4.6, 0.7);
    }
    root.add(boxMesh(0.7, 2.2, 0.7, 6.9, 1.1, 4.8, std(0x3a4046, 0.6)));
    addWorkerCollider(6.9, 4.8, 0.75, 0.75);
    // queue rail
    for (const qx of [2.2, 4.8]) { root.add(boxMesh(0.07, 1.0, 0.07, qx, 0.5, -hd + 4.2, metal)); root.add(boxMesh(0.07, 1.0, 0.07, qx, 0.5, -hd + 5.2, metal)); }
    root.add(boxMesh(0.05, 0.05, 1.0, 2.2, 0.95, -hd + 4.7, std(0x3d4d5c, 0.8))); root.add(boxMesh(0.05, 0.05, 1.0, 4.8, 0.95, -hd + 4.7, std(0x3d4d5c, 0.8)));
  }

  // ── Pawn shop ──────────────────────────────────────────────────────────
  if (type === 'pawn') {
    const cz = -hd + 2.05;
    root.add(boxMesh(6.6, 1.04, 0.86, 0, 0.52, cz, woodDark));
    root.add(boxMesh(6.8, 0.08, 1.0, 0, 1.08, cz, std(0x3a2f26, 0.5, 0.2)));
    root.add(boxMesh(6.2, 0.5, 0.05, 0, 1.36, cz + 0.32, glassMat, false));
    addWorkerCollider(0, cz, 6.6, 0.9);
    // display items in counter
    for (let i = 0; i < 9; i++) root.add(boxMesh(0.28, 0.14, 0.2, -2.6 + i * 0.65, 1.18, cz, std([0xc6a457, 0x7a8a92, 0x4f5d68, 0x9a5a3a][i % 4], 0.35, 0.6)));
    // back shelves crowded with goods
    root.add(boxMesh(6.6, 2.45, 0.4, 0, 1.32, -hd + 0.45, std(0x3e332a, 0.82)));
    for (let r = 0; r < 3; r++) {
      root.add(boxMesh(6.5, 0.06, 0.5, 0, 0.7 + r * 0.64, -hd + 0.6, woodMat));
      for (let k = 0; k < 11; k++) {
        const col = [0x8a6c3f, 0x4e6474, 0x973f35, 0x666a6e, 0xb2954f, 0x5b6f50][(k + r * 3) % 6];
        root.add(boxMesh(0.3 + (k % 3) * 0.06, 0.3 + ((k + r) % 2) * 0.12, 0.24, -2.9 + k * 0.58, 0.93 + r * 0.64, -hd + 0.6, std(col, 0.7, 0.15)));
      }
    }
    addWorkerCollider(0, -hd + 0.5, 6.6, 0.55);
    // side shelves west wall
    root.add(boxMesh(0.55, 2.2, 4.4, -hw + 0.5, 1.1, 1.2, std(0x5a4a3a, 0.85)));
    for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) root.add(boxMesh(0.32, 0.32, 0.32, -hw + 0.75, 0.5 + r * 0.5, -0.6 + k * 0.58, std([0x8a6c3f, 0x4e6474, 0x973f35, 0x666a6e][(k + r) % 4], 0.75)));
    addWorkerCollider(-hw + 0.55, 1.2, 0.65, 4.5);
    addSign(root, 'Second Chance Pawn', 0, 2.75, -hd + 0.2, 5.2, 0.86, 0, '#1e1a16', '#e2b35a', 'We buy · We sell · No questions');
    addI('pawn_counter', 'Pawn counter', 2.5, -hd + 3.2, 1.9, 'pawn_shop');
  }

  // ── Police station lobby ───────────────────────────────────────────────
  if (type === 'police') {
    const cz = -hd + 2.2;
    root.add(boxMesh(6.4, 1.15, 0.9, -1.4, 0.57, cz, std(0x596169, 0.6, 0.35)));
    root.add(boxMesh(6.65, 0.1, 1.04, -1.4, 1.19, cz, std(0xc6c5be, 0.4)));
    addWorkerCollider(-1.4, cz, 6.4, 0.95);
    for (const gx of [-3.8, -2.1, -0.4, 1.3]) { root.add(boxMesh(0.06, 0.9, 0.06, gx, 1.68, cz - 0.1, metal, false)); root.add(boxMesh(1.55, 0.78, 0.03, gx + 0.85, 1.68, cz - 0.1, glassMat, false)); }
    root.add(boxMesh(6.4, 0.06, 0.06, -1.4, 2.08, cz - 0.1, metal, false));
    addSign(root, 'Metro Police', -1.4, 2.8, -hd + 0.2, 4.8, 0.86, 0, '#142235', '#e4eaef', 'Protect · Serve · Report');
    // public records terminal on counter
    root.add(boxMesh(0.6, 0.42, 0.08, 0.7, 1.45, cz + 0.1, darkMetal)); root.add(boxMesh(0.5, 0.32, 0.02, 0.7, 1.45, cz + 0.15, warmLight(0x7fc6e0, 0.7), false));
    addI('police_terminal', 'Public records terminal', -0.4, -hd + 3.45, 2.0, 'police_records');
    addI('case_board', 'Public notice board', hw - 1.1, -1.0, 2.0, 'case_board');
    // benches along west wall
    for (const zz of [-1.6, 0.8]) {
      root.add(boxMesh(0.65, 0.1, 3.0, -hw + 1.1, 0.5, zz, woodMat));
      root.add(boxMesh(0.1, 0.6, 3.0, -hw + 0.8, 0.82, zz, woodMat));
      for (const lz of [-1.2, 1.2]) root.add(boxMesh(0.55, 0.46, 0.08, -hw + 1.1, 0.25, zz + lz, darkMetal));
      addWorkerCollider(-hw + 1.1, zz, 0.72, 3.1);
    }
    // notice board & flag on east wall
    root.add(boxMesh(0.08, 1.6, 2.6, hw - 0.25, 1.85, -1.0, std(0x8a6a4e, 0.85)));
    for (let i = 0; i < 5; i++) root.add(boxMesh(0.03, 0.45, 0.36, hw - 0.32, 1.9 + (i % 2 ? 0.4 : -0.2), -1.9 + i * 0.44, std(0xe1dccf, 0.9), false));
    root.add(boxMesh(0.05, 1.2, 0.05, hw - 0.7, 1.9, 1.0, darkMetal));
    for (let i = 0; i < 3; i++) root.add(boxMesh(0.04, 0.24, 0.62, hw - 0.7, 2.3 - i * 0.24, 1.0 - 0.33, std(i === 1 ? 0xd9d6cf : 0x27457a, 0.85), false));
    addWorkerCollider(hw - 0.35, 1.0, 0.3, 1.0);

    // ── duty desk on the west side, near the entrance ─────────────────────
    {
      const dx = -4.4, dz = 3.9;
      root.add(boxMesh(2.7, 1.08, 0.86, dx, 0.55, dz, std(0x4f5860, 0.6, 0.35)));
      root.add(boxMesh(2.86, 0.09, 1.02, dx, 1.13, dz, std(0xc6c5be, 0.4)));
      root.add(boxMesh(2.5, 0.6, 0.06, dx, 0.5, dz - 0.46, std(0x3c444b, 0.6, 0.35)));
      // nameplate, service bell, terminal, keyboard and paperwork on the desk top
      root.add(boxMesh(0.66, 0.12, 0.03, dx - 0.9, 1.24, dz + 0.36, std(0xc9aa5a, 0.35, 0.7), false));
      root.add(boxMesh(0.2, 0.07, 0.2, dx + 0.95, 1.21, dz + 0.3, std(0xb9bdc2, 0.3, 0.8), false));
      root.add(boxMesh(0.62, 0.44, 0.08, dx - 0.15, 1.42, dz - 0.14, darkMetal));
      root.add(boxMesh(0.52, 0.34, 0.02, dx - 0.15, 1.42, dz - 0.09, warmLight(0x9fd2e6, 0.7), false));
      root.add(boxMesh(0.5, 0.03, 0.18, dx - 0.15, 1.2, dz + 0.18, std(0x2a2e33, 0.6), false));
      root.add(boxMesh(0.32, 0.02, 0.44, dx + 0.58, 1.19, dz + 0.06, std(0xe1dccf, 0.9), false));
      // swivel chair behind the desk
      root.add(boxMesh(0.58, 0.09, 0.56, dx, 0.5, dz + 0.92, std(0x2c3238, 0.7)));
      root.add(boxMesh(0.56, 0.62, 0.08, dx, 0.86, dz + 1.2, std(0x2c3238, 0.7)));
      root.add(boxMesh(0.1, 0.46, 0.1, dx, 0.24, dz + 0.92, darkMetal));
      addWorkerCollider(dx, dz, 2.8, 0.95);
      addI('police_desk', 'Duty desk', dx, dz - 1.0, 1.8, 'police_desk');
    }

    // ── holding cell in the south-east corner: kick wall, steel bars, bench ──
    {
      const x0 = 3.0, z0 = 2.3, zEnd = hd - 0.1;
      root.add(boxMesh(0.16, 0.42, zEnd - z0, x0, 0.21, (z0 + zEnd) / 2, std(0x6d757d, 0.8)));
      root.add(boxMesh(hw - x0 - 0.05, 0.42, 0.16, (x0 + hw - 0.1) / 2, 0.21, z0, std(0x6d757d, 0.8)));
      root.add(boxMesh(0.14, 0.16, zEnd - z0, x0, 2.74, (z0 + zEnd) / 2, darkMetal, false));
      root.add(boxMesh(hw - x0 - 0.05, 0.16, 0.14, (x0 + hw - 0.1) / 2, 2.74, z0, darkMetal, false));
      // vertical bars on the west face and the north face
      for (let z = z0 + 0.18; z < zEnd - 0.05; z += 0.24) root.add(boxMesh(0.055, 2.3, 0.055, x0, 1.58, z, metal, false));
      for (let x = x0 + 0.22; x < hw - 0.1; x += 0.24) root.add(boxMesh(0.055, 2.3, 0.055, x, 1.58, z0, metal, false));
      // door frame on the west face (the bars stay shut)
      root.add(boxMesh(0.16, 2.9, 0.16, x0, 1.45, 2.86, darkMetal));
      root.add(boxMesh(0.16, 2.9, 0.16, x0, 1.45, 4.66, darkMetal));
      root.add(boxMesh(0.2, 0.16, 1.8, x0, 2.82, 3.76, darkMetal));
      root.add(boxMesh(0.07, 0.26, 0.14, x0 - 0.1, 1.36, 4.5, std(0xc9aa5a, 0.35, 0.7), false));
      // colliders on both bar walls
      addWorkerCollider(x0, (z0 + zEnd) / 2, 0.2, zEnd - z0);
      addWorkerCollider((x0 + hw - 0.1) / 2, z0, hw - x0, 0.2);
      // bench along the east wall inside, a drain and tally marks on the wall
      root.add(boxMesh(0.62, 0.1, 2.6, hw - 0.95, 0.5, 3.85, woodMat));
      root.add(boxMesh(0.1, 0.62, 2.6, hw - 0.62, 0.84, 3.85, woodMat));
      for (const lz of [2.9, 4.8]) root.add(boxMesh(0.52, 0.46, 0.09, hw - 0.95, 0.25, lz, darkMetal));
      addWorkerCollider(hw - 0.9, 3.85, 0.72, 2.7);
      root.add(decalPlane(tallyTexture('#3b3630'), 0.8, 0.8, hw - 0.2, 1.55, 3.3, -Math.PI / 2, 0.9));
      const drain = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), std(0x22262a, 0.6, 0.3)); drain.rotation.x = -Math.PI / 2; drain.position.set(4.6, 0.03, 4.4); root.add(drain);
      // sign over the cell
      addSign(root, 'Holding', x0 - 0.14, 3.04, 3.76, 1.3, 0.36, -Math.PI / 2, '#15171a', '#d7b15e');
      addI('police_holding', 'Holding cell', x0 - 0.85, 3.76, 1.7, 'police_holding');
    }
    // a plant in the corner of the holding cell
    { const pl = createPottedPlant(0.8); pl.position.set(3.7, 0, 4.95); root.add(pl); addWorkerCollider(3.7, 4.95, 0.45, 0.45); }
  }

  // ── Gym ────────────────────────────────────────────────────────────────
  if (type === 'gym') {
    // weight bench
    const bench = new THREE.Group(); bench.position.set(-3.8, 0, 0.4); root.add(bench);
    bench.add(boxMesh(0.58, 0.14, 2.2, 0, 0.52, 0, std(0x3a2e2a, 0.8)));
    for (const zz of [-0.8, 0.8]) bench.add(boxMesh(0.5, 0.5, 0.1, 0, 0.25, zz, darkMetal));
    bench.add(boxMesh(1.95, 0.07, 0.07, 0, 1.28, 0.95, metal));
    for (const xx of [-0.85, 0.85]) { const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 14), std(0x22252a, 0.5, 0.55)); plate.rotation.z = Math.PI / 2; plate.position.set(xx, 1.28, 0.95); bench.add(plate); bench.add(boxMesh(0.07, 0.82, 0.07, xx * 0.05, 0.9, 0.95, darkMetal)); }
    addWorkerCollider(-3.8, 0.4, 0.9, 2.6);
    addI('gym_bench', 'Weight bench', -2.3, 0.8, 2.0, 'workout');
    // dumbbell rack west wall
    root.add(boxMesh(0.65, 0.75, 4.8, -hw + 0.7, 0.5, 0, darkMetal));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) root.add(boxMesh(0.24, 0.2, 0.46, -hw + 0.85, 0.86 + r * 0.45, -1.8 + i * 0.74, std(0x30343a, 0.5, 0.55)));
    addWorkerCollider(-hw + 0.7, 0, 0.72, 4.9);
    // treadmills along north wall
    for (const tx of [-2.4, 0.4]) {
      root.add(boxMesh(0.9, 0.16, 1.85, tx, 0.25, -hd + 1.8, darkMetal));
      root.add(boxMesh(0.1, 1.05, 0.1, tx, 0.78, -hd + 1.0, darkMetal));
      root.add(boxMesh(0.82, 0.1, 0.12, tx, 1.3, -hd + 1.05, metal));
      root.add(boxMesh(0.7, 0.25, 0.05, tx, 1.52, -hd + 1.08, warmLight(0x7fc6e0, 0.7), false));
      addWorkerCollider(tx, -hd + 1.8, 0.95, 1.9);
    }
    // punching bag
    const bag = new THREE.Group(); bag.position.set(5.2, 0, 2.4); root.add(bag);
    bag.add(boxMesh(0.1, 2.9, 0.1, 0, 1.45, -0.85, darkMetal)); bag.add(boxMesh(0.1, 0.1, 1.1, 0, 2.86, -0.4, darkMetal)); bag.add(boxMesh(0.05, 0.55, 0.05, 0, 2.55, 0.05, metal));
    const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 1.25, 12), std(0x7a2e29, 0.75)); bagBody.position.set(0, 1.7, 0.05); bagBody.castShadow = true; bag.add(bagBody);
    addWorkerCollider(5.2, 2.4, 0.6, 1.1);
    addI('gym_bag', 'Punching bag', 3.9, 2.4, 1.9, 'punching_bag');
    // mirror east wall + lockers
    root.add(boxMesh(0.06, 2.1, 5.0, hw - 0.2, 1.65, -1.8, std(0x9fb6c5, 0.08, 0.85)));
    for (let i = 0; i < 4; i++) root.add(boxMesh(0.8, 1.9, 0.6, 2.8 + i * 0.9, 0.95, hd - 0.55, std(0x46586a, 0.6, 0.3)));
    addWorkerCollider(4.2, hd - 0.55, 3.6, 0.65);
    addSign(root, 'Iron & Oak', 0, 2.8, -hd + 0.2, 4.2, 0.82, 0, '#1c1d1f', '#e2b35a', 'Strength · Conditioning');
    // floor mats
    root.add(planeMeshLocal(5.6, 4.0, 0.2, 0.025, 2.4, std(0x3d4548, 0.96)));
  }


  // Hidden stash house: crates of stolen stock, a counter and the dealer who runs it.
  if (type === 'stash') {
    const stash = STASH_BY_BUILDING[b.id];
    const crateMat = std(0x6b543b, 0.92); const crateMat2 = std(0x56432f, 0.92); const tarp = std(0x3c4a45, 0.96);
    // storage racks along the west wall
    for (let i = 0; i < 3; i++) {
      const rz = -hd + 1.3 + i * 2.1;
      root.add(boxMesh(0.75, 0.08, 1.7, -hw + 0.75, 0.75 + i * 0.0, rz, darkMetal, false));
      root.add(boxMesh(0.75, 0.08, 1.7, -hw + 0.75, 1.45, rz, darkMetal, false));
      root.add(boxMesh(0.65, 0.55, 0.7, -hw + 0.75, 1.08, rz - 0.35, crateMat, false));
      root.add(boxMesh(0.6, 0.45, 0.55, -hw + 0.75, 1.75, rz + 0.35, crateMat2, false));
      root.add(boxMesh(0.8, 0.7, 0.9, -hw + 0.9, 0.38, rz + 0.9, crateMat2, false));
    }
    addCollider(colliders, -hw + 0.25, -hw + 1.35, -hd + 0.4, hd - 0.4, { cam: false });
    // covered pallet of stolen goods on the east side
    root.add(boxMesh(1.7, 0.85, 2.2, hw - 1.6, 0.43, 1.2, crateMat, false));
    root.add(boxMesh(1.9, 0.12, 2.4, hw - 1.6, 0.94, 1.2, tarp, false));
    root.add(boxMesh(0.55, 0.35, 0.5, hw - 1.7, 0.3, -2.2, crateMat2, false));
    root.add(boxMesh(0.45, 0.3, 0.45, hw - 1.2, 0.2, -1.5, crateMat2, false));
    addCollider(colliders, hw - 2.55, hw - 0.65, 0.0, 2.4, { cam: false });
    addCollider(colliders, hw - 2.1, hw - 0.9, -2.55, -1.2, { cam: false });
    // counter, cash tin and a shaded lamp
    root.add(boxMesh(3.6, 1.05, 0.6, 0, 0.525, -hd + 2.0, woodDark, false));
    root.add(boxMesh(3.8, 0.07, 0.72, 0, 1.08, -hd + 2.0, woodMat, false));
    root.add(boxMesh(0.34, 0.14, 0.26, 1.05, 1.18, -hd + 2.0, metal, false));
    addCollider(colliders, -1.95, 1.95, -hd + 1.68, -hd + 2.32, { cam: false });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), warmLight(0xffc27a, 3.2)); lamp.position.set(-1.2, 2.35, -hd + 2.0); root.add(lamp);
    root.add(boxMesh(0.03, 0.9, 0.03, -1.2, 2.82, -hd + 2.0, darkMetal, false));
    addSign(root, 'NO CREDIT', 0, 2.72, -hd + 0.2, 3.2, 0.58, 0, '#17120d', '#e0ad48', stash ? `ask for ${stash.dealer}` : 'cash only');
    addI('stash_merchant', 'Deal with the fence', -0.4, -hd + 2.95, 2.5, 'stash_shop', stash?.id ?? '');
    // the dealer stands behind the counter
    const base = NPC_BY_ID['marco'];
    if (base) {
      const rig = createHumanoid(base.appearance, 'coat' as HumanoidStyle, 71 + (stash?.dealer.length ?? 3));
      rig.group.position.set(0.2, 0, -hd + 1.15); rig.group.rotation.y = 0; root.add(rig.group); workers.push(rig);
    }
  }

  // ── Extra room dressing: modeled props from the Enhanced Low Poly library ──
  {
    const placed: { x: number; z: number; r: number }[] = [];
    const fits = (x: number, z: number, r: number): boolean => {
      if (Math.abs(x) + r > hw - 0.18 || Math.abs(z) + r > hd - 0.18) return false;
      if (Math.abs(x) < 1.35 + r && z > hd - 3.5) return false;       // keep the door and exit prompt clear
      for (const c of colliders) if (x + r > c.minX - 0.04 && x - r < c.maxX + 0.04 && z + r > c.minZ - 0.04 && z - r < c.maxZ + 0.04) return false;
      for (const it of interactables) if (Math.hypot(it.pos.x - x, it.pos.z - z) < it.radius + r) return false;
      for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < p.r + r) return false;
      return true;
    };
    const putFloor = (make: () => THREE.Object3D, cands: [number, number, number, number?, boolean?][]): boolean => {
      for (const [x, z, r, yaw = 0, solid = false] of cands) {
        if (!fits(x, z, r)) continue;
        const m = make(); m.position.set(x, 0, z); m.rotation.y = yaw; root.add(m);
        placed.push({ x, z, r });
        if (solid) addCollider(colliders, x - r * 0.82, x + r * 0.82, z - r * 0.82, z + r * 0.82, { cam: false });
        return true;
      }
      return false;
    };
    const putWall = (make: () => THREE.Object3D, side: 'N' | 'S' | 'W' | 'E', along: number[], r: number, y = 1.6): boolean => {
      for (const t of along) {
        const x = side === 'W' ? -hw + 0.1 : side === 'E' ? hw - 0.1 : t;
        const z = side === 'N' ? -hd + 0.1 : side === 'S' ? hd - 0.1 : t;
        const yaw = side === 'N' ? 0 : side === 'S' ? Math.PI : side === 'W' ? Math.PI / 2 : -Math.PI / 2;
        if (side === 'N' && Math.abs(Math.abs(t) - W * 0.3) < 0.95 + r) continue;   // keep the two north windows clear
        if (side === 'S' && Math.abs(t) < 1.5 + r) continue;
        if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r)) continue;
        const m = make(); m.position.set(x, y, z); m.rotation.y = yaw; root.add(m);
        placed.push({ x, z, r });
        return true;
      }
      return false;
    };
    const corners: [number, number][] = [[-hw + 0.75, -hd + 0.75], [hw - 0.75, -hd + 0.75], [-hw + 0.75, hd - 0.9], [hw - 0.75, hd - 0.9]];
    const lamp = (a = 0x3a3f45, b = 0xe8c98a): (() => THREE.Object3D) => () => createFurniturePiece({ model: 'floor_lamp', a, b, c: 0x2a2d31, w: 0.4, d: 0.4 });
    const art = (a: number, b: number, c: number, w = 0.9, d = 0.06): (() => THREE.Object3D) => () => createFurniturePiece({ model: 'wall_art', a, b, c, w, d });
    const plant = (): THREE.Object3D => createFurniturePiece({ model: 'plant_large', a: 0x3f6b45, b: 0x9a5f48, c: 0x33573a, w: 0.6, d: 0.6 });

    if (type === 'house' || type === 'apartment') {
      putFloor(lamp(), corners.map(([x, z]) => [x, z, 0.3, 0, true] as [number, number, number, number, boolean]));
      putWall(art(0x6a4a2e, 0xc9b48a, 0x3f5b6d), 'W', [-hd + 5.2, -hd + 4.0, -hd + 6.4], 0.45, 1.78);
      putWall(art(0x3a3f45, 0xd8cfc0, 0x8a3a32, 0.78), 'E', [-hd + 5.4, -hd + 6.6, -hd + 4.2], 0.4, 1.78);
    }
    if (type === 'clinic') {
      putFloor(() => createGurneyModel(), [[2.9, 3.6, 0.72, 0, true], [-3.8, 3.4, 0.72, 0, true], [0.2, -hd + 1.1, 0.72, 0, true]]);
      putFloor(() => createWheelchairModel(), [[hw - 1.0, hd - 1.0, 0.45, -Math.PI / 2, false], [-hw + 1.1, hd - 1.2, 0.45, Math.PI / 2, false]]);
      putWall(() => createMedCabinetModel(), 'W', [-hd + 4.4, -hd + 5.4, -hd + 3.2], 0.45, 1.62);
      putFloor(() => createEquipmentMesh('first_aid_kit') ?? createStorageToteModel(0xd8e2e0), [[-hw + 1.1, -hd + 0.8, 0.32, 0, false]]);
    }
    if (type === 'police') {
      putFloor(() => createLockerBank(4, 0x44566a, true), [[hw - 0.62, -hd + 2.1, 0.62, -Math.PI / 2, true], [-hw + 0.62, -hd + 2.1, 0.62, Math.PI / 2, true]]);
      putFloor(() => createEvidenceLockerModel(), [[hw - 1.9, -hd + 0.7, 0.5, 0, true], [2.6, hd - 0.78, 0.5, Math.PI, true], [hw - 2.2, hd - 0.8, 0.5, Math.PI, true]]);
      putFloor(() => createWaterCoolerModel(), [[-5.9, -hd + 0.85, 0.38, 0, true], [-5.9, hd - 0.85, 0.38, Math.PI, true], [1.7, -hd + 0.85, 0.38, 0, true]]);
      putWall(() => createWeaponRackModel(), 'W', [-hd + 5.2, -hd + 6.2, 3.2], 0.8, 1.5);
      putWall(() => createRadioProp(), 'E', [-hd + 6.8, -hd + 8.4, 0.2], 0.3, 1.6);
      const rd = createRadioProp(); rd.position.set(-5.25, 1.2, 4.08); rd.rotation.y = 0.4; root.add(rd);
    }
    if (type === 'restaurant' || type === 'bar') {
      putFloor(() => createArcadeModel(0x7a2e2a, 0x3fa8d8), [[hw - 0.6, -hd + 1.4, 0.55, -Math.PI / 2, true], [-hw + 0.6, -hd + 1.4, 0.55, Math.PI / 2, true]]);
      putFloor(lamp(0x2a2d31, 0xffc98a), corners.map(([x, z]) => [x, z, 0.3, 0, true] as [number, number, number, number, boolean]));
      putWall(art(0x4a3626, 0xe8dcc0, 0x8a4a2a, 1.1, 0.06), 'W', [-1.0, 1.2, 3.0, -3.0], 0.6, 1.85);
      putWall(art(0x2c3238, 0xd8cfc0, 0xc9863a, 1.1, 0.06), 'E', [-1.0, 1.2, 3.0, -3.0], 0.6, 1.85);
      putWall(() => createPayphoneModel(), 'S', [-hw + 2.2, hw - 2.2], 0.3, 1.55);
    }
    if (type === 'bank' || type === 'business' || type === 'hotel' || type === 'store' || type === 'pawn' || type === 'transit') {
      putFloor(() => createFurniturePiece({ model: 'file_cabinet', a: 0x5c6670, b: 0x8a9298, c: 0xc9aa5a, w: 0.5, d: 0.6 }), [[hw - 0.55, -hd + 1.2, 0.36, -Math.PI / 2, true], [-hw + 0.55, -hd + 1.2, 0.36, Math.PI / 2, true], [hw - 0.55, hd - 4.0, 0.36, -Math.PI / 2, true], [-hw + 0.55, hd - 4.0, 0.36, Math.PI / 2, true]]);
      putFloor(() => createFurniturePiece({ model: 'bookcase', a: 0x5a4632, b: 0x7a6248, c: 0x2c3238, w: 1.2, d: 0.42 }), [[-hw + 1.4, -hd + 0.55, 0.62, 0, true], [hw - 1.4, -hd + 0.55, 0.62, 0, true], [hw - 0.5, hd - 5.0, 0.62, -Math.PI / 2, true], [-hw + 0.5, hd - 5.0, 0.62, Math.PI / 2, true]]);
      putFloor(() => createWaterCoolerModel(), [[-hw + 1.1, hd - 2.6, 0.38, Math.PI / 2, true], [hw - 1.1, hd - 2.6, 0.38, -Math.PI / 2, true]]);
      putFloor(plant, corners.filter(([x]) => x > 0).concat(corners.filter(([x]) => x < 0)).map(([x, z]) => [x, z, 0.34, 0, true] as [number, number, number, number, boolean]));
      putWall(art(0x4a3626, 0xd8cfc0, 0x3f5b6d, 1.0, 0.06), 'W', [-1.4, 1.4, 3.4, -3.4], 0.55, 1.85);
      putWall(art(0x2c3238, 0xe2d8c4, 0x8a3a32, 0.85, 0.06), 'E', [-1.4, 1.4, 3.4, -3.4], 0.5, 1.85);
    }
    if (type === 'gas' || type === 'garage' || type === 'dealership' || type === 'gym' || type === 'stash' || type === 'clothing') {
      putFloor(() => createVendingMachineModel(0x8a2f2a), [[hw - 0.62, -hd + 4.6, 0.55, -Math.PI / 2, true], [-hw + 0.62, -hd + 4.6, 0.55, Math.PI / 2, true], [hw - 0.62, hd - 4.6, 0.55, -Math.PI / 2, true]]);
      putFloor(() => createWorkbenchModel(), [[-hw + 0.75, -hd + 3.2, 0.7, Math.PI / 2, true], [hw - 0.75, hd - 4.2, 0.7, -Math.PI / 2, true], [-hw + 0.75, hd - 4.2, 0.7, Math.PI / 2, true]]);
      putFloor(() => createDuffelBagModel(0x3a4450), [[hw - 0.8, -hd + 1.0, 0.35, 0.4, false], [-hw + 0.8, hd - 1.4, 0.35, -0.3, false]]);
      putWall(() => createPayphoneModel(), 'S', [-hw + 2.0, hw - 2.0], 0.3, 1.55);
    }
  }

  // Player storage: a trunk in a home or apartment the player holds, shelves in a business the player runs.
  const homeProp = (type === 'apartment' || type === 'house') ? state.properties.find((p) => p.buildingId === b.id) : undefined;
  const bizHere = state.businesses.find((x) => x.buildingId === b.id);
  if (homeProp) {
    const sx = -hw + 0.85, sz = hd - 0.95;
    root.add(boxMesh(1.0, 0.5, 0.6, sx, 0.3, sz, std(0x4f4034, 0.85)));
    root.add(boxMesh(1.06, 0.08, 0.66, sx, 0.59, sz, std(0x6a5847, 0.8)));
    root.add(boxMesh(0.16, 0.1, 0.03, sx, 0.46, sz - 0.32, metal, false));
    addCollider(colliders, sx - 0.52, sx + 0.52, sz - 0.35, sz + 0.35, { cam: false });
    addI('home_storage', 'Storage trunk', sx + 0.3, sz - 0.95, 1.8, 'storage', 'prop:' + homeProp.id);
  }
  if (bizHere) {
    const sx = -hw + 0.95, sz = hd - 0.95;
    root.add(boxMesh(1.3, 1.9, 0.7, sx, 0.95, sz, std(0x3f4a52, 0.7, 0.3)));
    for (let k = 0; k < 3; k++) root.add(boxMesh(1.18, 0.05, 0.6, sx, 0.5 + k * 0.48, sz, std(0x2c343a, 0.6, 0.4)));
    addCollider(colliders, sx - 0.68, sx + 0.68, sz - 0.38, sz + 0.38, { cam: false });
    addI('biz_storage', 'Storage shelves', sx + 0.6, sz - 0.95, 1.8, 'storage', 'biz:' + bizHere.id);
  }

  // Ceiling camera for every monitored premises (city network, interior view).
  const premise = PREMISE_BY_BUILDING[b.id];
  if (premise && premise.int) {
    const camModel = makeCameraModel(true);
    camModel.position.set(-hw + 0.65, H - 0.5, -hd + 0.65); camModel.rotation.y = Math.PI * 0.75;
    camModel.userData.noMerge = true; root.add(camModel);
  }

  return {
    root, colliders, interactables, lamps, workers, buildingId: b.id, type,
    bounds: { minX: -hw + 0.45, maxX: hw - 0.45, minZ: -hd + 0.45, maxZ: hd - 0.45 },
  };
}

function planeMeshLocal(w: number, d: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}
