// Staff positions and General Manager daily effects (installed from main.ts).
// On each new day (and when a save loads after time away):
//  - Cashier: +3% of a day's sales each, up to 2, paid into business capital.
//  - Stocker: +0.6 quality each per day, up to 2.  - Cleaner: +0.8 reputation each per day, up to 2.
//  - General Manager: fixes a bad price, restocks low shelves from business capital, and hires when short-staffed.
import type { Game } from './game';
import * as DATA from './data';
import * as ST from './state';

export function installBizGm(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__bizGmInstalled) return;
  g.__bizGmInstalled = true;
  let lastDay: number | null = null;

  const runBiz = (biz: any, day: number, steps: number): void => {
    const s = g.state; const t = (DATA.BUSINESS_TYPES as any[]).find((x) => x.id === biz.type); if (!t) return;
    const emps: any[] = biz.employees || [];
    const count = (role: string): number => emps.filter((e) => e.role === role).length;
    if (steps > 0) {
      const cashiers = Math.min(2, count('cashier')); const stockers = Math.min(2, count('stocker')); const cleaners = Math.min(2, count('cleaner'));
      if (cashiers > 0) {
        const salesEntry = (biz.ledger || []).find((l: any) => typeof l.label === 'string' && l.label.startsWith('Sales') && l.amount > 0);
        const base = salesEntry ? salesEntry.amount : 0;
        const bonus = Math.round(base * 0.03 * cashiers * steps * 100) / 100;
        if (bonus > 0) {
          biz.capital += bonus;
          biz.ledger.unshift({ day, label: `Cashier service bonus (${cashiers} cashier${cashiers > 1 ? 's' : ''})`, amount: bonus });
          if (biz.ledger.length > 24) biz.ledger.length = 24;
        }
      }
      if (stockers > 0) biz.quality = Math.min(95, Math.round((biz.quality + 0.6 * stockers * steps) * 100) / 100);
      if (cleaners > 0) biz.reputation = Math.min(100, Math.round((biz.reputation + 0.8 * cleaners * steps) * 100) / 100);
    }
    const gm = emps.find((e) => e.role === 'gm'); if (!gm) return;
    const notes: string[] = [];
    const priceFactor = 1 - ((biz.price - t.basePrice) / t.basePrice) * t.elastic;
    if (priceFactor < 0.65 && biz.price !== t.basePrice) {
      const np = Math.round(t.basePrice); const r = g.bizAction(biz.id, 'price', { price: np });
      if (r?.ok) notes.push(`cut the price to $${np}`);
    } else if (priceFactor > 1.3) {
      const np = Math.round(t.basePrice * 1.15); const r = g.bizAction(biz.id, 'price', { price: np });
      if (r?.ok) notes.push(`set the price to $${np}`);
    }
    if (biz.inventory < biz.maxInventory * 0.45) {
      const missing = Math.ceil(biz.maxInventory - biz.inventory); const cost = missing * t.unitCost;
      if (biz.capital >= cost) { const r = g.bizAction(biz.id, 'restock', {}); if (r?.ok) notes.push(`restocked ${missing} units for $${Math.round(cost)}`); }
      else notes.push('could not restock — the business account is short');
    }
    if (emps.length < t.staffNeeded && biz.capital > t.unitCost * 20 + 300) {
      const r = g.bizAction(biz.id, 'hire', { index: 0 });
      if (r?.ok) notes.push(r.msg.replace(/^Hired /, 'hired ').replace(/\.$/, ''));
    }
    if (notes.length) {
      biz.ledger.unshift({ day, label: `General Manager: ${notes.join('; ')}`, amount: 0 });
      if (biz.ledger.length > 24) biz.ledger.length = 24;
      ST.pushLog(s, `${gm.name} (General Manager) ran ${biz.name} while you were away: ${notes.join('; ')}.`, 'info');
      try { g.saveAuto?.(); } catch { /* ignore */ }
    }
  };

  const tick = (): void => {
    try {
      if (!g.state || !Array.isArray(g.state.businesses)) { lastDay = null; return; }
      const day = g.state.time.day;
      if (lastDay === null) { lastDay = day; for (const biz of [...g.state.businesses]) runBiz(biz, day, 0); return; }
      if (day === lastDay) return;
      const steps = Math.min(7, Math.max(0, day - lastDay)); lastDay = day;
      for (const biz of [...g.state.businesses]) runBiz(biz, day, steps);
    } catch (e) { console.warn('biz gm tick', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };
  g.__bizGm = { tick };
}
