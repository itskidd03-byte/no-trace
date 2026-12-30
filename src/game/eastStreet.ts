// Eastgate street life (installed from main.ts): the entrance arch over the avenue, benches you can sit on,
// the taxi rank (eastTaxi.ts), and the map fog fix for the joined avenue.
import * as THREE from 'three';
import type { Game } from './game';
import { addCollider, addSign, boxMesh, std } from './worldkit';
import { installEastTaxi } from './eastTaxi';

export function installEastStreet(game: Game): void {
  const g = game as any; if (!g || !g.engine || !g.cityWorld || g.__eastStreetInstalled) return;
  g.__eastStreetInstalled = true;
  const data = g.cityWorld.data; const root = data.root; const cols = data.colliders; const nav = data.nav; const list = data.interactables;
  const steel = std(0x3a3f45, 0.55, 0.45); const wood = std(0x6b5138, 0.85); const dark = std(0x1b2025, 0.7);
  const info: any = { arch: null, benches: [], taxi: null };

  try {
    // ── Entrance arch over the avenue at the north end of Eastgate ──
    const arch = new THREE.Group(); arch.name = 'nt:eastArch'; arch.position.set(430, 0, -142); root.add(arch);
    for (const sx of [-6.2, 6.2]) {
      arch.add(boxMesh(0.38, 6.6, 0.38, sx, 3.3, 0, steel));
      arch.add(boxMesh(0.62, 0.3, 0.62, sx, 0.15, 0, dark));
      addCollider(cols, 430 + sx - 0.26, 430 + sx + 0.26, -142.26, -141.74, { cam: false });
    }
    arch.add(boxMesh(13.0, 0.5, 0.44, 0, 6.7, 0, steel));
    addSign(arch as any, 'EASTGATE', 0, 6.7, 0.24, 7.6, 0.82, 0, '#14181d', '#f0c66a', 'Welcome to the east side');
    addSign(arch as any, 'EASTGATE', 0, 6.7, -0.24, 7.6, 0.82, Math.PI, '#14181d', '#f0c66a', 'Welcome to the east side');
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc878, emissiveIntensity: 1.8 });
    for (const sx of [-5.2, 0, 5.2]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampMat); l.position.set(sx, 6.36, 0); arch.add(l); }
    info.arch = { x: 430, z: -142 };

    // ── Benches on the Eastgate pavements ──
    const bench = (x: number, z: number): void => {
      const b = new THREE.Group(); b.name = 'nt:eastBench'; b.position.set(x, 0, z); root.add(b);
      b.add(boxMesh(2.0, 0.08, 0.52, 0, 0.47, 0, wood)); b.add(boxMesh(2.0, 0.52, 0.07, 0, 0.8, 0.24, wood));
      for (const sx of [-0.85, 0.85]) b.add(boxMesh(0.1, 0.46, 0.46, sx, 0.23, 0, steel));
      addCollider(cols, x - 1.05, x + 1.05, z - 0.32, z + 0.36, { cam: false, tag: 'bench' });
      list.push({
        id: 'east_bench_' + info.benches.length, label: 'Sit on the bench and watch Eastgate go by', pos: new THREE.Vector3(x, 0.8, z), radius: 1.9,
        action: () => {
          const n = g.state.player.needs; g.advanceTime(10);
          n.stress = Math.max(0, n.stress - 5); n.sleep = Math.min(100, n.sleep + 3);
          g.ui.toast('You sit on the bench and watch Eastgate go by.', 'info'); try { g.saveAuto(); } catch { /* ignore */ }
        },
      });
      info.benches.push({ x, z });
    };
    for (const [x, z] of [[440.6, -122.6], [451.2, -18.6], [461.0, 85.4]] as [number, number][]) {
      const p = nav.nearestFree(x, z, 5); bench(Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10);
    }

    info.taxi = installEastTaxi(g, data);
  } catch (e) { console.warn('east street', e); }

  // Map fog: the column where Eastgate joins the old town (x 404..430) is revealed from the start,
  // so the joined avenue is visible on the map and only the old town starts dark.
  let fogT = 0;
  const revealEast = (): void => {
    const s = g.state; if (!s || !s.flags) return;
    const v = (s.flags.visitedCity && typeof s.flags.visitedCity === 'object') ? s.flags.visitedCity : {};
    let changed = s.flags.visitedCity !== v;
    for (let cz = 0; cz < 13; cz++) if (!v['11,' + cz]) { v['11,' + cz] = 1; changed = true; }
    if (changed) s.flags.visitedCity = v;
  };
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); fogT -= dt; if (fogT <= 0) { fogT = 0.5; try { revealEast(); } catch { /* ignore */ } } };
  try { revealEast(); } catch { /* ignore */ }
  info.fog = revealEast;
  g.__eastStreet = info;
}
