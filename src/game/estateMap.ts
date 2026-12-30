// Map screen estate card: "Buildings for sale & lease" (installed from main.ts).
import type { Game } from './game';
import * as DATA from './data';

export function installEstateMap(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__estateMapInstalled) return;
  g.__estateMapInstalled = true;
  const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  const dollars = (n: number): string => '$' + Number(n).toLocaleString('en-US');
  const isHome = (b: any): boolean => b.interior === 'house' || b.interior === 'apartment' || b.kind === 'house' || b.kind === 'apartment';
  const btn = (attr: string, label: string): string => `<button class="btn sm" ${attr}>${label}</button>`;
  const rowEnd = 'style="display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap"';

  const inject = (): void => {
    const s = g.state; const ui = g.ui;
    let info: any;
    try { info = g.getMapInfo(); } catch { return; }
    if (!info || info.mode !== 'city') return;
    const root: HTMLElement | null = ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal-body') as HTMLElement | null; if (!body || body.querySelector('.estate-map')) return;
    const BY: Record<string, any> = DATA.BUILDING_BY_ID; const LIST = DATA.CITY_BUILDINGS as any[];

    const owned = new Set<string>(s.properties.map((p: any) => p.buildingId));
    const bizByB = new Map<string, any>(s.businesses.map((x: any) => [x.buildingId, x]));
    const rows: string[] = [];
    for (const b of LIST) {
      if (owned.has(b.id) || !((b.price ?? 0) > 0 || (b.rent ?? 0) > 0 || b.businessLot)) continue;
      const biz = b.businessLot && bizByB.get(b.id);
      const bits: string[] = [];
      if ((b.price ?? 0) > 0) bits.push(`Buy ${dollars(b.price)}`);
      if ((b.rent ?? 0) > 0) bits.push(`Rent ${dollars(b.rent)}/wk`);
      if (b.businessLot && !biz) bits.push(`Lease ${dollars(b.businessRent ?? 0)}/wk`);
      let act = '';
      if (isHome(b)) act = btn(`data-estate-view="${esc(b.id)}"`, 'Buy / rent');
      else if (biz) act = `<span class="muted">Yours: ${esc(biz.name)}</span>`;
      else if (b.businessLot) act = btn(`data-estate-biz="${esc(b.id)}"`, 'Register');
      const kind = isHome(b) ? (b.kind === 'apartment' ? 'Apartment' : 'House') : 'Business lot';
      rows.push(`<div class="kv"><span class="k">${esc(b.name)} <span class="muted">· ${kind}</span></span><span class="v" ${rowEnd}><span class="muted">${bits.join(' · ')}</span>${act}</span></div>`);
    }
    if (!rows.length) rows.push('<div class="hint">No listings.</div>');

    const mine: string[] = [];
    for (const p of s.properties) {
      const b = BY[p.buildingId]; const home = b ? isHome(b) : true; const acts: string[] = [];
      if (p.mode === 'owned') {
        if (home) acts.push(btn(`data-estate-enter="${esc(p.buildingId)}"`, 'Live in'));
        if (home) acts.push(p.tenant ? btn(`data-estate-act="endtenancy" data-prop="${esc(p.id)}"`, 'End lease') : btn(`data-estate-act="rentout" data-prop="${esc(p.id)}"`, 'Rent out'));
        acts.push(btn(`data-estate-act="sell" data-prop="${esc(p.id)}"`, 'Sell'));
      } else acts.push(btn(`data-estate-giveup="${esc(p.id)}"`, 'Give up keys'));
      const tenant = p.tenant ? ` · Tenant: ${esc(p.tenant.name)} (${dollars(p.tenant.rent)}/wk)` : '';
      mine.push(`<div class="kv"><span class="k">${esc(p.name)} <span class="muted">· ${p.mode === 'owned' ? 'Owned' : 'Rented'}${tenant}</span></span><span class="v" ${rowEnd}>${acts.join('')}</span></div>`);
    }

    const card = document.createElement('div');
    card.className = 'card estate-map'; card.style.marginTop = '10px';
    card.innerHTML = `<h4>Buildings for sale &amp; lease</h4><div class="hint">Homes: buy to live in, or rent out. Lots: lease and register.</div>` +
      `<div style="max-height:220px;overflow:auto">${rows.join('')}</div><h4>Your properties</h4>` +
      `<div style="max-height:170px;overflow:auto">${mine.length ? mine.join('') : '<div class="hint">No properties yet.</div>'}</div>`;
    body.appendChild(card);

    card.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement | null; if (!t || !t.closest) return;
      const run = (fn: () => void): void => { try { fn(); } catch (e) { console.warn('estate map', e); } };
      const el = (sel: string): HTMLElement | null => t.closest(sel) as HTMLElement | null;
      const view = el('[data-estate-view]');
      if (view) { const b = BY[view.dataset.estateView ?? '']; if (b) { ui.closeModal(); g.openPropertyOffer(b); } return; }
      const bizBtn = el('[data-estate-biz]');
      if (bizBtn) { const id = bizBtn.dataset.estateBiz ?? ''; ui.closeModal(); run(() => g.ui.openBusinessComputer(id)); return; }
      const enter = el('[data-estate-enter]');
      if (enter) { const id = enter.dataset.estateEnter ?? ''; ui.closeModal(); run(() => { void g.enterInterior(id); }); return; }
      const act = el('[data-estate-act]');
      if (act) { const res = g.careerAction(act.dataset.estateAct ?? '', act.dataset.prop ?? ''); g.ui.toast(res?.msg ?? 'Done.', res?.ok ? 'good' : 'bad'); g.ui.openMap(); return; }
      const give = el('[data-estate-giveup]');
      if (give) { const msg = g.abandonProperty(give.dataset.estateGiveup ?? ''); g.ui.toast(msg, 'info'); g.ui.openMap(); }
    });
  };

  const origOpenMap = g.ui.openMap.bind(g.ui);
  g.ui.openMap = (): void => { origOpenMap(); try { inject(); } catch (e) { console.warn('estate map inject', e); } };
  g.__estateMap = { inject };
}
