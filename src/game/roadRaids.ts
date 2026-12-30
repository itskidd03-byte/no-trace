// Raids and roadblocks overlay (installed once from main.ts).
// While the player is free in the city, police and FBI set up roadblocks on roads and raid buildings near
// the player, with flashing lights. When the player reaches them on foot:
//  - with a new identity (state.identity.active), the papers hold up and the player is let through;
//  - without one, the player is arrested and sent back to Blackridge prison.
// The cars, agents and colliders come from raidCast.ts.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import { collides } from './worldkit';
import { makeCast, type RaidScene } from './raidCast';

const ROAD_X = [120, 172, 224, 276, 328, 380];
const ROAD_Z = [-156, -104, -52, 0, 52, 104, 156];

export function installRoadRaids(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__roadRaidsInstalled) return;
  g.__roadRaidsInstalled = true;
  const city = g.cityWorld; if (!city) return;
  const root = city.data.root; const cols = city.data.colliders;
  const cast = makeCast(root, cols);
  let scene: RaidScene | null = null; let nextAt = 0; let primed = false;

  const front = (b: any): [number, number] => [b.x, b.z + (b.d ?? 8) / 2 + 2.0];
  const raidSpots = (minD: number, maxD: number): any[] => {
    const px = g.playerPos.x, pz = g.playerPos.z;
    return (DATA.CITY_BUILDINGS as any[]).filter((b) => {
      if (b.enterable === false) return false;
      const [fx, fz] = front(b); const d = Math.hypot(fx - px, fz - pz);
      return d > minD && d < maxD && fx > 120 && fx < 396 && fz > -158 && fz < 158 && !collides(cols, fx, fz, 1.2, false);
    });
  };

  const cleanup = (): void => {
    if (!scene) return;
    try { root.remove(scene.group); } catch { /* ignore */ }
    for (const r of scene.rigs) { try { r.dispose(); } catch { /* ignore */ } }
    for (const c of scene.cols) { const i = cols.indexOf(c); if (i >= 0) cols.splice(i, 1); }
    scene = null;
  };

  const trySpawn = (): void => {
    const px = g.playerPos.x, pz = g.playerPos.z;
    if (Math.random() < 0.5) {
      // Roadblock: a free spot on a road 24–38 m from the player.
      for (let t = 0; t < 24; t++) {
        const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 14;
        const cx = px + Math.sin(a) * d, cz = pz + Math.cos(a) * d;
        if (cx < 124 || cx > 386 || cz < -150 || cz > 150) continue;
        const rx = ROAD_X.reduce((b, v) => Math.abs(v - cx) < Math.abs(b - cx) ? v : b, ROAD_X[0]);
        const rz = ROAD_Z.reduce((b, v) => Math.abs(v - cz) < Math.abs(b - cz) ? v : b, ROAD_Z[0]);
        const vertical = Math.abs(rx - cx) <= Math.abs(rz - cz);
        const x = vertical ? rx : Math.round(cx), z = vertical ? Math.round(cz) : rz;
        if (Math.hypot(x - px, z - pz) < 18) continue;
        if (collides(cols, x, z, 3.6, false)) continue;
        scene = cast.buildRoadblock(x, z, vertical, px, pz);
        g.ui.toast('Police and FBI are setting up a roadblock on the street.', 'bad');
        ST.pushLog(g.state, 'Police and FBI set up a roadblock on a street near you.', 'crime');
        return;
      }
      return;
    }
    const cands = raidSpots(22, 46);
    if (!cands.length) return;
    const b = cands[Math.floor(Math.random() * cands.length)];
    scene = cast.buildRaid(b);
    g.ui.toast(`Police and FBI are raiding ${b.name}.`, 'bad');
    ST.pushLog(g.state, `Police and FBI raided ${b.name}, looking for you.`, 'crime');
  };

  const tick = (dt: number): void => {
    const s = g.state; const p = s.player;
    const active = !!g.playing && g.worldMode === 'city' && !!p.escaped && !p.inPrison;
    if (!active) { if (scene) cleanup(); primed = false; return; }
    const now = s.playTime;
    if (!primed) { primed = true; nextAt = now + 20; }
    if (scene) {
      scene.t += dt;
      const flash = Math.sin(scene.t * 12) > 0;
      for (let i = 0; i + 1 < scene.bars.length; i += 2) {
        scene.bars[i].emissiveIntensity = flash ? 2.6 : 0.3; scene.bars[i + 1].emissiveIntensity = flash ? 0.3 : 2.6;
      }
      for (const r of scene.rigs) { r.setPose('stand'); r.update(dt, 0); }
      const d = Math.hypot(g.playerPos.x - scene.x, g.playerPos.z - scene.z);
      // Stopped on foot: the papers decide.
      if (!scene.checked && !g.driving && d < (scene.kind === 'roadblock' ? 7.5 : 5.5)) {
        scene.checked = true;
        if (s.identity && s.identity.active) {
          scene.passed = true;
          for (const c of scene.cols) c.enabled = false;
          g.ui.toast(scene.kind === 'roadblock' ? 'The officer checks your new papers and waves you through the roadblock.' : 'The agents look at your new ID, see nothing they want, and wave you on.', 'good');
          ST.pushLog(s, `Stopped at a ${scene.kind}: your new identity holds up. You are let go.`, 'info');
        } else {
          g.ui.toast('No new identity to show.', 'bad');
          const sc = scene;
          ST.pushLog(s, `Stopped at a ${sc.kind} at ${sc.name}: no new identity.`, 'bad');
          cleanup(); nextAt = now + 45;
          try {
            void g.sendBackToPrison(0, sc.kind === 'roadblock' ? 'Stopped at a police roadblock. You had no new identity to show.' : `Caught at the raid on ${sc.name}. You had no new identity to show.`);
          } catch (e) { console.warn('roadRaids prison', e); }
          return;
        }
      }
      if (scene && (scene.t > scene.ttl || d > 130)) { cleanup(); nextAt = now + 35 + Math.random() * 30; }
      return;
    }
    if (now >= nextAt) {
      if (!g.driving && !g.ui.isModalOpen()) trySpawn();
      if (!scene) nextAt = now + 6;
    }
  };

  // Debug/test helper: put a roadblock or raid next to the player right now.
  const force = (kind: 'roadblock' | 'raid', x?: number, z?: number): RaidScene | null => {
    if (scene) cleanup();
    if (kind === 'roadblock') { scene = cast.buildRoadblock(x ?? g.playerPos.x, z ?? g.playerPos.z, true, g.playerPos.x, g.playerPos.z); return scene; }
    const px = g.playerPos.x, pz = g.playerPos.z;
    let best: any = null; let bd = 1e9;
    for (const b of raidSpots(0, 80)) {
      const [fx, fz] = front(b); const d = Math.hypot(fx - px, fz - pz);
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return null;
    scene = cast.buildRaid(best); return scene;
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); try { tick(dt); } catch (e) { console.warn('roadRaids', e); } };

  // Debug handle for checks in the browser console.
  g.__roadRaids = { get scene() { return scene; }, tick, force, cleanup, spawn: trySpawn, get cols() { return cols; } };
}
