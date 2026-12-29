// Wall tablet in the player's cell (cell block A): home screen with four apps — Commissary, Solitaire,
// Spades and Chess. tablet3d.ts builds the wall object and calls openTablet(); main.ts calls installTablet(game).
// The tablet opens inside the normal modal layer, so the world pauses and Escape or × closes it.
import type { Game } from './game';
import { formatTime } from './state';
import { mountSolitaire } from './tabletCards';
import { mountSpades } from './tabletSpades';
import { mountChess } from './tabletChess';
import './tablet.css';

let gameRef: Game | null = null;

/** Keep the running game so the wall tablet can open its UI and the Commissary window. */
export function installTablet(game: Game): void { gameRef = game; }

/** True when the player stands on the cell side of the tablet wall (not in the next cell). */
export function atTabletSide(): boolean {
  const g = gameRef; if (!g) return true;
  try { const p = g.playerPos; return p.x > -19.45 && p.z > -13 && p.z < -2.2; } catch { return true; }
}

const ICONS = {
  bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 8a3 3 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="10" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 4h9.5A1.5 1.5 0 0 1 20 5.5V16" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  spade: '<span class="tab-glyph">♠</span>',
  knight: '<span class="tab-glyph">♞</span>',
};
const APPS = [
  { id: 'commissary', name: 'Commissary', sub: 'Order window', icon: ICONS.bag },
  { id: 'solitaire', name: 'Solitaire', sub: 'Klondike', icon: ICONS.cards },
  { id: 'spades', name: 'Spades', sub: 'Partners to 500', icon: ICONS.spade },
  { id: 'chess', name: 'Chess', sub: 'You are White', icon: ICONS.knight },
];

function clock(g: Game): string {
  try { return `Day ${g.state.time.day} · ${formatTime(g.state.time.minutes)}`; } catch { return ''; }
}

/** Open the tablet home screen on the wall tablet in the player's cell. */
export function openTablet(): void {
  const g = gameRef; if (!g || !g.playing || !g.ui) return;
  const ui = g.ui; const root = ui.modalRoot; if (!root) return;
  g.engine.exitLock();
  root.innerHTML = `<div class="modal-backdrop tab-backdrop"><section class="tab-shell" role="dialog" aria-label="Blackridge wall tablet">
    <header class="tab-top"><span class="tab-brand"><i></i>Blackridge Inmate Tablet</span><span class="tab-clock">${clock(g)}</span><button class="tab-power" aria-label="Close tablet" title="Close tablet">×</button></header>
    <div class="tab-body"></div></section></div>`;
  document.body.classList.add('modal-open');
  ui.touchEl?.classList.remove('active');
  root.querySelector('.tab-power')?.addEventListener('click', () => ui.closeModal());
  const body = root.querySelector('.tab-body') as HTMLElement;

  const home = (): void => {
    body.scrollTop = 0;
    body.innerHTML = `<div class="tab-home">
      <div class="tab-wall">
        <div class="tab-kicker">Blackridge Penitentiary · Inmate Services</div>
        <div class="tab-hello">Commissary tablet</div>
        <div class="tab-note">Order from the commissary window, or pass the time with a card or board game. The games are free and do not use your commissary account.</div>
      </div>
      <div class="tab-apps">${APPS.map((a) => `<button class="tab-app" data-app="${a.id}"><span class="tab-ico">${a.icon}</span><span class="tab-name">${a.name}</span><span class="tab-sub">${a.sub}</span></button>`).join('')}</div>
      <div class="tab-foot"><span class="tab-dot"></span> Wall tablet · Cell Block A <span class="tab-sp"></span> 4 apps</div>
    </div>`;
  };

  body.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-app]'); if (!t) return;
    const app = t.dataset.app;
    if (app === 'commissary') {
      ui.closeModal();
      const gm = g as unknown as { openCommissary?: () => void };
      if (gm.openCommissary) gm.openCommissary(); else ui.toast('The commissary window is shut.', 'info');
    } else if (app === 'solitaire') mountSolitaire(body, home);
    else if (app === 'spades') mountSpades(body, home);
    else if (app === 'chess') mountChess(body, home);
  });

  home();
}
