// Home exterior look (installed from main.ts).
// A renovated home now looks different from the street: painted door, lantern, planters (level 1),
// fresh trim, house number, window boxes and a better step (level 2), porch canopy and garden path (level 3).
import * as THREE from 'three';
import type { Game } from './game';
import * as DATA from './data';
import { boxMesh, std } from './worldkit';

const STYLES = [
  { door: 0x7a3d2e, trim: 0xe8e2d4, flower: 0xd9738a, roof: 0x40352d },
  { door: 0x2f4a5c, trim: 0xd9d2c2, flower: 0xe0b23c, roof: 0x2f353c },
  { door: 0x3f5c46, trim: 0xe6dfd0, flower: 0x7fa8d9, roof: 0x3a2f28 },
];

export function installHomeExterior(game: Game): void {
  const g = game as any;
  if (!g || !g.engine || g.__homeExtInstalled) return;
  g.__homeExtInstalled = true;
  const built = new Map<string, number>(); let info: any[] = [];

  const build = (b: any): void => {
    const root: THREE.Object3D = g.cityWorld.data.root;
    const old = root.getObjectByName('nt:homeExt_' + b.id); if (old) root.remove(old);
    const grp = new THREE.Group(); grp.name = 'nt:homeExt_' + b.id; root.add(grp);
    const prop = g.state.properties.find((p: any) => p.buildingId === b.id);
    const lvl = prop ? Math.max(0, Math.min(3, Math.round(prop.level ?? 0))) : 0;
    if (lvl <= 0) return;
    let h = 0; for (const ch of String(b.id)) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const pal = STYLES[h % STYLES.length];
    const fz = b.z + b.d / 2; const paint = std(pal.door, 0.5, 0.1); const trim = std(pal.trim, 0.7); const gold = std(0xe0b23c, 0.35, 0.7);
    const lampM = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc878, emissiveIntensity: 1.1 + lvl * 0.4 });
    // Painted front door, knob, doormat and an over-door lantern.
    grp.add(boxMesh(1.46, 2.4, 0.06, b.x, 1.32, fz + 0.22, paint));
    grp.add(boxMesh(0.09, 0.09, 0.09, b.x + 0.5, 1.32, fz + 0.28, gold));
    grp.add(boxMesh(1.1, 0.04, 0.62, b.x, 0.06, fz + 0.95, std(0x3a2f26, 0.95)));
    grp.add(boxMesh(0.32, 0.1, 0.2, b.x, 2.74, fz + 0.17, std(0x2c3238, 0.5, 0.4)));
    grp.add(boxMesh(0.2, 0.2, 0.14, b.x, 2.56, fz + 0.2, lampM, false));
    // Potted plants on both sides of the door.
    for (const sx of [-1, 1]) {
      const px = b.x + sx * 1.55, pz = fz + 0.62;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.21, 0.5, 10), std(0x8a6a55, 0.85)); pot.position.set(px, 0.25, pz); grp.add(pot);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + lvl * 0.04, 1), std(sx < 0 ? 0x4c774a : 0x567f4e, 0.92)); bush.position.set(px, 0.82 + lvl * 0.04, pz); grp.add(bush);
      if (lvl >= 2) { const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), std(pal.flower, 0.7)); fl.position.set(px + sx * 0.1, 1.14, pz + 0.16); grp.add(fl); }
    }
    if (lvl >= 2) {
      // Fresh trim band, number plaque, flower boxes under the front windows and a new step.
      grp.add(boxMesh(b.w - 0.6, 0.34, 0.1, b.x, 3.05, fz + 0.06, trim));
      grp.add(boxMesh(0.36, 0.26, 0.07, b.x - 1.05, 1.95, fz + 0.2, gold));
      for (const sx of [-1, 1]) {
        const wx = b.x + sx * b.w * 0.3;
        grp.add(boxMesh(1.3, 0.24, 0.3, wx, 0.94, fz + 0.27, std(0x5b6e4b, 0.92)));
        grp.add(boxMesh(1.16, 0.1, 0.24, wx, 1.08, fz + 0.27, std(pal.flower, 0.85)));
      }
      grp.add(boxMesh(2.9, 0.12, 1.0, b.x, 0.08, fz + 0.75, std(0xb9b4a8, 0.9)));
    }
    if (lvl >= 3) {
      // Porch canopy with posts and lights, a paved path and two flowering bushes.
      for (const sx of [-1, 1]) grp.add(boxMesh(0.16, 2.56, 0.16, b.x + sx * 1.3, 1.28, fz + 1.5, trim));
      grp.add(boxMesh(3.3, 0.16, 2.0, b.x, 2.66, fz + 0.95, std(pal.roof, 0.8)));
      grp.add(boxMesh(3.4, 0.1, 0.14, b.x, 2.58, fz + 1.92, trim));
      for (const sx of [-1.1, 0, 1.1]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), lampM); s.position.set(b.x + sx, 2.5, fz + 1.7); grp.add(s); }
      grp.add(boxMesh(1.5, 0.035, 2.4, b.x, 0.045, fz + 2.7, std(0xb0aa9c, 0.92)));
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), std(0x4c774a, 0.92)); p.position.set(b.x + sx * 1.35, 0.72, fz + 2.5); p.scale.y = 1.1; grp.add(p);
        const f0 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), std(pal.flower, 0.7)); f0.position.set(b.x + sx * 1.35, 1.26, fz + 2.5); grp.add(f0);
      }
    }
  };

  const refresh = (): void => {
    if (!g.cityWorld || !g.state?.properties) return;
    info = [];
    for (const prop of g.state.properties) {
      const b = (DATA.BUILDING_BY_ID as any)[prop.buildingId]; if (!b) continue;
      if (b.interior !== 'house' && b.interior !== 'apartment') continue;
      const lvl = Math.max(0, Math.min(3, Math.round(prop.level ?? 0)));
      const prev = built.get(b.id);
      if (prev !== lvl) { built.set(b.id, lvl); try { build(b); } catch (e) { console.warn('home exterior', e); } }
      if (lvl > 0) info.push({ buildingId: b.id, name: b.name, level: lvl });
    }
  };

  let t = 0;
  const tick = (dt: number): void => {
    t -= dt; if (t > 0) return; t = 0.7;
    try { refresh(); } catch (e) { console.warn('home exterior tick', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(dt); };
  g.__homeExt = { get built() { return info; }, refresh, styles: STYLES };
}
