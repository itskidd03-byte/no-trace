import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  addCollider, addSign, boxMesh, planeMat, std, mergeStatic, NavGrid, facadeMaterial, type Collider, type Interactable, type LampDef, type ModeData, type WorldCallbacks,
} from './worldkit';
import {
  asphaltTexture, concreteTexture, facadeTexture, grassTexture, sidewalkTexture, signTexture, woodTexture, metalTexture, roofTexture, chainlinkTexture, glowTexture, paperTexture,
} from './textures';
import {
  graffitiTexture, stainTexture, decalPlane, createHydrant, createNewsBox, createPlanter, createTrafficLight, createStaticCar, createCone,
  createUtilityPoleModel, createParkingMeterModel, createMailboxModel, createVendingMachineModel, createPayphoneModel, createTentModel,
  createPalletModel, createCrateStackModel, createBarricadeModel, createBollardModel, createGuardBoothModel,
} from './props';
import { createVehicleMesh, type VehicleModelKind } from './vehicleModel';
import { BLOCK_X, BLOCK_Z, BUS_STOPS, BUILDING_BY_ID, CITY_BOUNDS, CITY_BUILDINGS, PARKS } from './data';
import type { BuildingDef } from './types';
import type { FacadeZone } from './textures';
import { MONITORED_PREMISES, makeCameraModel } from './cameras';
import { createGlbBuildingMesh, glbBuildingFor } from './glbModels';

export interface CityWorld {
  data: ModeData;
  dealershipSpots: { x: number; z: number; yaw: number }[];
  parkedSpots: { x: number; z: number; yaw: number; kind: 'sedan' | 'pickup' | 'van' | 'sports' | 'motorcycle'; color: string }[];
  listingSigns: Record<string, THREE.Object3D>;
  /** Materials whose emissiveIntensity the game raises at night (lit windows). */
  nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[];
  /** Road materials and puddles for rain wetness. */
  weather: { roadMats: THREE.MeshStandardMaterial[]; puddleMat: THREE.MeshStandardMaterial; puddleMesh: THREE.Object3D };
}

export function buildCity(cb: WorldCallbacks): CityWorld {
  const root = new THREE.Group(); root.name = 'city';
  const colliders: Collider[] = [];
  const interactables: Interactable[] = [];
  const lamps: LampDef[] = [];
  const listingSigns: Record<string, THREE.Object3D> = {};
  const roadMats: THREE.MeshStandardMaterial[] = [];
  const nightMats: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  // All static, never-toggled geometry is collected here and collapsed into a few meshes at the end.
  const staticRoot = new THREE.Group(); staticRoot.name = 'city-static';
  // Lit window panes: dark glass by day, warm glow at night (intensity is driven by the game loop).
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x243541, roughness: 0.35, metalness: 0.2, emissive: 0xffc36b, emissiveIntensity: 0.02 });
  nightMats.push({ mat: glowMat, day: 0.02, night: 1.65 });
  const seeded = (n: number): number => { const v = Math.sin(n) * 43758.5453; return v - Math.floor(v); };
  // Small deterministic generator for street props scattered across the map.
  let scatterState = 20261;
  const scatter = (): number => { scatterState = (scatterState * 1664525 + 1013904223) >>> 0; return scatterState / 4294967296; };

  const addI = (id: string, label: string, x: number, z: number, radius: number, action: string, data?: string): void => {
    interactables.push({ id, label, pos: new THREE.Vector3(x, 1.1, z), radius, action: () => cb.action(action, data) });
  };

  // ── Base ground, countryside, roads ────────────────────────────────────
  const ground = planeMat(0x93a37d, grassTexture(2), 90, 70, 1);
  root.add(planeMesh(760, 560, 190, -0.08, 0, ground));
  // distant low hills
  const hillMat = std(0x6d8069, 1);
  for (const [hx, hz, hr, hh] of [[-150, -230, 130, 46], [60, -260, 150, 40], [460, -210, 140, 52], [520, 80, 120, 38], [470, 260, 160, 44], [120, 290, 150, 36], [-130, 220, 130, 34]] as [number, number, number, number][]) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 9, 1, true), hillMat);
    hill.position.set(hx, hh / 2 - 6, hz); staticRoot.add(hill);
  }

  const asphaltV = planeMat(0xffffff, asphaltTexture(4), 2, 54, 0.96);
  const asphaltH = planeMat(0xffffff, asphaltTexture(8), 46, 2, 0.96);
  const roadXs = [120, 172, 224, 276, 328, 380];
  const roadZs = [-156, -104, -52, 0, 52, 104, 156];
  const asphaltEntry = planeMat(0xffffff, asphaltTexture(12), 9, 2, 0.96);
  roadMats.push(asphaltV, asphaltH, asphaltEntry);
  for (const rx of roadXs) root.add(planeMesh(12, 340, rx, 0.005, 0, asphaltV));
  for (const rz of roadZs) root.add(planeMesh(282, 12, 249, 0.006, rz, asphaltH));
  root.add(planeMesh(68, 10, 87, 0.007, 0, asphaltEntry));

  // dashed centre lines (instanced)
  const dashGeo = new THREE.PlaneGeometry(0.16, 2.3);
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xcda94b, roughness: 0.8 });
  const dashes: { x: number; z: number; rot: number }[] = [];
  for (const rx of roadXs) for (let z = -160; z <= 160; z += 6.5) dashes.push({ x: rx, z, rot: 0 });
  for (const rz of roadZs) for (let x = 114; x <= 386; x += 6.5) dashes.push({ x, z: rz, rot: Math.PI / 2 });
  for (let x = 60; x <= 114; x += 6.5) dashes.push({ x, z: 0, rot: Math.PI / 2 });
  const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashes.length);
  const dm = new THREE.Object3D();
  dashes.forEach((d, i) => { dm.position.set(d.x, 0.03, d.z); dm.rotation.set(-Math.PI / 2, 0, d.rot); dm.updateMatrix(); dashMesh.setMatrixAt(i, dm.matrix); });
  dashMesh.instanceMatrix.needsUpdate = true; root.add(dashMesh);

  // crosswalks at city-centre junctions
  const cwGeo = new THREE.PlaneGeometry(0.45, 3.6);
  const cwMat = new THREE.MeshStandardMaterial({ color: 0xd7d5cc, roughness: 0.85 });
  const cwPos: { x: number; z: number; rot: number }[] = [];
  for (const rx of [224, 276]) for (const rz of [0, 52, -52]) {
    for (let k = -2; k <= 2; k++) { cwPos.push({ x: rx + k * 1.0, z: rz - 7.5, rot: 0 }); cwPos.push({ x: rx + k * 1.0, z: rz + 7.5, rot: 0 }); cwPos.push({ x: rx - 7.5, z: rz + k * 1.0, rot: Math.PI / 2 }); cwPos.push({ x: rx + 7.5, z: rz + k * 1.0, rot: Math.PI / 2 }); }
  }
  const cwMesh = new THREE.InstancedMesh(cwGeo, cwMat, cwPos.length);
  cwPos.forEach((d, i) => { dm.position.set(d.x, 0.032, d.z); dm.rotation.set(-Math.PI / 2, 0, d.rot); dm.updateMatrix(); cwMesh.setMatrixAt(i, dm.matrix); });
  cwMesh.instanceMatrix.needsUpdate = true; root.add(cwMesh);

  // block pads
  const padMat = planeMat(0xffffff, sidewalkTexture(), 9, 9, 0.9);
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
    const isPark = c === 0 && r === 2;
    if (isPark) continue;
    staticRoot.add(planeMesh(44, 44, BLOCK_X[c], 0.022, BLOCK_Z[r], padMat));
  }
  // park grass pads
  staticRoot.add(planeMesh(40, 40, 146, 0.026, -26, planeMat(0x8fa37f, grassTexture(7), 7, 7, 1)));
  staticRoot.add(planeMesh(15, 30, 261.5, 0.04, 78, planeMat(0x8fa37f, grassTexture(9), 3, 5, 1)));

  // ── Trees (instanced) ──────────────────────────────────────────────────
  const treeSpots: [number, number, number][] = [];
  const treeBlocked = (x: number, z: number): boolean => {
    for (const b of CITY_BUILDINGS) {
      if (x > b.x - b.w / 2 - 2.2 && x < b.x + b.w / 2 + 2.2 && z > b.z - b.d / 2 - 2.2 && z < b.z + b.d / 2 + 2.2) return true;
    }
    return false;
  };
  const addTreeSpot = (x: number, z: number, s = 1): void => {
    if (treeBlocked(x, z)) return;
    treeSpots.push([x, z, s]);
    addCollider(colliders, x - 0.32, x + 0.32, z - 0.32, z + 0.32, { cam: true, tag: 'tree' });
  };
  // street trees in block forecourts
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
    if (c === 0 && r === 2) continue;
    const cx = BLOCK_X[c], cz = BLOCK_Z[r];
    addTreeSpot(cx - 14.5, cz + 16.8, 0.8 + ((c + r) % 3) * 0.1);
    addTreeSpot(cx + 14.5, cz + 16.8, 0.82 + ((c * 2 + r) % 3) * 0.1);
  }
  // Alder Park trees
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.4;
    const rad = 14.5 + (i % 3) * 1.1;
    const x = 146 + Math.cos(a) * rad, z = -26 + Math.sin(a) * rad * 0.86;
    if (Math.abs(x - 146) < 3 || Math.abs(z + 26) < 3) continue;
    addTreeSpot(x, z, 0.95 + (i % 3) * 0.14);
  }
  addTreeSpot(261.5, 66, 0.9); addTreeSpot(258, 88, 0.86); addTreeSpot(265, 80, 0.95);
  // countryside trees around prison road & county line
  for (let i = 0; i < 22; i++) {
    const x = 64 + ((i * 37) % 48);
    const z = (i % 2 ? 1 : -1) * (12 + ((i * 13) % 34));
    addTreeSpot(x, z, 0.95 + (i % 4) * 0.12);
  }
  for (let i = 0; i < 30; i++) {
    const x = 120 + ((i * 71) % 270);
    const z = (i % 2 ? 1 : -1) * (160 + ((i * 17) % 24));
    addTreeSpot(x, z, 1.1 + (i % 4) * 0.14);
  }
  {
    const roundSpots = treeSpots.filter(([x, z]) => !(x < 115 || Math.abs(z) > 150));
    const pineSpots = treeSpots.filter(([x, z]) => (x < 115 || Math.abs(z) > 150));
    const o = new THREE.Object3D();
    // broadleaf trees: root flare, tapered trunk, five canopy lobes in two greens
    if (roundSpots.length) {
      const bark = std(0x594031, 0.95);
      const levels = [[4.45, 0, 0, 1.95], [3.75, 0.95, 0.35, 1.45], [3.9, -0.85, -0.45, 1.5], [5.2, 0.1, -0.2, 1.35], [5.7, -0.25, 0.3, 0.9]] as [number, number, number, number][];
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 3.3, 7), bark, roundSpots.length);
      const roots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.36, 0.5, 0.42, 7), bark, roundSpots.length);
      const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0x466b3e, 0.94), roundSpots.length * levels.length);
      const leaves2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std(0x577c4a, 0.94), roundSpots.length * levels.length);
      let li = 0;
      roundSpots.forEach(([x, z, s], i) => {
        o.rotation.set(0, (i * 1.7) % 6.28, 0);
        o.position.set(x, 1.95 * s, z); o.scale.set(s, s, s); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
        o.position.set(x, 0.2 * s, z); o.updateMatrix(); roots.setMatrixAt(i, o.matrix);
        for (const [ly, lx, lz, lr] of levels) {
          o.position.set(x + lx * s, ly * s, z + lz * s); o.rotation.set(i * 0.3, i * 0.9 + li, 0); o.scale.set(lr * s, lr * s * 0.86, lr * s); o.updateMatrix();
          (li % 2 ? leaves2 : leaves).setMatrixAt(li, o.matrix); li++;
        }
      });
      trunks.instanceMatrix.needsUpdate = true; roots.instanceMatrix.needsUpdate = true; leaves.instanceMatrix.needsUpdate = true; leaves2.instanceMatrix.needsUpdate = true;
      trunks.castShadow = true; roots.castShadow = true; leaves.castShadow = true; leaves2.castShadow = true;
      root.add(trunks, roots, leaves, leaves2);
    }
    // conifers for the countryside: tapered trunk with four stacked cone tiers
    if (pineSpots.length) {
      const bark = std(0x513a2d, 0.95);
      const tiers = [[3.1, 1.75, 2.6], [4.45, 1.35, 2.3], [5.7, 0.95, 2.0], [6.8, 0.55, 1.6]] as [number, number, number][];
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.3, 3.6, 7), bark, pineSpots.length);
      const coneA = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), std(0x3a5a3a, 0.94), pineSpots.length * tiers.length);
      const coneB = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), std(0x466a41, 0.94), pineSpots.length * tiers.length);
      let ti = 0;
      pineSpots.forEach(([x, z, s], i) => {
        o.rotation.set(0, (i * 2.1) % 6.28, 0); o.position.set(x, 1.8 * s, z); o.scale.set(s, s, s); o.updateMatrix(); trunks.setMatrixAt(i, o.matrix);
        for (const [ty, tr, th] of tiers) {
          o.position.set(x, ty * s, z); o.rotation.set(0, i + ti * 0.8, 0); o.scale.set(tr * s, th * s, tr * s); o.updateMatrix();
          (ti % 2 ? coneB : coneA).setMatrixAt(ti, o.matrix); ti++;
        }
      });
      trunks.instanceMatrix.needsUpdate = true; coneA.instanceMatrix.needsUpdate = true; coneB.instanceMatrix.needsUpdate = true;
      trunks.castShadow = true; coneA.castShadow = true; coneB.castShadow = true;
      root.add(trunks, coneA, coneB);
    }
  }

  // ── Street lamps (instanced visual + light pool definitions) ───────────
  const lampPositions: [number, number][] = [];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
    const cx = BLOCK_X[c], cz = BLOCK_Z[r];
    lampPositions.push([cx - 17.6, cz + 18.5]);
    if ((c + r) % 2 === 0) lampPositions.push([cx + 17.6, cz + 18.5]);
  }
  // extra lamps along roads, bus stops and prison road
  for (let x = 66; x <= 112; x += 23) lampPositions.push([x, 6.3]);
  for (const s of BUS_STOPS) lampPositions.push([s.x + 2.2, s.z < 0 ? s.z - 1.6 : s.z + 1.6]);
  {
    const poleMat = std(0x2f3439, 0.55, 0.55);
    const n = lampPositions.length;
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.12, 5.0, 7), poleMat, n);
    const bases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.3, 0.42, 8), poleMat, n);
    const collars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.26, 8), poleMat, n);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1.4, 0.09, 0.11), poleMat, n);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.68, 0.16, 0.32), poleMat, n);
    const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.54, 0.2, 0.24), poleMat, n);
    const lensMat = new THREE.MeshStandardMaterial({ color: 0xffe3b0, emissive: 0xffc878, emissiveIntensity: 1.9, roughness: 0.4 });
    const lenses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.05, 0.22), lensMat, n);
    const o = new THREE.Object3D();
    lampPositions.forEach(([x, z], i) => {
      o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      o.position.set(x, 2.5, z); o.updateMatrix(); poles.setMatrixAt(i, o.matrix);
      o.position.set(x, 0.21, z); o.updateMatrix(); bases.setMatrixAt(i, o.matrix);
      o.position.set(x, 4.98, z); o.updateMatrix(); collars.setMatrixAt(i, o.matrix);
      o.position.set(x + 0.61, 5.06, z); o.rotation.z = 0.05; o.updateMatrix(); arms.setMatrixAt(i, o.matrix);
      o.rotation.z = 0; o.position.set(x + 1.12, 5.04, z); o.updateMatrix(); heads.setMatrixAt(i, o.matrix);
      o.position.set(x + 1.12, 5.2, z); o.updateMatrix(); tops.setMatrixAt(i, o.matrix);
      o.position.set(x + 1.12, 4.95, z); o.updateMatrix(); lenses.setMatrixAt(i, o.matrix);
    });
    for (const m of [poles, bases, collars, arms, heads, tops, lenses]) m.instanceMatrix.needsUpdate = true;
    poles.castShadow = true; bases.castShadow = true; collars.castShadow = true; arms.castShadow = true; heads.castShadow = true; tops.castShadow = true;
    root.add(poles, bases, collars, arms, heads, tops, lenses);
    for (const [x, z] of lampPositions) lamps.push({ x: x + 1.1, y: 5.0, z, color: 0xffd39a, intensity: 24, distance: 22 });
  }

  // ── Buildings ──────────────────────────────────────────────────────────
  const listingMat = (text: string, sub: string): THREE.MeshStandardMaterial => {
    const tex = signTexture(text, '#e9e2d0', '#7e2c22', sub);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, side: THREE.DoubleSide });
  };
  const darkDoor = std(0x1b2025, 0.45, 0.35);
  const handleMat = std(0xc9aa5a, 0.3, 0.75);
  const roofMatBase = (color: number, w: number, d: number): THREE.MeshStandardMaterial => {
    const key = `${color}:${w}:${d}`;
    let m = roofMatCache.get(key);
    if (!m) { m = planeMat(color, roofTexture(), w / 5, d / 5, 0.96); roofMatCache.set(key, m); }
    return m;
  };
  for (const b of CITY_BUILDINGS) {
    const g = new THREE.Group(); staticRoot.add(g);
    const frontZ = b.z + b.d / 2;
    const fZone = b.zone as FacadeZone;
    const isHouse = b.kind === 'house' || b.zone === 'rural';
    // Real GLB building model when it is loaded; otherwise the built-in procedural exterior.
    const glbId = glbBuildingFor(b.kind, b.zone, b.h, (b.seed ?? 0) + b.x * 0.37 + b.z * 0.53);
    const glbMesh = glbId ? createGlbBuildingMesh(glbId, b.w, b.h, b.d, b.color) : null;
    if (glbMesh) {
      glbMesh.position.set(b.x, 0, b.z); g.add(glbMesh);
      addCollider(colliders, b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, { tag: 'building', id: 'bld_' + b.id });
    } else {
    // body
    const bodyMat = facadeMaterial(fZone, b.color, b.w, b.h);
    const body = boxMesh(b.w, b.h, b.d, b.x, 0.15 + b.h / 2, b.z, bodyMat, true, true);
    g.add(body);
    addCollider(colliders, b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, { tag: 'building', id: 'bld_' + b.id });
    // plinth, cornice, floor bands, corner pilasters and downpipes
    const trimMat = std(new THREE.Color(b.color).multiplyScalar(0.72).getHex(), 0.88);
    const lightTrim = std(new THREE.Color(b.color).lerp(new THREE.Color(0xffffff), 0.18).getHex(), 0.85);
    g.add(boxMesh(b.w + 0.36, 0.55, b.d + 0.36, b.x, 0.42, b.z, std(new THREE.Color(b.color).multiplyScalar(0.62).getHex(), 0.9), false));
    g.add(boxMesh(b.w + 0.6, 0.34, b.d + 0.6, b.x, 0.15 + b.h - 0.17, b.z, trimMat, false));
    g.add(boxMesh(b.w + 0.2, 0.14, b.d + 0.2, b.x, 0.15 + b.h - 0.43, b.z, lightTrim, false));
    if (b.h >= 11) {
      for (let yy = 0.15 + 4.2; yy < 0.15 + b.h - 1.2; yy += 4.2) g.add(boxMesh(b.w + 0.16, 0.2, b.d + 0.16, b.x, yy, b.z, trimMat, false));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(boxMesh(0.42, b.h, 0.42, b.x + sx * (b.w / 2 - 0.05), 0.15 + b.h / 2, b.z + sz * (b.d / 2 - 0.05), trimMat, false));
    }
    for (const sx of [-1, 1]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, b.h - 0.3, 6), std(0x3a3f45, 0.6, 0.4));
      pipe.position.set(b.x + sx * (b.w / 2 + 0.12), 0.15 + (b.h - 0.3) / 2, frontZ + 0.1); g.add(pipe);
    }
    // roof
    if (isHouse && b.kind !== 'apartment') {
      const roofH = 2.5;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4), std(b.roofColor, 0.9));
      roof.rotation.y = Math.PI / 4; roof.scale.set(b.w * 0.76, roofH, b.d * 0.76); roof.position.set(b.x, 0.15 + b.h + roofH / 2 - 0.08, b.z);
      roof.castShadow = true; g.add(roof);
      // chimney
      g.add(boxMesh(0.7, 1.7, 0.7, b.x + b.w * 0.26, 0.15 + b.h + 1.3, b.z - b.d * 0.16, std(0x5b3f35, 0.9)));
    } else {
      const roof = boxMesh(b.w + 0.5, 0.3, b.d + 0.5, b.x, 0.15 + b.h + 0.15, b.z, roofMatBase(b.roofColor, b.w, b.d), true, true);
      g.add(roof);
      const parapetMat = std(new THREE.Color(b.color).multiplyScalar(0.72).getHex(), 0.9);
      const py = 0.15 + b.h + 0.42;
      g.add(boxMesh(b.w + 0.5, 0.42, 0.28, b.x, py, b.z + b.d / 2 + 0.1, parapetMat, false));
      g.add(boxMesh(b.w + 0.5, 0.42, 0.28, b.x, py, b.z - b.d / 2 - 0.1, parapetMat, false));
      g.add(boxMesh(0.28, 0.42, b.d + 0.5, b.x - b.w / 2 - 0.1, py, b.z, parapetMat, false));
      g.add(boxMesh(0.28, 0.42, b.d + 0.5, b.x + b.w / 2 + 0.1, py, b.z, parapetMat, false));
      // rooftop machines
      const acMat = std(0x6d757b, 0.6, 0.4);
      const nAC = b.h > 14 ? 3 : 1;
      for (let i = 0; i < nAC; i++) {
        const ax = b.x - b.w / 4 + i * (b.w / 3.2), az = b.z - b.d / 4 + (i % 2) * (b.d / 3);
        g.add(boxMesh(1.8, 1.0, 1.6, ax, 0.15 + b.h + 0.8, az, acMat));
        g.add(boxMesh(1.9, 0.12, 1.7, ax, 0.15 + b.h + 1.32, az, std(0x3a4147, 0.6, 0.4)));
      }
      if (b.h >= 16 && b.h < 30) {
        // rooftop water tank on a steel cradle
        const tx = b.x + b.w * 0.28, tz = b.z - b.d * 0.2;
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 1.8, 12), std(0x6b5a48, 0.85)); tank.position.set(tx, 0.15 + b.h + 1.55, tz); tank.castShadow = true; g.add(tank);
        const capR = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.5, 12), std(0x4c4034, 0.85)); capR.position.set(tx, 0.15 + b.h + 2.7, tz); g.add(capR);
        for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]] as [number, number][]) g.add(boxMesh(0.1, 0.5, 0.1, tx + dx, 0.15 + b.h + 0.4, tz + dz, std(0x3a3f45, 0.6, 0.4), false));
      }
      if (b.h >= 30) {
        g.add(boxMesh(2.8, 3.0, 2.8, b.x, 0.15 + b.h + 1.8, b.z, std(b.roofColor, 0.85)));
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 8, 6), std(0x9aa0a6, 0.4, 0.7)); mast.position.set(b.x, 0.15 + b.h + 7.0, b.z); g.add(mast);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshStandardMaterial({ color: 0xff5a48, emissive: 0xff2a1a, emissiveIntensity: 2.4 })); beacon.position.set(b.x, 0.15 + b.h + 11.1, b.z); g.add(beacon);
      }
      if (b.zone === 'industrial') {
        for (let i = 0; i < 2; i++) {
          const vx = b.x - b.w * 0.24 + i * b.w * 0.48;
          const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 1.6, 8), std(0x7d858b, 0.55, 0.5)); vent.position.set(vx, 0.15 + b.h + 1.2, b.z + b.d * 0.2); vent.castShadow = true; g.add(vent);
        }
      }
    }
    // house front: shuttered windows and flower boxes
    if (isHouse && b.kind !== 'apartment') {
      for (const sx of [-1, 1]) {
        const wx = b.x + sx * (b.w * 0.3);
        g.add(boxMesh(1.15, 1.3, 0.12, wx, 1.75, frontZ + 0.06, std(0x2a333c, 0.3, 0.35), false));
        g.add(boxMesh(0.07, 1.3, 0.1, wx, 1.75, frontZ + 0.09, std(0xd8d2c4, 0.8), false));
        g.add(boxMesh(1.15, 0.07, 0.1, wx, 1.75, frontZ + 0.09, std(0xd8d2c4, 0.8), false));
        g.add(boxMesh(1.32, 0.09, 0.18, wx, 1.06, frontZ + 0.1, std(0xd8d2c4, 0.8), false));
        for (const ssx of [-1, 1]) g.add(boxMesh(0.3, 1.32, 0.07, wx + ssx * 0.75, 1.75, frontZ + 0.08, std(new THREE.Color(b.color).multiplyScalar(0.55).getHex(), 0.85), false));
        g.add(boxMesh(1.2, 0.24, 0.3, wx, 0.98, frontZ + 0.2, std(0x5b6e4b, 0.92), false));
        g.add(boxMesh(1.06, 0.13, 0.24, wx, 1.13, frontZ + 0.2, std(0x9a5a52, 0.9), false));
      }
    }
    }
    // entrance door & frame
    const doorW = b.enterable ? 2.0 : 1.7;
    g.add(boxMesh(doorW + 0.35, 2.7, 0.16, b.x, 0.15 + 1.35, frontZ + 0.07, std(0x2c3238, 0.6, 0.3), false));
    g.add(boxMesh(doorW, 2.45, 0.12, b.x, 0.15 + 1.23, frontZ + 0.12, darkDoor, false));
    g.add(boxMesh(0.08, 0.42, 0.08, b.x + doorW / 2 - 0.28, 1.35, frontZ + 0.2, handleMat, false));
    if (b.enterable) g.add(boxMesh(doorW - 0.5, 0.6, 0.04, b.x, 1.95, frontZ + 0.2, std(0x8fa7b5, 0.15, 0.5, null, { emissive: 0x2b3d48, emissiveIntensity: 0.4 }), false));
    // step
    g.add(boxMesh(3.4, 0.14, 1.5, b.x, 0.08, frontZ + 0.85, std(0xa6a39a, 0.9), false));
    // awning / canopy
    const accentCol = new THREE.Color(b.signColor || '#e2a548');
    const awnCol = new THREE.Color().copy(accentCol).multiplyScalar(0.62).getHex();
    const awnW = Math.min(b.w * 0.62, 6.4);
    g.add(boxMesh(awnW, 0.18, 1.45, b.x, 0.15 + 2.82, frontZ + 0.62, std(awnCol, 0.82)));
    g.add(boxMesh(awnW + 0.06, 0.16, 0.09, b.x, 0.15 + 2.68, frontZ + 1.32, std(awnCol, 0.82), false));
    if (isHouse && b.kind !== 'apartment') {
      // porch posts, beam and deck under the awning
      for (const sx of [-1, 1]) g.add(boxMesh(0.16, 2.66, 0.16, b.x + sx * (awnW / 2 - 0.16), 0.15 + 1.33, frontZ + 1.24, std(0xd8d2c4, 0.8)));
      g.add(boxMesh(awnW - 0.1, 0.12, 0.12, b.x, 0.15 + 2.58, frontZ + 1.24, std(0xd8d2c4, 0.8), false));
      g.add(boxMesh(awnW + 0.4, 0.12, 1.9, b.x, 0.18, frontZ + 1.0, std(0x9a8b76, 0.9), false));
    }
    // wall sconces beside the door
    for (const sx of [-1, 1]) {
      g.add(boxMesh(0.14, 0.22, 0.1, b.x + sx * (doorW / 2 + 0.42), 2.15, frontZ + 0.09, std(0x2c3238, 0.6, 0.3), false));
      g.add(boxMesh(0.1, 0.14, 0.06, b.x + sx * (doorW / 2 + 0.42), 2.15, frontZ + 0.15, std(0xffd9a0, 0.4, 0.1, null, { emissive: 0xffc878, emissiveIntensity: 1.4 }), false));
    }
    // main sign
    const signY = b.h >= 16 ? 4.55 : 0.15 + 3.42;
    const signW = Math.min(b.w * 0.76, 7.8), signH = Math.min(1.25, signW * 0.155);
    const bg = b.zone === 'residential' || b.zone === 'rural' ? '#22201c' : '#15181b';
    g.add(boxMesh(signW + 0.26, signH + 0.18, 0.12, b.x, signY, frontZ + 0.08, std(0x181b1f, 0.7, 0.3), false));
    addSign(g, b.name, b.x, signY, frontZ + 0.16, signW, signH, 0, bg, b.signColor || '#e2b35a', b.enterable ? (b.enterable ? b.kind.toUpperCase() : '') : '');
    // listing sign
    if (b.price || b.rent || b.businessLot) {
      const lg = new THREE.Group(); lg.position.set(b.x + 2.75, 1.95, frontZ + 0.2); root.add(lg);
      const text = b.price ? 'FOR SALE' : b.rent ? 'FOR RENT' : 'FOR LEASE';
      const sub = b.price ? `$${b.price.toLocaleString()}` : b.rent ? `$${b.rent} / week` : `$${b.businessRent} / week`;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), listingMat(text, sub)); lg.add(plane);
      const stick = boxMesh(0.07, 1.75, 0.07, 0, -1.25, -0.03, std(0x4c3c2d, 0.85)); lg.add(stick);
      mergeStatic(lg);
      listingSigns[b.id] = lg;
    }
    // lit windows aligned with the window grid of the facade texture (glow material rises at night)
    if (!glbMesh) {
      const nx = Math.max(1, Math.round(b.w / 5)), ny = Math.max(1, Math.round(b.h / 5));
      const tw = b.w / nx, th = b.h / ny;
      const cols = fZone === 'downtown' ? [0.1875, 0.5, 0.8125] : fZone === 'industrial' ? [0.19, 0.496, 0.8] : fZone === 'rural' ? [0.3125, 0.742] : [0.266, 0.734];
      const rows = fZone === 'downtown' ? [0.274, 0.742] : fZone === 'industrial' ? [0.69] : fZone === 'rural' ? [0.54] : fZone === 'residential' ? [0.578] : [0.398];
      const pw = fZone === 'downtown' || fZone === 'residential' ? 0.266 : fZone === 'industrial' ? 0.226 : fZone === 'rural' ? 0.25 : 0.406;
      const phh = fZone === 'downtown' ? 0.376 : fZone === 'industrial' ? 0.18 : fZone === 'rural' ? 0.36 : fZone === 'residential' ? 0.39 : 0.468;
      const seedBase = (b.seed ?? 0) + b.x * 0.137 + b.z * 0.291 + b.w * 0.073;
      const frontHouse = isHouse && b.kind !== 'apartment';
      let k = 0;
      for (let j = 0; j < ny; j++) for (const fy of rows) for (const fx of cols) for (let tx = 0; tx < nx; tx++) {
        k++;
        const py = 0.15 + (j + fy) * th;
        const px = b.x - b.w / 2 + (tx + fx) * tw;
        // front facade: low rows stay dark behind the awning and sign band; houses keep their own 3D windows
        if (!frontHouse && py > 3.75 && seeded(seedBase + k * 3.71) < 0.44) g.add(boxMesh(pw * tw, phh * th, 0.05, px, py, frontZ + 0.03, glowMat, false, false));
        // side facades: the facade texture tiles across the depth on the side faces
        const sw = pw * (b.d / nx), sz = b.z - b.d / 2 + (tx + fx) * (b.d / nx);
        for (const sx of [-1, 1]) if (seeded(seedBase + 900 + k * 2.13 + sx * 17.3) < 0.3) g.add(boxMesh(0.05, phh * th, sw, b.x + sx * (b.w / 2 + 0.03), py, sz, glowMat, false, false));
      }
      // houses: light the two real shuttered windows on the front
      if (frontHouse) for (const sx of [-1, 1]) if (seeded(seedBase + 77 + sx * 9.1) < 0.55) g.add(boxMesh(1.0, 1.15, 0.03, b.x + sx * (b.w * 0.3), 1.75, frontZ + 0.105, glowMat, false, false));
    }
    // security camera over the entrance for monitored premises
    const premise = MONITORED_PREMISES.find((p) => p.buildingId === b.id);
    if (premise) {
      const camModel = makeCameraModel(true);
      camModel.position.set(premise.ext.x, 3.05, premise.ext.z); camModel.rotation.y = premise.ext.yaw;
      g.add(camModel);
    }
    // door interaction
    const ix = b.x, iz = frontZ + 1.5;
    if (b.enterable) addI('door_' + b.id, 'Enter ' + b.name, ix, iz, 2.0, 'enter_building', b.id);
    else addI('door_' + b.id, 'Door — ' + b.name, ix, iz, 1.8, 'generic_door', b.id);
    if (b.enterable) lamps.push({ x: b.x, y: 2.9, z: frontZ + 1.3, color: 0xffd39a, intensity: 16, distance: 13 });
  }

  // ── Parks ──────────────────────────────────────────────────────────────
  const pathMat = planeMat(0xbcb6a6, sidewalkTexture(), 3, 12, 0.92);
  staticRoot.add(planeMesh(40, 3.4, 146, 0.05, -26, planeMat(0xbcb6a6, sidewalkTexture(), 12, 2, 0.92)));
  staticRoot.add(planeMesh(3.4, 40, 146, 0.052, -26, pathMat));
  // pond
  const pond = new THREE.Mesh(new THREE.CircleGeometry(4.3, 26), std(0x355a73, 0.08, 0.55)); pond.rotation.x = -Math.PI / 2; pond.position.set(153.4, 0.056, -32.6); root.add(pond);
  const pondRim = new THREE.Mesh(new THREE.RingGeometry(4.3, 4.75, 26), std(0x8f8b7f, 0.9)); pondRim.rotation.x = -Math.PI / 2; pondRim.position.set(153.4, 0.058, -32.6); staticRoot.add(pondRim);
  addCollider(colliders, 149.6, 157.2, -36.4, -28.8, { cam: false, tag: 'pond' });
  // flower beds
  for (const [fx, fz, col] of [[139.5, -18.5, 0xb26052], [140.2, -33.5, 0xc49a4a], [152, -18.5, 0xb27a9c], [260, 72, 0xbd6a55], [263, 74, 0xc7a24d], [260, 84, 0xb27a9c]] as [number, number, number][]) {
    staticRoot.add(boxMesh(2.2, 0.22, 0.9, fx, 0.14, fz, std(0x6d7b5c, 0.95), false));
    staticRoot.add(boxMesh(2.0, 0.16, 0.72, fx, 0.3, fz, std(col, 0.9), false));
  }
  const addBench = (x: number, z: number, rot: number, label: string): void => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; staticRoot.add(g);
    const wMat = woodTextureStrap(); const iron = std(0x2f3438, 0.6, 0.4);
    // cast-iron side frames with legs, armrests and back supports
    for (const xx of [-0.88, 0.88]) {
      g.add(boxMesh(0.08, 0.46, 0.07, xx, 0.23, -0.2, iron));
      g.add(boxMesh(0.08, 0.46, 0.07, xx, 0.23, 0.22, iron));
      g.add(boxMesh(0.09, 0.07, 0.66, xx, 0.46, 0.02, iron));
      g.add(boxMesh(0.08, 0.58, 0.08, xx, 0.72, 0.28, iron));
      g.add(boxMesh(0.09, 0.06, 0.46, xx, 0.98, 0.04, iron));
      g.add(boxMesh(0.07, 0.28, 0.06, xx, 0.83, -0.16, iron));
      g.add(boxMesh(0.1, 0.06, 0.66, xx, 0.02, 0.02, iron));
    }
    // seat slats (5) and back slats (4)
    for (let i = 0; i < 5; i++) g.add(boxMesh(2.0, 0.055, 0.1, 0, 0.52, -0.21 + i * 0.105, wMat));
    for (let i = 0; i < 4; i++) g.add(boxMesh(2.0, 0.1, 0.05, 0, 0.62 + i * 0.105, 0.25 + i * 0.014, wMat));
    const halfX = Math.abs(Math.cos(rot)) > 0.5 ? 1.05 : 0.35, halfZ = Math.abs(Math.cos(rot)) > 0.5 ? 0.4 : 1.05;
    addCollider(colliders, x - halfX, x + halfX, z - halfZ, z + halfZ, { cam: false, tag: 'bench' });
    addI('bench_' + label, 'Park bench', x, z, 1.9, 'rest_bench');
    lamps.push({ x, y: 2.4, z, color: 0xffd39a, intensity: 8, distance: 9 });
  };
  addBench(146, -15.6, Math.PI, 'p1'); addBench(139.2, -26, Math.PI / 2, 'p2'); addBench(146, -36.4, 0, 'p3'); addBench(160.2, -22.8, -Math.PI / 2, 'p4');
  addBench(259.2, 69.5, Math.PI / 2, 's1'); addBench(263.8, 86.5, -Math.PI / 2, 's2');
  // park entrance arch (Alder Park, facing the road)
  {
    const ax = 146, az = -7.4;
    for (const xx of [-2.2, 2.2]) { staticRoot.add(boxMesh(0.25, 3.1, 0.25, ax + xx, 1.55, az, std(0x3e3a34, 0.8))); addCollider(colliders, ax + xx - 0.18, ax + xx + 0.18, az - 0.18, az + 0.18, { cam: false }); }
    addSign(staticRoot, 'Alder Park', ax, 3.1, az, 4.4, 0.8, 0, '#1e2a1f', '#e2c98a');
  }

  // ── Bus stops ──────────────────────────────────────────────────────────
  for (const s of BUS_STOPS) {
    const g = new THREE.Group(); g.position.set(s.x, 0, s.z); staticRoot.add(g);
    g.add(planeMesh(3.6, 2.6, 0, 0.035, 0, std(0xa7a39a, 0.9)));
    const shelterSteel = std(0x3a4148, 0.55, 0.5);
    g.add(boxMesh(3.05, 0.14, 1.95, -0.1, 2.58, 0, std(0x343a40, 0.6, 0.35)));
    g.add(boxMesh(3.1, 0.1, 0.08, -0.1, 2.48, 0.95, shelterSteel, false));
    g.add(boxMesh(3.1, 0.1, 0.08, -0.1, 2.48, -0.95, shelterSteel, false));
    for (const [px, pz] of [[-1.35, 0.72], [-1.35, -0.72], [1.15, -0.72]] as [number, number][]) {
      g.add(boxMesh(0.1, 2.55, 0.1, px, 1.27, pz, shelterSteel));
      addCollider(colliders, s.x + px - 0.1, s.x + px + 0.1, s.z + pz - 0.1, s.z + pz + 0.1, { cam: false });
    }
    g.add(boxMesh(2.55, 1.9, 0.05, -0.1, 1.5, 0.7, std(0x6c8a99, 0.15, 0.4, null, { transparent: true, opacity: 0.4 }), false));
    g.add(boxMesh(2.55, 0.08, 0.08, -0.1, 2.42, 0.7, shelterSteel, false));
    g.add(boxMesh(2.55, 0.08, 0.08, -0.1, 0.58, 0.7, shelterSteel, false));
    // slatted bench with a backrest
    for (let i = 0; i < 4; i++) g.add(boxMesh(2.2, 0.05, 0.1, -0.1, 0.5, 0.08 + i * 0.105, woodTextureStrap()));
    for (let i = 0; i < 2; i++) g.add(boxMesh(2.2, 0.11, 0.04, -0.1, 0.7 + i * 0.15, 0.68, woodTextureStrap()));
    for (const xx of [-1.0, 0.8]) { g.add(boxMesh(0.08, 0.46, 0.05, xx, 0.25, 0.1, std(0x2f3438, 0.6, 0.4))); g.add(boxMesh(0.08, 0.46, 0.05, xx, 0.25, 0.42, std(0x2f3438, 0.6, 0.4))); g.add(boxMesh(0.07, 0.52, 0.05, xx, 0.72, 0.68, std(0x2f3438, 0.6, 0.4))); }
    addCollider(colliders, s.x - 1.25, s.x + 1.05, s.z + 0.0, s.z + 0.5, { cam: false });
    // bus sign pole
    g.add(boxMesh(0.07, 2.7, 0.07, 1.5, 1.35, -0.4, std(0x4c5359, 0.55, 0.5)));
    const busTex = signTexture('Bus', '#e4ae42', '#1a1a1c', '');
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.62), new THREE.MeshStandardMaterial({ map: busTex, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: busTex, emissiveIntensity: 0.18 }));
    bp.position.set(1.5, 2.45, -0.36); g.add(bp);
    addI('bus_' + s.id, 'Bus stop — ' + s.name, s.x, s.z - 0.1, 2.7, 'bus_stop', s.id);
  }

  // ── Fuel Stop 24 forecourt pumps ─────────────────────────────────────
  {
    const pumpZ = -6.2;
    for (const px of [341.2, 346.2]) {
      staticRoot.add(boxMesh(1.0, 0.22, 2.6, px, 0.11, pumpZ, std(0x8f8b7f, 0.92)));
      const pump = new THREE.Group(); pump.position.set(px, 0, pumpZ); staticRoot.add(pump);
      pump.add(boxMesh(0.72, 1.55, 0.5, 0, 0.98, 0, std(0xd8d2c4, 0.55, 0.25)));
      pump.add(boxMesh(0.76, 0.34, 0.54, 0, 1.8, 0, std(0xd8574b, 0.5, 0.3)));
      pump.add(boxMesh(0.44, 0.3, 0.03, 0, 1.22, 0.26, std(0x1b232a, 0.3, 0.2, null, { emissive: 0x2c5a3a, emissiveIntensity: 0.6 }), false));
      pump.add(boxMesh(0.52, 0.2, 0.03, 0, 1.55, 0.26, std(0xe0b437, 0.5, 0.2, null, { emissive: 0x6e5312, emissiveIntensity: 0.4 }), false));
      // hose, holster and nozzle on the side
      const hoseCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.37, 1.6, 0.02), new THREE.Vector3(0.62, 1.25, 0.1), new THREE.Vector3(0.62, 0.6, 0.12), new THREE.Vector3(0.44, 0.74, 0.06),
      ]);
      const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.035, 6), std(0x16181a, 0.7)); hose.castShadow = true; pump.add(hose);
      pump.add(boxMesh(0.07, 0.22, 0.07, 0.37, 1.02, 0.05, std(0x16181a, 0.7)));
      pump.add(boxMesh(0.12, 0.26, 0.11, 0.43, 0.82, 0.06, std(0xc8463c, 0.5, 0.3)));
      addCollider(colliders, px - 0.42, px + 0.42, pumpZ - 0.32, pumpZ + 0.32, { cam: false, tag: 'pump' });
    }
    staticRoot.add(boxMesh(7.4, 0.16, 3.4, 343.7, 5.4, pumpZ, std(0x30373d, 0.7)));
    for (const [px, pz] of [[340.2, pumpZ - 1.35], [347.2, pumpZ - 1.35], [340.2, pumpZ + 1.35], [347.2, pumpZ + 1.35]] as [number, number][]) {
      staticRoot.add(boxMesh(0.18, 5.4, 0.18, px, 2.7, pz, std(0x555c62, 0.6, 0.4)));
    }
    addI('fuel_pump', 'Fuel pump', 343.7, pumpZ, 4.0, 'fuel_pump');
    lamps.push({ x: 343.7, y: 5.0, z: pumpZ, color: 0xfff0d2, intensity: 22, distance: 18 });
  }

  // ── Airfield runway & parked aircraft ──────────────────────────────────
  {
    const runwayMat = planeMat(0xffffff, asphaltTexture(14), 16, 2, 0.96);
    roadMats.push(runwayMat);
    root.add(planeMesh(120, 10, 255, 0.03, 166.5, runwayMat));
    for (let x = 200; x <= 310; x += 9) staticRoot.add(boxMesh(3.6, 0.02, 0.22, x, 0.05, 166.5, std(0xd8d5c8, 0.8), false));
    for (const xx of [205, 305]) for (let k = -2; k <= 2; k++) staticRoot.add(boxMesh(0.55, 0.02, 1.0, xx + k * 1.1, 0.05, 166.5, std(0xd8d5c8, 0.8), false));
    // small charter plane
    const p = new THREE.Group(); p.position.set(272, 0, 166.5); p.rotation.y = Math.PI + 0.12; staticRoot.add(p);
    const white = std(0xe6e3dc, 0.45, 0.25); const stripe = std(0x9a3a2e, 0.5, 0.2);
    const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 8.2, 10), white); fus.rotation.x = Math.PI / 2; fus.position.y = 2.0; fus.castShadow = true; p.add(fus);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.4, 10), white); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.0, 4.8); p.add(nose);
    p.add(boxMesh(10.6, 0.16, 1.7, 0, 2.05, 0.5, white));
    p.add(boxMesh(3.4, 0.12, 0.95, 0, 2.3, 3.5, stripe));
    p.add(boxMesh(0.14, 1.9, 1.3, 0, 3.0, -3.6, white));
    p.add(boxMesh(3.4, 0.12, 0.8, 0, 2.4, -3.75, white));
    p.add(boxMesh(0.8, 0.55, 0.05, 0, 2.25, 4.05, std(0x22313b, 0.12, 0.6)));
    // cabin windows, winglets and a tail stripe
    for (let i = 0; i < 6; i++) for (const sx of [-1, 1]) p.add(boxMesh(0.03, 0.24, 0.36, sx * 0.58, 2.24, 2.5 - i * 0.74, std(0x22313b, 0.12, 0.6), false));
    for (const sx of [-1, 1]) {
      p.add(boxMesh(0.62, 0.06, 0.95, sx * 5.18, 2.13, 0.5, white));
      const winglet = boxMesh(0.08, 0.5, 0.72, sx * 5.26, 2.44, 0.22, stripe); winglet.rotation.z = sx * 0.16; p.add(winglet);
    }
    p.add(boxMesh(0.16, 0.5, 0.06, 0, 3.0, -3.62, stripe));
    // wheels
    for (const [wx, wz] of [[-1.1, 0.4], [1.1, 0.4], [0, -2.8]] as [number, number][]) {
      const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10), std(0x16181a, 0.7)); wm.rotation.z = Math.PI / 2; wm.position.set(wx, 1.55, wz); p.add(wm);
      p.add(boxMesh(0.08, 0.55, 0.08, wx, 1.55, wz, std(0x555b60, 0.5, 0.5)));
    }
    p.add(boxMesh(0.05, 0.8, 0.05, 0, 2.9, -2.9, stripe));
    // windsock
    const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 6), std(0x9aa0a6, 0.5, 0.5)); sockPole.position.set(198, 2.2, 160.8); staticRoot.add(sockPole);
    const sock = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.7, 8, 1, true), std(0xe07a30, 0.85, 0, null, { side: THREE.DoubleSide })); sock.rotation.z = Math.PI / 2; sock.position.set(199.0, 4.25, 160.8); staticRoot.add(sock);
    // crop fields on the county line
    staticRoot.add(planeMesh(34, 12, 160, 0.03, 170, planeMat(0xc6aa5f, undefined, 1, 1, 0.95)));
    staticRoot.add(planeMesh(28, 10, 206, 0.03, 172, planeMat(0x7f9a63, undefined, 1, 1, 0.95)));
    staticRoot.add(planeMesh(24, 11, 300, 0.03, 171, planeMat(0xb99c5b, undefined, 1, 1, 0.95)));
    for (let i = 0; i < 7; i++) { staticRoot.add(boxMesh(32, 0.05, 0.28, 160, 0.07, 165.0 + i * 1.65, std(0xa58a47, 0.95), false)); staticRoot.add(boxMesh(26, 0.05, 0.25, 206, 0.07, 167.6 + i * 1.45, std(0x678453, 0.95), false)); }
    // farm fence posts along the county road
    for (let x = 118; x <= 384; x += 8) { staticRoot.add(boxMesh(0.14, 1.15, 0.14, x, 0.55, 162.2, std(0x6a5742, 0.9), false)); }
    staticRoot.add(boxMesh(266, 0.07, 0.07, 251, 0.95, 162.2, std(0x6a5742, 0.9), false));
    staticRoot.add(boxMesh(266, 0.07, 0.07, 251, 0.55, 162.2, std(0x6a5742, 0.9), false));
  }

  // Parked cars (also used below to keep curbs clear of parking spots).
  const parkedSpots: CityWorld['parkedSpots'] = [
    { x: 138, z: 4.4, yaw: Math.PI / 2, kind: 'sedan', color: '#7a2e2a' },
    { x: 158, z: -4.4, yaw: -Math.PI / 2, kind: 'van', color: '#d4d2cb' },
    { x: 196, z: 4.4, yaw: Math.PI / 2, kind: 'pickup', color: '#3f5b6d' },
    { x: 300, z: -4.4, yaw: -Math.PI / 2, kind: 'sedan', color: '#b7b9b5' },
    { x: 352, z: 4.4, yaw: Math.PI / 2, kind: 'sports', color: '#9b2d2c' },
    { x: 176.4, z: -72, yaw: Math.PI, kind: 'pickup', color: '#59624e' },
    { x: 323.6, z: -118, yaw: 0, kind: 'van', color: '#7f858c' },
    { x: 272.4, z: 70, yaw: Math.PI, kind: 'sedan', color: '#4a4f57' },
    { x: 330.6, z: 88, yaw: 0, kind: 'motorcycle', color: '#2e2f33' },
    { x: 163.6, z: 116, yaw: 0, kind: 'sedan', color: '#8e6a2b' },
  ];

  // ── Street detail: curbs, manholes, drain grates, asphalt patches ──────
  // All of this goes into staticRoot, so it costs no extra draw calls.
  {
    const curbMat = std(0x9d9a92, 0.9);
    const curbW = 0.34, curbOff = 4.17;   // sidewalk pads cover the road plane beyond 4 m from the road centre
    // Cuts in the curb runs where a parked car would touch the curb.
    const cuts: { alongX: boolean; line: number; a: number; b: number }[] = [];
    for (const p of parkedSpots) {
      for (const rz of roadZs) for (const sz of [-1, 1]) if (Math.abs(p.z - (rz + sz * curbOff)) < 1.2) cuts.push({ alongX: true, line: rz + sz * curbOff, a: p.x - 2.9, b: p.x + 2.9 });
      for (const rx of roadXs) for (const sx of [-1, 1]) if (Math.abs(p.x - (rx + sx * curbOff)) < 1.2) cuts.push({ alongX: false, line: rx + sx * curbOff, a: p.z - 2.9, b: p.z + 2.9 });
    }
    const addRun = (alongX: boolean, line: number, a0: number, b0: number): void => {
      let segs: [number, number][] = [[a0, b0]];
      for (const c of cuts) {
        if (c.alongX !== alongX || Math.abs(c.line - line) > 0.02) continue;
        const next: [number, number][] = [];
        for (const [s, e] of segs) {
          if (c.b <= s || c.a >= e) { next.push([s, e]); continue; }
          if (c.a > s + 0.4) next.push([s, c.a]);
          if (c.b < e - 0.4) next.push([c.b, e]);
        }
        segs = next;
      }
      for (const [s, e] of segs) {
        if (e - s < 0.6) continue;
        if (alongX) staticRoot.add(boxMesh(e - s, 0.14, curbW, (s + e) / 2, 0.065, line, curbMat, false));
        else staticRoot.add(boxMesh(curbW, 0.14, e - s, line, 0.065, (s + e) / 2, curbMat, false));
      }
    };
    // vertical roads: curbs on block sides, between consecutive cross roads
    for (const rx of roadXs) for (const sx of [-1, 1]) {
      if (!BLOCK_X.includes(rx + sx * 26)) continue;
      for (let k = 0; k < roadZs.length - 1; k++) addRun(false, rx + sx * curbOff, roadZs[k] + 4.0, roadZs[k + 1] - 4.0);
    }
    // horizontal roads
    for (const rz of roadZs) for (const sz of [-1, 1]) {
      if (!BLOCK_Z.includes(rz + sz * 26)) continue;
      for (let k = 0; k < roadXs.length - 1; k++) addRun(true, rz + sz * curbOff, roadXs[k] + 4.0, roadXs[k + 1] - 4.0);
    }
    // manholes
    const iron = std(0x2b2d30, 0.6, 0.45);
    const manholeGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.02, 12);
    for (const [mx, mz] of [[150, -2.4], [214, 2.2], [262, -2.3], [302, 2.4], [352, -2.2], [150, 50.2], [244, 53.6], [322, 50.4], [136, -50], [238, -53.4], [318, -50.2], [174.2, 30], [222.4, -78], [274.2, 92], [326.2, -26]] as [number, number][]) {
      const m = new THREE.Mesh(manholeGeo, iron); m.position.set(mx, 0.03, mz); m.receiveShadow = true; staticRoot.add(m);
    }
    // drain grates tucked against the curbs
    const grate = std(0x1f2124, 0.7, 0.3);
    for (const [gx, gz, horiz] of [[160, 3.4, true], [236, 3.4, true], [292, -3.4, true], [344, 3.4, true], [156, 48.6, true], [284, 55.4, true], [146, -55.4, true], [240, -48.6, true], [166.7, 38, false], [229.3, -64, false], [333.4, 70, false]] as [number, number, boolean][]) {
      staticRoot.add(boxMesh(horiz ? 0.55 : 0.32, 0.03, horiz ? 0.32 : 0.55, gx, 0.02, gz, grate, false));
    }
    // asphalt repair patches
    const patchMat = std(0x24272b, 0.96);
    for (const [px, pz, pw, pd] of [[148, 1.4, 3.4, 1.4], [208, -1.3, 4.0, 1.6], [258, 1.6, 2.8, 1.3], [306, -1.5, 3.4, 1.5], [358, 1.2, 2.8, 1.3], [244, 49.8, 3.8, 1.5], [150, -50.2, 3.0, 1.4], [288, 54.0, 2.6, 1.3], [170.4, 62, 1.4, 3.2], [226.2, -22, 1.4, 3.4], [278.4, 36, 1.4, 3.0], [330.4, -36, 1.5, 3.0]] as [number, number, number, number][]) {
      staticRoot.add(planeMesh(pw, pd, px, 0.028, pz, patchMat, false));
    }
  }

  // ── Grass tufts in the parks (one instanced mesh) ───────────────────────
  {
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0x4f7a43, roughness: 0.95 });
    const tufts: { x: number; y: number; z: number; s: number; r: number }[] = [];
    const addTufts = (cx: number, cz: number, hw: number, hd: number, baseY: number, count: number, keepOut: (x: number, z: number) => boolean): void => {
      let placed = 0, tries = 0;
      while (placed < count && tries++ < count * 14) {
        const x = cx + (scatter() * 2 - 1) * hw, z = cz + (scatter() * 2 - 1) * hd;
        if (keepOut(x, z)) continue;
        tufts.push({ x, y: baseY + 0.12, z, s: 0.75 + scatter() * 0.8, r: scatter() * Math.PI * 2 });
        placed++;
      }
    };
    // Alder Park: keep the cross paths, pond, flower beds and benches clear
    const beds = [[139.5, -18.5], [140.2, -33.5], [152, -18.5], [260, 72], [263, 74], [260, 84]];
    addTufts(146, -26, 18.6, 17.6, 0.03, 210, (x, z) => Math.abs(x - 146) < 2.4 || Math.abs(z + 26) < 2.2 || Math.hypot(x - 153.4, z + 32.6) < 5.5 || beds.some(([bx, bz]) => Math.abs(x - bx) < 1.5 && Math.abs(z - bz) < 0.9));
    addTufts(261.5, 78, 6.6, 13.6, 0.048, 110, (x, z) => Math.abs(x - 261.5) < 2.1 || beds.some(([bx, bz]) => Math.abs(x - bx) < 1.5 && Math.abs(z - bz) < 0.9));
    const tuftMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.28, 4), tuftMat, tufts.length);
    const to = new THREE.Object3D();
    tufts.forEach((t, i) => { to.position.set(t.x, t.y, t.z); to.rotation.set(0, t.r, 0); to.scale.set(t.s, t.s, t.s); to.updateMatrix(); tuftMesh.setMatrixAt(i, to.matrix); });
    tuftMesh.instanceMatrix.needsUpdate = true;
    tuftMesh.castShadow = false; tuftMesh.receiveShadow = false; tuftMesh.name = 'grass-tufts';
    root.add(tuftMesh);
  }

  // ── Street dressing: sidewalk furniture, cables, neon, decals, parked cars ──
  // Every piece is a plain mesh added to staticRoot, so the city palette merge
  // keeps the whole dressing at a handful of draw calls.
  {
    // things to keep clear of: doors, bus stops, lamps, trees, benches, parked cars, forecourt
    const keepOut: { x: number; z: number; r: number }[] = [];
    for (const b of CITY_BUILDINGS) keepOut.push({ x: b.x, z: b.z + b.d / 2 + 1.5, r: 3.6 });
    for (const s of BUS_STOPS) keepOut.push({ x: s.x, z: s.z, r: 3.6 });
    for (const [lx, lz] of lampPositions) keepOut.push({ x: lx, z: lz, r: 1.0 });
    for (const [tx, tz] of treeSpots) keepOut.push({ x: tx, z: tz, r: 1.3 });
    for (const p of parkedSpots) keepOut.push({ x: p.x, z: p.z, r: 3.6 });
    for (const [bx_, bz_] of [[146, -15.6], [139.2, -26], [146, -36.4], [160.2, -22.8], [259.2, 69.5], [263.8, 86.5], [343.7, -6.2]] as [number, number][]) keepOut.push({ x: bx_, z: bz_, r: 2.4 });
    const freeSpot = (x: number, z: number, r = 0.6): boolean => {
      for (const k of keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r + r) return false;
      for (const b of CITY_BUILDINGS) if (x > b.x - b.w / 2 - 1.0 && x < b.x + b.w / 2 + 1.0 && z > b.z - b.d / 2 - 1.0 && z < b.z + b.d / 2 + 1.0) return false;
      for (const rx of roadXs) if (Math.abs(x - rx) < 5.6) return false;
      for (const rz of roadZs) if (Math.abs(z - rz) < 5.6) return false;
      if (Math.abs(z) < 5.6 && x > 56 && x < 118) return false;
      return true;
    };
    const placeProp = (model: THREE.Object3D, x: number, z: number, rot = 0, colR = 0.42): boolean => {
      if (!freeSpot(x, z, colR)) return false;
      model.position.set(x, 0.03, z); model.rotation.y = rot; staticRoot.add(model);
      addCollider(colliders, x - colR, x + colR, z - colR, z + colR, { cam: false, tag: 'street_prop' });
      keepOut.push({ x, z, r: colR + 0.9 });
      return true;
    };

    // ── sidewalk furniture along the block edges (by zone) ──
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
      const cx = BLOCK_X[c], cz = BLOCK_Z[r];
      const zone = c >= 2 && c <= 3 && r >= 2 && r <= 3 ? 'downtown' : c <= 1 ? 'industrial' : r <= 1 || r >= 5 ? 'rural' : 'commercial';
      // candidate slots: the four pad edges, one metre in from the curb
      const slots: [number, number, number][] = [];
      for (const t of [-15, -6, 4, 13]) {
        slots.push([cx + t, cz - 21.0, 0], [cx + t, cz + 21.0, Math.PI]);
        slots.push([cx - 21.0, cz + t, Math.PI / 2], [cx + 21.0, cz + t, -Math.PI / 2]);
      }
      for (const [sx, sz, rot] of slots) {
        const roll = scatter();
        if (roll > (zone === 'downtown' ? 0.62 : 0.46)) continue;
        const pick = scatter();
        if (pick < 0.2) placeProp(createHydrant(), sx, sz, scatter() * 6.28);
        else if (pick < 0.4) placeProp(createNewsBox([0x2d5578, 0x7a2e2a, 0x3f6b4a, 0x8a6a2b][Math.floor(scatter() * 4) % 4]), sx, sz, rot);
        else if (pick < 0.58 && zone !== 'industrial') { const p = createPlanter(); p.scale.setScalar(0.72); placeProp(p, sx, sz, 0, 0.58); }
        else if (pick < 0.72 && zone !== 'downtown') placeProp(createCone(), sx, sz, scatter() * 6.28, 0.22);
        else if (pick < 0.86) {
          // low concrete bin with a dark lid slot
          const bin = new THREE.Group();
          staticRoot.add(bin);
          const g = new THREE.Group(); g.position.set(sx, 0.03, sz); g.rotation.y = rot; bin.add(g);
          g.add(boxMesh(0.72, 0.86, 0.62, 0, 0.43, 0, std(0x4c565c, 0.6, 0.3)));
          g.add(boxMesh(0.78, 0.09, 0.68, 0, 0.9, 0, std(0x2a3035, 0.55, 0.35)));
          g.add(boxMesh(0.5, 0.16, 0.03, 0, 0.66, 0.32, std(0x1b1f22, 0.7)));
          mergeStatic(g);
          if (!freeSpot(sx, sz, 0.42)) { bin.remove(g); } else { addCollider(colliders, sx - 0.4, sx + 0.4, sz - 0.4, sz + 0.4, { cam: false, tag: 'street_prop' }); keepOut.push({ x: sx, z: sz, r: 1.3 }); }
        } else {
          // short wooden bench (visual only, no interaction)
          const g = new THREE.Group(); g.position.set(sx, 0.03, sz); g.rotation.y = rot; staticRoot.add(g);
          const iron = std(0x2f3438, 0.6, 0.4), wood = std(0x8a6a45, 0.88);
          for (const xx of [-0.7, 0.7]) { g.add(boxMesh(0.07, 0.44, 0.54, xx, 0.22, 0, iron)); g.add(boxMesh(0.07, 0.52, 0.07, xx, 0.7, 0.26, iron)); }
          for (let i = 0; i < 4; i++) g.add(boxMesh(1.62, 0.055, 0.11, 0, 0.48, -0.2 + i * 0.12, wood));
          for (let i = 0; i < 3; i++) g.add(boxMesh(1.62, 0.11, 0.05, 0, 0.63 + i * 0.13, 0.27, wood));
          if (freeSpot(sx, sz, 0.9)) { addCollider(colliders, sx - 0.86, sx + 0.86, sz - 0.4, sz + 0.4, { cam: false, tag: 'street_prop' }); keepOut.push({ x: sx, z: sz, r: 1.8 }); } else g.removeFromParent();
        }
      }
    }

    // ── traffic lights at the core junctions ──
    for (const [bx_, bz_, sx, sz] of [
      [250, -26, -1, 1], [250, 26, -1, -1], [302, 26, 1, -1], [302, -26, 1, 1], [198, 26, -1, -1], [354, 26, 1, -1],
    ] as [number, number, number, number][]) {
      const x = bx_ + sx * 21.0, z = bz_ + sz * 21.0;
      if (!freeSpot(x, z, 0.4)) continue;
      const tl = createTrafficLight(); tl.scale.setScalar(0.92);
      tl.position.set(x, 0.03, z); tl.rotation.y = sx > 0 ? (sz > 0 ? Math.PI : Math.PI / 2) : (sz > 0 ? -Math.PI / 2 : 0);
      staticRoot.add(tl);
      addCollider(colliders, x - 0.24, x + 0.24, z - 0.24, z + 0.24, { cam: false, tag: 'street_prop' });
    }

    // ── overhead cables between street lamp poles (sagging tubes, one dark material) ──
    {
      const cableMat = std(0x1d2024, 0.7, 0.2);
      const addCable = (x1: number, z1: number, x2: number, z2: number, y = 5.5, sag = 1.05): void => {
        const p0 = new THREE.Vector3(x1, y, z1), p2 = new THREE.Vector3(x2, y, z2);
        const mid = p0.clone().add(p2).multiplyScalar(0.5); mid.y -= sag;
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, mid, p2), 12, 0.03, 4, false), cableMat);
        tube.castShadow = false; staticRoot.add(tube);
      };
      for (const c of [1, 2, 3]) for (let r = 0; r < 5; r++) {
        addCable(BLOCK_X[c] - 17.6, BLOCK_Z[r] + 18.5, BLOCK_X[c] - 17.6, BLOCK_Z[r + 1] + 18.5);
      }
      // a pair of spans crossing the park edge and the market street
      addCable(146 - 17.6, -26 + 18.5, 146 - 17.6, 26 + 18.5, 5.6, 1.4);
    }

    // ── neon: shared glow strips under downtown awnings and a few vertical blade signs ──
    const neonMats = [
      new THREE.MeshStandardMaterial({ color: 0xff6fb5, emissive: 0xff3d9a, emissiveIntensity: 0.4, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0x6fe4ff, emissive: 0x2fc4ef, emissiveIntensity: 0.4, roughness: 0.4 }),
      new THREE.MeshStandardMaterial({ color: 0xffd06a, emissive: 0xffb02e, emissiveIntensity: 0.4, roughness: 0.4 }),
    ];
    for (const m of neonMats) nightMats.push({ mat: m, day: 0.34, night: 2.5 });
    const neonCols = ['#ff4fa8', '#45d6ff', '#ffc04a'];
    let bladeCount = 0;
    CITY_BUILDINGS.forEach((b, bi) => {
      const frontZ = b.z + b.d / 2;
      const isHouse = b.kind === 'house' || b.zone === 'rural' || b.kind === 'apartment';
      if (isHouse) return;
      const commercial = b.zone === 'downtown' || b.zone === 'commercial' || b.zone === 'industrial';
      if (commercial && (bi % 2 === 0)) {
        const awnW = Math.min(b.w * 0.62, 6.4);
        staticRoot.add(boxMesh(awnW - 0.3, 0.07, 0.06, b.x, 0.15 + 2.63, frontZ + 1.345, neonMats[bi % 3], false));
      }
      if ((b.zone === 'downtown' || (b.zone === 'commercial' && b.h >= 8)) && b.h >= 8 && bladeCount < 7 && (bi % 2 === 1)) {
        bladeCount++;
        const col = neonCols[bi % 3];
        const word = (b.name.split(' ')[0] || 'OPEN').toUpperCase().slice(0, 8);
        const tex = signTexture(word, '#100a12', col, '');
        const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.5, side: THREE.DoubleSide });
        nightMats.push({ mat, day: 0.5, night: 2.4 });
        const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 2.6), mat);
        blade.position.set(b.x - b.w / 2 + 0.65, 0.15 + 5.0, frontZ + 0.85); blade.rotation.y = Math.PI / 2; staticRoot.add(blade);
        // mounting bracket back to the facade
        staticRoot.add(boxMesh(0.06, 0.06, 0.85, b.x - b.w / 2 + 0.65, 0.15 + 6.3, frontZ + 0.42, std(0x24282c, 0.6, 0.4), false));
        staticRoot.add(boxMesh(0.06, 0.06, 0.85, b.x - b.w / 2 + 0.65, 0.15 + 3.72, frontZ + 0.42, std(0x24282c, 0.6, 0.4), false));
      }
    });

    // ── graffiti, wall stains and paper notices (shared decal materials, cheap to merge) ──
    const graffitiMats = [
      new THREE.MeshStandardMaterial({ map: graffitiTexture(3, '#d84a8a'), transparent: true, opacity: 0.82, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      new THREE.MeshStandardMaterial({ map: graffitiTexture(7, '#4fc3e8'), transparent: true, opacity: 0.82, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      new THREE.MeshStandardMaterial({ map: graffitiTexture(11, '#e8c24a'), transparent: true, opacity: 0.82, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    ];
    const stainMats = [
      new THREE.MeshStandardMaterial({ map: stainTexture(2), transparent: true, opacity: 0.8, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      new THREE.MeshStandardMaterial({ map: stainTexture(5, '52,48,40'), transparent: true, opacity: 0.8, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    ];
    const noticeMat = new THREE.MeshStandardMaterial({ map: paperTexture(['CITY NOTICE', 'No dumping', 'after 22:00', 'Fine $250', 'Report tipping', 'to Metro Police'], '#d9d1bd', '#2a241d', 256, 320), transparent: true, opacity: 0.95, roughness: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    let gCount = 0, sCount = 0, nCount = 0;
    CITY_BUILDINGS.forEach((b, bi) => {
      const frontZ = b.z + b.d / 2;
      const isHouse = b.kind === 'house' || b.zone === 'rural' || b.kind === 'apartment';
      if (isHouse || b.w < 9) return;
      const seedBase = (b.seed ?? 0) + b.x * 0.37 + b.z * 0.19;
      // graffiti low on the front wall, off to one side of the door
      if (gCount < 14 && seeded(seedBase + 5.1) < 0.42) {
        const side = seeded(seedBase + 8.3) < 0.5 ? -1 : 1;
        const gx = b.x + side * (b.w * 0.31 + 0.6);
        if (Math.abs(gx - b.x) > 2.6 && Math.abs(gx - b.x) + 1.2 < b.w / 2) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), graffitiMats[gCount % 3]);
          m.position.set(gx, 1.45, frontZ + 0.02); staticRoot.add(m); gCount++;
        }
      }
      // damp stains near the base of industrial and commercial walls
      if (b.zone !== 'downtown' && sCount < 12 && seeded(seedBase + 13.7) < 0.5) {
        const wdt = Math.min(2.6, b.w * 0.24);
        const sx_ = b.x + (seeded(seedBase + 21.1) - 0.5) * (b.w - wdt - 1.0);
        if (Math.abs(sx_ - b.x) > 1.9) {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(wdt, 2.3), stainMats[sCount % 2]);
          m.position.set(sx_, 1.35, frontZ + 0.02); staticRoot.add(m); sCount++;
        }
      }
      // paper notice taped by a door
      if (nCount < 8 && seeded(seedBase + 31.9) < 0.34) {
        const nx = b.x + (seeded(seedBase + 33.3) < 0.5 ? -1 : 1) * 2.15;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), noticeMat);
        m.position.set(nx, 1.95, frontZ + 0.175); staticRoot.add(m); nCount++;
      }
    });

    // ── a few static parked cars on the curb lanes (away from the for-sale spots) ──
    const staticCars: [number, number, number, 'sedan' | 'pickup' | 'van' | 'sports', number][] = [
      [146, -56.7, Math.PI / 2, 'pickup', 0x4b5560],
      [152, 57.0, Math.PI / 2, 'sedan', 0x8a3a32],
      [219.3, -36, Math.PI, 'van', 0x7d858c],
      [219.3, 36, Math.PI, 'sedan', 0x3f4a55],
      [293.3, 36, Math.PI, 'sports', 0x9b2d2c],
      [202, 108.7, Math.PI / 2, 'sedan', 0x9aa0a6],
      [238, -160.7, Math.PI / 2, 'pickup', 0x59624e],
      [304, 160.7, Math.PI / 2, 'sedan', 0x37506b],
    ];
    for (const [x, z, yaw, kind, col] of staticCars) {
      let clash = false;
      for (const k of keepOut) if (Math.hypot(x - k.x, z - k.z) < k.r + 2.6) { clash = true; break; }
      if (clash) continue;
      const car = createStaticCar(kind, col);
      car.position.set(x, 0, z); car.rotation.y = yaw; staticRoot.add(car);
      const alongX = Math.abs(Math.sin(yaw)) > 0.5;
      addCollider(colliders, x - (alongX ? 2.5 : 1.0), x + (alongX ? 2.5 : 1.0), z - (alongX ? 1.0 : 2.5), z + (alongX ? 1.0 : 2.5), { cam: false, tag: 'parked' });
      keepOut.push({ x, z, r: 4.2 });
    }
  }

  // ── Landmark dressing: police, federal, medical, prison and air vehicles, plus role props ──
  {
    // things to keep clear of: buildings, bus stops, parked cars, road lanes, the list of landmark props below
    const planted: { x: number; z: number; r: number }[] = [];
    const freeSpot = (x: number, z: number, r: number): boolean => {
      for (const b of CITY_BUILDINGS) if (Math.abs(x - b.x) < b.w / 2 + r + 0.8 && Math.abs(z - b.z) < b.d / 2 + r + 0.8) return false;
      for (const s of BUS_STOPS) if (Math.hypot(x - s.x, z - s.z) < 4.2 + r) return false;
      for (const p of parkedSpots) if (Math.hypot(x - p.x, z - p.z) < 3.6 + r) return false;
      for (const k of planted) if (Math.hypot(x - k.x, z - k.z) < k.r + r) return false;
      return true;
    };
    // Static fleet vehicles: strip the live headlamp point light and beam cones so the light pool stays small.
    const specialVeh: { kind: VehicleModelKind; color: string; x: number; z: number; yaw: number; hw: number; hl: number }[] = [
      // Metro Police Station (312.5, -26): two cruisers on the north curb, a SWAT van and an FBI SUV across the road
      { kind: 'police', color: '#e9ecef', x: 316, z: -4.4, yaw: Math.PI / 2, hw: 0.96, hl: 2.2 },
      { kind: 'police', color: '#e9ecef', x: 322.5, z: -4.4, yaw: Math.PI / 2, hw: 0.96, hl: 2.2 },
      { kind: 'swat_van', color: '#20252c', x: 329.5, z: 4.4, yaw: -Math.PI / 2, hw: 1.18, hl: 2.72 },
      { kind: 'fbi_suv', color: '#101216', x: 308.5, z: 4.4, yaw: -Math.PI / 2, hw: 1.05, hl: 2.5 },
      // St. Anne's Clinic (239.5, -130): an ambulance on the curb by the door
      { kind: 'ambulance', color: '#f2f2ee', x: 236, z: -108.4, yaw: Math.PI / 2, hw: 1.06, hl: 2.56 },
      // West road: a prison transport van and a prison bus parked by the curb
      { kind: 'prison_van', color: '#dfe3e6', x: 124.4, z: 68, yaw: 0, hw: 1.04, hl: 2.48 },
      { kind: 'prison_bus', color: '#d9d9d0', x: 124.4, z: 84, yaw: 0, hw: 1.18, hl: 4.7 },
      // Airfield grass: the police helicopter parked with its rotor still
      { kind: 'helicopter', color: '#1c2733', x: 222, z: 176, yaw: 0.5, hw: 1.42, hl: 5.2 },
    ];
    for (const v of specialVeh) {
      const vm = createVehicleMesh(v.kind, v.color);
      vm.headLamp.removeFromParent();
      vm.beams.removeFromParent();
      vm.group.position.set(v.x, 0, v.z); vm.group.rotation.y = v.yaw;
      staticRoot.add(vm.group);
      // Keep other landmark props off the vehicles.
      const alongX = Math.abs(Math.sin(v.yaw)) > 0.5;
      planted.push({ x: v.x, z: v.z, r: (alongX ? v.hl : v.hw) + 1.0 });
      planted.push({ x: v.x + (alongX ? -v.hl * 0.6 : 0), z: v.z + (alongX ? 0 : -v.hl * 0.6), r: v.hw + 0.6 });
      planted.push({ x: v.x + (alongX ? v.hl * 0.6 : 0), z: v.z + (alongX ? 0 : v.hl * 0.6), r: v.hw + 0.6 });
      // Parked cruisers and vans get a small collider so cars do not drive through them.
      if (v.kind !== 'helicopter') addCollider(colliders, v.x - (alongX ? v.hl : v.hw), v.x + (alongX ? v.hl : v.hw), v.z - (alongX ? v.hw : v.hl), v.z + (alongX ? v.hw : v.hl), { cam: false, tag: 'parked' });
    }
    const drop = (model: THREE.Object3D, x: number, z: number, rot = 0, r = 0.5, collide = false): boolean => {
      if (!freeSpot(x, z, r)) return false;
      model.position.set(x, 0.03, z); model.rotation.y = rot; staticRoot.add(model);
      planted.push({ x, z, r: r + 0.6 });
      if (collide) addCollider(colliders, x - r, x + r, z - r, z + r, { cam: false, tag: 'street_prop' });
      return true;
    };

    // ── police station forecourt: guard booth and bollards ──
    drop(createGuardBoothModel(0x46566a, 'POLICE'), 306.4, -9.4, 0.5, 1.0, true);
    for (const bx of [309.4, 312.4, 315.4, 318.4]) drop(createBollardModel(0x2c3440), bx, -5.6, 0, 0.3, true);

    // ── parking meters and mailboxes along commercial and downtown pads ──
    const meters: [number, number, number][] = [
      [243.2, -7.0, 0], [247.6, -7.0, 0], [252.0, -7.0, 0], [256.4, -7.0, 0],
      [240.8, 7.2, Math.PI], [245.2, 7.2, Math.PI], [249.6, 7.2, Math.PI],
      [292.4, -7.2, 0], [296.8, -7.2, 0], [301.2, -7.2, 0],
      [291.8, 7.2, Math.PI], [296.2, 7.2, Math.PI], [300.6, 7.2, Math.PI],
    ];
    for (const [mx, mz, rot] of meters) drop(createParkingMeterModel(), mx, mz, rot, 0.24, false);
    const boxes: [number, number, number, number][] = [
      [242.0, -8.4, 0, 0x2f4a6b], [255.2, 8.4, Math.PI, 0x7a2e2a], [294.4, -8.2, 0, 0x2f4a6b], [298.8, 8.2, Math.PI, 0x355a3f],
    ];
    for (const [mx, mz, rot, col] of boxes) drop(createMailboxModel(col), mx, mz, rot, 0.36, true);

    // ── vending machines and a payphone against commercial walls ──
    drop(createVendingMachineModel(0x8a2f2a), 254.4, -13.6, 0, 0.75, true);
    drop(createVendingMachineModel(0x2b4f7a), 256.2, -13.6, 0, 0.75, true);
    drop(createPayphoneModel(), 258.0, -13.6, 0, 0.4, false);
    drop(createVendingMachineModel(0x2e6a4a), 302.6, 13.4, Math.PI, 0.75, true);

    // ── homeless camp in the west corner of Alder Park ──
    drop(createTentModel(0x4a5a3a), 133.4, -37.6, 0.5, 1.2);
    drop(createTentModel(0x5c4c3c), 136.2, -40.4, 1.1, 1.2);
    drop(createTentModel(0x3f4d5a), 131.0, -33.6, -0.4, 1.2);
    drop(createPalletModel(), 134.8, -34.6, 0.8, 0.8);
    drop(createCrateStackModel(), 130.6, -39.8, 0.3, 0.8);

    // ── construction corner on the Cobalt Works pad ──
    drop(createBarricadeModel(true), 343.4, 8.6, 0.15, 1.1, true);
    drop(createBarricadeModel(true), 346.6, 9.0, -0.08, 1.1, true);
    drop(createPalletModel(), 345.2, 6.2, 0.4, 0.9);
    drop(createCrateStackModel(), 348.6, 6.6, 0.2, 0.9, true);
    for (const [cx, cz] of [[341.4, 7.0], [342.6, 10.6], [348.6, 10.4], [350.2, 7.8]] as [number, number][]) drop(createCone(), cx, cz, 0.3, 0.26);

    // ── utility poles along the west and south rural roads ──
    for (let i = 0; i < 9; i++) {
      const pz = -146 + i * 34;
      if (freeSpot(115.0, pz, 0.4)) drop(createUtilityPoleModel(8.5), 115.0, pz, 0, 0.35, true);
    }
    for (let i = 0; i < 6; i++) {
      const px = 206 + i * 34;
      if (freeSpot(px, 158.2, 0.4)) drop(createUtilityPoleModel(8.2), px, 158.2, 0, 0.35, true);
    }
  }

  // ── Puddles (hidden until rain; the game loop fades them in) ────────────
  const puddleMat = new THREE.MeshStandardMaterial({ color: 0x18222c, roughness: 0.05, metalness: 0.85, transparent: true, opacity: 0, depthWrite: false });
  const puddles = new THREE.Group(); puddles.name = 'puddles'; puddles.visible = false; root.add(puddles);
  {
    const pGeoList: THREE.BufferGeometry[] = [];
    for (const [px, pz, sx, sz, py] of [
      [150, 2.2, 2.4, 0.8, 0.033], [204, -2.0, 2.8, 0.9, 0.033], [256, 1.6, 2.2, 0.8, 0.033], [304, -2.2, 2.6, 0.9, 0.033], [356, 2.0, 2.0, 0.8, 0.033],
      [150, 55, 2.4, 0.8, 0.033], [240, 49.5, 2.0, 0.7, 0.033], [290, -49.8, 2.6, 0.8, 0.033],
      [136, 9, 2.2, 1.0, 0.03], [263, 12, 2.0, 0.9, 0.03], [312, 44, 2.4, 1.0, 0.03],
      [326.4, 30, 0.8, 2.4, 0.033], [222.6, -30, 0.8, 2.2, 0.033], [173.6, 70, 0.8, 2.4, 0.033], [277.8, -14, 0.8, 2.2, 0.033],
      [146, -11.5, 2.2, 0.8, 0.056], [141, -22, 1.6, 0.8, 0.034], [261.5, 74, 1.1, 0.8, 0.044],
    ] as [number, number, number, number, number][]) {
      const cg = new THREE.CircleGeometry(1, 12);
      cg.scale(sx, sz, 1); cg.rotateX(-Math.PI / 2); cg.translate(px, py, pz);
      pGeoList.push(cg);
    }
    // one merged mesh for all puddles (one draw call while the puddles are visible)
    const mergedPuddles = mergeGeometries(pGeoList, false);
    if (mergedPuddles) {
      const m = new THREE.Mesh(mergedPuddles, puddleMat);
      m.castShadow = false; m.receiveShadow = false; m.renderOrder = 1;
      puddles.add(m);
    }
  }

  // Collapse all static city geometry into one palette mesh plus a few buckets.
  mergeCityStatic(staticRoot, root);

  return {
    data: {
      key: 'city', root, colliders, interactables, lamps,
      nav: new NavGrid({ minX: CITY_BOUNDS.minX, maxX: CITY_BOUNDS.maxX, minZ: CITY_BOUNDS.minZ, maxZ: CITY_BOUNDS.maxZ }, 2.2, colliders, 0.55),
      bounds: { minX: 56, maxX: 400, minZ: -170, maxZ: 172 },
    },
    dealershipSpots: [{ x: 234.3, z: 41.8, yaw: 0 }, { x: 240.2, z: 41.8, yaw: 0 }, { x: 246.1, z: 41.8, yaw: 0 }],
    parkedSpots,
    listingSigns,
    nightMats,
    weather: { roadMats, puddleMat, puddleMesh: puddles },
  };
}

// ── City-wide static merge ───────────────────────────────────────────────
// Plain coloured meshes bake their colour into vertex colours and collapse into ONE mesh.
// Textured, emissive and transparent meshes are merged per material (kept separate by shadow flags).
function mergeCityStatic(staticRoot: THREE.Group, root: THREE.Group): void {
  staticRoot.updateMatrixWorld(true);
  const paletteMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 });
  const plain: THREE.BufferGeometry[] = [];
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[] }>();
  const keepGeo = (m: THREE.Mesh, keepColor: boolean): THREE.BufferGeometry => {
    const src = m.geometry;
    const geo = src.index ? src.toNonIndexed() : src.clone();
    geo.applyMatrix4(m.matrixWorld);
    const col = geo.getAttribute('color');
    if (col && !keepColor) geo.deleteAttribute('color');
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const keep = new THREE.BufferGeometry();
    keep.setAttribute('position', geo.getAttribute('position'));
    keep.setAttribute('normal', geo.getAttribute('normal'));
    keep.setAttribute('uv', geo.getAttribute('uv'));
    if (keepColor && col) keep.setAttribute('color', col);
    return keep;
  };
  staticRoot.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const geo = keepGeo(m, !!mat.vertexColors);
    const plainOk = mat.isMeshStandardMaterial && !mat.map && !mat.transparent && mat.side === THREE.FrontSide && !mat.vertexColors
      && mat.emissive.r + mat.emissive.g + mat.emissive.b < 0.002;
    if (plainOk) {
      const n = geo.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = mat.color.r; col[i * 3 + 1] = mat.color.g; col[i * 3 + 2] = mat.color.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      plain.push(geo);
    } else {
      // Vertex-coloured (textured) materials need a colour attribute on every geometry so the bucket merges cleanly.
      if (mat.vertexColors && !geo.getAttribute('color')) {
        const n = geo.getAttribute('position').count;
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      }
      const key = `${mat.uuid}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
      let b = buckets.get(key);
      if (!b) { b = { mat, cast: m.castShadow, recv: m.receiveShadow, geos: [] }; buckets.set(key, b); }
      b.geos.push(geo);
    }
  });
  if (plain.length) {
    const mergedPlain = mergeGeometries(plain, false);
    if (mergedPlain) {
      const mesh = new THREE.Mesh(mergedPlain, paletteMat);
      mesh.name = 'city-palette'; mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
    }
  }
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast; mesh.receiveShadow = b.recv;
    root.add(mesh);
  }
  staticRoot.clear();
}

function planeMesh(w: number, d: number, x: number, y: number, z: number, mat: THREE.Material, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = receive;
  return m;
}

// Shared prop materials (one instance each so their geometries merge into single meshes).
const roofMatCache = new Map<string, THREE.MeshStandardMaterial>();
let woodStrapMat: THREE.MeshStandardMaterial | null = null;
function woodTextureStrap(): THREE.MeshStandardMaterial {
  if (!woodStrapMat) woodStrapMat = planeMat(0x8a6c4c, woodTexture('#6d5137'), 1, 1, 0.85);
  return woodStrapMat;
}
