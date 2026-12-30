// Home furniture placement helpers: size matching and free-spot search for owned pieces that the
// base room builder did not draw (writing desk, dining table, wall pieces, crowded floor pieces).
// Used by the home life overlay (homeLife.ts).
import * as THREE from 'three';
import { createFurniturePiece, type FxSpec } from './furnitureRender';

export const specOf = (f: any): FxSpec => ({ model: f.model, a: f.a ?? 0x8a8a8a, b: f.b ?? 0x6a6a6a, c: f.c ?? 0x444444, w: f.w ?? 1, d: f.d ?? 0.6 });

/** Size signature of a furniture piece, built from the same function the room uses. */
export const probeSize = (f: any): { a: number; b: number; y: number } | null => {
  try {
    const p = createFurniturePiece(specOf(f));
    const box = new THREE.Box3().setFromObject(p);
    const s = box.getSize(new THREE.Vector3());
    p.traverse((o: any) => { if (o.isMesh) o.geometry?.dispose?.(); });
    return { a: Math.max(s.x, s.z), b: Math.min(s.x, s.z), y: s.y };
  } catch { return null; }
};

export const boxOverlaps = (cols: any[], x: number, z: number, hx: number, hz: number, m: number): boolean => {
  for (const c of cols) {
    if (c.enabled === false) continue;
    if (x + hx > c.minX - m && x - hx < c.maxX + m && z + hz > c.minZ - m && z - hz < c.maxZ + m) return true;
  }
  return false;
};

/** Free floor for a piece that needs floor space. Prefer walls for desks, the middle for the table. */
export const findSpot = (rt: any, fw: number, fd: number, want: 'wall' | 'middle'): { x: number; z: number; yaw: number } | null => {
  const b = rt.bounds; const yaws = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  const cands: { x: number; z: number; yaw: number; score: number }[] = [];
  for (let x = b.minX + 0.3; x <= b.maxX - 0.3 + 1e-6; x += 0.3) {
    for (let z = b.minZ + 0.3; z <= b.maxZ - 0.3 + 1e-6; z += 0.3) {
      for (const yaw of yaws) {
        const rot = Math.abs(Math.sin(yaw)) > 0.5;
        const hx = (rot ? fd : fw) / 2, hz = (rot ? fw : fd) / 2;
        if (x - hx < b.minX - 0.05 || x + hx > b.maxX + 0.05 || z - hz < b.minZ - 0.05 || z + hz > b.maxZ + 0.05) continue;
        // keep the door side clear so the player can walk in
        if (x + hx > -1.1 && x - hx < 1.1 && z + hz > b.maxZ - 2.9) continue;
        if (boxOverlaps(rt.colliders, x, z, hx, hz, 0.14)) continue;
        let blocked = false;
        for (const it of rt.interactables) { if (Math.hypot(it.pos.x - x, it.pos.z - z) < (it.radius || 1.4) * 0.6 + Math.max(hx, hz)) { blocked = true; break; } }
        if (blocked) continue;
        const wallGap = Math.min(x - b.minX, b.maxX - x, z - b.minZ, b.maxZ - z) - Math.max(hx, hz);
        const midGap = Math.hypot(x, z);
        cands.push({ x, z, yaw, score: want === 'wall' ? wallGap : midGap });
      }
    }
  }
  if (!cands.length) return null;
  cands.sort((p, q) => p.score - q.score);
  const c = cands[0];
  // wall pieces face the room: turn away from the closest wall
  let yaw = c.yaw;
  if (want === 'wall') {
    const gaps: [number, number][] = [[c.z - b.minZ, 0], [b.maxZ - c.z, Math.PI], [c.x - b.minX, Math.PI / 2], [b.maxX - c.x, -Math.PI / 2]];
    gaps.sort((p, q) => p[0] - q[0]); yaw = gaps[0][1];
  }
  return { x: c.x, z: c.z, yaw };
};

export interface WallBand { x0: number; x1: number; z0: number; z1: number; }

/** Free wall band for a wall-mounted piece (picture, mirror, shelf, rail). Same rule as the room builder. */
export const findWallSpot = (rt: any, fw: number, wallTaken: WallBand[]): { x: number; z: number; yaw: number } | null => {
  const b = rt.bounds; const off = 0.39; const half = fw / 2 + 0.12;
  const cands: { x: number; z: number; yaw: number; x0: number; x1: number; z0: number; z1: number; d2: number }[] = [];
  const wall = (x: number, z: number, yaw: number, x0: number, x1: number, z0: number, z1: number): void => {
    // keep the door side of the south wall clear
    if (z > b.maxZ - 1 && x - half < 1.3 && x + half > -1.3) return;
    cands.push({ x, z, yaw, x0, x1, z0, z1, d2: Math.hypot(x, z) });
  };
  for (let t = -b.maxX + half + 0.2; t <= b.maxX - half - 0.2 + 1e-6; t += 0.3) {
    wall(t, b.minZ - off, 0, t - half, t + half, b.minZ - 0.4, b.minZ + 0.55);
    wall(t, b.maxZ + off, Math.PI, t - half, t + half, b.maxZ - 0.55, b.maxZ + 0.4);
  }
  for (let t = -b.maxZ + half + 0.2; t <= b.maxZ - half - 0.2 + 1e-6; t += 0.3) {
    wall(b.minX - off, t, Math.PI / 2, b.minX - 0.4, b.minX + 0.55, t - half, t + half);
    wall(b.maxX + off, t, -Math.PI / 2, b.maxX - 0.55, b.maxX + 0.4, t - half, t + half);
  }
  cands.sort((p, q) => p.d2 - q.d2);
  // room walls straddle the room bounds: they hold the band itself and do not block a wall piece
  const blockers = (rt.colliders as any[]).filter((k) => k.enabled !== false && !(k.minX < b.minX - 0.3 || k.maxX > b.maxX + 0.3 || k.minZ < b.minZ - 0.3 || k.maxZ > b.maxZ + 0.3));
  outer: for (const c of cands) {
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, ex = (c.x1 - c.x0) / 2, ez = (c.z1 - c.z0) / 2;
    for (const k of blockers) if (cx + ex > k.minX - 0.02 && cx - ex < k.maxX + 0.02 && cz + ez > k.minZ - 0.02 && cz - ez < k.maxZ + 0.02) continue outer;
    // do not stack two wall pieces on top of each other
    if (wallTaken.some((k) => cx + ex > k.x0 - 0.12 && cx - ex < k.x1 + 0.12 && cz + ez > k.z0 - 0.12 && cz - ez < k.z1 + 0.12)) continue;
    wallTaken.push({ x0: c.x0, x1: c.x1, z0: c.z0, z1: c.z1 });
    return { x: c.x, z: c.z, yaw: c.yaw };
  }
  return null;
};
