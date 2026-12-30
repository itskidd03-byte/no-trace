// Gun stores overlay (installed from main.ts): the Northgate armories sell legal weapons and protective gear.
// A gun store uses the generic shop interior; its checkout opens this counter instead of a grocery shop.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';
import { WEAPON_DEFS } from './weapons';

const COUNTERS: Record<string, { ids: string[] }> = {
  alder_armory: { ids: ['taser', 'stun_baton', 'baton', 'vest'] },
  ironworks_surplus: { ids: ['crowbar', 'tire_iron', 'pipe', 'heavy_coat', 'riot_shield'] },
  dockside_security: { ids: ['stun_baton', 'taser', 'riot_shield', 'vest', 'heavy_coat'] },
  eastgate_outfitters: { ids: ['taser', 'stun_baton', 'vest', 'pipe'] },
};

export function installArmoryShops(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__armoryShopsInstalled) return;
  g.__armoryShopsInstalled = true;

  const priceOf = (id: string): number => {
    const d = (WEAPON_DEFS as any)[id]; return d ? Math.max(10, Math.round((d.value * 1.5) / 5) * 5) : 0;
  };
  const label = (d: any): string => {
    const bits = [d.category, `damage ${d.damage}`];
    if (d.armor) bits.push(`armor ${Math.round(d.armor * 100)}%`);
    if (d.ranged) bits.push('ranged');
    if (d.stun) bits.push('stuns');
    bits.push(`durability ${d.maxDurability}`);
    return bits.join(' · ');
  };

  const openArmory = (bId: string): void => {
    const s = g.state; const ui = g.ui;
    const bld = (DATA.BUILDING_BY_ID as any)[bId];
    const counter = COUNTERS[bId]; if (!counter) return;
    const defs = counter.ids.map((id) => (WEAPON_DEFS as any)[id]).filter(Boolean);
    ui.openShop({
      kicker: bld?.name ?? 'Armory', title: 'Over the counter',
      desc: 'Legal weapons and protective gear. You pay, you carry it out the door. Anything you buy here can still be found if a guard searches you.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: defs.map((d: any) => {
        const price = priceOf(d.id);
        return { id: 'w:' + d.id, name: d.name, desc: d.desc, price, glyph: d.glyph, meta: label(d), buyLabel: 'Buy', disabled: !g.canAfford(price) };
      }),
      footnote: `${bld?.name} sells: ${defs.map((d: any) => d.name).join(', ')}. Other armories in town stock other gear.`,
      onBuy: (id: string) => {
        const wid = id.startsWith('w:') ? id.slice(2) : ''; const d = (WEAPON_DEFS as any)[wid]; if (!d) return;
        const price = priceOf(wid);
        if (!g.spend(price, true)) { ui.toast('Not enough money.', 'bad'); return; }
        g.giveWeapon(wid); g.advanceTime(3);
        ST.pushLog(s, `Bought ${d.name} at ${bld?.name ?? 'the armory'}: -$${price}.`, 'money');
        ui.toast(`${d.name} is yours. Carry it well.`, 'good');
        openArmory(bId);
      },
    });
  };

  // Wrap the shop-opening method: armory checkouts open the armory counter; every other shop works as before.
  const orig = g.openStoreShop.bind(g);
  g.openStoreShop = (bId: string): void => {
    if (bId && COUNTERS[bId]) { openArmory(bId); return; }
    orig(bId);
  };

  g.__armoryShops = { open: openArmory, counters: COUNTERS, priceOf };
}
