import * as THREE from 'three';
import {
  addCollider, addSign, addTree, boxMesh, planeMat, std, wallX, wallZ, NavGrid, makeConcreteMat, facadeMaterial,
  createBunkBed, createCellToilet, createWallSink, createWasher, createGuardTower, mergeTree,
  type Collider, type Interactable, type LampDef, type ModeData, type WorldCallbacks,
} from './worldkit';
import { concreteTexture, metalTexture, paperTexture, sidewalkTexture, woodTexture, brickTexture, chainlinkTexture, grassTexture, roofTexture, signTexture } from './textures';
import { createVehicleMesh } from './vehicleModel';
import {
  createTrashCan, createDumpster, createLocker, createCrate, createLaundryCart, stainTexture, tallyTexture, decalPlane, createCone,
  createWeaponRackModel, createEvidenceLockerModel, createRadioProp, createWaterCoolerModel, createGurneyModel, createWheelchairModel,
  createCleaningCartModel, createMopBucketModel, createBroomModel, createStorageToteModel, createDuffelBagModel, createPalletModel, createCrateStackModel,
  createVendingMachineModel, createArcadeModel, createPayphoneModel, createBarricadeModel, createBollardModel, createBarbedWirePostModel, createGuardBoothModel,
} from './props';
import { createEquipmentMesh } from './equipment';
import { PRISON_CAMERAS, makeCameraModel } from './cameras';

export interface PrisonBuildResult {
  prison: ModeData;
  tunnel: ModeData;
  serviceGate: { mesh: THREE.Group; collider: Collider };
  hatch: { group: THREE.Group; lid: THREE.Group };
  truck: THREE.Group;
  tunnelSpawn: { x: number; z: number };
  tunnelExit: { x: number; z: number };
  hatchPos: { x: number; z: number };
  searchlights: THREE.Group[];
  /** Physical camera housings in the prison, keyed by camera id. Kept out of the static merge so the status light can change. */
  cameraMeshes: Record<string, THREE.Group>;
}

export function buildPrison(cb: WorldCallbacks): PrisonBuildResult {
  const root = new THREE.Group();
  root.name = 'prison';
  const colliders: Collider[] = [];
  const interactables: Interactable[] = [];
  const lamps: LampDef[] = [];
  const searchlights: THREE.Group[] = [];

  const addI = (id: string, label: string, x: number, z: number, radius: number, action: string, data?: string): void => {
    interactables.push({ id, label, pos: new THREE.Vector3(x, 1.1, z), radius, action: () => cb.action(action, data) });
  };

  // ── Materials ──────────────────────────────────────────────────────────
  const wallMat = planeMat(0x9a9488, concreteTexture('#8e897e', 7), 2, 2, 0.94);
  const wallDark = planeMat(0x74716a, concreteTexture('#77736b', 13), 2, 2, 0.95);
  const outerMat = planeMat(0x6f706b, concreteTexture('#74746f', 3), 3, 2, 0.96);
  const floorMat = planeMat(0xc4c1b9, concreteTexture('#77756f', 5), 14, 12, 0.95);
  const corridorFloor = planeMat(0xa9a69d, concreteTexture('#6f6d67', 17), 8, 2, 0.95);
  const floorBoardMat = planeMat(0x8c7a63, woodTexture('#6f5840'), 4, 4, 0.86);
  const floorTileMat = planeMat(0xb9b7b0, sidewalkTexture(), 5, 5, 0.82);
  const metal = std(0x4c5158, 0.48, 0.72);
  const darkMetal = std(0x2a2d31, 0.55, 0.65);
  const rustMetal = std(0x6b4a35, 0.8, 0.45);
  const woodMat = planeMat(0x9b8267, woodTexture('#71553a'), 1, 1, 0.82);
  const woodDarkDesk = (): THREE.MeshStandardMaterial => planeMat(0x6d5a45, woodTexture('#5c4733'), 1, 1, 0.86);
  const mattressMat = std(0xa9a394, 0.96);
  const blanketMat = std(0x6d685f, 0.98);
  const orangeMat = std(0xc86a25, 0.9);
  const glassMat = std(0x3d4c57, 0.18, 0.35, null, { transparent: true, opacity: 0.55 });
  const lightMat = (color = 0xd9efff, intensity = 2.4): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 });
  const whiteMat = std(0xd9d6ce, 0.75);
  const greenMat = std(0x3d5b4a, 0.85);
  const redMat = std(0x8f2d26, 0.7);
  const blueMat = std(0x2e4a6a, 0.8);

  // ── Ground & perimeter ─────────────────────────────────────────────────
  root.add(planeMeshLocal(130, 116, 0, -0.04, 0, floorMat));
  // Outside ground halo (part of city scene normally, kept subtle here)
  // Perimeter walls
  wallZ(root, colliders, -48, -54, 54, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  wallZ(root, colliders, 48, -54, 54, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  wallX(root, colliders, -54, -48, 48, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  wallX(root, colliders, 54, -48, -3.2, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  wallX(root, colliders, 54, 3.2, 28, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  wallX(root, colliders, 54, 34, 48, 6.2, 0.8, outerMat, { tag: 'perimeter' });
  // wall caps & barbed wire
  const wireMat = std(0x24262a, 0.6, 0.7);
  for (const z of [-48, 48]) {
    const wire = boxMesh(108, 0.07, 0.07, 0, 6.55, z, wireMat, false); root.add(wire);
    for (let x = -50; x <= 50; x += 6) root.add(boxMesh(0.1, 0.36, 0.1, x, 6.38, z, wireMat, false));
  }
  for (const x of [-54, 54]) {
    if (x === -54) root.add(boxMesh(0.07, 0.07, 96, x, 6.55, 0, wireMat, false));
    else { root.add(boxMesh(0.07, 0.07, 84, x, 6.55, -6, wireMat, false)); root.add(boxMesh(0.07, 0.07, 44, x, 6.55, 26, wireMat, false)); }
  }
  // Corner guard towers (built model: braced legs, deck, railed cabin, hipped roof, ladder, searchlight)
  for (const [tx, tz] of [[-50.5, -44.5], [50.5, -44.5], [50.5, 44.5], [-50.5, 44.5]] as [number, number][]) {
    const g = createGuardTower(7.2, tx > 0 ? Math.PI : 0);
    g.position.set(tx, 0, tz); root.add(g);
    if (g.userData.searchlight) searchlights.push(g.userData.searchlight as THREE.Group);
    addCollider(colliders, tx - 1.35, tx + 1.35, tz - 1.35, tz + 1.35, { cam: false, tag: 'tower' });
    // floodlight bulbs on the tower roof (emissive only; the real lights are pooled below)
    for (const sx of [-1.1, 1.1]) root.add(boxMesh(0.34, 0.22, 0.22, tx + sx, 9.0, tz - 1.5, lightMat(0xfff0d2, 2.4), false));
  }
  lamps.push({ x: 50.5, y: 8, z: -44.5, color: 0xffe3b0, intensity: 22, distance: 26 });
  lamps.push({ x: -50.5, y: 8, z: 44.5, color: 0xffe3b0, intensity: 22, distance: 26 });

  // Main gate arch and fixed bars (front gate is always locked for walking)
  root.add(boxMesh(1.0, 6.8, 1.0, 54.2, 3.4, -3.7, wallDark));
  root.add(boxMesh(1.0, 6.8, 1.0, 54.2, 3.4, 3.7, wallDark));
  root.add(boxMesh(1.1, 1.1, 8.4, 54.2, 7.0, 0, wallDark));
  addSign(root, 'Blackridge Penitentiary', 54.78, 7.0, 0, 7.4, 1.15, Math.PI / 2, '#15171a', '#d8b15c', 'Department of Corrections');
  const frontBars = new THREE.Group(); root.add(frontBars);
  for (let z = -2.9; z <= 2.91; z += 0.42) frontBars.add(boxMesh(0.1, 5.4, 0.1, 54.1, 3.0, z, metal));
  frontBars.add(boxMesh(0.14, 0.16, 6.2, 54.1, 1.1, 0, metal));
  frontBars.add(boxMesh(0.14, 0.16, 6.2, 54.1, 4.9, 0, metal));
  addCollider(colliders, 53.6, 54.5, -3.2, 3.2, { id: 'front_gate', tag: 'gate' });

  // Service gate (chain-link, can be cut)
  const serviceMesh = new THREE.Group();
  serviceMesh.position.set(54.0, 0, 31);
  root.add(serviceMesh);
  for (const zz of [-3.25, 3.25]) serviceMesh.add(boxMesh(0.2, 3.4, 0.2, 0, 1.7, zz, metal));
  const chainTex = chainlinkTexture().clone(); chainTex.needsUpdate = true; chainTex.repeat.set(4, 2);
  const chainMat = new THREE.MeshStandardMaterial({ map: chainTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.5 });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.1), chainMat);
  net.rotation.y = Math.PI / 2; net.position.set(0, 1.65, 0); serviceMesh.add(net);
  serviceMesh.add(boxMesh(0.12, 0.12, 6.5, 0, 3.25, 0, metal));
  serviceMesh.add(boxMesh(0.15, 0.45, 0.25, -0.1, 1.35, 0, rustMetal)); // padlock/chain lump
  serviceMesh.userData.noMerge = true;
  const serviceCollider = addCollider(colliders, 53.65, 54.35, 27.8, 34.2, { id: 'service_gate', tag: 'service_gate', nav: true });
  addSign(root, 'Service Gate', 54.62, 4.15, 31, 3.0, 0.55, Math.PI / 2, '#2a2c2c', '#d1b073');

  // ── Cell Block A ───────────────────────────────────────────────────────
  const CH = { x1: -24, x2: 19, z1: -28, z2: -2, h: 3.9, t: 0.35 };
  wallZ(root, colliders, CH.z1, CH.x1, CH.x2, CH.h, CH.t, wallMat);
  wallZ(root, colliders, CH.z2, CH.x1, CH.x2, CH.h, CH.t, wallMat, { door: { center: -3.75, width: 2.7 } });
  wallX(root, colliders, CH.x1, CH.z1, CH.z2, CH.h, CH.t, wallMat, { door: { center: -15, width: 2.6 } });
  wallX(root, colliders, CH.x2, CH.z1, CH.z2, CH.h, CH.t, wallMat, { door: { center: -15, width: 2.6 } });
  // roof hint strips only (open-top for third person camera)
  root.add(boxMesh(CH.x2 - CH.x1 + 0.5, 0.22, 0.45, (CH.x1 + CH.x2) / 2, CH.h + 0.02, CH.z1, darkMetal, false));
  root.add(boxMesh(CH.x2 - CH.x1 + 0.5, 0.22, 0.45, (CH.x1 + CH.x2) / 2, CH.h + 0.02, CH.z2, darkMetal, false));
  // floors
  root.add(planeMeshLocal(CH.x2 - CH.x1, 4.0, (CH.x1 + CH.x2) / 2, 0.035, -15, corridorFloor));
  root.add(planeMeshLocal(CH.x2 - CH.x1, 10.6, (CH.x1 + CH.x2) / 2, 0.03, -22.5, planeMat(0x9c988f, concreteTexture('#6d6a64', 21), 8, 3, 0.96)));
  root.add(planeMeshLocal(CH.x2 - CH.x1, 10.6, (CH.x1 + CH.x2) / 2, 0.03, -7.6, planeMat(0x9c988f, concreteTexture('#6d6a64', 21), 8, 3, 0.96)));
  addSign(root, 'Cell Block A', -3.75, 4.35, CH.z2 + 0.55, 5.2, 0.95, 0, '#17191c', '#e2b35a');

  const barPosts: [number, number, number][] = [];
  const cellProps = new THREE.Group(); cellProps.name = 'cellProps'; root.add(cellProps);
  const cellW = 4.5;
  const addCell = (i: number, north: boolean): void => {
    const x0 = CH.x1 + i * cellW, x1 = x0 + cellW;
    const frontZ = north ? -17.02 : -12.98;
    const outerZ = north ? -27.8 : -2.2;
    const outSign = north ? 1 : -1;
    const gapStart = x0 + 0.72, gapEnd = x0 + 2.52, gapC = (gapStart + gapEnd) / 2;
    // barred front segments
    for (const [a, b] of [[x0, gapStart], [gapEnd, x1]] as [number, number][]) {
      addCollider(colliders, a, b, frontZ - 0.1, frontZ + 0.1, { tag: 'cell_front' });
      for (let x = a + 0.11; x < b - 0.04; x += 0.21) barPosts.push([x, 1.55, frontZ]);
    }
    root.add(boxMesh(cellW, 0.14, 0.16, x0 + cellW / 2, 3.12, frontZ, metal));
    root.add(boxMesh(cellW, 0.12, 0.16, x0 + cellW / 2, 0.08, frontZ, metal));
    // door frame posts around the open gap
    root.add(boxMesh(0.11, 3.12, 0.2, gapStart - 0.05, 1.56, frontZ, darkMetal));
    root.add(boxMesh(0.11, 3.12, 0.2, gapEnd + 0.05, 1.56, frontZ, darkMetal));
    // partition walls
    if (i > 0) {
      if (north) wallX(root, colliders, x0, -27.8, -17.0, 3.3, 0.2, wallMat, { cam: true });
      else wallX(root, colliders, x0, -13.0, -2.2, 3.3, 0.2, wallMat, { cam: true });
    }
    // bunk bed (built model: posts, ladder, guard rail, footlocker)
    const bedX = x1 - 0.72, bedZ = outerZ + outSign * 1.08;
    const bed = createBunkBed(); bed.position.set(bedX, 0, bedZ); cellProps.add(bed);
    addCollider(colliders, bedX - 0.5, bedX + 0.5, bedZ - 1.03, bedZ + 1.03, { cam: false, tag: 'bed' });
    // toilet (built model: tank, bowl, seat ring, raised lid) against the outer wall
    const tx = x0 + 0.58, tz = outerZ + outSign * 0.45;
    const toilet = createCellToilet(); toilet.position.set(tx, 0, tz); toilet.rotation.y = outSign > 0 ? 0 : Math.PI; cellProps.add(toilet);
    addCollider(colliders, tx - 0.25, tx + 0.25, Math.min(tz, outerZ) - 0.05, Math.max(tz, outerZ) + 0.05, { cam: false, tag: 'toilet' });
    // wall sink in every other cell
    if (i % 2 === 0) {
      const sink = createWallSink(); sink.position.set(x0 + 1.35, 0, outerZ + outSign * 0.14); sink.rotation.y = outSign > 0 ? Math.PI : 0; cellProps.add(sink);
    }
    // wall poster in a few cells
    if ((north && i === 2) || (!north && i === 1)) {
      const posterTex = paperTexture(['#INMATE RULES', '1. Counts are mandatory.', '2. Silence after lockup.', '3. Keep your cell clear.', '4. Report all damage.', '5. Do not approach the fence.', '6. Meals are served on schedule.'], '#d9d1bd', '#2a241d', 256, 256);
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.9 }));
      poster.position.set(x0 + 2.9, 2.1, outerZ + outSign * 0.12); poster.rotation.y = north ? Math.PI : 0; root.add(poster);
    }
  };
  for (let i = 0; i < 8; i++) { addCell(i, true); addCell(i, false); }

  // ── Cell block dressing: ceiling pipes, pipe brackets, wall grime and tallies ──
  {
    const pipeMat = std(0x6d6558, 0.62, 0.45);
    for (const [pz, py, r] of [[-16.82, 3.55, 0.09], [-16.62, 3.45, 0.055], [-13.18, 3.55, 0.09]] as [number, number, number][]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, CH.x2 - CH.x1 - 0.4, 8), pipeMat);
      p.rotation.z = Math.PI / 2; p.position.set((CH.x1 + CH.x2) / 2, py, pz); root.add(p);
    }
    for (let x = CH.x1 + 3; x < CH.x2 - 1; x += 6) {
      root.add(boxMesh(0.1, 0.36, 0.46, x, 3.48, -16.72, darkMetal, false));
      root.add(boxMesh(0.1, 0.36, 0.3, x, 3.48, -13.2, darkMetal, false));
    }
    for (const px of [CH.x1 + 0.5, CH.x2 - 0.5]) for (const pz of [-17.12, -12.88]) {
      const vp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, CH.h - 0.1, 8), pipeMat);
      vp.position.set(px, CH.h / 2, pz); root.add(vp);
    }
    // grime and scratched tally marks on the cell walls (shared decal textures)
    const grimeA = stainTexture(11, '34,36,32'), grimeB = stainTexture(14, '44,40,34');
    const tally = tallyTexture('#3a352f');
    for (let i = 0; i < 8; i++) {
      const x0 = CH.x1 + i * cellW;
      if (i % 2 === 0) root.add(decalPlane(grimeA, 1.7, 1.9, x0 + 2.9, 1.2, -27.6, 0, 0.7));
      else root.add(decalPlane(grimeB, 1.7, 1.9, x0 + 2.9, 1.2, -2.39, Math.PI, 0.7));
      if (i === 1 || i === 4) root.add(decalPlane(tally, 0.62, 0.62, x0 + 1.35, 1.62, -27.6, 0, 0.9));
      if (i === 3 || i === 6) root.add(decalPlane(tally, 0.62, 0.62, x0 + 1.35, 1.62, -2.39, Math.PI, 0.9));
    }
  }
  mergeTree(cellProps);
  if (barPosts.length) {
    const barGeo = new THREE.CylinderGeometry(0.035, 0.035, 3.05, 6);
    const bars = new THREE.InstancedMesh(barGeo, metal, barPosts.length);
    const m = new THREE.Matrix4();
    barPosts.forEach(([x, y, z], idx) => { m.makeTranslation(x, y, z); bars.setMatrixAt(idx, m); });
    bars.instanceMatrix.needsUpdate = true; bars.castShadow = true; root.add(bars);
  }
  // Player cell: south cell index 1, x[-19.5,-15], center x -17.25, bed at (-15.72, -3.28), door gap center -17.88
  addI('bunk', 'Bunk', -15.72, -3.5, 2.0, 'sleep');
  addI('cell_toilet', 'Toilet', -18.92, -3.3, 1.5, 'toilet');
  addI('cell_storage', 'Footlocker', -17.25, -3.55, 1.6, 'storage', 'cell');
  // Hiding spots: crouch out of a guard's sight until you move again.
  addI('hide_corridor', 'Hide in the dark alcove', -12.5, -15.4, 1.8, 'hide_spot', 'alcove_corridor');
  addI('hide_laundry', 'Hide behind the linen stack', -31.8, -18.2, 1.9, 'hide_spot', 'linen_laundry');
  addI('hide_workshop', 'Hide in the tool locker', 28.2, -41.5, 1.9, 'hide_spot', 'locker_workshop');
  addI('hide_yard', 'Hide behind the yard dumpster', 41.0, 37.5, 1.9, 'hide_spot', 'dumpster_yard');

  // corridor dressing
  for (const [bx, bz] of [[-20.6, -16.55], [-7, -16.55], [8, -16.55], [15.5, -13.45]] as [number, number][]) {
    // slatted corridor bench on steel legs
    for (let k = 0; k < 3; k++) root.add(boxMesh(2.0, 0.06, 0.11, bx, 0.5, bz - 0.14 + k * 0.14, woodMat));
    for (const xx of [-0.8, 0.8]) {
      root.add(boxMesh(0.08, 0.48, 0.06, bx + xx, 0.25, bz - 0.16, darkMetal));
      root.add(boxMesh(0.08, 0.48, 0.06, bx + xx, 0.25, bz + 0.16, darkMetal));
      root.add(boxMesh(0.08, 0.06, 0.42, bx + xx, 0.47, bz, darkMetal));
    }
    addCollider(colliders, bx - 1.0, bx + 1.0, bz - 0.22, bz + 0.22, { cam: false, tag: 'bench' });
  }
  for (const lx of [-18, -7, 4, 14]) {
    const fixture = boxMesh(1.5, 0.08, 0.22, lx, 3.55, -15, lightMat(0xd6ebf5, 2.6), false);
    root.add(fixture);
    root.add(boxMesh(1.7, 0.05, 0.32, lx, 3.62, -15, darkMetal, false));
  }
  lamps.push({ x: -8, y: 3.1, z: -15, color: 0xbdd4e0, intensity: 34, distance: 26 });
  lamps.push({ x: 9, y: 3.1, z: -15, color: 0xbdd4e0, intensity: 26, distance: 24 });
  // small fixtures over the cell rows so the bunks, toilets and bins are not in the dark
  lamps.push({ x: -15, y: 3.0, z: -8, color: 0xc8d8e2, intensity: 18, distance: 15 });
  lamps.push({ x: -15, y: 3.0, z: -23, color: 0xc8d8e2, intensity: 18, distance: 15 });
  lamps.push({ x: 2, y: 3.0, z: -8, color: 0xc8d8e2, intensity: 18, distance: 15 });
  lamps.push({ x: 2, y: 3.0, z: -23, color: 0xc8d8e2, intensity: 18, distance: 15 });

  // ── Shower & Laundry ───────────────────────────────────────────────────
  {
    const x1 = -40, x2 = -27, z1 = -29, z2 = -9, h = 3.3, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat);
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat);
    wallX(root, colliders, x1, z1, z2, h, t, wallMat);
    wallX(root, colliders, x2, z1, z2, h, t, wallMat, { door: { center: -16.5, width: 2.5 } });
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, floorTileMat));
    addSign(root, 'Showers & Laundry', x2 + 0.22, 3.55, -14.2, 4.0, 0.72, Math.PI / 2, '#17191c', '#d9b25c');
    // shower stalls along north wall
    for (let i = 0; i < 3; i++) {
      const sx = -38.2 + i * 1.75;
      root.add(boxMesh(0.12, 2.2, 2.3, sx - 0.85, 1.1, -27.75, std(0x777c80, 0.7, 0.15)));
      addCollider(colliders, sx - 0.93, sx - 0.77, -28.9, -26.6, { cam: false });
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.4, 6), metal); pipe.position.set(sx, 2.15, -28.95); root.add(pipe);
      const head = boxMesh(0.3, 0.1, 0.34, sx, 2.85, -28.65, metal); root.add(head);
      const drain = planeMeshLocal(0.5, 0.5, sx, 0.05, -27.6, std(0x3d4246, 0.35, 0.7)); root.add(drain);
    }
    addCollider(colliders, -39.5, -33.5, -28.25, -28.0, { cam: false });
    addI('shower', 'Shower', -36.7, -26.5, 2.1, 'shower');
    // washers & dryers along west wall
    for (let i = 0; i < 6; i++) {
      const wz = -25.2 + i * 2.15;
      const washer = createWasher(); washer.position.set(-39.15, 0, wz); washer.rotation.y = Math.PI / 2; root.add(washer);
      addCollider(colliders, -39.65, -38.65, wz - 0.5, wz + 0.5, { cam: false });
    }
    // guard uniform rack
    const rack = new THREE.Group(); rack.position.set(-35.8, 0, -23.0); root.add(rack);
    for (const xx of [-1.1, 1.1]) rack.add(boxMesh(0.07, 1.95, 0.07, xx, 0.97, 0, darkMetal));
    rack.add(boxMesh(2.3, 0.06, 0.06, 0, 1.92, 0, metal));
    const hangerMat = std(0x9aa0a6, 0.5, 0.5);
    const shirtMat = blueMat; const trouserMat = std(0x1b2a42, 0.82);
    for (let i = 0; i < 3; i++) {
      const ux = -0.72 + i * 0.72;
      // hook, hanger bar and sloped arms
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 5, 10, Math.PI * 1.4), hangerMat); hook.position.set(ux, 1.86, 0.18); rack.add(hook);
      rack.add(boxMesh(0.34, 0.035, 0.035, ux, 1.74, 0.18, hangerMat));
      for (const sx of [-1, 1]) { const arm = boxMesh(0.03, 0.2, 0.03, ux + sx * 0.14, 1.66, 0.18, hangerMat); arm.rotation.z = sx * 0.62; rack.add(arm); }
      // shirt body, shoulder line, sleeves, collar and button placket
      rack.add(boxMesh(0.42, 0.56, 0.2, ux, 1.26, 0.18, shirtMat));
      rack.add(boxMesh(0.6, 0.12, 0.19, ux, 1.5, 0.18, shirtMat));
      for (const sx of [-1, 1]) { const sl = boxMesh(0.13, 0.46, 0.17, ux + sx * 0.35, 1.31, 0.18, shirtMat); sl.rotation.z = sx * 0.16; rack.add(sl); }
      rack.add(boxMesh(0.18, 0.08, 0.05, ux, 1.56, 0.29, trouserMat));
      rack.add(boxMesh(0.05, 0.5, 0.03, ux, 1.26, 0.29, std(0x22334f, 0.8)));
      rack.add(boxMesh(0.09, 0.06, 0.03, ux, 1.4, 0.3, std(0xd2b25a, 0.35, 0.7)));
      // folded trousers on the lower bar
      rack.add(boxMesh(0.4, 0.3, 0.17, ux, 0.82, 0.18, trouserMat));
      rack.add(boxMesh(0.4, 0.42, 0.16, ux, 0.48, 0.18, trouserMat));
    }
    addCollider(colliders, -37.0, -34.6, -23.2, -22.8, { cam: false });
    addI('uniform_rack', 'Uniform rack', -35.8, -21.7, 1.9, 'uniform_rack');
    // laundry cart
    root.add(boxMesh(1.25, 0.95, 1.8, -30.3, 0.62, -22.0, std(0x8593a0, 0.55, 0.35, null, { transparent: true, opacity: 0.82 })));
    for (const [wx, wz] of [[-30.85, -22.7], [-29.75, -22.7], [-30.85, -21.3], [-29.75, -21.3]] as [number, number][]) {
      const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8), darkMetal); wm.rotation.z = Math.PI / 2; wm.position.set(wx, 0.1, wz); root.add(wm);
    }
    addCollider(colliders, -31.0, -29.6, -22.95, -21.05, { cam: false });
    addI('laundry_cart', 'Laundry cart', -30.3, -20.4, 1.8, 'laundry_cart');
    // folding table job
    root.add(boxMesh(2.5, 0.08, 1.0, -30.6, 0.88, -13.8, woodMat));
    for (const xx of [-1.05, 1.05]) root.add(boxMesh(0.08, 0.86, 0.86, -30.6 + xx, 0.43, -13.8, darkMetal));
    root.add(boxMesh(0.6, 0.18, 0.4, -31.1, 1.01, -13.8, orangeMat));
    addCollider(colliders, -31.9, -29.3, -14.35, -13.25, { cam: false });
    addI('laundry_table', 'Folding table', -30.6, -15.1, 1.9, 'work', 'laundry');
    lamps.push({ x: -34, y: 2.9, z: -19, color: 0xbdd4e0, intensity: 24, distance: 22 });
  }

  // ── Administration & Visitation ────────────────────────────────────────
  {
    const x1 = -51, x2 = -29, z1 = -45, z2 = -33, h = 3.5, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallDark);
    wallZ(root, colliders, z2, x1, x2, h, t, wallDark, { door: { center: -40, width: 2.5 } });
    wallX(root, colliders, x1, z1, z2, h, t, wallDark);
    wallX(root, colliders, x2, z1, z2, h, t, wallDark);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, floorBoardMat));
    addSign(root, 'Administration · Visitation', -40, 3.75, z2 + 0.2, 6.2, 0.7, 0, '#1a1a1d', '#d6b061');
    wallX(root, colliders, -38, -44.7, -33.3, 3.0, 0.2, wallDark, { door: { center: -39, width: 2.2 } });
    // visitation booths (west side)
    root.add(boxMesh(0.25, 1.2, 8.8, -49.8, 0.6, -39, woodMat));
    for (let i = 0; i < 4; i++) {
      const pz = -42.7 + i * 2.1;
      root.add(boxMesh(0.5, 1.05, 0.92, -48.2, 0.52, pz, std(0x5b6066, 0.7, 0.2)));
      root.add(boxMesh(0.42, 0.85, 0.78, -48.2, 1.5, pz, std(0x7d8388, 0.6, 0.25)));
      addCollider(colliders, -48.7, -47.7, pz - 0.5, pz + 0.5, { cam: false });
    }
    addSign(root, 'Visitation', -44.6, 3.0, -33.55, 2.6, 0.6, 0, '#131518', '#cfc6b4');
    addI('visitor_phone', 'Visitor phone', -47.0, -39.5, 2.0, 'visitor_phone');
    // administration (east side)
    root.add(boxMesh(2.7, 0.1, 1.15, -32.2, 0.9, -42.4, woodMat));
    root.add(boxMesh(2.4, 0.86, 0.9, -32.2, 0.43, -42.4, woodDarkDesk()));
    root.add(boxMesh(0.58, 0.95, 0.58, -32.2, 0.5, -40.9, std(0x2f3338, 0.7)));
    root.add(boxMesh(0.7, 0.05, 0.08, -32.2, 1.0, -40.9, std(0x2f3338, 0.7)));
    addCollider(colliders, -33.6, -30.8, -43.0, -41.8, { cam: false });
    addI('warden_desk', 'Warden\'s desk', -32.2, -40.3, 1.9, 'warden_desk');
    for (let i = 0; i < 4; i++) {
      const cz = -43.6 + i * 1.15;
      root.add(boxMesh(0.72, 1.55, 0.95, -29.75, 0.78, cz, std(0x565b60, 0.7, 0.35)));
      root.add(boxMesh(0.02, 0.05, 0.3, -29.37, 1.0, cz, metal));
      addCollider(colliders, -30.15, -29.35, cz - 0.5, cz + 0.5, { cam: false });
    }
    addI('case_files', 'Filing cabinets', -30.6, -40.0, 1.9, 'case_files');
    lamps.push({ x: -36, y: 2.9, z: -39, color: 0xffd9a8, intensity: 22, distance: 20 });
  }

  // ── Workshop ───────────────────────────────────────────────────────────
  {
    const x1 = 25, x2 = 43, z1 = -46, z2 = -34, h = 3.7, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat);
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat, { door: { center: 34, width: 2.6 } });
    wallX(root, colliders, x1, z1, z2, h, t, wallMat, { door: { center: -40, width: 2.4 } });
    wallX(root, colliders, x2, z1, z2, h, t, wallMat);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, planeMat(0x9a968d, concreteTexture('#6a6760', 29), 6, 4, 0.95)));
    addSign(root, 'Workshop', 34, 3.95, z2 + 0.2, 3.4, 0.72, 0, '#17191c', '#e2b35a');
    // tool rack
    root.add(boxMesh(5.2, 1.7, 0.12, 33.5, 2.0, -45.72, woodMat));
    root.add(boxMesh(5.35, 0.1, 0.2, 33.5, 2.88, -45.65, darkMetal));
    // wrench silhouette
    root.add(boxMesh(0.13, 0.62, 0.06, 31.6, 2.05, -45.56, metal));
    root.add(boxMesh(0.28, 0.16, 0.08, 31.6, 2.4, -45.56, metal));
    root.add(boxMesh(0.2, 0.14, 0.08, 31.6, 1.71, -45.56, metal));
    // cutters silhouette
    root.add(boxMesh(0.09, 0.58, 0.06, 33.8, 1.95, -45.56, metal));
    root.add(boxMesh(0.16, 0.3, 0.07, 33.72, 2.35, -45.56, metal));
    root.add(boxMesh(0.16, 0.3, 0.07, 33.9, 2.35, -45.56, metal));
    // hammer + saw silhouettes
    root.add(boxMesh(0.09, 0.6, 0.06, 35.8, 2.05, -45.56, woodMat));
    root.add(boxMesh(0.34, 0.16, 0.08, 35.8, 2.38, -45.56, metal));
    root.add(boxMesh(0.08, 0.62, 0.06, 37.0, 2.0, -45.56, woodMat));
    addSign(root, 'Tools — sign out required', 33.5, 3.05, -45.6, 4.3, 0.36, 0, '#d9cba8', '#2b2620');
    addI('rack_wrench', 'Take heavy wrench', 32.0, -43.9, 2.0, 'take_tool', 'wrench');
    addI('rack_cutters', 'Take wire cutters', 34.2, -43.9, 2.0, 'take_tool', 'cutters');
    // workbench
    root.add(boxMesh(4.2, 0.12, 1.05, 40.4, 0.92, -45.35, woodMat));
    root.add(boxMesh(4.0, 0.88, 0.9, 40.4, 0.44, -45.35, darkMetal));
    root.add(boxMesh(0.28, 0.25, 0.3, 39.3, 1.12, -45.25, rustMetal));
    root.add(boxMesh(0.8, 0.24, 0.5, 41.2, 1.1, -45.3, blueMat));
    addCollider(colliders, 38.2, 42.6, -46.0, -44.7, { cam: false });
    addI('workbench', 'Workbench', 40.2, -43.4, 2.0, 'work', 'workshop');
    // shelves & barrels
    for (let i = 0; i < 2; i++) {
      const sz = -42.2 + i * 2.8;
      root.add(boxMesh(0.75, 2.2, 2.4, 42.25, 1.1, sz, std(0x555b60, 0.7, 0.3)));
      for (let k = 0; k < 3; k++) root.add(boxMesh(0.08, 0.06, 2.35, 41.85, 0.55 + k * 0.68, sz, darkMetal));
      addCollider(colliders, 41.75, 42.7, sz - 1.25, sz + 1.25, { cam: false });
    }
    for (const [bx, bz] of [[27.0, -36.4], [28.4, -36.2], [26.4, -44.8]] as [number, number][]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 10), std(0x4c5a63, 0.62, 0.45)); barrel.position.set(bx, 0.48, bz); barrel.castShadow = true; root.add(barrel);
      addCollider(colliders, bx - 0.42, bx + 0.42, bz - 0.42, bz + 0.42, { cam: false });
    }
    lamps.push({ x: 34, y: 3.3, z: -40, color: 0xffd9a8, intensity: 28, distance: 24 });
  }

  // ── Cafeteria & Kitchen ────────────────────────────────────────────────
  {
    const x1 = 25, x2 = 51, z1 = -30, z2 = -6, h = 3.8, t = 0.35;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat);
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat, { door: { center: 38, width: 3.0 } });
    wallX(root, colliders, x1, z1, z2, h, t, wallMat, { door: { center: -12, width: 2.6 } });
    wallX(root, colliders, x2, z1, z2, h, t, wallMat);
    root.add(planeMeshLocal(x2 - x1, 15, (x1 + x2) / 2, 0.035, -13.5, floorTileMat));
    root.add(planeMeshLocal(x2 - x1, 9, (x1 + x2) / 2, 0.04, -25.5, planeMat(0xbfc0b9, sidewalkTexture(), 5, 2, 0.8)));
    addSign(root, 'Cafeteria', 38, 4.25, z2 + 0.22, 4.2, 0.82, 0, '#17191c', '#e2b35a');
    addSign(root, 'Kitchen', 26.5, 3.1, -21.18, 2.2, 0.46, 0, '#ece4d0', '#3a2b1c');
    // kitchen divider with serving opening
    wallZ(root, colliders, -21, x1, x2, 3.3, 0.22, wallDark, { door: { center: 37, width: 4.4 } });
    // serving counters
    for (const [cx, w] of [[30.1, 9.0], [45.5, 9.8]] as [number, number][]) {
      root.add(boxMesh(w, 1.0, 0.85, cx, 0.5, -20.45, std(0x9a9b98, 0.55, 0.45)));
      root.add(boxMesh(w + 0.15, 0.08, 1.0, cx, 1.04, -20.45, metal));
      addCollider(colliders, cx - w / 2, cx + w / 2, -20.9, -20.0, { cam: false });
      for (let k = -1; k <= 1; k++) root.add(boxMesh(1.2, 0.07, 0.55, cx + k * (w / 3.4), 1.1, -20.45, new THREE.MeshStandardMaterial({ color: 0xe3b069, emissive: 0xc77a28, emissiveIntensity: 0.35, roughness: 0.7 })));
      root.add(boxMesh(w, 0.05, 0.06, cx, 1.72, -20.25, glassMat, false));
    }
    addI('serving', 'Serving counter', 37, -19.25, 2.2, 'prison_meal');
    // prep island job
    root.add(boxMesh(6.2, 0.94, 1.5, 33.6, 0.47, -24.6, std(0x9a9b98, 0.55, 0.45)));
    root.add(boxMesh(6.35, 0.08, 1.65, 33.6, 0.98, -24.6, metal));
    root.add(boxMesh(0.7, 0.28, 0.9, 32.0, 1.08, -24.6, std(0x4a5258, 0.5, 0.4)));
    root.add(boxMesh(0.55, 0.22, 0.6, 34.6, 1.08, -24.5, std(0xb8b1a4, 0.6)));
    addCollider(colliders, 30.4, 36.8, -25.45, -23.75, { cam: false });
    addI('prep_counter', 'Prep counter', 33.6, -23.0, 2.0, 'work', 'kitchen');
    // stoves, sink, fridges along north wall
    for (const [sx, sw] of [[28.3, 3.6], [38.5, 3.0], [45.2, 3.4], [48.9, 2.0]] as [number, number][]) {
      root.add(boxMesh(sw, 0.95, 1.05, sx, 0.48, -29.1, std(0x8f9497, 0.45, 0.6)));
      root.add(boxMesh(sw, 0.06, 1.1, sx, 0.99, -29.1, darkMetal));
      addCollider(colliders, sx - sw / 2, sx + sw / 2, -29.7, -28.5, { cam: false });
      for (let k = -1; k <= 1; k++) {
        const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 12), std(0x1c1e21, 0.4, 0.6)); burner.position.set(sx + k * (sw / 3.6), 1.04, -29.1); root.add(burner);
      }
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.52, 12), metal); pot.position.set(sx - 0.4, 1.32, -29.1); pot.castShadow = true; root.add(pot);
      const steam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.46, 0.3, 10), std(0xd8dde0, 0.9, 0, null, { transparent: true, opacity: 0.18 })); steam.position.set(sx - 0.4, 1.95, -29.1); root.add(steam);
    }
    root.add(boxMesh(1.5, 2.25, 0.95, 49.7, 1.13, -25.1, std(0xb9bdc0, 0.35, 0.55)));
    root.add(boxMesh(1.5, 2.25, 0.95, 49.7, 1.13, -26.2, std(0xb9bdc0, 0.35, 0.55)));
    addCollider(colliders, 48.95, 50.45, -26.75, -24.55, { cam: false });
    // dining tables & benches
    for (const [tx, tz] of [[31.5, -11], [31.5, -16.5], [44, -11], [44, -16.5]] as [number, number][]) {
      root.add(boxMesh(4.5, 0.1, 1.3, tx, 0.78, tz, std(0x9c9890, 0.7)));
      root.add(boxMesh(0.16, 0.74, 1.0, tx - 1.6, 0.38, tz, darkMetal));
      root.add(boxMesh(0.16, 0.74, 1.0, tx + 1.6, 0.38, tz, darkMetal));
      for (const bz of [tz - 0.95, tz + 0.95]) {
        root.add(boxMesh(4.3, 0.09, 0.36, tx, 0.48, bz, woodMat));
        root.add(boxMesh(0.12, 0.45, 0.3, tx - 1.7, 0.24, bz, darkMetal));
        root.add(boxMesh(0.12, 0.45, 0.3, tx + 1.7, 0.24, bz, darkMetal));
      }
      addCollider(colliders, tx - 2.25, tx + 2.25, tz - 1.15, tz + 1.15, { cam: false });
      // trays and cups
      root.add(boxMesh(0.55, 0.04, 0.4, tx - 0.8, 0.86, tz, orangeMat));
      root.add(boxMesh(0.55, 0.04, 0.4, tx + 0.7, 0.86, tz + 0.1, orangeMat));
    }
    // tray return & bins near east wall
    root.add(boxMesh(1.4, 0.9, 0.8, 50.0, 0.46, -7.2, std(0x5b6064, 0.6, 0.35)));
    addCollider(colliders, 49.3, 50.7, -7.6, -6.8, { cam: false });
    lamps.push({ x: 32, y: 3.3, z: -13, color: 0xffe0b8, intensity: 28, distance: 26 });
    lamps.push({ x: 44, y: 3.3, z: -12, color: 0xffe0b8, intensity: 24, distance: 24 });
  }

  // ── Checkpoint & East Gate ─────────────────────────────────────────────
  {
    const x1 = 45, x2 = 53, z1 = -4, z2 = 4, h = 3.4, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallDark);
    wallZ(root, colliders, z2, x1, x2, h, t, wallDark);
    wallX(root, colliders, x1, z1, z2, h, t, wallDark, { door: { center: 0, width: 2.4 } });
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, 0, corridorFloor));
    addSign(root, 'Checkpoint', 45.3, 3.4, 2.1, 2.4, 0.55, Math.PI / 2, '#15171a', '#d8b15c');
    // duty desk with monitors
    root.add(boxMesh(2.8, 0.08, 1.0, 50.6, 0.92, -2.8, std(0x595f65, 0.6, 0.35)));
    root.add(boxMesh(2.6, 0.86, 0.86, 50.6, 0.44, -2.8, darkMetal));
    for (const mx of [49.7, 50.6, 51.5]) {
      root.add(boxMesh(0.62, 0.44, 0.06, mx, 1.3, -3.1, darkMetal));
      root.add(boxMesh(0.52, 0.34, 0.02, mx, 1.3, -3.06, lightMat(0x7fd2e8, 0.8), false));
    }
    addCollider(colliders, 49.1, 52.1, -3.35, -2.25, { cam: false });
    // lockers along north wall
    for (let i = 0; i < 3; i++) {
      root.add(boxMesh(0.7, 1.9, 0.65, 46.1 + i * 0.78, 0.95, -3.55, std(0x42566b, 0.6, 0.35)));
    }
    addCollider(colliders, 45.7, 48.2, -3.9, -3.15, { cam: false });
    addI('duty_roster', 'Duty roster', 46.7, -2.5, 1.8, 'duty_roster');
    addI('front_gate', 'Front gate', 52.6, 0, 2.8, 'front_gate');
    // exit lights
    root.add(boxMesh(0.5, 0.18, 0.08, 53.3, 3.15, 0, lightMat(0xd05a4a, 1.2), false));
    lamps.push({ x: 49, y: 3.0, z: 0, color: 0xbfd4e0, intensity: 20, distance: 18 });
  }

  // ── Gym ────────────────────────────────────────────────────────────────
  {
    const x1 = -43, x2 = -28, z1 = 4, z2 = 22, h = 3.6, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat);
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat);
    wallX(root, colliders, x1, z1, z2, h, t, wallMat);
    wallX(root, colliders, x2, z1, z2, h, t, wallMat, { door: { center: 13, width: 2.6 } });
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, planeMat(0x777c7c, concreteTexture('#484b4b', 31), 5, 5, 0.94)));
    addSign(root, 'Gym', x2 + 0.2, 3.85, 10.5, 2.6, 0.72, Math.PI / 2, '#17191c', '#e2b35a');
    // rubber tiles lines
    for (let i = 0; i < 5; i++) root.add(boxMesh(0.04, 0.012, 17, x1 + 2.5 + i * 2.6, 0.05, 13, std(0x303434, 0.9), false));
    // weight bench
    const bench = new THREE.Group(); bench.position.set(-38, 0, 11); root.add(bench);
    bench.add(boxMesh(0.55, 0.14, 2.2, 0, 0.52, 0, std(0x3a2e2a, 0.8)));
    for (const zz of [-0.8, 0.8]) bench.add(boxMesh(0.5, 0.5, 0.1, 0, 0.25, zz, darkMetal));
    bench.add(boxMesh(1.9, 0.07, 0.07, 0, 1.28, 0.95, metal));
    const plateMat = std(0x22252a, 0.5, 0.55); const plateMat2 = std(0x363a40, 0.45, 0.6);
    for (const xx of [-0.82, 0.82]) {
      // stacked weight plates and a locking collar on each sleeve
      for (const [off, r, mat] of [[0, 0.34, plateMat], [0.07, 0.27, plateMat2], [0.13, 0.12, plateMat]] as [number, number, THREE.Material][]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 16), mat); plate.rotation.z = Math.PI / 2; plate.position.set(xx + Math.sign(xx) * off, 1.28, 0.95); plate.castShadow = true; bench.add(plate);
      }
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 10), metal); collar.rotation.z = Math.PI / 2; collar.position.set(xx + Math.sign(xx) * 0.2, 1.28, 0.95); bench.add(collar);
      bench.add(boxMesh(0.07, 0.82, 0.07, xx * 0.05, 0.9, 0.95, darkMetal));
      bench.add(boxMesh(0.1, 0.06, 0.9, xx * 0.05, 0.5, 0.95, darkMetal));
    }
    addCollider(colliders, -38.45, -37.55, 9.7, 12.2, { cam: false });
    addI('weight_bench', 'Weight bench', -36.7, 11.0, 2.0, 'workout');
    // dumbbell rack west wall
    root.add(boxMesh(0.65, 0.75, 4.6, -42.3, 0.5, 8.6, darkMetal));
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) root.add(boxMesh(0.22, 0.2, 0.46, -42.2, 0.86 + r * 0.45, 6.8 + i * 0.72, std(0x30343a, 0.5, 0.55)));
    addCollider(colliders, -42.7, -41.9, 6.2, 11.0, { cam: false });
    // punching bag on frame
    const bag = new THREE.Group(); bag.position.set(-30.6, 0, 18.6); root.add(bag);
    bag.add(boxMesh(0.1, 2.9, 0.1, 0, 1.45, -0.85, darkMetal));
    bag.add(boxMesh(0.1, 0.1, 1.1, 0, 2.86, -0.4, darkMetal));
    bag.add(boxMesh(0.05, 0.55, 0.05, 0, 2.55, 0.05, metal));
    const bagBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 1.25, 12), std(0x7a2e29, 0.75)); bagBody.position.set(0, 1.7, 0.05); bagBody.castShadow = true; bag.add(bagBody);
    addCollider(colliders, -31.15, -30.05, 17.9, 19.3, { cam: false });
    addI('punching_bag', 'Punching bag', -31.5, 18.0, 1.9, 'punching_bag');
    // mirror along north wall + lockers
    root.add(boxMesh(9.0, 2.2, 0.06, -35.5, 1.65, 4.25, std(0x9fb2bd, 0.08, 0.9)));
    for (let i = 0; i < 4; i++) root.add(boxMesh(0.8, 1.9, 0.6, -41.9 + i * 0.86, 0.95, 21.45, std(0x4a5d70, 0.6, 0.3)));
    addCollider(colliders, -42.5, -38.4, 21.05, 21.85, { cam: false });
    // treadmill-ish frames
    for (const [tx, tz] of [[-32.6, 12.4], [-32.6, 15.4]] as [number, number][]) {
      root.add(boxMesh(0.88, 0.16, 1.86, tx, 0.22, tz, darkMetal));
      root.add(boxMesh(0.62, 0.03, 1.6, tx, 0.315, tz + 0.04, std(0x1e2124, 0.85)));
      for (const sx of [-1, 1]) root.add(boxMesh(0.07, 0.07, 1.7, tx + sx * 0.42, 0.34, tz + 0.02, metal));
      for (const sx of [-1, 1]) root.add(boxMesh(0.09, 1.05, 0.09, tx + sx * 0.36, 0.8, tz - 0.78, darkMetal));
      const consoleBox = boxMesh(0.86, 0.34, 0.1, tx, 1.33, tz - 0.74, darkMetal); consoleBox.rotation.x = -0.35; root.add(consoleBox);
      const screen = boxMesh(0.5, 0.22, 0.03, tx, 1.34, tz - 0.69, std(0x7fd2e8, 0.3, 0.1, null, { emissive: 0x2f6e80, emissiveIntensity: 0.7 })); screen.rotation.x = -0.35; root.add(screen);
      for (const sx of [-1, 1]) { const rail = boxMesh(0.05, 0.05, 0.6, tx + sx * 0.36, 1.02, tz - 0.45, metal); rail.rotation.x = 0.25; root.add(rail); }
      addCollider(colliders, tx - 0.45, tx + 0.45, tz - 0.95, tz + 0.95, { cam: false });
    }
    lamps.push({ x: -36, y: 3.2, z: 13, color: 0xd8e6ee, intensity: 24, distance: 22 });
  }

  // ── Library ────────────────────────────────────────────────────────────
  {
    const x1 = -13, x2 = 4, z1 = 3, z2 = 19, h = 3.5, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat, { door: { center: -5, width: 2.6 } });
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat, { door: { center: -5, width: 2.6 } });
    wallX(root, colliders, x1, z1, z2, h, t, wallMat);
    wallX(root, colliders, x2, z1, z2, h, t, wallMat);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, floorBoardMat));
    addSign(root, 'Library', -5, 3.8, z1 - 0.2, 2.8, 0.65, Math.PI, '#17191c', '#d9b25c');
    const bookColors = [0x7a352c, 0x2f4d6b, 0x48623f, 0x8a6c2f, 0x5c3b5c, 0xb0a58e, 0x3b4a55];
    const shelf = (sx: number, sz: number, w: number, rot = 0): void => {
      const g = new THREE.Group(); g.position.set(sx, 0, sz); g.rotation.y = rot; root.add(g);
      g.add(boxMesh(w, 2.6, 0.5, 0, 1.3, 0, woodDarkDesk()));
      for (let r = 0; r < 5; r++) {
        g.add(boxMesh(w - 0.16, 0.05, 0.55, 0, 0.45 + r * 0.5, 0.02, darkMetal));
        let bx = -w / 2 + 0.25;
        let k = 0;
        while (bx < w / 2 - 0.2) {
          const bw = 0.12 + ((k * 7 + r * 3) % 5) * 0.022;
          const bh = 0.3 + ((k * 5 + r * 2) % 4) * 0.04;
          g.add(boxMesh(bw, bh, 0.34, bx, 0.49 + r * 0.5 + bh / 2, 0.22, std(bookColors[(k + r * 2) % bookColors.length], 0.9)));
          bx += bw + 0.035; k++;
        }
      }
      if (rot === 0) addCollider(colliders, sx - w / 2, sx + w / 2, sz - 0.3, sz + 0.3, { cam: false });
      else addCollider(colliders, sx - 0.3, sx + 0.3, sz - w / 2, sz + w / 2, { cam: false });
    };
    shelf(-12.35, 6.7, 5.6, Math.PI / 2);
    shelf(-12.35, 14.6, 6.4, Math.PI / 2);
    shelf(3.35, 7.5, 5.4, -Math.PI / 2);
    shelf(3.35, 15.2, 5.4, -Math.PI / 2);
    shelf(-10.3, 3.65, 4.0, 0);
    shelf(0.9, 3.65, 3.8, 0); // partial overlap of north wall door clear at x -5
    // reading tables
    for (const [tx, tz] of [[-5.0, 8.5], [-4.5, 14.5]] as [number, number][]) {
      root.add(boxMesh(3.4, 0.1, 1.35, tx, 0.77, tz, woodMat));
      for (const xx of [-1.35, 1.35]) root.add(boxMesh(0.14, 0.74, 1.0, tx + xx, 0.37, tz, darkMetal));
      for (const cx of [-0.8, 0.8]) {
        root.add(boxMesh(0.48, 0.07, 0.48, tx + cx, 0.47, tz - 1.0, std(0x4c3c30, 0.8)));
        root.add(boxMesh(0.48, 0.5, 0.07, tx + cx, 0.75, tz - 1.22, std(0x4c3c30, 0.8)));
        root.add(boxMesh(0.48, 0.07, 0.48, tx + cx, 0.47, tz + 1.0, std(0x4c3c30, 0.8)));
        root.add(boxMesh(0.48, 0.5, 0.07, tx + cx, 0.75, tz + 1.22, std(0x4c3c30, 0.8)));
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.22, 10), lightMat(0x86c98a, 1.5)); lamp.position.set(tx + cx, 1.05, tz); root.add(lamp);
      }
      addCollider(colliders, tx - 1.7, tx + 1.7, tz - 1.35, tz + 1.35, { cam: false });
      root.add(boxMesh(0.5, 0.05, 0.36, tx, 0.84, tz, std(0xd8d0bd, 0.9)));
    }
    addI('bookshelf', 'Bookshelves', -11.2, 10.6, 2.0, 'read');
    // sorting cart job near south-west
    root.add(boxMesh(1.4, 0.82, 0.75, -9.9, 0.45, 17.8, std(0x4f5d68, 0.55, 0.35)));
    root.add(boxMesh(0.2, 0.2, 0.2, -10.4, 0.96, 17.8, orangeMat));
    root.add(boxMesh(0.2, 0.2, 0.2, -9.7, 0.96, 17.8, blueMat));
    addCollider(colliders, -10.65, -9.15, 17.35, 18.25, { cam: false });
    addI('sorting_cart', 'Sorting cart', -9.9, 16.6, 1.8, 'work', 'library');
    root.add(boxMesh(1.2, 0.8, 0.3, -12.0, 1.0, 18.2, woodMat));
    lamps.push({ x: -5, y: 3.1, z: 11, color: 0xffd9a8, intensity: 22, distance: 20 });
  }

  // ── Commissary ─────────────────────────────────────────────────────────
  {
    const x1 = -26, x2 = -15, z1 = 6, z2 = 19, h = 3.4, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat, { door: { center: -20.5, width: 2.6 } });
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat);
    wallX(root, colliders, x1, z1, z2, h, t, wallMat);
    wallX(root, colliders, x2, z1, z2, h, t, wallMat);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, floorTileMat));
    addSign(root, 'Commissary', -20.5, 3.8, z1 - 0.2, 3.2, 0.7, Math.PI, '#17191c', '#e2b35a', 'Order window · 07:00 to 20:30');
    addSign(root, 'Order window', -20.5, 3.06, 16.72, 2.3, 0.44, Math.PI, '#17191c', '#e2b35a');

    // Clerk counter along the south side, with a barred front and a service gap in the middle.
    const cw = 9.6, cz = 17.05;
    root.add(boxMesh(cw, 0.98, 0.82, -20.5, 0.49, cz, std(0x8b9195, 0.62, 0.3)));
    root.add(boxMesh(cw + 0.12, 0.07, 0.06, -20.5, 0.05, cz - 0.44, darkMetal));
    root.add(boxMesh(cw + 0.2, 0.08, 0.98, -20.5, 1.02, cz - 0.03, metal));
    addCollider(colliders, -25.3, -15.7, 16.6, 17.5, { cam: false, tag: 'commissary_counter' });
    // bars above the counter, open at the service window
    for (let bx = -25.15; bx <= -15.86; bx += 0.24) {
      if (bx > -22.35 && bx < -18.65) continue;
      root.add(boxMesh(0.045, 1.72, 0.045, bx, 1.93, 16.63, darkMetal, false));
    }
    root.add(boxMesh(cw, 0.12, 0.1, -20.5, 2.82, 16.63, darkMetal, false));
    for (const fx of [-22.36, -18.64]) root.add(boxMesh(0.11, 1.85, 0.12, fx, 1.94, 16.63, darkMetal));
    root.add(boxMesh(3.7, 0.07, 0.2, -20.5, 2.74, 16.63, darkMetal, false));
    // call bell and a stack of order slips on the counter
    const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 12), darkMetal); bellBase.position.set(-19.2, 1.08, 16.82); root.add(bellBase);
    const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(0xc9aa5a, 0.3, 0.75)); bellDome.position.set(-19.2, 1.105, 16.82); root.add(bellDome);
    root.add(boxMesh(0.32, 0.05, 0.22, -21.7, 1.09, 16.85, std(0xe8e1cb, 0.9)));
    root.add(boxMesh(0.42, 0.24, 0.05, -23.6, 1.18, 16.75, std(0x2f3338, 0.6, 0.3))); // small clipboard stand
    // back shelves behind the clerk, stacked with goods
    const goodsCols = [0xd98a2b, 0xc8402f, 0x2f5f8a, 0xe0d6a8, 0x4f7a4a, 0x7a4a2a, 0xe8c14a, 0x5a5f66, 0xb04a3a, 0xdcd6c8];
    const shelve = (cx: number, seed: number): void => {
      root.add(boxMesh(3.4, 2.1, 0.08, cx, 1.05, 18.84, std(0x3a3f44, 0.85)));
      for (let sx = -1.68; sx <= 1.69; sx += 1.68) root.add(boxMesh(0.08, 2.1, 0.5, cx + sx, 1.05, 18.6, std(0x4a5056, 0.7, 0.25)));
      for (let r = 0; r < 4; r++) {
        const y = 0.42 + r * 0.52;
        root.add(boxMesh(3.36, 0.05, 0.5, cx, y, 18.6, std(0x8a8f94, 0.6, 0.3)));
        for (let k = 0; k < 5; k++) {
          const gx = cx - 1.24 + k * 0.62; const col = goodsCols[(seed * 7 + r * 5 + k * 3) % goodsCols.length];
          if ((seed + r + k) % 4 === 0) {
            for (const ox of [-0.13, 0.13]) { // two cans
              const can = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 8), std(col, 0.4, 0.5)); can.position.set(gx + ox, y + 0.14, 18.56); root.add(can);
            }
          } else {
            const bw = 0.34 + ((seed + r + k) % 3) * 0.06; const bh = 0.24 + ((seed * 2 + k + r) % 3) * 0.07;
            root.add(boxMesh(bw, bh, 0.3, gx, y + 0.03 + bh / 2, 18.56, std(col, 0.75)));
          }
        }
      }
      addCollider(colliders, cx - 1.72, cx + 1.72, 18.3, 18.85, { cam: false, tag: 'commissary_shelves' });
    };
    shelve(-24.4, 1); shelve(-20.5, 2); shelve(-16.6, 3);
    // price board over the shelves
    const boardTex = paperTexture(['BLACKRIDGE COMMISSARY', 'Snacks · Coffee & drinks · Hygiene', 'Clothing · Mail · Radio & TV', 'No tobacco. No credit.', 'Count your change at the window.'], '#e8e0c9', '#2a241b', 512, 256);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.9 }));
    board.position.set(-20.5, 2.72, 18.83); board.rotation.y = Math.PI; root.add(board);
    // house rules on the west wall
    const rulesTex = paperTexture(['COMMISSARY RULES', '1. One order slip per inmate.', '2. No tobacco. No credit.', '3. Check your bag at the window.', '4. Cell goods go to the cell.', '5. The window closes at 20:30.', '6. Count is called on time.'], '#e3dcc6', '#2a241b', 256, 320);
    const rules = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.56), new THREE.MeshStandardMaterial({ map: rulesTex, roughness: 0.9 }));
    rules.position.set(x1 + 0.17, 1.95, 12.4); rules.rotation.y = Math.PI / 2; root.add(rules);
    // waiting bench on the west wall and queue lines on the floor
    root.add(boxMesh(0.42, 0.07, 2.2, -25.2, 0.46, 11.2, woodMat));
    for (const bz of [10.3, 12.1]) { root.add(boxMesh(0.36, 0.44, 0.08, -25.2, 0.22, bz, darkMetal)); root.add(boxMesh(0.06, 0.44, 0.06, -25.02, 0.68, bz, darkMetal)); }
    addCollider(colliders, -25.45, -24.95, 10.0, 12.4, { cam: false, tag: 'bench' });
    for (const qz of [14.6, 15.5]) root.add(boxMesh(3.4, 0.012, 0.07, -20.5, 0.046, qz, std(0xc9a23a, 0.8), false));
    // ceiling light
    root.add(boxMesh(1.4, 0.07, 0.24, -20.5, 3.22, 12.2, lightMat(0xd9efff, 2.2), false));
    root.add(boxMesh(1.6, 0.04, 0.32, -20.5, 3.27, 12.2, darkMetal, false));
    lamps.push({ x: -20.5, y: 3.05, z: 12.4, color: 0xffe0b8, intensity: 24, distance: 19 });
    addI('commissary', 'Commissary window', -20.5, 15.5, 2.4, 'commissary');
  }

  // ── Medical ────────────────────────────────────────────────────────────
  {
    const x1 = -6, x2 = 10, z1 = 25, z2 = 40, h = 3.5, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat, { door: { center: 2, width: 2.6 } });
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat);
    wallX(root, colliders, x1, z1, z2, h, t, wallMat);
    wallX(root, colliders, x2, z1, z2, h, t, wallMat);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, planeMat(0xc4c6c0, sidewalkTexture(), 5, 5, 0.8)));
    addSign(root, 'Medical', 2, 3.9, z1 - 0.2, 2.8, 0.68, Math.PI, '#1b1d20', '#d9b25c');
    addSign(root, '+', x1 - 0.2, 2.05, 31.2, 1.0, 1.0, -Math.PI / 2, '#e7e3da', '#2f7a52');
    for (const cz of [28.8, 32.0, 35.2]) {
      const cot = new THREE.Group(); cot.position.set(7.9, 0, cz); root.add(cot);
      cot.add(boxMesh(1.0, 0.08, 2.1, 0, 0.5, 0, darkMetal));
      cot.add(boxMesh(0.92, 0.16, 2.0, 0, 0.62, 0, std(0xe0ded7, 0.9)));
      cot.add(boxMesh(0.7, 0.06, 1.15, 0, 0.72, 0.32, std(0x7d9a94, 0.9)));
      cot.add(boxMesh(0.56, 0.11, 0.34, 0, 0.735, -0.74, std(0xeff0eb, 0.9)));
      // head and foot boards, side rails and casters
      for (const zz of [-1.02, 1.02]) { cot.add(boxMesh(0.98, 0.06, 0.06, 0, 0.86, zz, metal)); for (const xx of [-0.44, 0.44]) cot.add(boxMesh(0.06, 0.5, 0.06, xx, 0.6, zz, darkMetal)); }
      for (const xx of [-0.47, 0.47]) { cot.add(boxMesh(0.04, 0.04, 1.2, xx, 0.78, 0.2, metal)); for (const zz of [-0.4, 0.8]) cot.add(boxMesh(0.05, 0.22, 0.05, xx, 0.66, zz, metal)); }
      for (const zz of [-0.9, 0.9]) for (const xx of [-0.4, 0.4]) {
        cot.add(boxMesh(0.05, 0.3, 0.05, xx, 0.32, zz, darkMetal));
        const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), std(0x16181a, 0.7)); caster.rotation.z = Math.PI / 2; caster.position.set(xx, 0.07, zz); cot.add(caster);
      }
      addCollider(colliders, 7.35, 8.45, cz - 1.08, cz + 1.08, { cam: false });
      // privacy curtain rail
      root.add(boxMesh(0.06, 0.08, 2.4, 7.1, 2.8, cz + 1.55, metal, false));
      root.add(boxMesh(0.04, 2.0, 2.1, 7.1, 1.75, cz + 1.55, std(0xc9d5cf, 0.95, 0, null, { transparent: true, opacity: 0.6 }), false));
    }
    addI('medical_cot', 'Medical cot', 6.2, 32.4, 2.2, 'medical_cot');
    // medicine cabinet along north wall
    root.add(boxMesh(2.3, 1.0, 0.5, 8.2, 1.9, 25.7, std(0xd8dad5, 0.6, 0.15)));
    root.add(boxMesh(1.0, 0.55, 0.03, 8.2, 1.9, 25.98, std(0xa9c4c2, 0.15, 0.35)));
    addI('medicine_cabinet', 'Medicine cabinet', 7.9, 26.9, 1.8, 'medicine_cabinet');
    // doctor's desk
    root.add(boxMesh(2.2, 0.1, 1.0, -3.6, 0.86, 37.0, woodMat));
    root.add(boxMesh(2.0, 0.82, 0.8, -3.6, 0.42, 37.0, std(0x70767a, 0.7)));
    root.add(boxMesh(0.62, 0.42, 0.06, -3.9, 1.18, 37.0, darkMetal));
    root.add(boxMesh(0.52, 0.33, 0.02, -3.9, 1.18, 37.04, lightMat(0x7fd2e8, 0.6), false));
    addCollider(colliders, -4.8, -2.4, 36.4, 37.6, { cam: false });
    // sink counter along west wall
    root.add(boxMesh(0.65, 0.9, 3.6, -5.45, 0.45, 29.0, std(0xaab0b2, 0.5, 0.35)));
    root.add(boxMesh(0.45, 0.08, 0.55, -5.42, 0.93, 29.0, std(0x7a8589, 0.3, 0.6)));
    addCollider(colliders, -5.85, -5.05, 27.1, 30.9, { cam: false });
    lamps.push({ x: 2, y: 3.1, z: 32, color: 0xe0eff5, intensity: 22, distance: 20 });
  }

  // ── Maintenance ────────────────────────────────────────────────────────
  const hatch = { group: new THREE.Group(), lid: new THREE.Group() };
  {
    const x1 = -22, x2 = -8, z1 = 26, z2 = 43, h = 3.4, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallMat, { door: { center: -15, width: 2.4 } });
    wallZ(root, colliders, z2, x1, x2, h, t, wallMat);
    wallX(root, colliders, x1, z1, z2, h, t, wallDark);
    wallX(root, colliders, x2, z1, z2, h, t, wallDark);
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, planeMat(0x9a968d, concreteTexture('#64615b', 37), 5, 6, 0.96)));
    addSign(root, 'Maintenance', -15, 3.7, z1 - 0.2, 3.6, 0.68, Math.PI, '#1a1a1c', '#d7b15e');
    // boiler
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 2.9, 16), rustMetal); boiler.position.set(-10.2, 1.45, 40.2); boiler.castShadow = true; root.add(boiler);
    root.add(boxMesh(0.2, 2.6, 0.2, -10.2, 3.6, 40.2, metal));
    addCollider(colliders, -11.25, -9.15, 39.15, 41.25, { cam: false });
    // pipes along east wall and ceiling
    for (const px of [-8.55, -8.35]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 15.5, 8), std(0x7d6c55, 0.65, 0.45)); pipe.position.set(px, 2.65, 34); root.add(pipe);
    }
    for (let z = 27; z < 42; z += 3.1) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.35, 8), std(0x51575d, 0.6, 0.5)); c.rotation.x = Math.PI / 2; c.position.set(-16.6, 2.95, z); root.add(c); }
    // shelf unit west wall
    for (const sz of [33.0, 36.0]) {
      root.add(boxMesh(0.8, 2.2, 2.5, -21.3, 1.1, sz, std(0x545a5f, 0.7, 0.3)));
      for (let k = 0; k < 3; k++) root.add(boxMesh(0.86, 0.06, 2.55, -21.3, 0.55 + k * 0.68, sz, darkMetal));
      for (let k = 0; k < 3; k++) root.add(boxMesh(0.45, 0.4, 0.5, -21.2, 0.78 + k * 0.68, sz - 0.65 + k * 0.6, std([0x8a6c3f, 0x5e6d4d, 0x7b4a35][k], 0.9)));
      addCollider(colliders, -21.75, -20.85, sz - 1.3, sz + 1.3, { cam: false });
    }
    for (const [cx, cz, cs] of [[-20.6, 39.9, 1.1], [-19.2, 40.3, 0.9], [-9.5, 31.0, 1.0]] as [number, number, number][]) {
      root.add(boxMesh(cs, cs, cs, cx, cs / 2, cz, woodMat));
      addCollider(colliders, cx - cs / 2, cx + cs / 2, cz - cs / 2, cz + cs / 2, { cam: false });
    }
    // fuse box / breaker panel
    root.add(boxMesh(0.22, 1.15, 0.85, -21.72, 1.55, 29.0, std(0x6d757d, 0.5, 0.5)));
    root.add(boxMesh(0.05, 0.3, 0.6, -21.58, 1.72, 29.0, std(0xe0b437, 0.5)));
    root.add(boxMesh(0.1, 0.26, 0.1, -21.55, 1.22, 29.0, redMat));
    addI('breaker', 'Breaker panel', -20.9, 29.0, 1.9, 'breaker');
    // floor hatch
    hatch.group.position.set(-15, 0.06, 38.2); root.add(hatch.group);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.07, 20), darkMetal); ring.position.y = 0.01; hatch.group.add(ring);
    hatch.lid.position.set(0, 0.07, 0); hatch.group.add(hatch.lid);
    const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.08, 20), std(0x5b4c3d, 0.68, 0.55)); hatch.lid.add(lidDisc);
    hatch.lid.userData.noMerge = true;
    hatch.lid.add(boxMesh(1.55, 0.05, 0.11, 0, 0.06, 0, darkMetal));
    hatch.lid.add(boxMesh(0.11, 0.05, 1.55, 0, 0.06, 0, darkMetal));
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; hatch.lid.add(boxMesh(0.1, 0.06, 0.1, Math.cos(a) * 0.7, 0.07, Math.sin(a) * 0.7, metal)); }
    addI('hatch', 'Floor hatch', -15, 37.0, 2.1, 'hatch');
    // hanging trouble light
    root.add(boxMesh(0.16, 0.16, 0.16, -15, 2.9, 36, lightMat(0xffcf8a, 1.8), false));
    lamps.push({ x: -15, y: 2.8, z: 34, color: 0xffcf96, intensity: 22, distance: 22 });
  }

  // ── Solitary ───────────────────────────────────────────────────────────
  let solitaryDoor: Collider | null = null;
  {
    const x1 = -51, x2 = -37, z1 = 25, z2 = 42, h = 3.5, t = 0.3;
    wallZ(root, colliders, z1, x1, x2, h, t, wallDark);
    wallZ(root, colliders, z2, x1, x2, h, t, wallDark);
    wallX(root, colliders, x1, z1, z2, h, t, wallDark);
    wallX(root, colliders, x2, z1, z2, h, t, wallDark, { door: { center: 33.5, width: 2.2 } });
    solitaryDoor = addCollider(colliders, x2 - 0.25, x2 + 0.25, 32.35, 34.65, { id: 'solitary_door', enabled: false, nav: false });
    root.add(planeMeshLocal(x2 - x1, z2 - z1, (x1 + x2) / 2, 0.035, (z1 + z2) / 2, planeMat(0x7e7b74, concreteTexture('#55524d', 41), 5, 6, 0.96)));
    addSign(root, 'Solitary', x2 + 0.22, 3.65, 33.5, 2.6, 0.64, Math.PI / 2, '#141416', '#b8a27a');
    // three barred cells along the west wall
    for (const pz of [30.5, 36.0]) wallZ(root, colliders, pz, x1, -46.3, 3.2, 0.18, wallDark, { cam: false });
    addCollider(colliders, -46.42, -46.18, 25.2, 41.8, { tag: 'solitary_bars' });
    for (let z = 25.35; z < 41.8; z += 0.27) root.add(boxMesh(0.06, 3.05, 0.06, -46.3, 1.55, z, metal, false));
    root.add(boxMesh(0.1, 0.11, 16.6, -46.3, 1.15, 33.5, metal, false));
    root.add(boxMesh(0.1, 0.11, 16.6, -46.3, 2.95, 33.5, metal, false));
    // cot in middle cell & slot window (visual through bars)
    root.add(boxMesh(0.95, 0.12, 2.2, -48.8, 0.45, 33.2, darkMetal));
    root.add(boxMesh(0.86, 0.12, 2.05, -48.8, 0.56, 33.2, std(0x777268, 0.96)));
    root.add(boxMesh(0.12, 0.5, 1.1, x1 + 0.16, 2.5, 33.2, std(0x9fb6c2, 0.2, 0.4)));
    root.add(boxMesh(2.0, 0.42, 0.55, -45.0, 0.5, 29.5, std(0x5f5c55, 0.85)));
    addCollider(colliders, -46.0, -44.0, 29.2, 29.8, { cam: false });
    // heavy steel door leaf framing
    root.add(boxMesh(0.18, 3.0, 0.2, x2, 1.5, 32.3, darkMetal));
    root.add(boxMesh(0.18, 3.0, 0.2, x2, 1.5, 34.7, darkMetal));
    addI('solitary_cot', 'Solitary cot', -45.2, 33.3, 2.2, 'serve_time');
    lamps.push({ x: -43, y: 2.9, z: 33.5, color: 0xffd9a8, intensity: 14, distance: 16 });
  }

  // ── Yard & Fences ──────────────────────────────────────────────────────
  {
    const fxMatBase = chainlinkTexture();
    const fenceMat = (len: number, vertical: boolean): THREE.MeshStandardMaterial => {
      const t = fxMatBase.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, len / 2.0), 1.6);
      return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.28, side: THREE.DoubleSide, roughness: 0.55, metalness: 0.5, color: vertical ? 0xc8cdd2 : 0xbfc4c8 });
    };
    const postMat = std(0x4c5359, 0.55, 0.65);
    const addFence = (x1: number, z1: number, x2: number, z2: number, gap?: { center: number; width: number }): void => {
      const alongX = Math.abs(z2 - z1) < 0.01;
      const a = alongX ? Math.min(x1, x2) : Math.min(z1, z2), b = alongX ? Math.max(x1, x2) : Math.max(z1, z2);
      const segs: [number, number][] = [];
      if (gap) { const g0 = gap.center - gap.width / 2, g1 = gap.center + gap.width / 2; if (g0 > a) segs.push([a, g0]); if (g1 < b) segs.push([g1, b]); }
      else segs.push([a, b]);
      for (const [s0, s1] of segs) {
        const len = s1 - s0, mid = (s0 + s1) / 2;
        const net = new THREE.Mesh(new THREE.PlaneGeometry(len, 3.0), fenceMat(len, !alongX));
        net.position.set(alongX ? mid : x1, 1.55, alongX ? z1 : mid); net.rotation.y = alongX ? 0 : Math.PI / 2; root.add(net);
        root.add(alongX ? boxMesh(len, 0.07, 0.07, mid, 3.08, z1, postMat, false) : boxMesh(0.07, 0.07, len, x1, 3.08, mid, postMat, false));
        for (let p = Math.ceil(s0 / 4) * 4; p <= s1 + 0.01; p += 4) root.add(alongX ? boxMesh(0.1, 3.2, 0.1, p, 1.6, z1, postMat, false) : boxMesh(0.1, 3.2, 0.1, x1, 1.6, p, postMat, false));
        if (alongX) addCollider(colliders, s0, s1, z1 - 0.08, z1 + 0.08, { cam: false, tag: 'fence' });
        else addCollider(colliders, x1 - 0.08, x1 + 0.08, s0, s1, { cam: false, tag: 'fence' });
      }
    };
    // west gate at z 21.4..24.6
    addFence(25, 7, 25, 39, { center: 23, width: 3.2 });
    addFence(25, 7, 43, 7);
    addFence(43, 7, 43, 39);
    addFence(25, 39, 43, 39);
    // gate posts
    for (const gz of [21.25, 24.75]) root.add(boxMesh(0.18, 3.5, 0.18, 25, 1.75, gz, postMat));
    addSign(root, 'Yard', 24.9, 3.55, 23, 1.8, 0.52, -Math.PI / 2, '#1a1c1e', '#d9b25c');
    // basketball court
    const court = planeMeshLocal(14, 10.5, 34, 0.045, 14.6, std(0x53625d, 0.95)); root.add(court);
    const lineMat = std(0xd8d5c8, 0.85);
    for (const zz of [9.35, 19.85]) root.add(boxMesh(14, 0.015, 0.08, 34, 0.06, zz, lineMat, false));
    for (const xx of [27, 41]) root.add(boxMesh(0.08, 0.015, 10.5, xx, 0.06, 14.6, lineMat, false));
    root.add(boxMesh(14, 0.015, 0.08, 34, 0.06, 14.6, lineMat, false));
    const keyCircle = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.5, 24), lineMat); keyCircle.rotation.x = -Math.PI / 2; keyCircle.position.set(34, 0.065, 11.0); root.add(keyCircle);
    // centre circle, the far key and lane boxes for the other half of the court
    const midCircle = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.08, 36), lineMat); midCircle.rotation.x = -Math.PI / 2; midCircle.position.set(34, 0.064, 14.6); root.add(midCircle);
    const farKey = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.5, 24), lineMat); farKey.rotation.x = -Math.PI / 2; farKey.position.set(34, 0.065, 18.2); root.add(farKey);
    for (const zz of [11.6, 17.6]) root.add(boxMesh(4.2, 0.015, 0.08, 34, 0.062, zz, lineMat, false));
    for (const xx of [31.9, 36.1]) root.add(boxMesh(0.08, 0.015, 6.0, xx, 0.062, 14.6, lineMat, false));
    for (const [hx, hz, ang] of [[27.6, 12.5, 0.5], [40.4, 16.7, -0.6], [27.6, 16.7, -0.5], [40.4, 12.5, 0.6]] as [number, number, number][]) {
      root.add(boxMesh(0.62, 0.012, 0.62, hx, 0.092, hz, std(0x6d7b78, 0.95), false));
    }
    // corner markings and a row of cones by the yard crew cart
    for (const zz of [21.2, 22.6, 24.0]) { const cn = createCone(); cn.position.set(28.9 + (zz - 21.2) * 0.05, 0.03, zz); root.add(cn); }
    const cn2 = createCone(); cn2.position.set(42.2, 0.03, 33.6); root.add(cn2);
    // extra bench along the east fence
    root.add(boxMesh(0.6, 0.1, 2.4, 42.1, 0.5, 26.0, woodMat));
    root.add(boxMesh(0.1, 0.62, 2.4, 42.4, 0.84, 26.0, woodMat));
    for (const lz of [25.1, 26.9]) root.add(boxMesh(0.5, 0.46, 0.09, 42.05, 0.25, lz, darkMetal));
    addCollider(colliders, 41.75, 42.5, 24.7, 27.3, { cam: false });
    // hoop
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.9, 8), postMat); pole.position.set(34, 1.95, 8.05); pole.castShadow = true; root.add(pole);
    root.add(boxMesh(0.1, 0.1, 1.0, 34, 3.55, 8.5, postMat));
    root.add(boxMesh(1.7, 1.05, 0.08, 34, 3.35, 8.95, std(0xd7d3c8, 0.7)));
    root.add(boxMesh(0.62, 0.45, 0.02, 34, 3.25, 8.99, std(0x8f2d26, 0.7), false));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 6, 16), std(0xc86a25, 0.55, 0.4)); rim.rotation.x = Math.PI / 2; rim.position.set(34, 3.02, 9.38); root.add(rim);
    addCollider(colliders, 33.85, 34.15, 7.9, 8.2, { cam: false });
    addI('basketball', 'Basketball hoop', 34, 9.9, 2.3, 'basketball');
    // weights corner
    root.add(boxMesh(0.55, 0.14, 2.1, 41.4, 0.5, 31.2, std(0x39302c, 0.85)));
    for (const zz of [30.3, 32.1]) root.add(boxMesh(0.5, 0.46, 0.1, 41.4, 0.24, zz, darkMetal));
    root.add(boxMesh(0.08, 1.15, 0.08, 41.0, 0.92, 30.2, darkMetal)); root.add(boxMesh(0.08, 1.15, 0.08, 41.0, 0.92, 32.2, darkMetal));
    root.add(boxMesh(0.07, 0.07, 2.1, 41.0, 1.45, 31.2, metal));
    for (const zz of [30.45, 31.95]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12), darkMetal); pl.rotation.z = Math.PI / 2; pl.position.set(41.0, 1.45, zz); root.add(pl); }
    addCollider(colliders, 40.85, 41.85, 30.0, 32.4, { cam: false });
    addI('yard_weights', 'Weights', 39.9, 31.2, 1.9, 'workout');
    // bleachers along south fence
    for (let i = 0; i < 3; i++) {
      root.add(boxMesh(12, 0.32, 0.72, 34, 0.2 + i * 0.34, 37.15 + i * 0.7, std(0x8b8e92, 0.75, 0.25)));
    }
    addCollider(colliders, 28, 40, 36.75, 38.85, { cam: false });
    addI('bleachers', 'Bleachers', 34, 35.8, 2.2, 'bleachers');
    // yard detail cart
    root.add(boxMesh(0.9, 0.85, 0.7, 27.0, 0.48, 8.8, std(0x4c6772, 0.6, 0.3)));
    root.add(boxMesh(0.06, 1.7, 0.06, 27.35, 1.0, 8.8, woodMat));
    root.add(boxMesh(0.4, 0.08, 0.18, 27.35, 1.82, 8.8, std(0xb5964a, 0.8)));
    addCollider(colliders, 26.5, 27.5, 8.4, 9.2, { cam: false });
    addI('yard_detail', 'Yard crew cart', 28.3, 9.7, 1.9, 'work', 'yard');
    lamps.push({ x: 30, y: 5.6, z: 21, color: 0xffd9a8, intensity: 22, distance: 26 });
    lamps.push({ x: 39, y: 5.6, z: 30, color: 0xffd9a8, intensity: 20, distance: 24 });
  }

  // ── Loading Dock & Laundry Truck ───────────────────────────────────────
  const truck = new THREE.Group();
  {
    // open shed frame
    const postMat2 = std(0x454b51, 0.6, 0.5);
    for (const [px, pz] of [[46.1, 10.2], [53.4, 10.2], [46.1, 21.8], [53.4, 21.8]] as [number, number][]) {
      root.add(boxMesh(0.26, 4.2, 0.26, px, 2.1, pz, postMat2));
      addCollider(colliders, px - 0.18, px + 0.18, pz - 0.18, pz + 0.18, { cam: false });
    }
    root.add(boxMesh(8.0, 0.2, 12.4, 49.8, 4.25, 16.0, planeMat(0x8a8f93, metalTexture('#7b8085', 9), 3, 4, 0.7)));
    root.add(boxMesh(8.2, 0.34, 0.28, 49.8, 4.05, 10.0, postMat2, false));
    root.add(boxMesh(8.2, 0.34, 0.28, 49.8, 4.05, 22.0, postMat2, false));
    root.add(boxMesh(0.95, 0.1, 0.3, 49.0, 3.85, 16.0, lightMat(0xffd9a2, 1.8), false));
    addSign(root, 'Loading Dock', 53.58, 5.0, 18.0, 3.7, 0.7, -Math.PI / 2, '#17191c', '#d7b15e');
    // crate stacks
    const cratePos: [number, number, number][] = [[52.9, 20.7, 1.2], [52.7, 19.4, 0.9], [52.8, 11.2, 1.1], [51.8, 11.4, 0.8]];
    for (const [cx, cz, cs] of cratePos) {
      root.add(boxMesh(cs, cs, cs, cx, cs / 2, cz, woodMat));
      addCollider(colliders, cx - cs / 2, cx + cs / 2, cz - cs / 2, cz + cs / 2, { cam: false });
    }
    root.add(boxMesh(0.8, 0.8, 0.8, 52.9, 1.6, 20.75, woodMat));
    // laundry truck
    const tm = createVehicleMesh('truck', '#e4e0d5');
    truck.add(tm.group); truck.position.set(50, 0, 16); truck.rotation.y = 0; root.add(truck);
    for (const zz of [-0.95]) {
      const panelTex = signTexture('Blackridge Laundry', '#e9e5da', '#2a4b68', 'Linen Service');
      const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.65 });
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.9), panelMat);
      panel.position.set(50 - 1.17, 2.1, 16 + zz); panel.rotation.y = -Math.PI / 2; root.add(panel);
      const panel2 = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.9), panelMat);
      panel2.position.set(50 + 1.17, 2.1, 16 + zz); panel2.rotation.y = Math.PI / 2; root.add(panel2);
    }
    addCollider(colliders, 48.72, 51.28, 12.95, 19.05, { cam: false, tag: 'truck' });
    addI('laundry_truck', 'Laundry truck', 47.2, 16, 2.6, 'laundry_truck');
    addI('service_gate', 'Service gate', 52.1, 31.0, 2.7, 'service_gate');
    lamps.push({ x: 49.2, y: 3.7, z: 16, color: 0xffd49a, intensity: 22, distance: 20 });
    lamps.push({ x: 52.3, y: 4.4, z: 31, color: 0xffe0b0, intensity: 16, distance: 18 });
  }

  // ── Facility dressing: modeled props from the Enhanced Low Poly library ──
  {
    const put = (make: () => THREE.Object3D, x: number, z: number, rot = 0, y = 0): THREE.Object3D => {
      const m = make(); m.position.set(x, y, z); m.rotation.y = rot; root.add(m); return m;
    };
    const solid = (x: number, z: number, hx: number, hz: number): void => { addCollider(colliders, x - hx, x + hx, z - hz, z + hz, { cam: false }); };

    // Checkpoint / guard room (x 45..53, z -4..4): weapon rack, evidence locker, desk radio, water cooler
    put(() => createWeaponRackModel(), 46.9, 3.72, Math.PI, 1.45);
    put(() => createEvidenceLockerModel(), 45.98, 2.78, Math.PI / 2); solid(45.98, 2.78, 0.3, 0.45);
    put(() => createRadioProp(), 50.95, -2.3, 0.3, 1.0);
    put(() => createWaterCoolerModel(), 52.5, -3.05, 0); solid(52.5, -3.05, 0.28, 0.28);

    // Medical (x -6..10, z 25..40): gurney, wheelchair, medical bags
    put(() => createGurneyModel(), -1.9, 26.5, 0); solid(-1.9, 26.5, 0.42, 1.05);
    put(() => createWheelchairModel(), -5.1, 34.6, Math.PI / 2);
    put(() => createEquipmentMesh('first_aid_kit') ?? createStorageToteModel(0xd8e2e0), -4.85, 31.7, 0.3);
    put(() => createDuffelBagModel(0x2f5a4a), -5.15, 32.5, -0.4);

    // Laundry (x -40..-27, z -29..-9): cleaning cart, mop bucket, broom, storage totes
    put(() => createCleaningCartModel(), -28.0, -10.9, 0, 0); solid(-28.0, -10.9, 0.38, 0.32);
    put(() => createMopBucketModel(), -38.3, -10.6, 0.4);
    put(() => createBroomModel(), -27.45, -12.2, -Math.PI / 2);
    put(() => createStorageToteModel(0x4a6a8a), -28.7, -12.7, 0.2);
    put(() => createStorageToteModel(0x8a6a3a), -29.6, -12.5, -0.3);

    // Workshop (x 25..43, z -46..-34): pallets, crates, totes
    put(() => createPalletModel(), 36.9, -36.3, 0.2); solid(36.9, -36.3, 0.6, 0.55);
    put(() => createCrateStackModel(), 39.3, -36.1, 0.1); solid(39.3, -36.1, 0.55, 0.5);
    put(() => createStorageToteModel(0x5c6a78), 26.4, -44.9, 0); put(() => createStorageToteModel(0x7a5a3a), 27.4, -45.0, 0.3);

    // Cafeteria / rec hall (x 25..51, z -30..-6): vending machine, water cooler, arcade, payphone
    put(() => createVendingMachineModel(0x8a2f2a), 25.62, -27.2, Math.PI / 2); solid(25.62, -27.2, 0.42, 0.6);
    put(() => createWaterCoolerModel(), 25.6, -25.3, Math.PI / 2); solid(25.6, -25.3, 0.28, 0.28);
    put(() => createArcadeModel(0x2b3f6b, 0x3fa8d8), 49.7, -7.1, Math.PI); solid(49.7, -7.1, 0.5, 0.42);
    put(() => createPayphoneModel(), 47.4, -6.4, Math.PI, 1.55);

    // Yard (x 25..43, z 7..39): barricades and a pallet stack near the west fence
    put(() => createBarricadeModel(true), 36.4, 33.2, 0.08); solid(36.4, 33.2, 0.95, 0.3);
    put(() => createBarricadeModel(true), 38.4, 33.35, -0.05); solid(38.4, 33.35, 0.95, 0.3);
    put(() => createPalletModel(), 26.4, 34.8, 0.15); solid(26.4, 34.8, 0.6, 0.55);

    // Outside the front gate (x > 54): guard booth, barbed-wire posts, bollards and the transport fleet
    put(() => createGuardBoothModel(0x46566a, 'SECURITY'), 56.1, 5.3, Math.PI); solid(56.1, 5.3, 0.95, 0.95);
    for (const pz of [-11.8, -8.4, 8.6, 12.0]) put(() => createBarbedWirePostModel(2.6, true), 55.1, pz, 0);
    for (const bz of [-4.4, 4.4]) put(() => createBollardModel(0x2c3440), 55.4, bz, 0);
    const parkUnit = (kind: 'prison_bus' | 'prison_van', x: number, z: number, yaw: number, hw: number, hl: number): void => {
      const vm = createVehicleMesh(kind, '#dfe3e6');
      vm.headLamp.removeFromParent(); vm.beams.removeFromParent();
      vm.group.position.set(x, 0, z); vm.group.rotation.y = yaw; root.add(vm.group);
      addCollider(colliders, x - hw, x + hw, z - hl, z + hl, { cam: false, tag: 'parked' });
    };
    parkUnit('prison_bus', 59.6, -8.1, 0.04, 1.2, 4.75);
    parkUnit('prison_van', 59.6, 6.9, -0.03, 1.06, 2.52);
  }

  // ── Loot containers: bins, crates, lockers, carts and dumpsters ────────
  {
    // data format: "storageKey|Display name|kind|rich"
    const box = (key: string, label: string, kind: string, model: THREE.Object3D, x: number, z: number, rot: number, colX: number, colZ: number, rich = 0): void => {
      model.position.set(x, 0, z); model.rotation.y = rot; root.add(model);
      addCollider(colliders, x - colX, x + colX, z - colZ, z + colZ, { cam: false });
      addI('box:' + key, label, x, z, 1.75, 'container', `box:${key}|${label.replace(/^(Search|Open) /, '')}|${kind}|${rich}`);
    };
    // cells and corridor
    box('prison:cell_bin', 'Search cell trash bin', 'trash', createTrashCan(0x2f6b4f, false), -17.8, -2.72, 0, 0.3, 0.3);
    box('prison:corridor_bin_e', 'Search corridor trash can', 'trash', createTrashCan(0x2d5578, false), 17.8, -16.35, 0, 0.3, 0.3);
    box('prison:corridor_bin_w', 'Search corridor trash can', 'trash', createTrashCan(0x2f6b4f, true), -22.4, -13.75, 0, 0.3, 0.3);
    // yard
    box('prison:yard_bin_1', 'Search yard trash can', 'trash', createTrashCan(0x2d5578, true), 26.2, 12.5, 0.4, 0.3, 0.3);
    box('prison:yard_bin_2', 'Search yard trash can', 'trash', createTrashCan(0x2f6b4f, false), 42.2, 20.6, 1.1, 0.3, 0.3);
    box('prison:yard_dumpster', 'Search yard dumpster', 'dumpster', createDumpster(0x2f5c4a), 41.6, 37.0, -Math.PI / 2, 0.6, 1.0);
    // cafeteria and kitchen
    box('prison:caf_bin_1', 'Search cafeteria trash can', 'trash', createTrashCan(0x2d5578, true), 26.3, -8.0, 0.2, 0.3, 0.3);
    box('prison:caf_bin_2', 'Search cafeteria trash can', 'trash', createTrashCan(0x6b6f73, false), 46.2, -21.9, -0.5, 0.3, 0.3);
    box('prison:kitchen_crate', 'Search pantry crate', 'crate', createCrate(0.85), 47.6, -23.6, 0.2, 0.46, 0.46);
    box('prison:cutlery_tray', 'Search cutlery tray', 'crate', createCrate(0.6), 42.3, -19.1, 0.1, 0.3, 0.3);
    // laundry
    box('prison:laundry_cart', 'Search laundry cart', 'cart', createLaundryCart(), -28.2, -23.6, 0.5, 0.5, 0.4);
    // workshop
    box('prison:workshop_crate_1', 'Search supply crate', 'crate', createCrate(0.85), 30.2, -35.6, 0.15, 0.46, 0.46);
    box('prison:workshop_crate_2', 'Search supply crate', 'crate', createCrate(0.7), 31.2, -35.45, -0.3, 0.38, 0.38);
    // gym
    box('prison:gym_locker', 'Open gym locker', 'locker', createLocker(0x46586a), -37.35, 21.45, Math.PI, 0.32, 0.28);
    // loading dock
    box('prison:dock_dumpster', 'Search dock dumpster', 'dumpster', createDumpster(0x3d4a58), 48.9, 22.65, Math.PI, 1.0, 0.6);
    box('prison:dock_crate', 'Search supply crate', 'crate', createCrate(0.85), 46.75, 11.6, 0.4, 0.46, 0.46);
    // checkpoint
    box('prison:checkpoint_locker', 'Open checkpoint locker', 'locker', createLocker(0x42566b), 48.44, -3.55, 0, 0.32, 0.28);
    box('prison:checkpoint_bin', 'Search checkpoint trash bin', 'trash', createTrashCan(0x6b6f73, false), 52.25, 2.9, 0.3, 0.3, 0.3);
    // maintenance room: a small shelf crate between the two wall shelves
    box('prison:maint_shelf', 'Search maintenance shelf', 'crate', createCrate(0.7), -19.8, 34.5, 0.2, 0.38, 0.38);
  }

  // ── Service tunnel ─────────────────────────────────────────────────────
  const tunnelRoot = new THREE.Group(); tunnelRoot.name = 'tunnel';
  const tColliders: Collider[] = [];
  const tInter: Interactable[] = [];
  const tLamps: LampDef[] = [];
  {
    tunnelRoot.add(planeMeshLocal(3.8, 52, -15, 0.0, 11, planeMat(0x93918a, concreteTexture('#4f4d49', 51), 2, 18, 0.97)));
    wallX(tunnelRoot, tColliders, -16.9, -15, 37, 3.3, 0.45, wallDark, { cam: true });
    wallX(tunnelRoot, tColliders, -13.1, -15, 37, 3.3, 0.45, wallDark, { cam: true });
    wallZ(tunnelRoot, tColliders, -15.0, -17.2, -12.8, 3.3, 0.45, wallDark, { cam: true });
    wallZ(tunnelRoot, tColliders, 37.0, -17.2, -12.8, 3.3, 0.45, wallDark, { cam: true });
    tunnelRoot.add(boxMesh(4.2, 0.22, 52.5, -15, 3.34, 11, wallDark, false, true));
    for (let z = 32; z >= -10; z -= 6.5) {
      const beamMat = planeMat(0x5b4a38, woodTexture('#4a3a2a'), 1, 1, 0.9);
      tunnelRoot.add(boxMesh(0.24, 3.2, 0.24, -16.5, 1.6, z, beamMat));
      tunnelRoot.add(boxMesh(0.24, 3.2, 0.24, -13.5, 1.6, z, beamMat));
      tunnelRoot.add(boxMesh(3.7, 0.26, 0.26, -15, 3.05, z, beamMat));
      if (z < 32 && z > -8) {
        const bulb = boxMesh(0.22, 0.12, 0.36, -15, 2.78, z + 2.0, new THREE.MeshStandardMaterial({ color: 0xffd69a, emissive: 0xffb866, emissiveIntensity: 2.2 }), false);
        tunnelRoot.add(bulb);
        tLamps.push({ x: -15, y: 2.5, z: z + 2.0, color: 0xffba73, intensity: 22, distance: 15 });
      }
    }
    // pipes & cables along the east wall
    for (const [py, r] of [[2.35, 0.11], [2.02, 0.07], [1.82, 0.05]] as [number, number][]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 50.5, 8), r > 0.1 ? std(0x6d5a44, 0.7, 0.4) : std(0x353940, 0.6, 0.3)); p.rotation.x = Math.PI / 2; p.position.set(-13.45, py, 10.5); tunnelRoot.add(p);
    }
    // puddles
    for (const [px, pz, pw, pd] of [[-15.3, 24, 1.6, 2.4], [-14.6, 8, 1.2, 1.8], [-15.2, -4, 1.8, 2.8], [-14.8, 14, 1.1, 1.3]] as [number, number, number, number][]) {
      const puddle = planeMeshLocal(pw, pd, px, 0.018, pz, std(0x202c35, 0.08, 0.55, null, { transparent: true, opacity: 0.72 })); tunnelRoot.add(puddle);
    }
    // old crates and debris
    for (const [cx, cz, cs] of [[-16.2, 17.5, 0.8], [-16.1, 18.5, 0.55], [-13.8, 3.0, 0.9], [-16.2, -7.5, 0.7]] as [number, number, number][]) {
      tunnelRoot.add(boxMesh(cs, cs * 0.85, cs, cx, cs * 0.42, cz, woodMat));
      addCollider(tColliders, cx - cs / 2, cx + cs / 2, cz - cs / 2, cz + cs / 2, { cam: false });
    }
    // exit ladder
    for (const lx of [-15.42, -14.58]) tunnelRoot.add(boxMesh(0.08, 3.0, 0.08, lx, 1.5, -14.68, metal));
    for (let ry = 0.35; ry < 3.0; ry += 0.34) tunnelRoot.add(boxMesh(0.95, 0.06, 0.07, -15, ry, -14.64, metal));
    addSign(tunnelRoot, 'SERVICE', -13.55, 2.0, -14.55, 1.0, 0.34, Math.PI / 2, '#d8c9a5', '#3b2f22');
    tInter.push({ id: 'tunnel_ladder', label: 'Climb the ladder', pos: new THREE.Vector3(-15, 1.1, -13.1), radius: 2.2, action: () => cb.action('tunnel_exit') });
  }

  // Security cameras: small physical housings on walls and posts around the block.
  const cameraMeshes: Record<string, THREE.Group> = {};
  for (const def of PRISON_CAMERAS) {
    const model = makeCameraModel(true);
    model.position.set(def.x, 2.9, def.z); model.rotation.y = def.yaw; model.userData.noMerge = true;
    root.add(model); cameraMeshes[def.id] = model;
  }

  // Collapse all static prison geometry into one mesh per material (keeps draw calls low).
  mergeTree(root); mergeTree(tunnelRoot);

  return {
    prison: { key: 'prison', root, colliders, interactables, nav: new NavGrid({ minX: -53.2, maxX: 53.2, minZ: -47.2, maxZ: 47.2 }, 0.7, colliders, 0.34), bounds: { minX: -53.2, maxX: 53.2, minZ: -47.2, maxZ: 47.2 }, lamps },
    tunnel: { key: 'tunnel', root: tunnelRoot, colliders: tColliders, interactables: tInter, nav: new NavGrid({ minX: -16.55, maxX: -13.45, minZ: -14.7, maxZ: 36.7 }, 0.7, tColliders, 0.3), bounds: { minX: -16.55, maxX: -13.45, minZ: -14.7, maxZ: 36.7 }, lamps: tLamps },
    serviceGate: { mesh: serviceMesh, collider: serviceCollider }, hatch, truck, searchlights, cameraMeshes,
    tunnelSpawn: { x: -15, z: 32 }, tunnelExit: { x: -15, z: -56 }, hatchPos: { x: -15, z: 38.2 },
  };
}

function planeMeshLocal(w: number, d: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}
