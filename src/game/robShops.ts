// Shop robbery overlay (installed once from main.ts, after robbery.ts).
//  - Adds a "Rob <store>" row and button to every shop in the city (shops, markets, pawn, cars, furniture).
//  - One robbery per store per day. A blade helps; a gun helps more.
import type { Game } from './game';
import * as ST from './state';

export function installRobShops(game: Game): void {
  const g = game as any;
  if (!g || !g.engine) return;
  if (g.__robShopsInstalled) return;
  g.__robShopsInstalled = true;
  const C = g.__robbery; if (!C) return;
  const { armed, gun, robbed, note, save, day, inPrisonNow, clamp } = C;

  const storeName = (vm: any): string => {
    const k = String(vm?.kicker ?? '').trim(); const t = String(vm?.title ?? '').trim();
    if (!k) return t || 'the store';
    if (/^groceries & essentials/i.test(k)) return t || k;
    return k.replace(/\s+[—–-]\s+(furniture store|showroom)$/i, '');
  };
  const storeKey = (vm: any): string => `${vm?.kicker ?? ''}|${vm?.title ?? ''}`;

  const robStore = (vm: any): void => {
    const s = g.state; const p = s.player;
    const name = storeName(vm); const key = storeKey(vm); const flags = robbed();
    if (flags[key] === day()) { g.ui.toast(`${name} was already robbed today.`, 'info'); return; }
    g.ui.closeModal();
    g.advanceTime(4);
    const big = /vehicle|apex motors|dealership|furniture|hearth/i.test(key) ? 2.6 : /clothing|threadline|pawn/i.test(key) ? 1.5 : 1;
    const armedNow = armed(); const gunNow = gun();
    const chance = gunNow ? 0.95 : armedNow ? 0.8 : 0.45;
    flags[key] = day();
    if (Math.random() > chance) {
      s.records.heat = clamp(s.records.heat + 12, 0, 100);
      note(`Tried to rob ${name}`, true, 2);
      ST.pushLog(s, `Tried to rob ${name}. The clerk hit the alarm and you got nothing.`, 'crime');
      g.ui.toast(`${name}: the alarm goes off. You leave with nothing.`, 'bad');
      save(); return;
    }
    const take = Math.round((90 + Math.floor(Math.random() * 230)) * big * (gunNow ? 1.25 : 1));
    p.cash += take;
    s.identity.reputation = clamp(s.identity.reputation - 3, -100, 100);
    s.identity.notoriety = clamp(s.identity.notoriety + 2, 0, 100);
    note(`Robbed ${name}`, true, 3);
    ST.pushLog(s, `Robbed ${name}: +$${take.toLocaleString('en-US')}.`, 'crime');
    g.ui.toast(`You empty the register at ${name}: +$${take.toLocaleString('en-US')}.`, 'money');
    save();
  };

  const ui = g.ui;
  const origOpenShop = ui.openShop.bind(ui);
  ui.openShop = (vm: any): void => {
    try {
      if (vm && Array.isArray(vm.items) && !inPrisonNow()) {
        const name = storeName(vm); const done = robbed()[storeKey(vm)] === day();
        vm.items = vm.items.slice();
        vm.items.push({
          id: '__nt_rob', name: done ? `${name}: register already emptied today` : `Rob ${name}`,
          desc: done ? 'This place was robbed today. Come back tomorrow.' : 'Take the money from the register by force. A weapon makes this go better. The city will hear about it.',
          price: 0, priceLabel: '', glyph: 'R', buyLabel: done ? 'Robbed' : 'Rob', disabled: done,
        });
        const origBuy = vm.onBuy;
        vm.onBuy = (id: string): void => {
          if (id === '__nt_rob') { robStore(vm); return; }
          if (typeof origBuy === 'function') origBuy(id);
        };
      }
    } catch (e) { console.warn('rob shop', e); }
    origOpenShop(vm);
  };

  C.robStore = robStore; C.storeName = storeName; C.storeKey = storeKey;
}
