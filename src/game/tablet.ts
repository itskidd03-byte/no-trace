// Wall tablet in the player's cell (cell block A): home screen with inmate services (Commissary,
// Mail, Trust account, Schedule) and games (Solitaire, Spades, Chess, Draughts, Dice).
// tablet3d.ts builds the wall object and calls openTablet(); main.ts calls installTablet(game).
// The tablet opens inside the normal modal layer, so the world pauses and Escape or × closes it.
// Tablet data (games, record, pre-orders) is kept in the character's save: see tabletSave.ts.
import type { Game } from './game';
import { formatTime } from './state';
import { COMMISSARY_BY_ID, commissaryOpen } from './commissary';
import { mountSolitaire } from './tabletCards';
import { mountSpades } from './tabletSpades';
import { mountChess } from './tabletChess';
import { mountDraughts } from './tabletDraughts';
import { mountDice } from './tabletDice';
import { bindInfo, mountLedger, mountMail, mountSchedule } from './tabletInfo';
import { bindShop, getPreorder, mountShutter, setPreorder, type PreItem } from './tabletShop';
import { bindTablet, clearAllGames } from './tabletSave';
import { bindLife, expireLoss, openingRisk, tabletLost } from './tabletLife';
import { homeData } from './tabletHome';
import { bindMatch } from './tabletMatch';
import './tablet.css';
import './tabletExtra.css';

let gameRef: Game | null = null;

/** Keep the running game so the wall tablet can open its UI and the Commissary window. */
export function installTablet(game: Game): void {
  gameRef = game;
  bindTablet(game); bindLife(game); bindMatch(game); bindInfo(game); bindShop(game);
}

/** True when the player stands on the cell side of the tablet wall (not in the next cell). */
export function atTabletSide(): boolean {
  const g = gameRef; if (!g) return true;
  try { const p = g.playerPos; return p.x > -19.45 && p.z > -13 && p.z < -2.2; } catch { return true; }
}

/** True when the wall tablet is on the wall (not confiscated for today). Used by the 3D object. */
export function tabletUp(): boolean { return !tabletLost(); }

const ICONS = {
  bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 7l8.5 6 8.5-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  coin: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.9-2.5 2s1 1.7 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2c-1 0-1.9-.4-2.5-1.2M12 6.5v11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="10" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 4h9.5A1.5 1.5 0 0 1 20 5.5V16" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  spade: '<span class="tab-glyph">♠</span>',
  knight: '<span class="tab-glyph">♞</span>',
  discs: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="15" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  die: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/><circle cx="9" cy="15" r="1.3" fill="currentColor"/></svg>',
};
const SERVICES = [
  { id: 'commissary', name: 'Commissary', icon: ICONS.bag },
  { id: 'mail', name: 'Mail', icon: ICONS.mail },
  { id: 'ledger', name: 'Trust account', icon: ICONS.coin },
  { id: 'schedule', name: 'Schedule', icon: ICONS.clock },
];
const GAMES = [
  { id: 'solitaire', name: 'Solitaire', sub: 'Klondike', icon: ICONS.cards },
  { id: 'spades', name: 'Spades', sub: 'Partners to 500', icon: ICONS.spade },
  { id: 'chess', name: 'Chess', sub: 'You are White', icon: ICONS.knight },
  { id: 'draughts', name: 'Draughts', sub: 'Checkers on 8×8', icon: ICONS.discs },
  { id: 'dice', name: 'Dice', sub: 'First to 3 rounds', icon: ICONS.die },
];

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const clock = (g: Game): string => { try { return `Day ${g.state.time.day} · ${formatTime(g.state.time.minutes)}`; } catch { return ''; } };

interface TabletGame { openCommissary?: (fb?: string) => void; commissaryCode?: (raw: string) => string | null; buyCommissary?: (id: string) => void; }

/** Open the wall tablet. `start` jumps straight to an app (used after a cheat code ran). */
export function openTablet(start: { app?: string; note?: string } = {}): void {
  const g = gameRef; if (!g || !g.playing || !g.ui) return;
  const ui = g.ui; const root = ui.modalRoot; if (!root) return;
  const gm = g as unknown as TabletGame;
  bindTablet(g);
  expireLoss();
  // Guards take the tablet during a shakedown, and after lights out if one of them sees the screen.
  if (openingRisk() !== 'ok') return;
  g.engine.exitLock();
  root.innerHTML = `<div class="modal-backdrop tab-backdrop"><section class="tab-shell" role="dialog" aria-label="Blackridge wall tablet">
    <header class="tab-top"><span class="tab-brand"><i></i>Blackridge Inmate Tablet</span><span class="tab-clock">${clock(g)}</span><button class="tab-power" aria-label="Close tablet" title="Close tablet">×</button></header>
    <div class="tab-body"></div></section></div>`;
  document.body.classList.add('modal-open');
  ui.touchEl?.classList.remove('active');
  root.querySelector('.tab-power')?.addEventListener('click', () => ui.closeModal());
  const body = root.querySelector('.tab-body') as HTMLElement;
  let resetArmed = false; let resetAt = 0;

  const tile = (a: { id: string; name: string; icon: string; sub?: string }, sub: string, tag: string): string =>
    `<button class="tab-app" data-app="${a.id}">${tag ? `<span class="tab-tag">${tag}</span>` : ''}<span class="tab-ico">${a.icon}</span><span class="tab-name">${a.name}</span><span class="tab-sub">${sub}</span></button>`;

  const home = (): void => {
    body.scrollTop = 0;
    // Same live tile text as the 3D wall screen (tablet3d.ts): both read it from tabletHome.ts.
    const hd = homeData();
    const services = SERVICES.map((a) => tile(a, hd.services[a.id]?.sub ?? '', hd.services[a.id]?.tag ?? '')).join('');
    const games = GAMES.map((a) => tile(a, a.sub, hd.inProgress[a.id] ? 'In progress' : '')).join('');
    const warn = hd.lightsOut ? '<div class="tab-warn">Lights out. A guard who sees the screen will take the tablet.</div>' : '';
    const arm = resetArmed && Date.now() - resetAt < 5000;
    body.innerHTML = `<div class="tab-home">
      <div class="tab-wall">
        <div class="tab-kicker">Blackridge Penitentiary · Inmate Services</div>
        <div class="tab-hello">Commissary tablet</div>
        <div class="tab-note">Order and pre-order from the commissary, read your mail, check your account and the day's schedule, or pass the time with a game.</div>
      </div>
      ${warn}
      <div class="tab-sec first"><div class="tab-sec-t">Inmate services</div><div class="tab-apps">${services}</div></div>
      <div class="tab-sec"><div class="tab-sec-t">Games</div><div class="tab-apps g5">${games}</div></div>
      <div class="tab-foot"><span class="tab-dot"></span> Wall tablet · Cell Block A <span class="tab-sp"></span> 9 apps<button class="tab-reset" data-reset>${arm ? 'Tap again to clear saved games' : 'Reset saved games'}</button></div>
    </div>`;
  };

  // Pre-orders placed on the tablet at night are paid for and handed over at the window.
  const collectPreorder = (): void => {
    const items = getPreorder(); if (!items.length || !gm.buyCommissary) return;
    const p = g.state.player; const remaining: PreItem[] = []; let bought = 0;
    for (const it of items) {
      const c = COMMISSARY_BY_ID[it.id.slice(it.id.indexOf(':') + 1)]; let left = it.qty;
      while (c && left > 0 && p.cash >= c.price && !(c.keep && p.prison.goods.includes(c.id))) { gm.buyCommissary.call(g, it.id); left--; bought++; }
      if (c && left > 0) remaining.push({ id: it.id, qty: left });
    }
    setPreorder(remaining);
    if (bought > 0) g.ui.toast(`Pre-order collected: ${bought} item${bought > 1 ? 's' : ''} handed over at the window.`, 'good');
    else if (remaining.length) g.ui.toast('Not enough on your commissary account for the pre-order.', 'bad');
  };

  // Commissary: the order window when it is staffed. When the shutter is down the tablet shows its
  // own Commissary screen with the same search bar (cheat codes work at any hour) and can pre-order.
  const commissaryApp = (note = ''): void => {
    if (commissaryOpen(g.state.time.minutes)) {
      ui.closeModal();
      if (getPreorder().length) collectPreorder();
      if (!ui.isModalOpen()) { if (gm.openCommissary) gm.openCommissary(); else ui.toast('The commissary window is shut.', 'info'); }
      return;
    }
    mountShutter(body, home, {
      note,
      onCode: (raw) => {
        const res = gm.commissaryCode ? gm.commissaryCode(raw) : null;
        if (res !== null) openTablet({ app: 'commissary', note: res });
        return res;
      },
    });
  };

  // Open one app by its id. Used by the home tile buttons and by the 3D wall screen, which opens the
  // app of the tile the player aims at or taps.
  const openApp = (app: string | undefined): void => {
    if (app === 'commissary') commissaryApp();
    else if (app === 'mail') mountMail(body, home);
    else if (app === 'ledger') mountLedger(body, home);
    else if (app === 'schedule') mountSchedule(body, home);
    else if (app === 'solitaire') mountSolitaire(body, home);
    else if (app === 'spades') mountSpades(body, home);
    else if (app === 'chess') mountChess(body, home);
    else if (app === 'draughts') mountDraughts(body, home);
    else if (app === 'dice') mountDice(body, home);
  };

  body.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-reset]')) {
      const now = Date.now();
      if (resetArmed && now - resetAt < 5000) { resetArmed = false; clearAllGames(); g.ui.toast('Saved tablet games cleared.', 'info'); home(); return; }
      resetArmed = true; resetAt = now; home();
      window.setTimeout(() => { if (resetArmed && Date.now() - resetAt >= 5000) { resetArmed = false; if (body.querySelector('.tab-home')) home(); } }, 5100);
      return;
    }
    const t = el.closest<HTMLElement>('[data-app]'); if (!t) return;
    openApp(t.dataset.app);
  });

  if (start.app === 'commissary') commissaryApp(start.note ?? ''); else if (start.app) openApp(start.app); else home();
}
