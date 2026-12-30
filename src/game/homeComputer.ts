// Home computer overlay (installed from main.ts): the computer in a home the player holds now has
// three tabs. Design is the base build menu. Games are Solitaire, Spades, Chess, Draughts and Dice
// (the same engines as the prison wall tablet). Property and business lists homes and commercial
// premises for sale or lease and lets the player buy, rent, lease, or register a business from home.
import type { Game } from './game';
import * as DATA from './data';
import { lotPrice } from './propertyDeal';
import { mountSolitaire } from './tabletCards';
import { mountSpades } from './tabletSpades';
import { mountChess } from './tabletChess';
import { mountDraughts } from './tabletDraughts';
import { mountDice } from './tabletDice';

type HomeTab = 'design' | 'games' | 'property';
type Pay = 'cash' | 'bank';

const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: number): string => '$' + Math.round(Number(n) || 0).toLocaleString('en-US');
const money2 = (n: number): string => '$' + (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isHome = (b: any): boolean => b.interior === 'house' || b.interior === 'apartment' || b.kind === 'house' || b.kind === 'apartment';
const HOME_LABEL = 'Home computer — design, games, property, business';

const GAMES: { id: string; name: string; desc: string }[] = [
  { id: 'solitaire', name: 'Solitaire', desc: 'Klondike. Draw three, unlimited redeals.' },
  { id: 'spades', name: 'Spades', desc: 'Partners to 500 against the computer.' },
  { id: 'chess', name: 'Chess', desc: 'You are White. Easy, Normal or Hard computer.' },
  { id: 'draughts', name: 'Draughts', desc: 'Checkers on 8×8. You are White and move first.' },
  { id: 'dice', name: 'Dice', desc: 'Three dice a round. First to 3 rounds wins.' },
];

export function installHomeComputer(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__homeComputerInstalled) return;
  g.__homeComputerInstalled = true;
  const ui = g.ui;
  let tab: HomeTab = 'design';
  let lastVm: any = null;

  // Access-code card from cheatCodes.ts, kept when the modal is rebuilt for tab changes.
  const addCodeBox = (): void => {
    if (!g.__cheatCodes) return;
    const root = ui.modalRoot as HTMLElement | undefined; if (!root) return;
    if (root.querySelector('.cheat-box')) return;
    const body = root.querySelector('.modal .modal-body') as HTMLElement | null; if (!body) return;
    const box = document.createElement('div'); box.className = 'card cheat-box';
    box.innerHTML = '<h4>Terminal access code</h4>'
      + '<div class="field"><label for="cheat-code">Code</label>'
      + '<input id="cheat-code" type="text" maxlength="24" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Enter an access code…" /></div>'
      + '<div class="hint cheat-note">Old terminal software. Some codes still work.</div>';
    body.insertBefore(box, body.firstChild);
    const input = box.querySelector('input') as HTMLInputElement; const note = box.querySelector('.cheat-note') as HTMLElement;
    let busy = false;
    const submit = (): void => {
      if (busy) return; const raw = input.value; if (!raw.trim()) return;
      let res: string | null = null;
      try { res = g.commissaryCode(raw); } catch { res = 'The terminal rejects that code.'; }
      if (res === null) return;
      busy = true; input.value = ''; note.textContent = res; note.classList.add('good');
      window.setTimeout(() => { busy = false; }, 350);
    };
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    input.addEventListener('input', submit);
  };

  // ── Design tab: the base build menu, unchanged ──────────────────────────
  const designHtml = (vm: any): string => {
    const s = vm.standing;
    const faces = vm.faces.map((f: any) => `<button class="choice-btn ${f.active ? 'primary-choice' : ''}" data-face="${f.id}"><span><span class="choice-label">${esc(f.name)}${f.active ? ' — current face' : ''}</span><br><span class="choice-desc">${esc(f.desc)}</span></span></button>`).join('');
    const standCard = `<div class="card"><h4>Town standing — ${esc(s.label)} (${s.score}/100)</h4>
      <div class="hint">Home ${s.homePart}/25 · Job ${s.jobPart}/20 · Style + furniture ${s.stylePart >= 0 ? '+' : ''}${s.stylePart} · Public face ${s.facePart >= 0 ? '+' : ''}${s.facePart}</div>
      <div class="kv"><span class="k">Address</span><span class="v">${esc(s.homeName)} · $${s.homeValue.toLocaleString('en-US')}${s.watched ? ' · open case or warrant on file' : ''}</span></div>
      <div class="kv"><span class="k">Job</span><span class="v">${esc(s.jobLabel)}</span></div>
      <div class="kv"><span class="k">Heat each day</span><span class="v">${esc(s.heatText)}</span></div>
      <div class="hint">A more expensive house and a better job make you more popular in town. Your public face decides if that helps your heat or feeds it:</div>
      <div style="display:flex;flex-direction:column;gap:6px">${faces}</div></div>`;
    const tabs = `<div class="tabs">${vm.cats.map((c: any) => `<button class="tab ${c.id === vm.cat ? 'active' : ''}" data-design-cat="${c.id}" title="${esc(c.picked)}">${esc(c.name)}${c.upgraded ? ' ✓' : ''}</button>`).join('')}</div>`;
    const rows = vm.styles.map((d: any) => {
      const sw = d.swatch.length ? d.swatch.map((col: string) => `<span style="display:inline-block;width:13px;height:13px;border-radius:2px;background:${col};border:1px solid rgba(255,255,255,0.2);margin-right:3px"></span>`).join('') : '<span style="opacity:0.35">—</span>';
      const meta = [d.price === 0 ? 'Free' : `Price $${d.price.toLocaleString('en-US')}`, d.value > 0 ? `home value +$${d.value.toLocaleString('en-US')}` : 'home value +$0', `standing ${d.standing > 0 ? '+' : ''}${d.standing}`, d.extra].filter(Boolean).join(' · ');
      return `<div class="shop-row">
        <div class="shop-glyph" style="white-space:nowrap;width:auto;min-width:56px">${sw}</div>
        <div class="shop-info"><div class="shop-name">${esc(d.name)}${d.current ? ' <span class="amber">· in place</span>' : ''}</div><div class="shop-desc">${esc(d.desc)}</div><div class="shop-meta">${esc(meta)}</div></div>
        <div class="shop-act"><div class="shop-price">${esc(d.priceLabel)}</div><button class="shop-buy" data-design-apply="${d.index}" ${d.disabled ? 'disabled' : ''}>${d.current ? 'In place' : 'Apply'}</button></div>
      </div>`;
    }).join('');
    return `${standCard}${tabs}
      <div class="hint"><strong>Home value on the market:</strong> $${vm.valueNow.toLocaleString('en-US')} (house worth $${vm.worth.toLocaleString('en-US')}, of which $${vm.designValue.toLocaleString('en-US')} is styles and $${vm.furnValue.toLocaleString('en-US')} is furniture). A style you apply stays until you pick another in the same category.</div>
      <div class="section-title">${esc(vm.catName)} — ${esc(vm.catBlurb)}</div>
      <div class="shop-list">${rows}</div>
      <div class="hint">Each choice changes the house for real: rooms change colour and fittings inside, outside walls and the roof change from the street, and a garage is built on the yard. Ten options in every category. Everything happens at once, so the change is visible the moment you close this screen.</div>`;
  };

  // ── Games tab: the five tablet games, played on the home computer ───────
  const mountGame = (view: HTMLElement, id: string): void => {
    view.innerHTML = '';
    // "tab-body" gives the games the tablet screen styles (cards, board colours, stake bar).
    const host = document.createElement('div'); host.className = 'nt-game-host tab-body'; view.appendChild(host);
    const back = (): void => { showGames(view); };
    try {
      if (id === 'solitaire') mountSolitaire(host, back);
      else if (id === 'spades') mountSpades(host, back);
      else if (id === 'chess') mountChess(host, back);
      else if (id === 'draughts') mountDraughts(host, back);
      else if (id === 'dice') mountDice(host, back);
    } catch (e) {
      console.warn('home game', e); view.textContent = 'That game did not load.';
    }
    // The games' back button returns to the game list here, not to the prison tablet.
    const backBtn = host.querySelector('[data-back]');
    if (backBtn) backBtn.textContent = '\u2039 Games';
  };

  const showGames = (view: HTMLElement): void => {
    const rows = GAMES.map((gm) => `<div class="shop-row"><div class="shop-info"><div class="shop-name">${esc(gm.name)}</div><div class="shop-desc">${esc(gm.desc)}</div></div><div class="shop-act"><button class="shop-buy" data-nt-game="${gm.id}">Play</button></div></div>`).join('');
    view.innerHTML = `<div class="hint">Play at home on the computer. Saved games and records are the same ones the wall tablet uses. The back button in a game returns to this list.</div><div class="shop-list">${rows}</div>`;
    view.querySelectorAll<HTMLElement>('[data-nt-game]').forEach((b) => b.addEventListener('click', () => mountGame(view, b.dataset.ntGame ?? '')));
  };

  // ── Property & business tab ─────────────────────────────────────────────
  const showProperty = (view: HTMLElement): void => {
    const s = g.state; const p = s.player;
    const BY = DATA.BUILDING_BY_ID as Record<string, any>;
    const LIST = DATA.CITY_BUILDINGS as any[];
    const ownedIds = new Set<string>(s.properties.map((x: any) => x.buildingId));
    const bizByB = new Map<string, any>(s.businesses.map((x: any) => [x.buildingId, x]));
    const end = 'style="display:flex;gap:6px;align-items:center;justify-content:flex-end;flex-wrap:wrap"';

    const homeRows: string[] = [];
    for (const b of LIST) {
      if (!isHome(b) || ownedIds.has(b.id)) continue;
      const price = Number(b.price ?? 0); const rent = Number(b.rent ?? 0);
      if (price <= 0 && rent <= 0) continue;
      const bits: string[] = [];
      if (price > 0) {
        bits.push(`<button class="btn sm primary" data-nt-buy="${esc(b.id)}" data-nt-pay="cash" ${p.cash < price ? 'disabled' : ''}>Buy cash ${money(price)}</button>`);
        bits.push(`<button class="btn sm" data-nt-buy="${esc(b.id)}" data-nt-pay="bank" ${p.bank < price ? 'disabled' : ''}>Buy bank ${money(price)}</button>`);
      }
      if (rent > 0) {
        bits.push(`<button class="btn sm" data-nt-rent="${esc(b.id)}" data-nt-pay="cash" ${p.cash < rent ? 'disabled' : ''}>Rent cash ${money(rent)}/wk</button>`);
        bits.push(`<button class="btn sm" data-nt-rent="${esc(b.id)}" data-nt-pay="bank" ${p.bank < rent ? 'disabled' : ''}>Rent bank ${money(rent)}/wk</button>`);
      }
      homeRows.push(`<div class="kv"><span class="k">${esc(b.name)} <span class="muted">· ${esc(b.kind === 'apartment' ? 'Apartment' : 'House')} · ${esc(b.district)}</span></span><span class="v" ${end}>${bits.join('')}</span></div>`);
    }

    const lotRows: string[] = [];
    for (const b of LIST) {
      if (!b.businessLot) continue;
      const biz = bizByB.get(b.id);
      const bits: string[] = [];
      let right = '';
      if (biz) {
        right = `<span class="muted">Yours: ${esc(biz.name)}${biz.weeklyRent > 0 ? ` · rent ${money(biz.weeklyRent)}/wk` : ' · building owned'}</span>`;
        bits.push(`<button class="btn sm" data-nt-bizm="${esc(b.id)}">Manage terminal</button>`);
      } else {
        right = `<span class="muted">Buy ${money(lotPrice(b))} · Lease ${money(b.businessRent ?? 0)}/wk</span>`;
        bits.push(`<button class="btn sm primary" data-nt-openb="${esc(b.id)}">Lease or buy</button>`);
      }
      lotRows.push(`<div class="kv"><span class="k">${esc(b.name)} <span class="muted">· ${esc(b.district)}</span></span><span class="v" ${end}>${right}${bits.join('')}</span></div>`);
    }

    view.innerHTML = `
      <div class="hint">Buy or rent a home, or open a commercial unit to lease it or buy the building and register a business. Pay from cash or from your bank account. Cash ${money2(p.cash)} · Bank ${money2(p.bank)}.</div>
      <div class="section-title">Homes for sale and rent</div>
      <div style="max-height:230px;overflow:auto">${homeRows.length ? homeRows.join('') : '<div class="hint">No homes are listed right now.</div>'}</div>
      <div class="section-title" style="margin-top:12px">Commercial premises — lease or buy, start a business</div>
      <div style="max-height:230px;overflow:auto">${lotRows.length ? lotRows.join('') : '<div class="hint">No commercial premises are listed.</div>'}</div>
      <div class="hint">A home you buy has no weekly cost. A rented home is paid each week from your bank, then cash. If you buy a business premises outright, the business pays no weekly rent.</div>`;

    const redo = (): void => { render(lastVm); };
    const deal = g.__propertyDeal;
    view.querySelectorAll<HTMLElement>('[data-nt-buy]').forEach((el) => el.addEventListener('click', () => {
      const b = BY[el.dataset.ntBuy ?? '']; if (!b) return;
      const res = deal.buyHome(b, el.dataset.ntPay === 'bank' ? 'bank' : 'cash');
      ui.toast(res.msg, res.ok ? 'good' : 'bad'); redo();
    }));
    view.querySelectorAll<HTMLElement>('[data-nt-rent]').forEach((el) => el.addEventListener('click', () => {
      const b = BY[el.dataset.ntRent ?? '']; if (!b) return;
      const res = deal.rentHome(b, el.dataset.ntPay === 'bank' ? 'bank' : 'cash');
      ui.toast(res.msg, res.ok ? 'good' : 'bad'); redo();
    }));
    view.querySelectorAll<HTMLElement>('[data-nt-openb]').forEach((el) => el.addEventListener('click', () => {
      ui.openBusinessComputer(el.dataset.ntOpenb ?? '');
    }));
    view.querySelectorAll<HTMLElement>('[data-nt-bizm]').forEach((el) => el.addEventListener('click', () => {
      ui.openBusinessComputer(el.dataset.ntBizm ?? '');
    }));
  };

  // ── Render the tabbed home computer modal ───────────────────────────────
  const renderTab = (view: HTMLElement): void => {
    if (tab === 'design' && lastVm) {
      view.innerHTML = designHtml(lastVm);
      ui.bindModal('[data-design-cat]', (el: HTMLElement) => lastVm.onCat(el.dataset.designCat));
      ui.bindModal('[data-design-apply]', (el: HTMLElement) => lastVm.onApply(Number(el.dataset.designApply)));
      ui.bindModal('[data-face]', (el: HTMLElement) => lastVm.onFace(el.dataset.face));
    } else if (tab === 'games') showGames(view);
    else showProperty(view);
  };

  const render = (vm: any): void => {
    if (vm) lastVm = vm;
    if (!lastVm) return;
    const p = g.state.player;
    const body = `<div class="tabs nt-home-tabs">
        <button class="tab ${tab === 'design' ? 'active' : ''}" data-nt-htab="design">Design</button>
        <button class="tab ${tab === 'games' ? 'active' : ''}" data-nt-htab="games">Games</button>
        <button class="tab ${tab === 'property' ? 'active' : ''}" data-nt-htab="property">Property &amp; business</button>
      </div><div id="nt-home-view"></div>`;
    ui.modalShell('Home computer', lastVm.title, body, { xwide: true, desc: `Cash ${money2(p.cash)} · Bank ${money2(p.bank)} · Design, games, property and business` });
    addCodeBox();
    const root = ui.modalRoot as HTMLElement;
    const view = root.querySelector('#nt-home-view') as HTMLElement | null; if (!view) return;
    root.querySelectorAll<HTMLElement>('[data-nt-htab]').forEach((b) => b.addEventListener('click', () => {
      tab = (b.dataset.ntHtab as HomeTab) || 'design';
      render(lastVm);
    }));
    renderTab(view);
  };

  // Own property shadows the base design screen (game.ts calls this.ui.openHomeDesign(vm)).
  ui.openHomeDesign = (vm: any): void => { render(vm); };

  // Label the computer in every home so the player knows what it does.
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => {
    origUpdate(dt);
    try {
      if (g.worldMode === 'interior' && g.interior && g.interior.interactables) {
        for (const it of g.interior.interactables) if (it.id === 'home_design' && it.label !== HOME_LABEL) it.label = HOME_LABEL;
      }
    } catch { /* label only */ }
  };

  g.__homeComputer = { render, open: (t: HomeTab) => { tab = t; }, get tab() { return tab; }, get vm() { return lastVm; } };
}
