// Home renovation look overlay (installed from main.ts).
// Renovating an owned home (level 1..3) now changes the room: rugs, plants, a lamp, wall art, a bookshelf,
// a chandelier and warmer, brighter light. Props go on free floor spots near the walls.
import * as THREE from 'three';
import type { Game } from './game';
import { makeRoomProps } from './roomProps';

export function installHomeLook(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__homeLookInstalled) return;
  g.__homeLookInstalled = true;
  let lastRt: any = null; let info: any = null;

  const apply = (rt: any, lvl: number): void => {
    const p = makeRoomProps(rt);
    p.rug(2.4, 1.6, 0x9a5a3a); p.plant(); p.lamp();
    if (lvl >= 2) { p.frame(0x3e5a6b); p.frame(0xc9a25a, 0.9); p.shelf(); }
    if (lvl >= 3) { p.frame(0x7a3d3a, 0.8); p.plant(); p.chandelier(); }
    const light = new THREE.PointLight(lvl >= 3 ? 0xfff0d0 : 0xffd7a0, [0, 6, 10, 16][lvl] ?? 6, 10 + lvl * 2);
    light.position.set(0, 2.45, 0); light.name = 'nt:homeLight'; rt.root.add(light);
    info = { buildingId: rt.buildingId, level: lvl, count: p.count };
  };

  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return; lastRt = rt; info = null; if (!rt) return;
    try {
      if (rt.type !== 'house' && rt.type !== 'apartment') return;
      const prop = g.state.properties.find((x: any) => x.buildingId === rt.buildingId);
      if (!prop) return;
      const lvl = Math.max(0, Math.min(3, Math.round(prop.level ?? 0)));
      if (lvl > 0) apply(rt, lvl);
    } catch (e) { console.warn('home look', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__homeLook = { get last() { return info; } };
}
