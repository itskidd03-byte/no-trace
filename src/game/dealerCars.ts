// Dealer cars overlay (installed from main.ts): owned cars that were bought as a library model
// (carList.ts) are drawn with that model's GLB mesh, in the paint and condition of the car.
// The vehicle record keeps its model id in `model`; the mesh is swapped again after every rebuild
// (buy, load, respawn), so parking spots, driving, lights and wheels keep working.
// Also: Ironworks upgrades (engine kit, economy tune), car rename, and the "Your cars" list on the finances screen.
import type { Game } from './game';
import * as DATA from './data';
import { CAR_MODELS, CAR_TYPES, CAR_MODEL_BY_ID, CAR_UPGRADES, trunkKgFor } from './carList';
import * as ST from './state';
import { createCarModelMesh } from './carLibrary';

let catalogAdded = false;

/** Adds the 20 models to the vehicle catalog (kind = model id), so speed and fuel use are per model. */
export function addCarCatalog(): void {
  if (catalogAdded) return; catalogAdded = true;
  const cat = DATA.VEHICLE_CATALOG as any[];
  for (const m of CAR_MODELS) {
    if (cat.some((c) => c && c.kind === m.id)) continue;
    cat.push({ kind: m.id, modelId: m.id, name: m.name, price: m.price, speed: m.speed, fuelUse: m.fuelUse, seats: m.seats, desc: m.desc });
  }
}
addCarCatalog();

/** Price of a car: the model it was bought as, or the catalog entry of its kind for other vehicles. */
export function vehiclePrice(v: any): number {
  const m = v?.model ? CAR_MODEL_BY_ID[v.model] : null;
  if (m) return m.price;
  return (DATA.VEHICLE_CATALOG as any[]).find((c) => c.kind === v?.kind)?.price ?? 2000;
}

/** Money spent on upgrades of one owned car. */
export function upgradeValue(v: any): number {
  const u = v?.upgrades || {}; let sum = 0;
  for (let i = 0; i < (u.engine || 0) && i < CAR_UPGRADES.engine.costs.length; i++) sum += CAR_UPGRADES.engine.costs[i];
  if (u.eco) sum += CAR_UPGRADES.eco.cost;
  return sum;
}

export function installDealerCars(game: Game): void {
  const g = game as any; if (!g || !g.engine || g.__dealerCarsInstalled) return;
  g.__dealerCarsInstalled = true;
  addCarCatalog();
  let applied: { id: string; model: string; name: string }[] = [];

  const keyOf = (v: any): string => `${v.model}|${v.paint || ''}|${Math.floor((v.damage || 0) / 25)}`;
  const applyModels = (): void => {
    applied = [];
    const root = g.cityWorld?.data?.root; if (!root || !g.state?.vehicles) return;
    for (const v of g.state.vehicles) {
      if (!v.model) continue;
      const inst = g.cityVehicles?.find((x: any) => x.ownedId === v.id); if (!inst || !inst.mesh) continue;
      const key = keyOf(v);
      if (inst.mesh.__carKey === key) { applied.push({ id: v.id, model: v.model, name: v.name }); continue; }
      const mesh = createCarModelMesh(v.model, v.paint, v.damage || 0); if (!mesh) continue;
      try { root.remove(inst.mesh.group); } catch { /* ignore */ }
      mesh.group.position.set(inst.x, 0, inst.z); mesh.group.rotation.set(0, inst.yaw, 0, 'YXZ'); root.add(mesh.group);
      (mesh as any).__carModel = v.model; (mesh as any).__carKey = key;
      if (inst === g.driving?.inst) { mesh.beams.visible = false; }
      inst.mesh = mesh;
      applied.push({ id: v.id, model: v.model, name: v.name });
    }
  };
  /** Rebuild the mesh of one owned car (paint or damage changed). */
  const refresh = (v: any): void => { const inst = g.cityVehicles?.find((x: any) => x.ownedId === v.id); if (inst) delete inst.mesh.__carKey; applyModels(); };

  // Garage service counter: base repairs and insurance (by model price) plus upgrades and rename.
  const garageService = (): void => {
    const s = g.state; const choices: any[] = [];
    for (const v of s.vehicles) {
      const cost = Math.round(v.damage * 1.15 + 20);
      const inst = g.cityVehicles.find((x: any) => x.ownedId === v.id);
      choices.push({ label: `Repair ${v.name} — $${cost}`, desc: v.damage < 1 ? 'Rolling fine. Nothing to fix.' : `Condition ${Math.round(100 - v.damage)}% · about 30 minutes · damage resets to none.`, disabled: v.damage < 1 || !g.canAfford(cost), action: () => {
        g.ui.closeModal(); if (!g.spend(cost, true)) return;
        v.damage = 0; if (inst) inst.damage = 0; g.advanceTime(30); refresh(v);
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
        if (v.model) {
          const up = v.upgrades || (v.upgrades = {});
          const lvl = up.engine || 0; const eCost = CAR_UPGRADES.engine.costs[lvl];
          if (eCost) choices.push({ label: `Engine kit for ${v.name} (level ${lvl + 1}) — $${eCost}`, desc: 'Port work and a free-flow exhaust. Raises engine power by 10% per level.', disabled: !g.canAfford(eCost), action: () => {
            g.ui.closeModal(); if (!g.spend(eCost, true)) return;
            up.engine = lvl + 1; ST.pushLog(s, `Engine kit on ${v.name}: -$${eCost}.`, 'money'); g.ui.toast('“Hold on to the wheel when you open it up.”', 'good'); g.saveAuto(); garageService();
          } });
          if (!up.eco) choices.push({ label: `Economy tune for ${v.name} — $${CAR_UPGRADES.eco.cost}`, desc: 'A leaner carburettor setting. Uses 25% less fuel.', disabled: !g.canAfford(CAR_UPGRADES.eco.cost), action: () => {
            g.ui.closeModal(); if (!g.spend(CAR_UPGRADES.eco.cost, true)) return;
            up.eco = true; ST.pushLog(s, `Economy tune on ${v.name}: -$${CAR_UPGRADES.eco.cost}.`, 'money'); g.ui.toast('“Same car, fewer stops at the pump.”', 'good'); g.saveAuto(); garageService();
          } });
        }
        choices.push({ label: `Rename ${v.name}`, desc: 'Give the car a name that fits it better.', action: () => {
          g.ui.openChoiceModal({ kicker: 'Ironworks Garage', title: 'Rename a car', html: '<p>Type the new name for the ' + v.name + '. Up to 28 letters.</p><input id="nt-rename-input" type="text" maxlength="28" value="' + String(v.name).replace(/"/g, '&quot;') + '" style="width:100%;padding:9px 10px;border-radius:8px;border:1px solid #3a4048;background:#15191e;color:#e8e6e0;font-size:15px" />', choices: [
            { label: 'Save name', action: () => { const el = document.getElementById('nt-rename-input') as HTMLInputElement | null; const nm = (el?.value || '').trim().slice(0, 28); g.ui.closeModal(); if (!nm) return; const old = v.name; v.name = nm; if (inst) inst.name = nm; ST.pushLog(s, `Renamed the ${old} to ${nm}.`, 'info'); g.ui.toast(`The ${old} is now the ${nm}.`, 'good'); g.saveAuto(); } },
            { label: 'Keep the name', action: () => { g.ui.closeModal(); garageService(); } },
          ] });
        } });
      }
    }
    choices.push({ label: 'Leave the garage', action: () => g.ui.closeModal() });
    g.ui.openChoiceModal({
      kicker: 'Ironworks Garage', title: 'Service counter',
      html: s.vehicles.length ? '<p>Jonah Price wipes his hands on a rag that was already dirty. “Repairs, insurance, engine kits, an economy tune. Bring me a vehicle you own and I will straighten it out.”</p>' : '<p>Jonah Price looks past you at the empty bay. “No car, no job. Come back when you own something with wheels.”</p>',
      choices, wide: true,
    });
  };
  g.openGarageService = garageService;

  // "Your cars" card at the end of the finances screen (bank and assets tabs): where each car is, what it is worth.
  const origFinance = g.ui.openFinances ? g.ui.openFinances.bind(g.ui) : null;
  if (origFinance) {
    g.ui.openFinances = (tab: any): void => {
      origFinance(tab);
      try {
        if (tab !== 'bank' && tab !== 'assets') return;
        const root = document.querySelector('.modal-body') || document.querySelector('.modal'); if (!root) return;
        const s = g.state;
        let html = '<div class="section-title" style="margin-top:14px">Your cars</div>';
        if (!s.vehicles.length) html += '<div class="hint">You do not own a vehicle. Car dealerships in the city sell them; Apex Motors has the full range.</div>';
        for (const v of s.vehicles) {
          const m = v.model ? CAR_MODEL_BY_ID[v.model] : null;
          const where = g.worldMode === 'city' ? `${g.cityAreaName ? g.cityAreaName(v.x, v.z) : 'City'} · x ${Math.round(v.x)}, z ${Math.round(v.z)}` : 'City streets';
          const up = v.upgrades || {};
          const bits = [m ? m.body : String(v.kind), `worth $${(vehiclePrice(v) + upgradeValue(v)).toLocaleString('en-US')}`, `condition ${Math.round(100 - (v.damage || 0))}%`, `fuel ${Math.round(v.fuel)}%`];
          if (v.kind !== 'bicycle' && v.kind !== 'motorcycle') bits.push(`trunk ${trunkKgFor(v)} kg`);
          if (up.engine) bits.push(`engine kit ${up.engine}`); if (up.eco) bits.push('economy tune');
          bits.push(`seen: ${where}`);
          html += '<div class="stat"><span class="sl">' + String(v.name).replace(/</g, '&lt;') + '</span><span class="sv sm">' + bits.join(' · ') + '</span></div>';
        }
        const card = document.createElement('div'); card.className = 'card nt-your-cars'; card.style.marginTop = '10px'; card.innerHTML = html;
        root.appendChild(card);
      } catch (e) { console.warn('owned cars card', e); }
    };
  }

  const origRebuild = g.rebuildOwnedVehicles.bind(g);
  g.rebuildOwnedVehicles = (): void => { origRebuild(); try { applyModels(); } catch (e) { console.warn('dealer cars', e); } };
  g.__dealerCars = { models: CAR_MODELS, types: CAR_TYPES, get applied() { return applied; }, apply: applyModels, refresh, vehiclePrice, upgradeValue };
}
