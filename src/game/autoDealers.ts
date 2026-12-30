// Car dealerships overlay (installed from main.ts): each dealership sells its own range of vehicles.
// Apex Motors keeps the full catalogue; the Northgate and Eastgate dealers sell curated ranges.
// Cars bought at a dealer park in front of that dealer, in its own forecourt layout, with the door path kept clear.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';

const KINDS: Record<string, { title: string; kinds: string[] }> = {
  harbor_used_cars: { title: 'Honest miles, honest prices', kinds: ['bicycle', 'sedan', 'pickup', 'van'] },
  vesper_motors: { title: 'Fast, loud, yours', kinds: ['motorcycle', 'sports', 'sedan'] },
  civic_auto_exchange: { title: 'A wheel for every license', kinds: ['bicycle', 'sedan', 'van', 'pickup', 'motorcycle'] },
  eastgate_motors: { title: 'The east side forecourt', kinds: ['bicycle', 'sedan', 'pickup', 'van', 'motorcycle'] },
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
    const dealer = bId ? KINDS[bId] : null;
    const kinds: string[] | null = dealer ? dealer.kinds : null;
    const catalog = kinds ? DATA.VEHICLE_CATALOG.filter((v) => kinds.includes(v.kind)) : DATA.VEHICLE_CATALOG;
    ui.openShop({
      kicker: bld?.name ?? 'Apex Motors', title: dealer?.title ?? 'Something to drive home',
      desc: 'Every vehicle is registered in your name and parked in the forecourt of the dealership that sold it. Fuel, damage, and insurance are yours to manage.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: catalog.map((v) => ({
        id: v.kind, name: v.name, desc: v.desc, price: v.price, glyph: v.name[0],
        meta: `Top speed ${Math.round(v.speed * 2.24)} mph · ${v.seats} seat${v.seats === 1 ? '' : 's'} · ${v.fuelUse === 0 ? 'no fuel' : 'petrol'}`,
        disabled: !g.canAfford(v.price), buyLabel: 'Buy',
      })),
      footnote: dealer ? `${bld?.name} sells: ${catalog.map((v) => v.name).join(', ')}. Other dealers in town sell other ranges.` : 'Apex Motors sells every vehicle in town.',
      onBuy: (kind: string) => {
        const def = DATA.VEHICLE_CATALOG.find((v) => v.kind === kind); if (!def) return;
        if (!g.spend(def.price, true)) { ui.toast('Not enough money.', 'bad'); return; }
        const idx = s.vehicles.length;
        const colors = ['#8c1f1f', '#1f3f7a', '#2f6b3a', '#e0b23c', '#2c2f36', '#d9d9d9', '#6a6f78'];
        let vx: number; let vz: number; let vyaw: number;
        if (dealer && bld) {
          // Park in front of the dealership that sold the vehicle. The door path at the centre stays clear.
          const here = s.vehicles.filter((u: any) => u.dealer === bld.id).length;
          const sp = spotFor(bld, here); vx = sp.x; vz = sp.z; vyaw = sp.yaw;
        } else {
          const spots = g.cityWorld.dealershipSpots; const spot = spots[idx % spots.length];
          vx = spot.x; vz = spot.z + Math.floor(idx / spots.length) * 7; vyaw = spot.yaw;
        }
        const v = { id: 'veh' + Date.now().toString(36) + idx, name: def.name, kind: def.kind, color: colors[idx % colors.length], fuel: 100, damage: 0, x: vx, z: vz, yaw: vyaw, insuranceUntilDay: 0, dealer: dealer && bld ? bld.id : undefined };
        s.vehicles.push(v); s.stats.vehiclesBought++;
        g.rebuildOwnedVehicles();
        ST.pushLog(s, `Bought a ${v.name} from ${bld?.name ?? 'Apex Motors'}: -$${def.price.toLocaleString('en-US')}.`, 'money');
        ui.toast(`The ${v.name} is yours. It is parked in front of ${bld?.name ?? 'Apex Motors'}.`, 'good');
        open(); try { g.saveAuto(); } catch { /* ignore */ }
      },
    });
  };

  g.openVehicleShop = open;
  g.__autoDealers = { open, kinds: KINDS, layouts: LAYOUTS, spotFor };
}
