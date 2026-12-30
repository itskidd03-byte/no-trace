// Business upgrade look overlay (installed from main.ts).
// Equipment and decor levels (0..5) now change every business interior: machines in shop interiors,
// plants, wall art (decor 2+), a rug (decor 3+), an "upgraded equipment" sign (equipment 3+), a chandelier
// (level 5), and a brighter, warmer room light as the levels rise.
import * as THREE from 'three';
import type { Game } from './game';
import { addSign } from './worldkit';
import { makeRoomProps } from './roomProps';

export function installBizLook(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__bizLookInstalled) return;
  g.__bizLookInstalled = true;
  let lastRt: any = null; let info: any = null;

  const apply = (rt: any, biz: any, eq: number, dec: number): void => {
    const p = makeRoomProps(rt);
    // Office interiors draw their own machines and plants; shop interiors do not, so add them here.
    if (rt.type !== 'business') {
      for (let i = 0; i < eq; i++) p.machine(i);
      for (let i = 0; i < dec; i++) p.plant();
    }
    if (dec >= 2) { p.frame(0x3e5a6b, 1.0); p.frame(0xc9a25a, 1.2); }
    if (dec >= 3) { p.rug(2.6, 1.6, 0x7a3d3a, [[0, 0.4], [0, -0.6], [0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0]]); }
    if (eq >= 3) {
      try { addSign(rt.root as any, 'UPGRADED EQUIPMENT', 0, 2.5, p.bb.minZ + 0.14, 3.4, 0.55, 0, '#17191c', '#ffd86a', `${biz.name} · level ${eq}`); } catch { /* ignore */ }
    }
    if (eq >= 4) p.machine(eq);
    if (eq >= 5 || dec >= 5) p.chandelier();
    const level = eq + dec;
    const light = new THREE.PointLight(dec >= 3 ? 0xffd9a8 : 0xfff0d8, 4 + level * 1.3, 13 + level * 0.4);
    light.position.set(0, 2.45, 0); light.name = 'nt:bizLight'; rt.root.add(light);
    info = { buildingId: rt.buildingId, equipmentLevel: eq, decorLevel: dec, count: p.count };
  };

  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return; lastRt = rt; info = null; if (!rt) return;
    try {
      if (!rt.buildingId || rt.type === 'stash') return;
      const biz = g.state.businesses.find((x: any) => x.buildingId === rt.buildingId); if (!biz) return;
      const eq = Math.max(0, Math.min(5, Math.round(biz.equipmentLevel ?? 0)));
      const dec = Math.max(0, Math.min(5, Math.round(biz.decorLevel ?? 0)));
      if (eq + dec <= 0) return;
      apply(rt, biz, eq, dec);
    } catch (e) { console.warn('biz look', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__bizLook = { get last() { return info; } };
}
