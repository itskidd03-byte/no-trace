// Clothing stores overlay (installed from main.ts): each clothing store sells its own range of outfits.
// Threadline keeps the full catalogue; the new Northgate stores sell a curated selection.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';

const RANGES: Record<string, { title: string; ids: string[] }> = {
  second_thread: { title: 'Good clothes, second hand', ids: ['casual', 'workwear'] },
  kickstart_street: { title: 'Wear the block', ids: ['street', 'coat', 'workwear'] },
  verano_formal: { title: 'Dress for the room you want', ids: ['business', 'coat', 'luxury'] },
  eastgate_threads: { title: 'Everyday clothes for the east side', ids: ['casual', 'workwear', 'street', 'coat'] },
};

export function installClothingStores(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__clothingStoresInstalled) return;
  g.__clothingStoresInstalled = true;

  const open = (): void => {
    const s = g.state; const ui = g.ui;
    const bId = g.worldMode === 'interior' ? g.interior?.buildingId : null;
    const bld = bId ? (DATA.BUILDING_BY_ID as any)[bId] : null;
    const range = bId ? RANGES[bId] : null;
    const ids: string[] = range ? range.ids : DATA.CLOTHING_CATALOG.map((c) => c.id);
    const catalog = DATA.CLOTHING_CATALOG.filter((c) => ids.includes(c.id));
    ui.openShop({
      kicker: bld?.name ?? 'Threadline', title: range?.title ?? 'What you wear speaks first',
      desc: 'Buying an outfit replaces what you are wearing. Clothes change how people read you before you open your mouth.',
      moneyLabel: `Cash $${s.player.cash.toFixed(2)} · Bank $${s.player.bank.toFixed(2)}`,
      items: catalog.map((c) => ({
        id: c.id, name: c.name, desc: c.desc, price: c.price, glyph: c.name[0],
        badge: s.player.outfit === c.id ? 'Wearing' : undefined, buyLabel: s.player.outfit === c.id ? 'Wearing' : 'Buy',
        disabled: s.player.outfit === c.id || !g.canAfford(c.price),
      })),
      footnote: range ? `This store sells: ${catalog.map((c) => c.name).join(', ')}. Other stores in town sell other lines.` : 'Threadline stocks every line in town.',
      onBuy: (id: string) => {
        const c = DATA.CLOTHING_CATALOG.find((x) => x.id === id); if (!c || s.player.outfit === c.id) return;
        if (!g.spend(c.price, true)) { ui.toast('Not enough money.', 'bad'); return; }
        s.player.outfit = c.id; g.playerRig.setOutfit(c.id); g.advanceTime(5);
        ST.pushLog(s, `Bought and changed into ${c.name} at ${bld?.name ?? 'Threadline'}: -$${c.price}.`, 'money');
        ui.toast(`${c.name}. You feel like a different person.`, 'good');
        open();
      },
    });
  };

  g.openClothingShop = open;
  g.__clothingStores = { open, ranges: RANGES };
}
