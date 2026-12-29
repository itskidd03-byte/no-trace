// Wall tablet card games: shared card helpers and Klondike solitaire (draw three, unlimited redeals).
// The unfinished deal is kept in localStorage (tabletSave.ts), so the game resumes after a reload.
import { loadGame, saveGame } from './tabletSave';
import { played } from './tabletLife';

export const SUIT = ['♠', '♥', '♦', '♣'];
export const RANK = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const suitOf = (c: number): number => Math.floor(c / 13);
export const rankOf = (c: number): number => c % 13;
export const isRed = (c: number): boolean => { const s = suitOf(c); return s === 1 || s === 2; };

/** A full deck, shuffled (Fisher-Yates). */
export function shuffled(): number[] {
  const a = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** One card face as HTML. `cls` adds classes to the card element. */
export function face(c: number, cls = ''): string {
  return `<span class="pc${isRed(c) ? ' red' : ''}${cls ? ' ' + cls : ''}"><i>${RANK[rankOf(c)]}</i><b>${SUIT[suitOf(c)]}</b></span>`;
}

/** A face-down card back. */
export function back(cls = ''): string {
  return `<span class="pc back${cls ? ' ' + cls : ''}"></span>`;
}

// ── Solitaire ────────────────────────────────────────────────────────────
type From = 'waste' | 'found' | 'tab';
interface Slot { from: From; pile: number; idx: number; }
interface Sol {
  stock: number[]; waste: number[]; found: number[][]; tab: { c: number; up: boolean }[][];
  sel: Slot | null; moves: number; won: boolean;
}

function deal(): Sol {
  const d = shuffled(); const tab: { c: number; up: boolean }[][] = [];
  let k = 0;
  for (let p = 0; p < 7; p++) {
    const col: { c: number; up: boolean }[] = [];
    for (let i = 0; i <= p; i++) col.push({ c: d[k++], up: i === p });
    tab.push(col);
  }
  return { stock: d.slice(k), waste: [], found: [[], [], [], []], tab, sel: null, moves: 0, won: false };
}

/** Read the stored deal, or null when there is none or it is damaged. */
function restoreSol(): Sol | null {
  const s = loadGame<Omit<Sol, 'sel'>>('solitaire'); if (!s || typeof s !== 'object') return null;
  const cards = (a: unknown): a is number[] => Array.isArray(a) && a.every((x) => typeof x === 'number' && x >= 0 && x < 52);
  if (!cards(s.stock) || !cards(s.waste) || !Array.isArray(s.found) || s.found.length !== 4 || !s.found.every(cards)) return null;
  if (!Array.isArray(s.tab) || s.tab.length !== 7) return null;
  for (const col of s.tab) { if (!Array.isArray(col) || !col.every((x) => x && typeof x.c === 'number' && x.c >= 0 && x.c < 52 && typeof x.up === 'boolean')) return null; }
  const all = [...s.stock, ...s.waste, ...s.found.flat(), ...s.tab.flat().map((x) => x.c)];
  if (all.length !== 52 || new Set(all).size !== 52) return null;
  return { stock: s.stock, waste: s.waste, found: s.found, tab: s.tab, sel: null, moves: typeof s.moves === 'number' ? s.moves : 0, won: !!s.won };
}

function draw(s: Sol): void {
  if (s.stock.length) { for (let i = 0; i < 3 && s.stock.length; i++) s.waste.push(s.stock.pop()!); }
  else { while (s.waste.length) s.stock.push(s.waste.pop()!); }
  s.sel = null;
}

/** The slot at (from, pile, idx), or null when there is no face-up card there. */
function pick(s: Sol, from: From, pile: number, idx: number): Slot | null {
  if (from === 'waste') return s.waste.length ? { from, pile, idx: s.waste.length - 1 } : null;
  if (from === 'found') return s.found[pile].length ? { from, pile, idx: s.found[pile].length - 1 } : null;
  const col = s.tab[pile];
  if (!col || idx < 0 || idx >= col.length || !col[idx].up) return null;
  return { from, pile, idx };
}

/** The cards a selection would move, in order. */
function moving(s: Sol, sel: Slot): number[] {
  if (sel.from === 'waste') return [s.waste[s.waste.length - 1]];
  if (sel.from === 'found') { const f = s.found[sel.pile]; return [f[f.length - 1]]; }
  return s.tab[sel.pile].slice(sel.idx).map((x) => x.c);
}

function take(s: Sol, sel: Slot): void {
  if (sel.from === 'waste') { s.waste.pop(); return; }
  if (sel.from === 'found') { s.found[sel.pile].pop(); return; }
  s.tab[sel.pile].splice(sel.idx);
  const col = s.tab[sel.pile]; const top = col[col.length - 1];
  if (top && !top.up) top.up = true;
}

function toFound(s: Sol, sel: Slot, p: number): boolean {
  const cards = moving(s, sel); if (cards.length !== 1) return false;
  const c = cards[0]; const f = s.found[p]; const r = rankOf(c);
  if (f.length) { const t = f[f.length - 1]; if (suitOf(t) !== suitOf(c) || rankOf(t) + 1 !== r) return false; }
  else if (r !== 0) return false;
  take(s, sel); s.found[p].push(c);
  return true;
}

function toTab(s: Sol, sel: Slot, p: number): boolean {
  if (sel.from === 'tab' && sel.pile === p) return false;
  const cards = moving(s, sel); const c = cards[0]; const col = s.tab[p];
  if (!col) return false;
  if (!col.length) { if (rankOf(c) !== 12) return false; }
  else { const t = col[col.length - 1]; if (!t.up || isRed(t.c) === isRed(c) || rankOf(t.c) !== rankOf(c) + 1) return false; }
  take(s, sel);
  for (const x of cards) col.push({ c: x, up: true });
  return true;
}

/** Klondike solitaire on the tablet. `onBack` returns to the tablet home screen. */
let solMount = 0;
export function mountSolitaire(el: HTMLElement, onBack: () => void): void {
  let alive = true;
  const mySeq = ++solMount;
  let s = restoreSol() ?? deal();

  const render = (): void => {
    if (!alive) return;
    saveGame('solitaire', { stock: s.stock, waste: s.waste, found: s.found, tab: s.tab, moves: s.moves, won: s.won });
    const sel = s.sel;
    const key = (from: From, pile: number, idx: number): string => (sel && sel.from === from && sel.pile === pile && sel.idx === idx ? ' sel' : '');
    const w = s.waste; const wt = w.length - 1;
    const stockHtml = s.stock.length
      ? `<button class="sol-pile" data-a="stock" aria-label="Draw from stock">${back()}</button>`
      : `<button class="sol-pile empty" data-a="stock" aria-label="Turn the waste back into the stock">↻</button>`;
    const wasteHtml = w.length ? `<button class="sol-pile" data-a="waste" aria-label="Waste pile">${face(w[wt], key('waste', 0, wt))}</button>` : '<span class="sol-pile empty"></span>';
    const foundHtml = s.found.map((f, i) => `<button class="sol-pile${f.length ? '' : ' empty'}" data-a="found" data-p="${i}" aria-label="Foundation ${i + 1}">${f.length ? face(f[f.length - 1], key('found', i, f.length - 1)) : `<span class="sol-suit">${SUIT[i]}</span>`}</button>`).join('');
    const tabHtml = s.tab.map((col, p) => {
      const cards = col.map((x, i) => (x.up
        ? `<button class="sol-c${key('tab', p, i)}" data-a="tab" data-p="${p}" data-i="${i}" aria-label="${RANK[rankOf(x.c)]} of ${SUIT[suitOf(x.c)]}">${face(x.c)}</button>`
        : `<span class="sol-c">${back()}</span>`)).join('');
      return `<div class="sol-col" data-a="tab" data-p="${p}">${cards}</div>`;
    }).join('');
    el.innerHTML = `<div class="tab-game sol">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Solitaire</span><span class="tab-meta">Moves ${s.moves} · draw three</span><button class="tab-btn" data-new>New deal</button></div>
      ${s.won ? '<div class="tab-banner">Deck cleared. You win — tap New deal for another game.</div>' : ''}
      <div class="sol-board">
        <div class="sol-top"><div class="sol-stock">${stockHtml}${wasteHtml}</div><span></span><div class="sol-found">${foundHtml}</div></div>
        <div class="sol-tab">${tabHtml}</div>
      </div>
    </div>`;
  };

  const act = (a: string, p: number, i: number): void => {
    if (s.won) return;
    const sel = s.sel;
    if (a === 'stock') { draw(s); s.moves++; played(1); return render(); }
    const src = a === 'waste' ? pick(s, 'waste', 0, 0) : a === 'found' ? pick(s, 'found', p, 0) : pick(s, 'tab', p, i);
    if (sel) {
      if (src && src.from === sel.from && src.pile === sel.pile && src.idx === sel.idx) { s.sel = null; return render(); }
      const ok = a === 'found' ? toFound(s, sel, p) : a === 'tab' ? toTab(s, sel, p) : false;
      if (ok) { s.moves++; s.won = s.found.every((f) => f.length === 13); if (ok) played(1); }
      s.sel = null;
      return render();
    }
    s.sel = src;
    render();
  };

  // Keyboard: 9 or Space draws from the stock, 8 picks the waste, 1-7 a column, 0 sends a card to its foundation.
  const onKey = (e: KeyboardEvent): void => {
    if (!alive || mySeq !== solMount || !el.querySelector('.sol')) return;
    if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === ' ' || k === '9') { e.preventDefault(); e.stopPropagation(); act('stock', 0, 0); return; }
    if (k === '8' || k === 'w' || k === 'W') { e.preventDefault(); e.stopPropagation(); act('waste', 0, 0); return; }
    if (k >= '1' && k <= '7') { e.preventDefault(); e.stopPropagation(); const p = Number(k) - 1; const col = s.tab[p]; act('tab', p, col.length ? col.length - 1 : -1); return; }
    if (k === '0') {
      e.preventDefault(); e.stopPropagation();
      if (s.won) return;
      const sel = s.sel ?? (s.waste.length ? pick(s, 'waste', 0, 0) : null); if (!sel) return;
      for (let f = 0; f < 4; f++) {
        if (toFound(s, sel, f)) { s.moves++; s.won = s.found.every((x) => x.length === 13); s.sel = null; played(1); return render(); }
      }
      return;
    }
  };
  window.addEventListener('keydown', onKey);

  el.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-new],[data-a]');
    if (!t) return;
    if (t.hasAttribute('data-back')) { alive = false; window.removeEventListener('keydown', onKey); onBack(); return; }
    if (t.hasAttribute('data-new')) { s = deal(); render(); return; }
    act(t.dataset.a!, Number(t.dataset.p ?? 0), Number(t.dataset.i ?? -1));
  });

  render();
}
