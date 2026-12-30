// Trunk space by car type (installed from main.ts): a truck bed or SUV holds more than a sports car
// (carList.ts trunkKgFor: sedan 24 kg, SUV 32 kg, truck 55 kg, sports car 10 kg, other cars 24 kg).
// The trunk label shows used and total space, and storing an item that does not fit is refused.
// Storage for each vehicle stays under the key trunk:<vehicleId>, as in the base game.
import * as THREE from 'three';
import * as LOOT from './loot';
import { trunkKgFor } from './carList';
import type { Game } from './game';

export function installCarTrunk(game: Game): void {
  const g = game as any; if (!g || !g.engine || g.__carTrunkInstalled) return;
  g.__carTrunkInstalled = true;

  const capOf = (key: string): number => {
    const v = g.state.vehicles.find((x: any) => x.id === key.slice(6));
    if (!v) return 24;
    if (v.kind === 'bicycle' || v.kind === 'motorcycle') return 0;
    return trunkKgFor(v);
  };
  const usedOf = (key: string): number => {
    const st = g.state.expansion?.crime?.storage?.[key]; if (!st) return 0;
    let sum = 0; for (const it of st.items || []) sum += LOOT.lootItemWeight(it);
    return sum;
  };

  // Same list as the base game (one trunk interactable at each owned car, rebuilt on refresh), with space shown.
  g.syncTrunks = (): void => {
    const list = g.cityWorld?.data?.interactables; if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].tag === 'trunk') list.splice(i, 1);
    for (const v of g.state.vehicles) {
      if (v.kind === 'bicycle' || v.kind === 'motorcycle') continue;
      const inst = g.cityVehicles.find((c: any) => c.ownedId === v.id); if (!inst) continue;
      const key = 'trunk:' + v.id; const cap = trunkKgFor(v);
      list.push({ id: key, label: `Open the trunk of ${v.name} (${usedOf(key).toFixed(1)}/${cap} kg)`, pos: new THREE.Vector3(inst.x, 0.9, inst.z), radius: 2.5, tag: 'trunk', action: () => { g.openStorageKey(key); } });
    }
  };

  const origStore = g.storeFromBag.bind(g);
  g.storeFromBag = (uid: string): void => {
    const l = g.loot;
    if (l && l.kind === 'storage' && typeof l.key === 'string' && l.key.indexOf('trunk:') === 0) {
      const key = l.key; const cap = capOf(key); const used = usedOf(key);
      let w = 0; try { const got = g.bagItemByUid(uid); if (got?.item) w = LOOT.lootItemWeight(got.item); } catch { w = 0; }
      if (w > 0 && used + w > cap + 0.001) { g.ui.toast(`The trunk holds ${cap} kg and already carries ${used.toFixed(1)} kg.`, 'bad'); return; }
    }
    origStore(uid);
  };
  g.__carTrunk = { capOf, usedOf };
}
