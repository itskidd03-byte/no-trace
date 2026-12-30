// Pedestrians for the city: extra ambient walkers spawn on free street near the player and keep walking.
// Used by the street life overlay (streetLife.ts).
import * as THREE from 'three';
import * as DATA from './data';
import { createHumanoid, type HumanoidRig } from './humanoid';
import { collides } from './worldkit';

const angleLerp = (a: number, b: number, t: number): number => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
};
export const rng = (seed: string | number): (() => number) => {
  let h = 2166136261 >>> 0; const s = String(seed);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

const WALKERS = 18;
const SKINS = [0, 1, 2, 3, 4];
const HAIR: [string, number][] = [['short', 0x161616], ['short', 0x513423], ['long', 0x2b1d16], ['bun', 0x513423], ['buzz', 0x161616], ['bald', 0xcfcfcf], ['long', 0x8a5a33], ['short', 0x9b3a2a]];
const FACIAL = ['none', 'none', 'stubble', 'mustache', 'goatee', 'beard'];
const FACES = ['round', 'square', 'angular', 'long'];
const OUTFITS = ['casual', 'casual', 'street', 'coat', 'workwear', 'business'];
const ACC = ['none', 'none', 'watch', 'chain'];

/** Random city street point that is free of walls and props. */
export function pickStreet(nav: any, cols: any[], rnd: () => number, radius: number, avoid?: (x: number, z: number) => boolean): [number, number] | null {
  for (let i = 0; i < 70; i++) {
    const x = 124 + rnd() * 262, z = -152 + rnd() * 304;
    if (nav.isBlocked(x, z)) continue;
    if (collides(cols, x, z, radius, false)) continue;
    if (radius > 1 && (collides(cols, x + radius * 0.7, z, 0.4, false) || collides(cols, x - radius * 0.7, z, 0.4, false) || collides(cols, x, z + radius * 0.7, 0.4, false) || collides(cols, x, z - radius * 0.7, 0.4, false))) continue;
    if (avoid && avoid(x, z)) continue;
    return [x, z];
  }
  return null;
}

export interface Walker { rig: HumanoidRig; x: number; z: number; yaw: number; tx: number; tz: number; speed: number; waitT: number; repathT: number; path: [number, number][]; pathIdx: number; stillT: number; }

/** Build and tick the ambient walkers. Call tickWalkers(dt) each frame. */
export function installWalkers(g: any, root: THREE.Object3D, nav: any, cols: any[], seed0: number): { walkers: Walker[]; tickWalkers: (dt: number) => void } {
  const walkers: Walker[] = [];
  const nextGoal = (w: Walker, r: () => number): void => {
    for (let t = 0; t < 12; t++) {
      const a = r() * Math.PI * 2, d = 10 + r() * 20;
      const x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
      if (x < 122 || x > 388 || z < -156 || z > 156) continue;
      if (nav.isBlocked(x, z) || collides(cols, x, z, 0.45, false)) continue;
      w.tx = x; w.tz = z; w.path = []; w.pathIdx = 0; return;
    }
    w.tx = w.x; w.tz = w.z;
  };
  /** Put a walker on free street 32–72 m from (px, pz) and give it somewhere to walk to. */
  const placeWalker = (w: Walker, r: () => number, px: number, pz: number, initial: boolean): void => {
    let ok = false;
    for (let t = 0; t < 24 && !ok; t++) {
      const d = 32 + r() * 40;
      const spot = pickStreet(nav, cols, r, 0.4, (x, z) => Math.hypot(x - px, z - pz) > 76 || Math.abs(Math.hypot(x - px, z - pz) - d) > 16);
      if (spot) { w.x = spot[0]; w.z = spot[1]; ok = true; }
    }
    if (!ok) { w.x = 224 + (r() - 0.5) * 20; w.z = (r() - 0.5) * 30; }
    w.path = []; w.pathIdx = 0; w.repathT = 0; w.stillT = 0; w.waitT = initial ? r() * 1.5 : 0.2 + r() * 1.2;
    nextGoal(w, r);
  };
  const tickWalkers = (dt: number): void => {
    const inCity = g.worldMode === 'city'; const px = g.playerPos.x, pz = g.playerPos.z; const show = inCity && root.visible;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (!inCity) { w.rig.group.visible = false; continue; }
      const r = rng(`${seed0}:walk:${i}:${Math.floor(g.state.playTime / 7)}`);
      const dP = Math.hypot(w.x - px, w.z - pz);
      if (dP > 96) placeWalker(w, r, px, pz, false);
      let moved = 0;
      if (w.waitT > 0) { w.waitT -= dt; }
      else {
        const dx = w.tx - w.x, dz = w.tz - w.z; const dist = Math.hypot(dx, dz);
        if (dist < 0.6 || w.stillT > 5) { w.waitT = 1.2 + r() * 3.5; nextGoal(w, r); w.stillT = 0; }
        else {
          w.repathT -= dt;
          if (w.repathT <= 0 || !w.path.length || w.pathIdx >= w.path.length) { w.path = nav.findPath(w.x, w.z, w.tx, w.tz, true); w.pathIdx = 0; w.repathT = 2.5 + r() * 2; }
          const wp = w.path[w.pathIdx];
          if (wp) {
            const wx = wp[0] - w.x, wz = wp[1] - w.z; const wd = Math.hypot(wx, wz);
            if (wd < 0.42) { w.pathIdx++; moved = 0.01; }
            else {
              const step = Math.min(wd, w.speed * dt);
              const nx = w.x + (wx / wd) * step, nz = w.z + (wz / wd) * step;
              // Never step into a wall: if the next spot is blocked, wait and pick a new goal.
              if (collides(cols, nx, nz, 0.32, false)) { w.stillT += dt; w.waitT = 0.4; w.path = []; }
              else { w.x = nx; w.z = nz; w.yaw = angleLerp(w.yaw, Math.atan2(wx, wz), Math.min(1, dt * 7)); moved = w.speed; w.stillT = 0; }
            }
          } else { w.waitT = 0.6; nextGoal(w, r); }
        }
      }
      w.rig.group.visible = show && dP < 96;
      w.rig.group.position.set(w.x, 0, w.z); w.rig.group.rotation.y = w.yaw;
      w.rig.setPose('stand'); w.rig.update(dt, moved);
    }
  };
  for (let i = 0; i < WALKERS; i++) {
    const r = rng(`${seed0}:walker:${i}`);
    const hair = HAIR[Math.floor(r() * HAIR.length) % HAIR.length];
    const look = (DATA as any).ap(SKINS[Math.floor(r() * SKINS.length) % SKINS.length], hair[0], hair[1], FACIAL[Math.floor(r() * FACIAL.length) % FACIAL.length],
      FACES[Math.floor(r() * FACES.length) % FACES.length], 0.4 + r() * 0.3, 0.93 + r() * 0.12, r() < 0.15, ACC[Math.floor(r() * ACC.length) % ACC.length], r() < 0.2, r() < 0.1);
    const rig = createHumanoid(look, OUTFITS[Math.floor(r() * OUTFITS.length) % OUTFITS.length] as any, 1200 + i * 41);
    rig.group.visible = false; root.add(rig.group);
    const w: Walker = { rig, x: 0, z: 0, yaw: r() * Math.PI * 2, tx: 0, tz: 0, speed: 1.05 + r() * 0.5, waitT: r() * 2, repathT: 0, path: [], pathIdx: 0, stillT: 0 };
    placeWalker(w, r, g.playerPos.x, g.playerPos.z, true);
    walkers.push(w);
  }
  return { walkers, tickWalkers };
}
