// Business upgrade look overlay (installed from main.ts).
// Equipment and decor levels (0..5) now change every business interior, with a set for each kind of room:
//  - shops (retail, clothing, dealership, food...): machines, plants, wall art, rug, sign, chandelier, light
//  - offices: the base room draws its own machines and plants; upgrades add art, rug, sign, more plants, light
//  - warehouses and garages: wooden stock crates instead of machines, steel wall boards, a work mat, sign, light
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import { addCollider, addSign, boxMesh, std } from './worldkit';
import { makeRoomProps } from './roomProps';

const MAT_SPOTS: [number, number][] = [[0, 0.4], [0, -0.6], [0, 1.4], [0, -1.4], [1.4, 0], [-1.4, 0]];

export function installBizLook(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__bizLookInstalled) return;
  g.__bizLookInstalled = true;
  let lastRt: any = null; let info: any = null;

  const apply = (rt: any, biz: any, eq: number, dec: number): void => {
    const p = makeRoomProps(rt);
    const bld = (DATA.BUILDING_BY_ID as any)[rt.buildingId] || {};
    const kind = String(bld.kind || '');
    const wh = kind === 'warehouse' || kind === 'factory' || kind === 'garage' || rt.type === 'garage';
    const office = !wh && rt.type === 'business';
    const crate = (i: number, s: number): void => {
      const at = p.free(0.55, 1.6); if (!at) return; const [x, z] = at;
      const h = s * (0.75 + (i % 3) * 0.12);
      rt.root.add(boxMesh(s, h, s, x, h / 2, z, std([0x8a6a45, 0x7a5c3c, 0x94734c][i % 3], 0.9)));
      rt.root.add(boxMesh(s + 0.04, 0.07, s * 0.18, x, h * 0.72, z, std(0x4a3624, 0.85), false));
      addCollider(rt.colliders, x - s / 2, x + s / 2, z - s / 2, z + s / 2, { cam: false }); p.count.crate = (p.count.crate || 0) + 1;
    };
    if (wh) {
      for (let i = 0; i < eq; i++) crate(i, 0.78 + (i % 2) * 0.16);
      if (eq >= 4) { crate(eq, 1.0); crate(eq + 1, 0.66); }
      if (dec >= 2) { p.frame(0x6b7075, 1.2); p.frame(0x8a8f94, 1.0); }
      if (dec >= 3) p.rug(2.6, 1.6, 0x4a4f52, MAT_SPOTS);
    } else {
      if (!office) { for (let i = 0; i < eq; i++) p.machine(i); for (let i = 0; i < dec; i++) p.plant(); }
      if (dec >= 2) { p.frame(0x3e5a6b, 1.0); p.frame(0xc9a25a, 1.2); }
      if (dec >= 3) p.rug(2.6, 1.6, 0x7a3d3a, MAT_SPOTS);
      if (eq >= 4) p.machine(eq);
      if (office) for (let i = 0; i < dec; i++) p.plant();
    }
    if (eq >= 3) {
      try { addSign(rt.root as any, wh ? 'LOADING BAY · UPGRADED EQUIPMENT' : 'UPGRADED EQUIPMENT', 0, 2.5, p.bb.minZ + 0.14, 4.0, 0.55, 0, '#17191c', '#ffd86a', `${biz.name} · level ${eq}`); } catch { /* ignore */ }
    }
    if (eq >= 5 || dec >= 5) p.chandelier();
    const level = eq + dec;
    const light = new THREE.PointLight(wh ? 0xf2f3f5 : dec >= 3 ? 0xffd9a8 : 0xfff0d8, 4 + level * 1.3, 13 + level * 0.4);
    light.position.set(0, 2.45, 0); light.name = 'nt:bizLight'; rt.root.add(light);
    info = { buildingId: rt.buildingId, style: wh ? 'warehouse' : office ? 'office' : 'shop', equipmentLevel: eq, decorLevel: dec, count: p.count };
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
