// Dealer cars overlay (installed from main.ts): owned cars that were bought as a library model
// (carList.ts) are drawn with that model's GLB mesh instead of the generic body of their kind.
// The vehicle record keeps its model id in `model`; the mesh is swapped again after every rebuild
// (buy, load, respawn), so parking spots, driving, lights and wheels keep working.
import type { Game } from './game';
import * as DATA from './data';
import { CAR_MODELS, CAR_TYPES, CAR_TYPE_BY_ID } from './carList';
import { createCarModelMesh } from './carLibrary';

let catalogAdded = false;

/** Adds the 20 models to the vehicle catalog, so speed, fuel use, value and insurance know each type. */
export function addCarCatalog(): void {
  if (catalogAdded) return; catalogAdded = true;
  const cat = DATA.VEHICLE_CATALOG as any[];
  for (const m of CAR_MODELS) {
    const t = CAR_TYPE_BY_ID[m.type];
    if (cat.some((c) => c && c.modelId === m.id)) continue;
    cat.push({ kind: t.id, modelId: m.id, name: m.name, price: m.price, speed: t.speed, fuelUse: t.fuelUse, seats: m.seats, desc: m.desc });
  }
}
addCarCatalog();

export function installDealerCars(game: Game): void {
  const g = game as any; if (!g || !g.engine || g.__dealerCarsInstalled) return;
  g.__dealerCarsInstalled = true;
  addCarCatalog();
  let applied: { id: string; model: string; name: string }[] = [];

  const applyModels = (): void => {
    applied = [];
    const root = g.cityWorld?.data?.root; if (!root || !g.state?.vehicles) return;
    for (const v of g.state.vehicles) {
      if (!v.model) continue;
      const inst = g.cityVehicles?.find((x: any) => x.ownedId === v.id); if (!inst || !inst.mesh) continue;
      if (inst.mesh.__carModel === v.model) { applied.push({ id: v.id, model: v.model, name: v.name }); continue; }
      const mesh = createCarModelMesh(v.model); if (!mesh) continue;
      try { root.remove(inst.mesh.group); } catch { /* ignore */ }
      mesh.group.position.set(inst.x, 0, inst.z); mesh.group.rotation.set(0, inst.yaw, 0, 'YXZ'); root.add(mesh.group);
      (mesh as any).__carModel = v.model; inst.mesh = mesh;
      applied.push({ id: v.id, model: v.model, name: v.name });
    }
  };

  const origRebuild = g.rebuildOwnedVehicles.bind(g);
  g.rebuildOwnedVehicles = (): void => { origRebuild(); try { applyModels(); } catch (e) { console.warn('dealer cars', e); } };
  g.__dealerCars = { models: CAR_MODELS, types: CAR_TYPES, get applied() { return applied; }, apply: applyModels };
}
