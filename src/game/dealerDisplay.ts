// Dealer forecourts (installed from main.ts): two display vehicles stand in front of each new dealership,
// so the player can see what the shop sells before going in. Display cars sit close to the wall, on the
// sides of the door, and do not use the parking spots where bought cars go.
import type { Game } from './game';
import * as DATA from './data';
import { createVehicleMesh, type VehicleModelKind } from './vehicleModel';
import { addCollider, collides } from './worldkit';

const DISPLAY: Record<string, [VehicleModelKind, string][]> = {
  harbor_used_cars: [['pickup', '#7a5a3a'], ['sedan', '#8a2f2f']],
  vesper_motors: [['sports', '#a52f2b'], ['motorcycle', '#2e2f33']],
  civic_auto_exchange: [['van', '#c8c5bd'], ['sedan', '#2e4a6a']],
  eastgate_motors: [['pickup', '#4a5d52'], ['bicycle', '#3d7a8a']],
};

export function installDealerDisplay(game: Game): void {
  const g = game as any; if (!g || !g.engine || !g.cityWorld || g.__dealerDisplayInstalled) return;
  g.__dealerDisplayInstalled = true;
  const data = g.cityWorld.data; const root = data.root; const cols = data.colliders;
  const placed: any[] = [];
  try {
    for (const [bId, cars] of Object.entries(DISPLAY)) {
      const b = (DATA.BUILDING_BY_ID as any)[bId]; if (!b) continue;
      const fz = b.z + b.d / 2;
      cars.forEach(([kind, color], i) => {
        const x = b.x + (i === 0 ? -4.2 : 4.2); const z = fz + 0.8;
        // Skip if the spot is already blocked (a lamp post, a bench, a building).
        if (collides(cols, x, z, 0.7, false)) return;
        const mesh = createVehicleMesh(kind, color);
        mesh.group.name = 'nt:display_' + bId;
        mesh.group.position.set(x, 0, z); mesh.group.rotation.y = Math.PI / 2 + (kind === 'motorcycle' || kind === 'bicycle' ? 0.12 : 0); root.add(mesh.group);
        const hx = mesh.size.halfL + 0.15, hz = mesh.size.halfW + 0.15;
        addCollider(cols, x - hx, x + hx, z - hz, z + hz, { cam: false, tag: 'display_car' });
        placed.push({ buildingId: bId, kind, x, z });
      });
    }
  } catch (e) { console.warn('dealer display', e); }
  g.__dealerDisplay = { placed };
}
