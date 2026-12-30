// Shared helpers for adding upgrade props to an interior room on free floor spots (homeLook.ts, bizLook.ts).
import * as THREE from 'three';
import { addCollider, boxMesh, collides, std } from './worldkit';

export interface RoomProps {
  rt: any; bb: any; count: Record<string, number>;
  free(r: number, gap?: number): [number, number] | null;
  plant(): void; machine(i: number): void; frame(c: number, w?: number): void;
  rug(w: number, d: number, c: number, spots?: [number, number][]): void; shelf(): void; chandelier(): void;
  lamp(): void;
}

export function makeRoomProps(rt: any): RoomProps {
  const bb = rt.bounds || { minX: -6.5, maxX: 6.5, minZ: -5, maxZ: 5 };
  const taken: [number, number][] = [];
  for (const it of rt.interactables || []) if (it.pos) taken.push([it.pos.x, it.pos.z]);
  const cands: [number, number][] = [];
  for (let z = bb.minZ + 0.8; z <= bb.maxZ - 0.8; z += 1.1) { cands.push([bb.maxX - 0.6, z]); cands.push([bb.minX + 0.6, z]); }
  for (let x = bb.minX + 0.8; x <= bb.maxX - 0.8; x += 1.1) { cands.push([x, bb.minZ + 0.6]); cands.push([x, bb.maxZ - 0.6]); }
  const count: Record<string, number> = { plant: 0, lamp: 0, frame: 0, rug: 0, shelf: 0, machine: 0, chandelier: 0 };
  const col = (x: number, z: number, hw: number, hd: number): void => { addCollider(rt.colliders, x - hw, x + hw, z - hd, z + hd, { cam: false }); };
  const free = (r: number, gap = 1.7): [number, number] | null => {
    for (const [x, z] of cands) {
      if (taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < gap)) continue;
      if (collides(rt.colliders, x, z, r)) continue;
      taken.push([x, z]); return [x, z];
    }
    return null;
  };
  const plant = (): void => {
    const at = free(0.4); if (!at) return; const [x, z] = at;
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.52, 10), std(0x8a6a55, 0.85)); pot.position.set(x, 0.26, z); rt.root.add(pot);
    const lv = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), std(0x4c774a, 0.92)); lv.position.set(x, 0.98, z); lv.scale.y = 1.38; rt.root.add(lv);
    col(x, z, 0.29, 0.29); count.plant++;
  };
  const lamp = (): void => {
    const at = free(0.35); if (!at) return; const [x, z] = at;
    rt.root.add(boxMesh(0.07, 1.55, 0.07, x, 0.78, z, std(0x2c3238, 0.5, 0.5), false));
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffc878, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
    sh.position.set(x, 1.68, z); rt.root.add(sh); col(x, z, 0.18, 0.18); count.lamp++;
  };
  const machine = (i: number): void => {
    const at = free(0.55, 1.6); if (!at) return; const [x, z] = at;
    rt.root.add(boxMesh(0.85, 1.25, 0.9, x, 0.63, z, std([0x59646d, 0x6f5d4d, 0x4f6358, 0x4a5560, 0x5c4e60][i % 5], 0.55, 0.35)));
    rt.root.add(boxMesh(0.62, 0.3, 0.06, x, 1.0, z + 0.47, std(0x7fd2e8, 0.3, 0.2, null, { emissive: 0x7fd2e8, emissiveIntensity: 0.8 }), false));
    rt.root.add(boxMesh(0.3, 0.08, 0.08, x, 0.72, z + 0.47, std(0x25282c, 0.5), false));
    col(x, z, 0.45, 0.47); count.machine++;
  };
  const frame = (c: number, w = 0.7): void => {
    const at = free(0.3, 1.25); if (!at) return; const [x, z] = at;
    if (Math.abs(x) > bb.maxX - 1.3) {
      const fx = x > 0 ? bb.maxX - 0.07 : bb.minX + 0.07;
      rt.root.add(boxMesh(0.06, 0.95, w + 0.18, fx, 1.8, z, std(0xc9aa5a, 0.4, 0.6)));
      rt.root.add(boxMesh(0.05, 0.8, w, fx + (x > 0 ? -0.02 : 0.02), 1.8, z, std(c, 0.6)));
    } else {
      const fz = z < 0 ? bb.minZ + 0.07 : bb.maxZ - 0.07;
      rt.root.add(boxMesh(w + 0.18, 0.95, 0.06, x, 1.8, fz, std(0xc9aa5a, 0.4, 0.6)));
      rt.root.add(boxMesh(w, 0.8, 0.05, x, 1.8, fz + (z < 0 ? 0.02 : -0.02), std(c, 0.6)));
    }
    count.frame++;
  };
  const rug = (w: number, d: number, c: number, spots?: [number, number][]): void => {
    const list = spots || [[0, 0], [0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0], [2, 1], [-2, 1]];
    for (const [x, z] of list) {
      if (Math.abs(x) + w / 2 > bb.maxX - 0.4 || Math.abs(z) + d / 2 > bb.maxZ - 0.4) continue;
      if (collides(rt.colliders, x, z, 0.35)) continue;
      rt.root.add(boxMesh(w, 0.03, d, x, 0.02, z, std(0x3d2a20, 0.95), false, true));
      rt.root.add(boxMesh(w - 0.3, 0.035, d - 0.3, x, 0.024, z, std(c, 0.95), false, true));
      count.rug++; return;
    }
  };
  const shelf = (): void => {
    const at = free(0.55); if (!at) return; const [x, z] = at;
    rt.root.add(boxMesh(1.1, 1.8, 0.34, x, 0.9, z, std(0x7b5a3c, 0.8)));
    for (let i = 0; i < 3; i++) rt.root.add(boxMesh(0.9, 0.06, 0.36, x, 0.5 + i * 0.45, z + 0.01, std(0x4a3624, 0.8), false));
    for (let i = 0; i < 4; i++) rt.root.add(boxMesh(0.12, 0.3, 0.24, x - 0.36 + i * 0.24, 0.68 + (i % 2) * 0.45, z + 0.05, std([0x8c4b52, 0x527b89, 0xd0a64f, 0x6c8852][i], 0.85), false));
    col(x, z, 0.6, 0.22); count.shelf++;
  };
  const chandelier = (): void => {
    rt.root.add(boxMesh(0.06, 0.7, 0.06, 0, 2.95, 0, std(0x2c3238, 0.5, 0.5), false));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc878, emissiveIntensity: 1.5 }));
    orb.position.set(0, 2.52, 0); rt.root.add(orb); count.chandelier++;
  };
  return { rt, bb, count, free, plant, lamp, machine, frame, rug, shelf, chandelier };
}
