// Dealer forecourts (installed from main.ts): two library car models stand in front of each dealership,
// so the player can see what the shop sells before going in. Display cars sit close to the wall, on the
// sides of the door, and do not use the parking spots where bought cars go. The two display cars of
// each dealer change every in-game day: the pair moves through that dealer's stock, two models a day.
import type { Game } from './game';
import * as DATA from './data';
import { createVehicleMesh } from './vehicleModel';
import { createCarModelMesh } from './carLibrary';
import { CAR_MODELS, CAR_MODEL_BY_ID } from './carList';
import { STOCK } from './autoDealers';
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
  let builtDay = -1; let checkT = 0;

  /** Two models of the dealer's stock for a given day (a different pair each day, two a day). */
  const pairFor = (bId: string, day: number): string[] => {
    const st = STOCK[bId]; const stock = st ? CAR_MODELS.filter((m) => st.types.includes(m.type)).map((m) => m.id) : [];
    if (stock.length < 2) return (DISPLAY[bId] || []).map((c) => c[0]);
    const start = (((day - 1) * 2) % stock.length + stock.length) % stock.length;
    return [stock[start], stock[(start + 1) % stock.length]];
  };

  const build = (): void => {
    const day = g.state?.time?.day ?? 1; if (day === builtDay) return; builtDay = day;
    try {
      // Remove yesterday's display cars and their colliders.
      for (let i = root.children.length - 1; i >= 0; i--) { const c = root.children[i]; if (typeof c.name === 'string' && c.name.indexOf('nt:display_') === 0) root.remove(c); }
      for (let i = cols.length - 1; i >= 0; i--) if (cols[i] && cols[i].tag === 'display_car') cols.splice(i, 1);
      placed.length = 0;
      for (const bId of Object.keys(DISPLAY)) {
        const b = (DATA.BUILDING_BY_ID as any)[bId]; if (!b) continue;
        const fz = b.z + b.d / 2;
        pairFor(bId, day).forEach((model, i) => {
          const x = b.x + (i === 0 ? -4.2 : 4.2); const z = fz + 0.8;
          if (collides(cols, x, z, 0.7, false)) return;
          const def = CAR_MODEL_BY_ID[model];
          const fallbackColor = (DISPLAY[bId]?.[i]?.[1]) ?? '#c9c5bc';
          const mesh = createCarModelMesh(model) ?? createVehicleMesh((def?.type ?? 'sedan') as any, fallbackColor);
          mesh.group.name = 'nt:display_' + bId + '_' + model;
          mesh.group.position.set(x, 0, z); mesh.group.rotation.y = Math.PI / 2; root.add(mesh.group);
          const hx = mesh.size.halfL + 0.15, hz = mesh.size.halfW + 0.15;
          addCollider(cols, x - hx, x + hx, z - hz, z + hz, { cam: false, tag: 'display_car' });
          placed.push({ buildingId: bId, kind: def?.type ?? 'sedan', model, x, z, day });
        });
      }
    } catch (e) { console.warn('dealer display', e); }
  };
  build();
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => {
    origUpdate(dt);
    checkT += dt; if (checkT < 2) return; checkT = 0;
    if ((g.state?.time?.day ?? 1) !== builtDay) { try { build(); } catch (e) { console.warn('dealer display', e); } }
  };
  g.__dealerDisplay = { placed, build, pairFor, get day() { return builtDay; } };
}
