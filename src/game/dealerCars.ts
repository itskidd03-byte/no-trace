// Dealer cars overlay (installed from main.ts): owned cars that were bought as a library model
// (carList.ts) are drawn with that model's GLB mesh instead of the generic body of their kind.
// The vehicle record keeps its model id in `model`; the mesh is swapped again after every rebuild
// (buy, load, respawn), so parking spots, driving, lights and wheels keep working.
import type { Game } from './game';
import * as DATA from './data';
import { CAR_MODELS, CAR_TYPES, CAR_TYPE_BY_ID, CAR_MODEL_BY_ID } from './carList';
import * as ST from './state';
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

  /** Price of the car: the model it was bought as, or the catalog entry of its kind for other vehicles. */
  const vehiclePrice = (v: any): number => {
    const m = v?.model ? CAR_MODEL_BY_ID[v.model] : null;
    if (m) return m.price;
    return (DATA.VEHICLE_CATALOG as any[]).find((c) => c.kind === v?.kind)?.price ?? 2000;
  };

    // Garage service counter (same as the base game, but insurance uses the price of the bought model).
    const garageService = (): void => {
      const s = g.state; const choices: any[] = [];
      for (const v of s.vehicles) {
        const cost = Math.round(v.damage * 1.15 + 20);
        const inst = g.cityVehicles.find((x: any) => x.ownedId === v.id);
        choices.push({ label: `Repair ${v.name} — $${cost}`, desc: v.damage < 1 ? 'Rolling fine. Nothing to fix.' : `Condition ${Math.round(100 - v.damage)}% · about 30 minutes · damage resets to none.`, disabled: v.damage < 1 || !g.canAfford(cost), action: () => {
          g.ui.closeModal(); if (!g.spend(cost, true)) return;
          v.damage = 0; if (inst) inst.damage = 0; g.advanceTime(30);
          ST.pushLog(s, `Repairs on ${v.name}: -$${cost}.`, 'money'); g.ui.toast('Jonah wipes his hands. “Good as she was going to get.”', 'good'); g.saveAuto();
        } });
        if (v.kind !== 'bicycle') {
          const insured = v.insuranceUntilDay > s.time.day;
          const insCost = 70 + Math.round(vehiclePrice(v) * 0.02);
          choices.push({ label: insured ? `${v.name} — insured until day ${v.insuranceUntilDay}` : `Insure ${v.name} for 7 days — $${insCost}`, desc: insured ? 'Cover is active.' : 'Covers repairs after a crash, if you bring it back to a garage.', disabled: insured || !g.canAfford(insCost), action: () => {
            g.ui.closeModal(); if (!g.spend(insCost, true)) return;
            v.insuranceUntilDay = Math.max(s.time.day, v.insuranceUntilDay) + 7;
            ST.pushLog(s, `Insured ${v.name} for 7 days: -$${insCost}.`, 'money'); g.ui.toast('The policy is a single carbon-copy sheet. It is still cover.', 'good'); g.saveAuto();
          } });
        }
      }
      choices.push({ label: 'Leave the garage', action: () => g.ui.closeModal() });
      g.ui.openChoiceModal({
        kicker: 'Ironworks Garage', title: 'Service counter',
        html: s.vehicles.length ? '<p>Jonah Price wipes his hands on a rag that was already dirty. “Bring me a vehicle you own and I will straighten it out. Insurance is extra and worth every cent, if you drive the way most people do.”</p>' : '<p>Jonah Price looks past you at the empty bay. “No car, no job. Come back when you own something with wheels.”</p>',
        choices, wide: true,
      });
    }
  g.openGarageService = garageService;

  const origRebuild = g.rebuildOwnedVehicles.bind(g);
  g.rebuildOwnedVehicles = (): void => { origRebuild(); try { applyModels(); } catch (e) { console.warn('dealer cars', e); } };
  g.__dealerCars = { models: CAR_MODELS, types: CAR_TYPES, get applied() { return applied; }, apply: applyModels };
}
