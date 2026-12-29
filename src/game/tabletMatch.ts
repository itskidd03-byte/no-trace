// Tablet games against named inmates: who you play, what is on the line, and your record.
// The choice and the record are kept in the character's save (state.flags.tablet).
import type { Game } from './game';
import { addItem, countItem, pushLog, removeItem } from './state';
import { tabletCommit, tabletData } from './tabletSave';

let game: Game | null = null;
export function bindMatch(g: Game): void { game = g; }

/** Inmate opponents (short names shown on the tablet). */
export const INMATES: { id: string; name: string }[] = [
  { id: 'dex', name: 'Dex' }, { id: 'eli', name: 'Eli Ward' }, { id: 'viktor', name: 'Viktor Cole' }, { id: 'samir', name: 'Samir Okafor' },
  { id: 'luis', name: 'Luis Vega' }, { id: 'ray', name: 'Ray Donnelly' }, { id: 'tobias', name: 'Tobias Finch' }, { id: 'mo', name: 'Old Mo' },
];

/** Stakes: nothing, cash from your account, or a pack of cigarettes. */
export const STAKES: { id: string; label: string; cash: number }[] = [
  { id: 'none', label: 'No stake', cash: 0 },
  { id: 'cash5', label: '$5', cash: 5 },
  { id: 'cash20', label: '$20', cash: 20 },
  { id: 'packs', label: '1 pack of cigarettes', cash: 0 },
];

export interface Match { game: string; opp: string; name: string; stake: string; stakeLabel: string; cash: number; w: number; l: number; d: number; rw: number; rl: number; rd: number; open: boolean; }
interface Rec { w: number; l: number; d: number; rivals?: Record<string, { w: number; l: number; d: number }>; }

let pickerFor = '';

function rec(): Rec {
  const t = tabletData();
  if (!t.record || typeof t.record !== 'object') t.record = { w: 0, l: 0, d: 0, rivals: {} };
  const r = t.record as Rec;
  if (!r.rivals || typeof r.rivals !== 'object') r.rivals = {};
  return r;
}

/** The current opponent, stake and record for one game. */
export function getMatch(gameId: string): Match {
  const t = tabletData();
  const m = (t.match && t.match[gameId]) || {};
  const opp = INMATES.find((i) => i.id === m.opp) ?? INMATES[0];
  const stake = STAKES.find((s) => s.id === m.stake) ?? STAKES[0];
  const r = rec(); const rv = r.rivals![opp.id] ?? { w: 0, l: 0, d: 0 };
  return { game: gameId, opp: opp.id, name: opp.name, stake: stake.id, stakeLabel: stake.label, cash: stake.cash, w: r.w, l: r.l, d: r.d, rw: rv.w, rl: rv.l, rd: rv.d, open: pickerFor === gameId };
}

/** Change the opponent or the stake for one game. */
export function setMatch(gameId: string, patch: { opp?: string; stake?: string }): void {
  const t = tabletData();
  if (!t.match || typeof t.match !== 'object') t.match = {};
  const cur = t.match[gameId] ?? {};
  if (patch.opp && INMATES.some((i) => i.id === patch.opp)) cur.opp = patch.opp;
  if (patch.stake && STAKES.some((s) => s.id === patch.stake)) cur.stake = patch.stake;
  t.match[gameId] = cur;
  tabletCommit();
}

/** A compact strip for a game screen: who you play, the stake, your record, and an open picker. */
export function matchBar(gameId: string): string {
  const m = getMatch(gameId);
  const pick = m.open ? `<div class="tm-pick">
      <div class="tm-row"><span class="tm-lbl">Opponent</span>${INMATES.map((i) => `<button class="tab-btn tm-chip${i.id === m.opp ? ' on' : ''}" data-tm-opp="${i.id}">${i.name}</button>`).join('')}</div>
      <div class="tm-row"><span class="tm-lbl">Stake</span>${STAKES.map((s) => `<button class="tab-btn tm-chip${s.id === m.stake ? ' on' : ''}" data-tm-stake="${s.id}">${s.label}</button>`).join('')}</div>
      <div class="tm-hint">The stake changes hands when the game ends. Cigarettes carried in prison can be found in a search.</div>
    </div>` : '';
  return `<div class="tm-bar${m.open ? ' open' : ''}" data-tm-game="${gameId}">
    <span class="tm-who">vs <b>${m.name}</b></span><span class="tm-dot">·</span><span class="tm-stake">${m.stakeLabel}</span>
    <span class="tm-rec" title="Record: wins, losses, draws">${m.w}W–${m.l}L–${m.d}D</span>
    <button class="tab-btn tm-btn" data-tm-change>${m.open ? 'Done' : 'Change'}</button>${pick}
  </div>`;
}

/**
 * Handle clicks on the match bar (opponent and stake chips). Returns true when the click was
 * consumed, so the game's own click handler leaves it alone.
 */
export function matchClick(e: Event): boolean {
  const t = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tm-change],[data-tm-opp],[data-tm-stake]');
  if (!t) return false;
  e.stopPropagation();
  const bar = t.closest<HTMLElement>('.tm-bar'); if (!bar) return true;
  const gameId = bar.getAttribute('data-tm-game') ?? '';
  if (!gameId) return true;
  if (t.hasAttribute('data-tm-change')) { pickerFor = pickerFor === gameId ? '' : gameId; redraw(gameId); return true; }
  if (t.hasAttribute('data-tm-opp')) { setMatch(gameId, { opp: t.getAttribute('data-tm-opp')! }); redraw(gameId); return true; }
  if (t.hasAttribute('data-tm-stake')) { setMatch(gameId, { stake: t.getAttribute('data-tm-stake')! }); redraw(gameId); return true; }
  return true;
}

// The bar is rendered inside a game screen; the screen redraws itself through a callback the game
// registers when it mounts, so the picker can open and close in place.
const redraws: Record<string, () => void> = {};
/** Let the match bar ask the mounted game screen to draw again. */
export function onMatchRedraw(gameId: string, fn: () => void): void { redraws[gameId] = fn; }

function redraw(gameId: string): void {
  const fn = redraws[gameId]; if (fn) fn();
  else tabletCommit();
}

/**
 * Record a finished game and move the stake. `signature` identifies the finished position, so the
 * same finished game is never paid twice (also after a reload).
 */
export function settleMatch(gameId: string, result: 'win' | 'loss' | 'draw', signature: string): void {
  const g = game; if (!g) return;
  const t = tabletData();
  if (!t.paid || typeof t.paid !== 'object') t.paid = {};
  const paid = t.paid as Record<string, boolean>;
  const key = gameId + ':' + signature;
  if (paid[key]) return;
  const keys = Object.keys(paid); if (keys.length > 120) for (const k of keys.slice(0, 60)) delete paid[k];
  paid[key] = true;
  const m = getMatch(gameId); const r = rec();
  const rv = r.rivals![m.opp] ?? (r.rivals![m.opp] = { w: 0, l: 0, d: 0 });
  const say = (text: string, kind: 'good' | 'bad' | 'info'): void => { pushLog(g.state, text, kind); g.ui.toast(text, kind); };
  if (result === 'draw') { r.d++; rv.d++; say(`Draw with ${m.name}. No money changes hands.`, 'info'); tabletCommit(); return; }
  if (result === 'win') { r.w++; rv.w++; } else { r.l++; rv.l++; }
  const p = g.state.player;
  if (m.stake === 'packs') {
    if (result === 'win') { addItem(p.inventory, 'cigarettes', 1); say(`${m.name} slides a pack of cigarettes across. Win against ${m.name}.`, 'good'); }
    else if (removeItem(p.inventory, 'cigarettes', 1)) say(`You hand ${m.name} a pack of cigarettes. Loss against ${m.name}.`, 'bad');
    else say(`${m.name} lets the pack go: you had none on you. Loss against ${m.name}.`, 'info');
  } else if (m.cash > 0) {
    if (result === 'win') { p.cash += m.cash; say(`You win $${m.cash} from ${m.name}.`, 'good'); }
    else { const pay = Math.min(m.cash, Math.max(0, Math.floor(p.cash * 100) / 100)); p.cash -= pay; say(pay >= m.cash ? `You pay ${m.name} $${m.cash}.` : `You pay ${m.name} the $${pay.toFixed(2)} you had.`, 'bad'); }
  } else {
    say(result === 'win' ? `You beat ${m.name}.` : `${m.name} beats you.`, result === 'win' ? 'good' : 'info');
  }
  tabletCommit();
}
