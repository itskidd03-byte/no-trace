// Car dealerships overlay (installed from main.ts): each dealership sells its own range of vehicles.
// Apex Motors keeps the full catalogue; the new Northgate dealers sell curated ranges.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';

const KINDS: Record<string, { title: string; kinds: string[] }> = {
  harbor_used_cars: { title: 'Honest miles, honest prices', kinds: ['bicycle', 'sedan', 'pickup', 'van'] },
  vesper_motors: { title: 'Fast, loud, yours', kinds: ['motorcycle', 'sports', 'sedan'] },
  civic_auto_exchange: { title: 'A wheel for every license', kinds: ['bicycle', 'sedan', 'van', 'pickup', 'motorcycle'] },
};

export function installAutoDealers(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__autoDealersInstalled) return;
  g.__autoDealersInstalled = true;

  const open = (): void => {
    const s = g.state; const ui = g.ui;
    const bId = g.worldMode === 'interior' ? g.interior?.buildingId : null;
    const bld = bId ? (DATA.BUILDING_BY_ID as any)[bId] : null;
    const dealer = bId ? KINDS[bId] : null;
    const kinds: string[] | null = dealer ? dealer.kinds : null;
    const catalog = kinds ? DATA.VEHICLE_CATALOG.filter((v) => kinds.includes(v.kind)) : DATA.VEHICLE_CATALOG;
    ui.openShop({
      kicker: bld?.name ?? 'Apex Motors', title: dealer?.title ?? 'Something to drive home',
      desc: 'Every vehicle is registered in your name and parked in front of the dealership that sold it. Fuel, damage, and insurance are yours to manage.',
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
          // Park at the kerb in front of the dealership that sold the vehicle (up to 6 places along the front).
          const here = s.vehicles.filter((u: any) => u.dealer === bld.id).length;
          vx = bld.x - 8 + (here % 6) * 3.2; vz = bld.z + bld.d / 2 + 1.35; vyaw = Math.PI / 2;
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
  g.__autoDealers = { open, kinds: KINDS };
}
