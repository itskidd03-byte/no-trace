// Car dealerships overlay (installed from main.ts): each dealership sells cars from the CC0 car
// library (carList.ts): four types (sedan, SUV, truck, sports car), five models each. Apex Motors
// keeps the full range; the other dealers sell a curated part of it with their own discount.
// The shop groups cars by type, offers a paint finish and cash or finance, and lists your own cars
// to sell (trade-in). Cars bought at a dealer park in front of it, in its own forecourt layout.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import { CAR_MODELS, CAR_TYPES, CAR_MODEL_BY_ID, CAR_TYPE_BY_ID, DEALER_EXTRAS, CAR_PAINTS, trunkKgFor, type CarType } from './carList';
import { vehiclePrice, upgradeValue } from './dealerCars';

export const STOCK: Record<string, { title: string; types: CarType[]; extras: string[]; deals: Partial<Record<CarType, number>> }> = {
  harbor_used_cars: { title: 'Honest miles, honest prices', types: ['sedan', 'truck'], extras: [], deals: { sedan: 0.05 } },
  vesper_motors: { title: 'Fast, loud, yours', types: ['sports'], extras: ['motorcycle'], deals: { sports: 0.03 } },
  civic_auto_exchange: { title: 'A wheel for every license', types: ['sedan', 'suv'], extras: [], deals: { suv: 0.05 } },
  eastgate_motors: { title: 'The east side forecourt', types: ['suv', 'truck'], extras: ['bicycle'], deals: { truck: 0.05 } },
};

// Parking layouts: car centres across the front (dx from the door, door path stays clear at |dx| < 1.2),
// rows out from the wall (metres from the front wall) and the facing angle.
export const LAYOUTS: Record<string, { xs: number[]; rows: number[]; yaw: number }> = {
  harbor_used_cars: { xs: [-8.0, -3.4, 3.4, 8.0], rows: [2.8, 5.0], yaw: Math.PI / 2 },
  vesper_motors: { xs: [-8.1, -3.3, 3.3, 8.1], rows: [3.4, 6.6], yaw: Math.PI / 2 + 0.3 },
  civic_auto_exchange: { xs: [-8.0, -3.4, 3.4, 8.0], rows: [2.8, 5.0], yaw: Math.PI / 2 },
  eastgate_motors: { xs: [-7.6, -3.2, 3.2, 7.6], rows: [2.8, 5.0], yaw: Math.PI / 2 },
};

/** Total debt a customer may carry with the dealer's finance desk. */
export const DEALER_CREDIT = 75000;

/** What a dealer pays for one of your cars: about half of its price, less for damage, more for upgrades. */
export function tradeInValue(v: any): number {
  const base = vehiclePrice(v) * (v?.kind === 'sports' || v?.model && CAR_MODEL_BY_ID[v.model]?.type === 'sports' ? 0.5 : 0.55);
  const wear = 1 - Math.min(0.55, (v?.damage || 0) / 180);
  const eng = (v?.upgrades?.engine || 0) * 0.05;
  return Math.max(50, Math.round(base * wear * (1 + eng) + upgradeValue(v) * 0.3));
}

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
  const dealRate = (bId: string | null, type: CarType): number => (bId && STOCK[bId]?.deals[type]) || 0;
  const priceFor = (m: typeof CAR_MODELS[number], bId: string | null): number => Math.round(m.price * (1 - dealRate(bId, m.type)));
  const mph = (s: number): number => Math.round(s * 2.24);

  /** Add the car to the state and park it at the selling dealer. */
  const deliver = (def: { kind: string; name: string; price: number; color: string; model?: string; paint?: string }, bld: any): any => {
    const s = g.state; const idx = s.vehicles.length;
    const colors = ['#8c1f1f', '#1f3f7a', '#2f6b3a', '#e0b23c', '#2c2f36', '#d9d9d9', '#6a6f78'];
    let vx: number; let vz: number; let vyaw: number;
    if (bld) {
      const here = s.vehicles.filter((u: any) => u.dealer === bld.id).length;
      const sp = spotFor(bld, here); vx = sp.x; vz = sp.z; vyaw = sp.yaw;
    } else {
      const spots = g.cityWorld.dealershipSpots; const spot = spots[idx % spots.length];
      vx = spot.x; vz = spot.z + Math.floor(idx / spots.length) * 7; vyaw = spot.yaw;
    }
    const v = { id: 'veh' + Date.now().toString(36) + idx, name: def.name, kind: def.kind, color: def.color || colors[idx % colors.length], fuel: 100, damage: 0, x: vx, z: vz, yaw: vyaw, insuranceUntilDay: 0, dealer: bld ? bld.id : undefined, model: def.model, paint: def.paint };
    (s.vehicles as any[]).push(v); s.stats.vehiclesBought++;
    g.rebuildOwnedVehicles();
    return v;
  };

  let bId: string | null = null; let bld: any = null;

  const pay = (model: typeof CAR_MODELS[number] | null, kindDef: any | null, paintId: string, mode: 'cash' | 'finance', price: number): void => {
    const s = g.state; const ui = g.ui; const name = model ? model.name : kindDef.name;
    if (mode === 'cash') {
      if (!g.spend(price, true)) { ui.toast('Not enough cash.', 'bad'); return; }
      const v = deliver(model ? { kind: model.id, name: model.name, price, color: model.color, model: model.id, paint: paintId } : { kind: kindDef.kind, name: kindDef.name, price, color: kindDef.color }, bld);
      ST.pushLog(s, `Bought a ${name} from ${bld?.name ?? 'Apex Motors'}: -$${price.toLocaleString('en-US')}.`, 'money');
      ui.toast(`The ${v.name} is yours. It is parked in front of ${bld?.name ?? 'Apex Motors'}.`, 'good');
    } else {
      const dep = Math.round(price * 0.25); const balance = price - dep;
      const limit = DEALER_CREDIT;
      if (s.player.debt + balance > limit) { ui.toast(`The dealer's finance desk lends up to $${limit.toLocaleString('en-US')} in total.`, 'bad'); return; }
      if (!g.spend(dep, true)) { ui.toast('Not enough cash for the deposit.', 'bad'); return; }
      s.player.debt = Math.round((s.player.debt + balance) * 100) / 100; s.player.credit = Math.max(300, s.player.credit - 4);
      const v = deliver(model ? { kind: model.id, name: model.name, price, color: model.color, model: model.id, paint: paintId } : { kind: kindDef.kind, name: kindDef.name, price, color: kindDef.color }, bld);
      ST.pushLog(s, `Financed a ${name} from ${bld?.name ?? 'Apex Motors'}: -$${dep.toLocaleString('en-US')} deposit, $${balance.toLocaleString('en-US')} on debt.`, 'money');
      ui.toast(`The ${v.name} is yours. Deposit paid; $${balance.toLocaleString('en-US')} is on your debt.`, 'good');
    }
    open(); try { g.saveAuto(); } catch { /* ignore */ }
  };

  const choosePayment = (model: typeof CAR_MODELS[number], paintId: string): void => {
    const s = g.state; const ui = g.ui; const price = priceFor(model, bId); const dep = Math.round(price * 0.25); const balance = price - dep;
    const paint = CAR_PAINTS.find((p) => p.id === paintId);
    ui.openChoiceModal({
      kicker: model.name, title: 'Pay cash or finance',
      html: `<p>${model.body}, ${paint ? paint.label.toLowerCase() : 'stock finish'}. Price $${price.toLocaleString('en-US')}${dealRate(bId, model.type) ? ' (dealer discount included)' : ''}.</p><p>Cash: $${price.toLocaleString('en-US')} now (you have $${s.player.cash.toFixed(2)} in cash). Finance: $${dep.toLocaleString('en-US')} deposit, $${balance.toLocaleString('en-US')} added to your bank debt. The dealer credit line is $${DEALER_CREDIT.toLocaleString('en-US')}; your debt is $${s.player.debt.toFixed(2)}.</p>`,
      choices: [
        { label: `Pay cash — $${price.toLocaleString('en-US')}`, desc: 'Own it outright. No debt.', disabled: s.player.cash < price, action: () => { ui.closeModal(); pay(model, null, paintId, 'cash', price); } },
        { label: `Finance — $${dep.toLocaleString('en-US')} now, $${balance.toLocaleString('en-US')} on debt`, desc: 'Deposit from cash; the rest is a loan from the dealer, added to your bank debt.', disabled: s.player.cash < dep || s.player.debt + balance > DEALER_CREDIT, action: () => { ui.closeModal(); pay(model, null, paintId, 'finance', price); } },
        { label: 'Back to paint', action: () => { ui.closeModal(); choosePaint(model); } },
        { label: 'Cancel', action: () => ui.closeModal() },
      ],
    });
  };

  const choosePaint = (model: typeof CAR_MODELS[number]): void => {
    const ui = g.ui; const price = priceFor(model, bId); const rate = dealRate(bId, model.type);
    ui.openChoiceModal({
      kicker: 'Paint finish', title: model.name,
      html: `<p>${model.desc}</p><p>${model.body} · top speed ${mph(model.speed)} mph · ${model.seats} seat${model.seats === 1 ? '' : 's'} · trunk ${trunkKgFor({ model: model.id })} kg · price $${price.toLocaleString('en-US')}${rate ? ` (${Math.round(rate * 100)}% dealer discount)` : ''}.</p><p>Pick the paint it leaves the forecourt with.</p>`,
      choices: [...CAR_PAINTS.map((p) => ({ label: p.label, action: () => { ui.closeModal(); choosePayment(model, p.id); } })), { label: 'Cancel', action: () => ui.closeModal() }],
      wide: true,
    });
  };

  const sell = (vehId: string): void => {
    const s = g.state; const ui = g.ui; const idx = s.vehicles.findIndex((x: any) => x.id === vehId);
    if (idx < 0) return; const v = s.vehicles[idx];
    if (g.driving?.inst?.ownedId === v.id) { ui.toast('Step out of the car before you sell it.', 'bad'); return; }
    const amount = tradeInValue(v);
    s.player.cash = Math.round((s.player.cash + amount) * 100) / 100;
    s.vehicles.splice(idx, 1);
    g.rebuildOwnedVehicles();
    ST.pushLog(s, `Sold the ${v.name} to ${bld?.name ?? 'Apex Motors'}: +$${amount.toLocaleString('en-US')}.`, 'money');
    ui.toast(`Sold the ${v.name} for $${amount.toLocaleString('en-US')}.`, 'good');
    open(); try { g.saveAuto(); } catch { /* ignore */ }
  };

  const open = (): void => {
    const s = g.state; const ui = g.ui;
    const id = g.worldMode === 'interior' ? g.interior?.buildingId : null;
    bId = id && STOCK[id] ? id : null;
    bld = bId ? (DATA.BUILDING_BY_ID as any)[bId] : null;
    const dealer = bId ? STOCK[bId] : null;
    const types: CarType[] = dealer ? dealer.types : CAR_TYPES.map((t) => t.id);
    const extras: string[] = dealer ? dealer.extras : DEALER_EXTRAS;
    const models = CAR_MODELS.filter((m) => types.includes(m.type));
    const extraDefs = (DATA.VEHICLE_CATALOG as any[]).filter((v) => !v.modelId && extras.includes(v.kind));
    const items: any[] = [];
    // Cars grouped by type. Each row: body, top speed, seats, trunk space, fuel habit, dealer discount badge.
    for (const t of CAR_TYPES) {
      const group = models.filter((m) => m.type === t.id); if (!group.length) continue;
      for (const m of group) {
        const price = priceFor(m, bId); const rate = dealRate(bId, m.type);
        items.push({ id: m.id, group: t.label, name: m.name, desc: m.desc, price, glyph: m.name[0], disabled: s.player.cash < Math.round(price * 0.25),
          buyLabel: 'Buy', badge: rate ? `${Math.round(rate * 100)}% off` : undefined,
          meta: `${m.body} · ${mph(m.speed)} mph · ${m.seats} seats · trunk ${t.trunkKg} kg · ${m.fuelUse <= 0.024 ? 'frugal' : m.fuelUse >= 0.036 ? 'thirsty' : 'mixed'} · ${m.accel >= 1.1 ? 'quick' : m.accel <= 0.85 ? 'slow' : 'steady'}` });
      }
    }
    for (const v of extraDefs) {
      items.push({ id: 'kind:' + v.kind, group: 'Other vehicles', name: v.name, desc: v.desc, price: v.price, glyph: v.name[0], disabled: s.player.cash < v.price, buyLabel: 'Buy',
        meta: `${mph(v.speed)} mph · ${v.seats} seats · ${v.fuelUse === 0 ? 'no fuel' : 'petrol'}` });
    }
    // Trade-in: every car you own, with the price this dealer pays for it.
    for (const v of s.vehicles) {
      const amount = tradeInValue(v); const drivingIt = g.driving?.inst?.ownedId === v.id;
      const m = v.model ? CAR_MODEL_BY_ID[v.model] : null;
      items.push({ id: 'sell:' + v.id, group: 'Sell or trade in your car', name: `Sell ${v.name}`, desc: drivingIt ? 'You are driving it. Park it and step out first.' : `This dealer pays $${amount.toLocaleString('en-US')} for it now. The car leaves your garage.`,
        price: 0, priceLabel: `+$${amount.toLocaleString('en-US')}`, glyph: '↩', disabled: drivingIt, buyLabel: 'Sell', badge: 'Trade-in',
        meta: `${m ? m.body : v.kind} · condition ${Math.round(100 - (v.damage || 0))}% · fuel ${Math.round(v.fuel)}%${v.upgrades?.engine ? ` · engine kit ${v.upgrades.engine}` : ''}${v.upgrades?.eco ? ' · economy tune' : ''}` });
    }
    const dealText = bId && dealer && Object.keys(dealer.deals).length ? ' Dealer offer: ' + Object.entries(dealer.deals).map(([k, r]) => `${Math.round((r || 0) * 100)}% off ${CAR_TYPE_BY_ID[k as CarType].label.toLowerCase()}s`).join(', ') + '.' : '';
    ui.openShop({
      kicker: bld?.name ?? 'Apex Motors', title: dealer?.title ?? 'Something to drive home',
      desc: 'Every car is registered in your name and parked in the forecourt of the dealership that sold it. Pick a paint, pay cash or finance it. You can also sell a car you own.' + dealText,
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}${s.player.debt > 0 ? ` · Debt $${s.player.debt.toFixed(2)}` : ''}`,
      items,
      footnote: dealer ? `${bld?.name} sells: ${[...models.map((m) => m.name), ...extraDefs.map((v) => v.name)].join(', ')}. Other dealers in town sell other ranges.` : 'Apex Motors sells every car in town: sedans, SUVs, trucks and sports cars, five models of each.',
      onBuy: (id: string) => {
        if (id.startsWith('sell:')) { sell(id.slice(5)); return; }
        if (id.startsWith('kind:')) {
          const def = (DATA.VEHICLE_CATALOG as any[]).find((v) => v.kind === id.slice(5)); if (!def) return;
          if (!g.spend(def.price, true)) { ui.toast('Not enough money.', 'bad'); return; }
          const v = deliver({ kind: def.kind, name: def.name, price: def.price, color: '' }, bld);
          ST.pushLog(s, `Bought a ${v.name} from ${bld?.name ?? 'Apex Motors'}: -$${def.price.toLocaleString('en-US')}.`, 'money');
          ui.toast(`The ${v.name} is yours. It is parked in front of ${bld?.name ?? 'Apex Motors'}.`, 'good');
          open(); try { g.saveAuto(); } catch { /* ignore */ }
          return;
        }
        const model = CAR_MODEL_BY_ID[id]; if (!model) return;
        choosePaint(model);
      },
    });
  };

  g.openVehicleShop = open;
  g.__autoDealers = { open, stock: STOCK, layouts: LAYOUTS, spotFor, tradeInValue, priceFor };
}
