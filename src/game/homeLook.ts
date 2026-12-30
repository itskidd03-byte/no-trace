// Home renovation look overlay (installed from main.ts).
// Renovating an owned home (level 1..3) now changes the room: rugs, plants, a lamp, wall art, a bookshelf,
// a chandelier and warmer, brighter light. Each house has its own colour set. The renovation screen also
// lists what the next level adds.
import * as THREE from 'three';
import type { Game } from './game';
import { makeRoomProps } from './roomProps';
import { pushLog } from './state';

const SETS = [
  { rug: 0x9a5a3a, art: [0x3e5a6b, 0xc9a25a, 0x7a3d3a] },
  { rug: 0x465f73, art: [0x7a5a3a, 0xa8564a, 0x3f5c46] },
  { rug: 0x6e4458, art: [0x4e6e5a, 0xd0a64f, 0x5a4a6e] },
];
const NEXT: string[] = [
  '',
  'Next level adds: floor rug, plant, floor lamp. Rest at home +5.',
  'Next level adds: two wall frames, bookshelf. Rest at home +10.',
  'Next level adds: third frame, second plant, chandelier. Rest at home +15.',
];

export function installHomeLook(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__homeLookInstalled) return;
  g.__homeLookInstalled = true;
  let lastRt: any = null; let info: any = null;

  const apply = (rt: any, lvl: number): void => {
    const p = makeRoomProps(rt);
    let h = 0; for (const ch of String(rt.buildingId || '')) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const set = SETS[h % SETS.length];
    p.rug(2.4, 1.6, set.rug); p.plant(); p.lamp();
    if (lvl >= 2) { p.frame(set.art[0]); p.frame(set.art[1], 0.9); p.shelf(); }
    if (lvl >= 3) { p.frame(set.art[2], 0.8); p.plant(); p.chandelier(); }
    const light = new THREE.PointLight(lvl >= 3 ? 0xfff0d0 : 0xffd7a0, [0, 6, 10, 16][lvl] ?? 6, 10 + lvl * 2);
    light.position.set(0, 2.45, 0); light.name = 'nt:homeLight'; rt.root.add(light);
    info = { buildingId: rt.buildingId, level: lvl, style: h % SETS.length, count: p.count };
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

  // Renovation screen: under each owned home, say what the next level adds.
  const origPanel = g.ui.openCareerPanel.bind(g.ui);
  g.ui.openCareerPanel = (): void => {
    origPanel();
    try {
      const root: HTMLElement | null = g.ui.modalRoot; if (!root) return;
      root.querySelectorAll<HTMLElement>('[data-career-prop="renovate"]').forEach((btn) => {
        const row = btn.closest('.staff-row'); const box = row?.querySelector('.staff-info'); if (!box || box.querySelector('.home-next')) return;
        const prop = g.state.properties.find((x: any) => x.id === btn.dataset.prop); if (!prop) return;
        const lvl = Math.max(0, Math.min(3, Math.round(prop.level ?? 0)));
        const d = document.createElement('div'); d.className = 'hint home-next'; d.textContent = NEXT[lvl] || ''; box.appendChild(d);
      });
    } catch (e) { console.warn('home next hint', e); }
  };

  // Sleep bonus: a renovated home restores more rest and lowers stress.
  let sleepingBonus: any = null;
  if (typeof g.doSleep === 'function') {
    const origSleep = g.doSleep.bind(g);
    g.doSleep = (hours: number): void => {
      const bid = g.state.player.interiorBuildingId;
      const prop = bid ? g.state.properties.find((p: any) => p.buildingId === bid) : null;
      const lvl = prop ? Math.max(0, Math.min(3, Math.round(prop.level ?? 0))) : 0;
      origSleep(hours);
      if (lvl > 0 && bid) {
        const n = g.state.player.needs; n.sleep = Math.min(100, n.sleep + lvl * 5); n.stress = Math.max(0, n.stress - lvl * 3);
        sleepingBonus = { level: lvl, buildingId: bid, rest: lvl * 5, stress: lvl * 3 };
        pushLog(g.state, `Slept in a renovated home: extra rest +${lvl * 5}.`, 'good');
        g.ui.toast(`A renovated home: rest +${lvl * 5} and less stress.`, 'good');
      }
    };
  }

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__homeLook = { get last() { return info; }, sets: SETS, get sleep() { return sleepingBonus; } };
}
