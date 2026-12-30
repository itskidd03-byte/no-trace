// Dealer forecourts (installed from main.ts): two library car models stand in front of each dealership,
// so the player can see what the shop sells before going in. Display cars sit close to the wall, on the
// sides of the door, and do not use the parking spots where bought cars go.
import type { Game } from './game';
import * as DATA from './data';
import { createVehicleMesh } from './vehicleModel';
import { createCarModelMesh } from './carLibrary';
import { CAR_MODEL_BY_ID } from './carList';
import { addCollider, collides } from './worldkit';

const DISPLAY: Record<string, [string, string][]> = {
  harbor_used_cars: [['rally_sedan_candeia', '#c9c5bc'], ['rally_pickup_riacho', '#d9c9a8']],
  vesper_motors: [['rally_coupe_lampiao', '#8d6a2a'], ['rally_convertible_fornalha', '#8a2f2f']],
  civic_auto_exchange: [['rally_suv_boreal', '#3f6a8a'], ['street_hatchback_brigadeiro', '#b8bac2']],
  eastgate_motors: [['rally_truck_brutamontes', '#5a7a3a'], ['rally_suv_cateto', '#8a8f6a']],
};

export function installDealerDisplay(game: Game): void {
  const g = game as any; if (!g || !g.engine || !g.cityWorld || g.__dealerDisplayInstalled) return;
  g.__dealerDisplayInstalled = true;
  const data = g.cityWorld.data; const root = data.root; const cols = data.colliders;
  const placed: any[] = [];
  let built = false;

  const build = (): void => {
    if (built) return; built = true;
    try {
      for (const [bId, cars] of Object.entries(DISPLAY)) {
        const b = (DATA.BUILDING_BY_ID as any)[bId]; if (!b) continue;
        const fz = b.z + b.d / 2;
        cars.forEach(([model, color], i) => {
          const x = b.x + (i === 0 ? -4.2 : 4.2); const z = fz + 0.8;
          // Skip if the spot is already blocked (a lamp post, a bench, a building).
          if (collides(cols, x, z, 0.7, false)) return;
          const def = CAR_MODEL_BY_ID[model];
          const mesh = createCarModelMesh(model) ?? createVehicleMesh((def?.type ?? 'sedan') as any, color);
          mesh.group.name = 'nt:display_' + bId + '_' + model;
          mesh.group.position.set(x, 0, z); mesh.group.rotation.y = Math.PI / 2; root.add(mesh.group);
          const hx = mesh.size.halfL + 0.15, hz = mesh.size.halfW + 0.15;
          addCollider(cols, x - hx, x + hx, z - hz, z + hz, { cam: false, tag: 'display_car' });
          placed.push({ buildingId: bId, kind: def?.type ?? 'sedan', model, x, z });
        });
      }
    } catch (e) { console.warn('dealer display', e); }
  };
  build();
  g.__dealerDisplay = { placed, build };
}
