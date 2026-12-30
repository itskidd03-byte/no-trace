// Eastgate taxi rank and bus stop (installed by eastStreet.ts): a sign and a bench at the junction.
// Use it to call a cab to the middle of Eastgate or back to the old town for $8.
import * as THREE from 'three';
import { addCollider, addSign, boxMesh, std } from './worldkit';

export function installEastTaxi(g: any, data: any): { x: number; z: number } | null {
  const root: THREE.Object3D = data.root; const cols = data.colliders; const nav = data.nav; const list = data.interactables;
  const steel = std(0x3a3f45, 0.55, 0.45); const wood = std(0x6b5138, 0.85);
  const tp = nav.nearestFree(420.8, -145.2, 6); const tx = Math.round(tp[0] * 10) / 10, tz = Math.round(tp[1] * 10) / 10;
  const stop = new THREE.Group(); stop.name = 'nt:taxiStand'; stop.position.set(tx, 0, tz); root.add(stop);
  stop.add(boxMesh(0.09, 3.0, 0.09, 0, 1.5, 0, steel));
  stop.add(boxMesh(1.15, 0.42, 0.08, 0, 2.85, 0, std(0xe0b23c, 0.6)));
  stop.add(boxMesh(1.15, 0.42, 0.08, 0, 2.85, -0.1, std(0x232a31, 0.6)));
  addSign(stop as any, 'TAXI', 0, 2.85, 0.05, 1.05, 0.36, 0, '#e0b23c', '#17191c', '');
  addSign(stop as any, 'BUS STOP', 0, 2.85, -0.15, 1.05, 0.36, Math.PI, '#232a31', '#e8e2d2', '');
  stop.add(boxMesh(1.9, 0.07, 0.5, 1.7, 0.46, 0, wood)); stop.add(boxMesh(1.9, 0.46, 0.07, 1.7, 0.76, 0.22, wood));
  for (const sx of [0.9, 2.5]) stop.add(boxMesh(0.09, 0.44, 0.44, sx, 0.22, 0, steel));
  addCollider(cols, tx - 0.22, tx + 0.22, tz - 0.22, tz + 0.22, { cam: false, tag: 'street_prop' });
  addCollider(cols, tx + 0.7, tx + 2.7, tz - 0.3, tz + 0.34, { cam: false, tag: 'bench' });

  const ride = (px: number, pz: number, name: string): void => {
    if (g.worldMode !== 'city' || g.driving) { g.ui.toast('You can only call a taxi from the street.', 'info'); return; }
    if (!g.spend(8, true)) { g.ui.toast('A ride costs $8. You cannot cover it.', 'bad'); return; }
    const p = nav.nearestFree(px, pz, 10); g.playerPos.set(p[0], 0, p[1]); g.yaw = 0; try { g.charYaw = 0; } catch { /* ignore */ }
    try { g.camReady = false; } catch { /* ignore */ }
    g.advanceTime(10); g.ui.toast(`The taxi drops you at ${name} — $8.`, 'money'); try { g.saveAuto(); } catch { /* ignore */ }
  };
  list.push({
    id: 'east_taxi', label: 'Take a taxi — Eastgate or the old town ($8)', pos: new THREE.Vector3(tx, 1.4, tz), radius: 2.8,
    action: () => {
      g.ui.openChoiceModal({
        kicker: 'Eastgate taxi rank', title: 'Where to?', html: '<p>A yellow cab idles at the kerb. The driver taps the meter and waits. A ride costs <strong>$8</strong> and takes about ten minutes.</p>',
        choices: [
          { label: 'Eastgate — the middle of the district', primary: true, action: () => { g.ui.closeModal(); ride(456, -108, 'Eastgate'); } },
          { label: 'The old town — north side of the city', action: () => { g.ui.closeModal(); ride(300, -146, 'the old town'); } },
          { label: 'Stay here', action: () => g.ui.closeModal() },
        ],
      });
    },
  });
  g.__eastTaxi = { x: tx, z: tz, ride };
  return { x: tx, z: tz };
}
