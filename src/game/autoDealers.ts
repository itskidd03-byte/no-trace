// Car dealerships overlay (installed from main.ts): each dealership sells cars from the CC0 car
// library (carList.ts): four types (sedan, SUV, truck, sports car), five models each, every model a
// different body. Apex Motors keeps the full range; the other dealers sell a curated part of it.
// Cars bought at a dealer park in front of that dealer, in its own forecourt layout, with the door path clear.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import { CAR_MODELS, CAR_TYPES, CAR_MODEL_BY_ID, CAR_TYPE_BY_ID, DEALER_EXTRAS, type CarType } from './carList';

export const STOCK: Record<string, { title: string; types: CarType[]; extras: string[] }> = {
  harbor_used_cars: { title: 'Honest miles, honest prices', types: ['sedan', 'truck'], extras: [] },
  vesper_motors: { title: 'Fast, loud, yours', types: ['sports'], extras: ['motorcycle'] },
  civic_auto_exchange: { title: 'A wheel for every license', types: ['sedan', 'suv'], extras: [] },
  eastgate_motors: { title: 'The east side forecourt', types: ['suv', 'truck'], extras: ['bicycle'] },
};

// Parking layouts: car centres across the front (dx from the door, door path stays clear at |dx| < 1.2),
// rows out from the wall (metres from the front wall) and the facing angle.
export const LAYOUTS: Record<string, { xs: number[]; rows: number[]; yaw: number }> = {
  // Harbor Used Cars: a two-row forecourt, cars parallel to the kerb.
  harbor_used_cars: { xs: [-8.0, -3.4, 3.4, 8.0], rows: [2.8, 5.0], yaw: Math.PI / 2 },
  // Vesper Performance Motors: angled spaces in two rows.
  vesper_motors: { xs: [-8.1, -3.3, 3.3, 8.1], rows: [3.4, 6.6], yaw: Math.PI / 2 + 0.3 },
  // Civic Auto Exchange: kerbside rows on both sides of the door.
  civic_auto_exchange: { xs: [-8.0, -3.4, 3.4, 8.0], rows: [2.8, 5.0], yaw: Math.PI / 2 },
  // Eastgate Motors: a narrower front, two rows.
  eastgate_motors: { xs: [-7.6, -3.2, 3.2, 7.6], rows: [2.8, 5.0], yaw: Math.PI / 2 },
};

export function installAutoDealers(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__autoDealersInstalled) return;
  g.__autoDealersInstalled = true;

  const spotFor = (bld: any, here: number): { x: number; z: number; yaw: number } => {
    const lay = LAYOUTS[bld.id] || { xs: [-8.0, -3.4, 3.4, 8.0], rows: [2.8, 5.0], yaw: Math.PI / 2 };
    const total = lay.xs.length * lay.rows.length;
    const k = ((here % total) + total) % total;
    const col = k % lay.xs.length; const row = Math.floor(k / lay.xs.length);
    return { x: bld.x + lay.xs[col], z: bld.z + bld.d / 2 + lay.rows[row], yaw: lay.yaw };
  };

  const open = (): void => {
    const s = g.state; const ui = g.ui;
    const bId = g.worldMode === 'interior' ? g.interior?.buildingId : null;
    const bld = bId ? (DATA.BUILDING_BY_ID as any)[bId] : null;
    const dealer = bId ? STOCK[bId] : null;
    const types: CarType[] = dealer ? dealer.types : CAR_TYPES.map((t) => t.id);
    const extras: string[] = dealer ? dealer.extras : DEALER_EXTRAS;
    const models = CAR_MODELS.filter((m) => types.includes(m.type));
    const extraDefs = (DATA.VEHICLE_CATALOG as any[]).filter((v) => !v.modelId && extras.includes(v.kind));
    const items = [
      ...models.map((m) => {
        const t = CAR_TYPE_BY_ID[m.type];
        return { id: m.id, name: m.name, desc: m.desc, price: m.price, glyph: m.name[0], disabled: !g.canAfford(m.price), buyLabel: 'Buy',
          meta: `${t.label} · ${m.body} · top speed ${Math.round(t.speed * 2.24)} mph · ${m.seats} seat${m.seats === 1 ? '' : 's'} · petrol` };
      }),
      ...extraDefs.map((v) => ({ id: 'kind:' + v.kind, name: v.name, desc: v.desc, price: v.price, glyph: v.name[0], disabled: !g.canAfford(v.price), buyLabel: 'Buy',
        meta: `Top speed ${Math.round(v.speed * 2.24)} mph · ${v.seats} seat${v.seats === 1 ? '' : 's'} · ${v.fuelUse === 0 ? 'no fuel' : 'petrol'}` })),
    ];
    ui.openShop({
      kicker: bld?.name ?? 'Apex Motors', title: dealer?.title ?? 'Something to drive home',
      desc: 'Every vehicle is registered in your name and parked in the forecourt of the dealership that sold it. Fuel, damage, and insurance are yours to manage.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items,
      footnote: dealer ? `${bld?.name} sells: ${[...models.map((m) => m.name), ...extraDefs.map((v) => v.name)].join(', ')}. Other dealers in town sell other ranges.` : 'Apex Motors sells every car in town: sedans, SUVs, trucks and sports cars, five models of each.',
      onBuy: (id: string) => {
        let def: any = null; let model = null as typeof CAR_MODELS[number] | null;
        if (id.startsWith('kind:')) def = (DATA.VEHICLE_CATALOG as any[]).find((v) => v.kind === id.slice(5));
        else { model = CAR_MODEL_BY_ID[id] ?? null; if (model) def = { kind: model.type, name: model.name, price: model.price, color: model.color }; }
        if (!def) return;
        if (!g.spend(def.price, true)) { ui.toast('Not enough money.', 'bad'); return; }
        const idx = s.vehicles.length;
        const colors = ['#8c1f1f', '#1f3f7a', '#2f6b3a', '#e0b23c', '#2c2f36', '#d9d9d9', '#6a6f78'];
        let vx: number; let vz: number; let vyaw: number;
        if (bld) {
          // Park in front of the dealership that sold the vehicle. The door path at the centre stays clear.
          const here = s.vehicles.filter((u: any) => u.dealer === bld.id).length;
          const sp = spotFor(bld, here); vx = sp.x; vz = sp.z; vyaw = sp.yaw;
        } else {
          const spots = g.cityWorld.dealershipSpots; const spot = spots[idx % spots.length];
          vx = spot.x; vz = spot.z + Math.floor(idx / spots.length) * 7; vyaw = spot.yaw;
        }
        const v = { id: 'veh' + Date.now().toString(36) + idx, name: def.name, kind: def.kind, color: model ? model.color : colors[idx % colors.length], fuel: 100, damage: 0, x: vx, z: vz, yaw: vyaw, insuranceUntilDay: 0, dealer: bld ? bld.id : undefined, model: model ? model.id : undefined };
        s.vehicles.push(v); s.stats.vehiclesBought++;
        g.rebuildOwnedVehicles();
        ST.pushLog(s, `Bought a ${v.name} from ${bld?.name ?? 'Apex Motors'}: -$${def.price.toLocaleString('en-US')}.`, 'money');
        ui.toast(`The ${v.name} is yours. It is parked in front of ${bld?.name ?? 'Apex Motors'}.`, 'good');
        open(); try { g.saveAuto(); } catch { /* ignore */ }
      },
    });
  };

  g.openVehicleShop = open;
  g.__autoDealers = { open, stock: STOCK, layouts: LAYOUTS, spotFor };
}
