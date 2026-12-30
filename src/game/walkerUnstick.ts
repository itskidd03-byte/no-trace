// Street walker unstick: a blocked street pedestrian gets a new goal in under a second.
// The base tick sets a 0.4 s wait on every blocked step and adds only one frame to stillT,
// so a walker blocked by a wall or prop can stand for up to two minutes. This overlay runs
// right after the street life tick and gives such a walker a fresh, reachable goal at once.
import { collides } from './worldkit';
import { pickStreet, rng } from './streetWalkers';

export function installWalkerUnstick(game: any): void {
  const g = game as any;
  if (!g || !g.__streetLife || g.__walkerUnstickInstalled) return;
  g.__walkerUnstickInstalled = true;
  const sl = g.__streetLife;
  const walkers: any[] = sl.walkers || [];
  const data = g.cityWorld?.data;
  if (!data?.nav) return;
  const nav = data.nav; const cols = data.colliders;
  const seed0 = g.state?.seed ?? 1;
  const STILL_MAX = 0.7;   // seconds of no movement while the base tick reports a block
  const IDLE_MAX = 5.5;    // seconds of no movement after a wait has ended (zero-distance goal loop)
  const STEP = 0.55;       // metres of look-ahead to prove the walker can leave its spot

  const states = walkers.map((w) => ({ lx: w.x, lz: w.z, still: 0 }));
  let resets = 0; let relocs = 0;

  const free = (x: number, z: number): boolean => !nav.isBlocked(x, z) && !collides(cols, x, z, 0.42, false);
  const inCity = (x: number, z: number): boolean => x > 122 && x < 388 && z > -156 && z < 156;
  const stepFree = (x: number, z: number, gx: number, gz: number): boolean => {
    const d = Math.hypot(gx - x, gz - z); if (d < 1e-3) return false;
    const k = Math.min(1, STEP / d);
    return !collides(cols, x + (gx - x) * k, z + (gz - z) * k, 0.32, false) && !nav.isBlocked(x + (gx - x) * k, z + (gz - z) * k);
  };
  const relocate = (w: any, r: () => number): void => {
    const spot = pickStreet(nav, cols, r, 0.42, (x, z) => Math.hypot(x - w.x, z - w.z) > 14 || Math.hypot(x - w.x, z - w.z) < 2);
    if (spot) { w.x = spot[0]; w.z = spot[1]; relocs++; }
    else { const f = nav.nearestFree(w.x, w.z, 8); w.x = f[0]; w.z = f[1]; relocs++; }
    w.rig?.group?.position.set(w.x, 0, w.z);
  };
  const newGoal = (w: any, r: () => number): boolean => {
    for (let t = 0; t < 24; t++) {
      const a = r() * Math.PI * 2, d = 6 + r() * 18;
      const gx = w.x + Math.cos(a) * d, gz = w.z + Math.sin(a) * d;
      if (!inCity(gx, gz) || !free(gx, gz) || !stepFree(w.x, w.z, gx, gz)) continue;
      let path = nav.findPath(w.x, w.z, gx, gz, true);
      if (!path.length || path.length > 60) continue;
      const p0 = path[0];
      if (!stepFree(w.x, w.z, p0[0], p0[1])) { path = nav.findPath(w.x, w.z, gx, gz, false); if (!path.length) continue; if (!stepFree(w.x, w.z, path[0][0], path[0][1])) continue; }
      w.tx = gx; w.tz = gz; w.path = path; w.pathIdx = 0; w.repathT = 0; w.waitT = 0; w.stillT = 0;
      resets++;
      return true;
    }
    return false;
  };

  const tick = (dt: number): void => {
    if (g.worldMode !== 'city') { for (let i = 0; i < walkers.length; i++) { states[i].still = 0; states[i].lx = walkers[i].x; states[i].lz = walkers[i].z; } return; }
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i]; const s = states[i];
      const moved = Math.hypot(w.x - s.lx, w.z - s.lz);
      if (moved > 0.02) { s.lx = w.x; s.lz = w.z; s.still = 0; continue; }
      s.still += dt;
      const blocked = w.stillT > 0 && s.still > STILL_MAX;
      const idling = w.waitT <= 0.05 && s.still > IDLE_MAX;
      if (!blocked && !idling) continue;
      const r = rng(`${seed0}:unstick:${i}:${resets}:${relocs}:${Math.floor((g.state.playTime || 0) / 3)}`);
      if (collides(cols, w.x, w.z, 0.32, false) || !nav.inBounds(w.x, w.z)) relocate(w, r);
      if (!newGoal(w, r)) relocate(w, r);
      s.lx = w.x; s.lz = w.z; s.still = 0;
    }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(dt); };
  g.__walkerUnstick = { tick, states, get resets() { return resets; }, get relocs() { return relocs; } };
}
