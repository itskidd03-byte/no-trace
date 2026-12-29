// Wall tablet board game: Draughts (English checkers). You play White and move first; the other
// inmate is Black. Captures are compulsory, multiple jumps continue with the same piece and kings
// move both ways. The game in progress is kept in the character's save (tabletSave.ts).
import { loadGame, saveGame } from './tabletSave';
import { played } from './tabletLife';
import { getMatch, matchBar, matchClick, onMatchRedraw, settleMatch } from './tabletMatch';
import './tabletDraughts.css';

// Board: index 0 is a8 (top-left) and 63 is h1. Piece values: 1 white man, 2 white king,
// -1 black man, -2 black king. Pieces stand on dark squares only: (x + y) % 2 === 1.
interface Step { f: number; t: number; }
interface Dr { b: number[]; turn: 0 | 1; chain: number; last: Step | null; over: string; }

const sideOf = (turn: number): number => (turn === 0 ? 1 : -1);

function startBoard(): number[] {
  const b: number[] = new Array(64).fill(0);
  for (let i = 0; i < 64; i++) {
    const x = i % 8, y = (i / 8) | 0; if ((x + y) % 2 !== 1) continue;
    if (y <= 2) b[i] = -1; else if (y >= 5) b[i] = 1;
  }
  return b;
}

function fresh(): Dr {
  return { b: startBoard(), turn: 0, chain: -1, last: null, over: '' };
}

/** Legal steps for the side to move. When `chain` is a square, only that piece must keep jumping. */
function gen(pos: { b: number[]; turn: 0 | 1; chain: number }): Step[] {
  const b = pos.b, s = sideOf(pos.turn);
  const jumps: Step[] = [], simple: Step[] = [];
  const froms: number[] = [];
  if (pos.chain >= 0) froms.push(pos.chain);
  else for (let i = 0; i < 64; i++) if (b[i] * s > 0) froms.push(i);
  for (const f of froms) {
    const p = b[f]; const king = Math.abs(p) === 2; const x = f % 8, y = (f / 8) | 0;
    const dirs = king ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : s > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
    for (const [dy, dx] of dirs) {
      const ax = x + dx, ay = y + dy; if (ax < 0 || ax > 7 || ay < 0 || ay > 7) continue;
      const a = ay * 8 + ax;
      if (!b[a]) { if (pos.chain < 0) simple.push({ f, t: a }); continue; }
      if (b[a] * s < 0) {
        const bx = x + 2 * dx, by = y + 2 * dy; if (bx < 0 || bx > 7 || by < 0 || by > 7) continue;
        const bb = by * 8 + bx; if (!b[bb]) jumps.push({ f, t: bb });
      }
    }
  }
  return jumps.length ? jumps : simple;
}

/** Play a step and return the new position. A jump that can continue keeps the same side to move. */
function apply(pos: Dr, step: Step): Dr {
  const b = pos.b.slice(); const p = b[step.f]; const s = sideOf(pos.turn);
  const x = step.f % 8, y = (step.f / 8) | 0, tx = step.t % 8, ty = (step.t / 8) | 0;
  const capture = Math.abs(tx - x) === 2;
  b[step.f] = 0;
  if (capture) b[((y + ty) / 2) * 8 + (x + tx) / 2] = 0;
  const promoted = s > 0 ? ty === 0 : ty === 7;
  b[step.t] = promoted ? s * 2 : p;
  let chain = -1;
  if (capture && !promoted && gen({ b, turn: pos.turn, chain: step.t }).length) chain = step.t;
  const turn: 0 | 1 = chain >= 0 ? pos.turn : pos.turn === 0 ? 1 : 0;
  return { b, turn, chain, last: step, over: '' };
}

/** Set `over` when the side to move (not in a jump) has no legal step. */
function finish(pos: Dr): void {
  if (pos.chain >= 0 || pos.over) return;
  if (gen(pos).length) return;
  pos.over = pos.turn === 0 ? `${getMatch('draughts').name} wins. You have no move left.` : `You win! ${getMatch('draughts').name} has no move left.`;
}

/** Static score in white's favour: men, kings, advancement and the back rows. */
function whiteEval(b: number[]): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p) continue;
    const x = i % 8, y = (i / 8) | 0; const edge = x === 0 || x === 7 ? 4 : 0;
    if (p > 0) s += p === 2 ? 175 + edge : 100 + (7 - y) * 4 + edge + (y === 7 ? 6 : 0);
    else s -= p === -2 ? 175 + edge : 100 + y * 4 + edge + (y === 0 ? 6 : 0);
  }
  return s;
}

/** Negamax with alpha-beta. Scores are for the side to move. Throws when the deadline passes. */
function search(pos: Dr, depth: number, alpha: number, beta: number, deadline: number): number {
  if (Date.now() > deadline) throw 0;
  const ms = gen(pos);
  if (!ms.length) return pos.chain >= 0 ? 0 : -100000 - depth;
  if (depth === 0) return (pos.turn === 0 ? 1 : -1) * whiteEval(pos.b);
  const order = ms.slice().sort((a, c) => Math.abs(c.t - c.f) - Math.abs(a.t - a.f));
  let best = -1e9;
  for (const m of order) {
    const sc = -search(apply(pos, m), depth - 1, -beta, -alpha, deadline);
    if (sc > best) best = sc;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Pick a move for Black (the other inmate). Iterative deepening runs while time is left. */
function aiMove(pos: Dr): Step | null {
  const ms = gen(pos); if (!ms.length) return null;
  const deadline = Date.now() + 350;
  let best = ms[0];
  for (let depth = 1; depth <= 9; depth++) {
    let alpha = -1e9, local = best, score = -1e9;
    const order = depth === 1 ? ms : [best, ...ms.filter((m) => m !== best)];
    try {
      for (const m of order) {
        const sc = -search(apply(pos, m), depth - 1, -1e9, -alpha, deadline);
        if (sc > score) { score = sc; local = m; }
        if (sc > alpha) alpha = sc;
      }
    } catch { break; } // time is up: keep the best move from the last finished depth
    best = local;
  }
  return best;
}

/** Read the stored game, or null when there is none or it is damaged. */
function restore(): Dr | null {
  const s = loadGame<Dr>('draughts'); if (!s || typeof s !== 'object') return null;
  if (!Array.isArray(s.b) || s.b.length !== 64) return null;
  for (let i = 0; i < 64; i++) {
    const v = s.b[i]; if (!Number.isInteger(v) || v < -2 || v > 2) return null;
    if (v !== 0 && (i % 8 + ((i / 8) | 0)) % 2 !== 1) return null;
  }
  if (s.turn !== 0 && s.turn !== 1) return null;
  if (!Number.isInteger(s.chain) || s.chain < -1 || s.chain > 63) return null;
  const over = typeof s.over === 'string' ? s.over : '';
  const last = s.last && Number.isInteger(s.last.f) && Number.isInteger(s.last.t) ? { f: s.last.f, t: s.last.t } : null;
  const pos: Dr = { b: s.b.slice(), turn: s.turn, chain: s.chain, last, over };
  const alive0 = pos.b.filter((p) => p > 0).length, alive1 = pos.b.filter((p) => p < 0).length;
  if (!alive0 || !alive1) return null;
  if (pos.chain >= 0) { if (pos.b[pos.chain] * sideOf(pos.turn) <= 0 || !gen(pos).length) return null; }
  return pos;
}

/** Draughts on the tablet. `onBack` returns to the tablet home screen. */
export function mountDraughts(el: HTMLElement, onBack: () => void): void {
  let alive = true;
  const saved = restore();
  let cur: Dr = saved ?? fresh();
  let sel = -1; let targets: number[] = []; let cursor = -1; let thinking = false;
  const timer = { id: 0 };
  let keyHandler: ((e: KeyboardEvent) => void) | null = null;

  const status = (): string => {
    if (cur.over) return cur.over;
    if (cur.turn === 1) return thinking ? 'Black is thinking…' : 'Black to move.';
    return cur.chain >= 0 ? 'Jump again with the same piece.' : 'Your move. You are White.';
  };

  const render = (): void => {
    if (!alive) return;
    saveGame('draughts', { b: cur.b, turn: cur.turn, chain: cur.chain, last: cur.last, over: cur.over });
    if (cur.over) settleMatch('draughts', cur.over.startsWith('You win') ? 'win' : 'loss', cur.b.join(',') + ':' + cur.turn + ':' + cur.over);
    const cells = cur.b.map((p, i) => {
      const x = i % 8, y = (i / 8) | 0;
      if ((x + y) % 2 !== 1) return `<span class="dr-sq l" aria-hidden="true"></span>`;
      const cls = ['dr-sq', 'd', sel === i ? 'sel' : '', targets.includes(i) ? 'to' : '', cur.last && (cur.last.f === i || cur.last.t === i) ? 'last' : '', cursor === i ? 'cur' : ''].filter(Boolean).join(' ');
      const pc = p ? `<span class="dr-p ${p > 0 ? 'w' : 'b'}${Math.abs(p) === 2 ? ' king' : ''}"></span>` : '';
      const lbl = p ? (p > 0 ? ' white' : ' black') + (Math.abs(p) === 2 ? ' king' : ' man') : '';
      return `<button class="${cls}" data-sq="${i}" aria-label="${'abcdefgh'[x]}${8 - y}${lbl}">${pc}</button>`;
    }).join('');
    el.innerHTML = `<div class="tab-game dr">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Draughts</span><span class="tab-meta">${cur.over || (cur.turn === 0 ? 'Your move' : 'Black to move')}</span><button class="tab-btn" data-new>New game</button></div>
      ${matchBar('draughts')}
      <div class="dr-wrap">
        <div class="dr-board" role="grid" aria-label="Draughts board">${cells}</div>
        <div class="dr-side">
          <div class="dr-status">${status()}</div>
          <div class="dr-help">You play White and move first. Captures are compulsory: jump over a black piece onto the empty square beyond. Kings have a gold ring and move both ways. Keyboard: arrow keys move the cursor, Enter picks up and moves.</div>
          ${cur.over ? '<button class="tab-btn prim" data-new>Play again</button>' : ''}
        </div>
      </div>
    </div>`;
  };

  const aiTurn = (): void => {
    if (!alive || cur.over || cur.turn !== 1) return;
    thinking = true; render();
    window.clearTimeout(timer.id);
    timer.id = window.setTimeout(() => {
      if (!alive || cur.over || cur.turn !== 1) return;
      const m = aiMove(cur);
      thinking = false;
      if (m) { cur = apply(cur, m); finish(cur); }
      sel = -1; targets = []; render();
      if (cur.chain >= 0 && !cur.over) aiTurn();
    }, 250);
  };

  const playerMove = (sq: number): void => {
    if (cur.over || cur.turn !== 0 || thinking) return;
    const ms = gen(cur);
    if (sel >= 0 && targets.includes(sq)) {
      const m = ms.find((x) => x.f === sel && x.t === sq);
      if (m) {
        cur = apply(cur, m); played(1); finish(cur); sel = -1; targets = []; cursor = sq;
        render();
        if (cur.turn === 1 && !cur.over) aiTurn();
        return;
      }
    }
    const from = cur.chain >= 0 ? cur.chain : sq;
    const opts = ms.filter((x) => x.f === from);
    if (opts.length) { sel = from; targets = opts.map((x) => x.t); cursor = from; }
    else { sel = -1; targets = []; }
    render();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (!alive || !document.querySelector('.dr')) { window.removeEventListener('keydown', onKey); return; }
    const tg = e.target as HTMLElement | null; if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
    const k = e.key; if (k !== 'ArrowUp' && k !== 'ArrowDown' && k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'Enter' && k !== ' ') return;
    e.preventDefault(); e.stopPropagation();
    if (k === 'Enter' || k === ' ') { if (cursor >= 0) playerMove(cursor); return; }
    let i = cursor;
    if (i < 0) { const ms = cur.turn === 0 && !cur.over ? gen(cur) : []; i = ms.length ? ms[0].f : 41; }
    let x = i % 8, y = (i / 8) | 0;
    const step = (): void => {
      if (k === 'ArrowUp') y = Math.max(0, y - 1); else if (k === 'ArrowDown') y = Math.min(7, y + 1); else if (k === 'ArrowLeft') x = Math.max(0, x - 1); else x = Math.min(7, x + 1);
    };
    const sx = x, sy = y; step();
    // Pieces stand on dark squares only (x + y odd). Move the cursor only between dark squares.
    if ((x + y) % 2 !== 1) {
      const px = x, py = y; step();
      if ((x + y) % 2 !== 1) {
        x = px; y = py;
        if (k === 'ArrowUp' || k === 'ArrowDown') { if (x + 1 <= 7) x += 1; else if (x - 1 >= 0) x -= 1; }
        else { if (y + 1 <= 7) y += 1; else if (y - 1 >= 0) y -= 1; }
        if ((x + y) % 2 !== 1) { x = sx; y = sy; }
      }
    }
    cursor = y * 8 + x; render();
  };
  keyHandler = onKey;
  window.addEventListener('keydown', onKey);

  el.addEventListener('click', (e) => {
    if (!alive) return;
    if (matchClick(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-new],[data-sq]');
    if (!t) return;
    if (t.hasAttribute('data-back')) {
      alive = false; window.clearTimeout(timer.id); if (keyHandler) window.removeEventListener('keydown', keyHandler);
      onBack(); return;
    }
    if (t.hasAttribute('data-new')) {
      window.clearTimeout(timer.id); thinking = false; cur = fresh(); sel = -1; targets = []; cursor = -1; render(); return;
    }
    if (t.hasAttribute('data-sq')) playerMove(Number(t.dataset.sq));
  });

  onMatchRedraw('draughts', render);
  render();
  // Resume a stored game that was waiting for Black.
  if (!cur.over && cur.turn === 1) aiTurn();
}
