// Wall tablet board game: Chess. You play White against the computer. The unfinished game, the move
// list and the chosen difficulty are kept in localStorage, so play resumes after closing the tablet
// or reloading the page. Rules and the computer player live in tabletChessEngine.ts.
import { aiMove, apply, inCheck, legal, levelInfo, LEVELS, startPos, type Level, type Move, type Pos } from './tabletChessEngine';
import { loadGame, saveGame } from './tabletSave';
import { played } from './tabletLife';
import { matchBar, matchClick, onMatchRedraw, settleMatch } from './tabletMatch';

interface ChessSave { pos: Pos; last: Move | null; over: string; level: Level; }

const GLYPH: Record<string, string> = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const isW = (p: string): boolean => p !== '' && p === p.toUpperCase();
const mine = (p: string, side: 'w' | 'b'): boolean => p !== '' && (side === 'w' ? isW(p) : !isW(p));

/** Read the stored game, or null when there is none or it is damaged. */
function restore(): ChessSave | null {
  const s = loadGame<ChessSave>('chess'); if (!s || typeof s !== 'object') return null;
  const p = s.pos;
  if (!p || !Array.isArray(p.b) || p.b.length !== 64 || !p.b.every((x) => typeof x === 'string') || (p.side !== 'w' && p.side !== 'b') || typeof p.cas !== 'number' || typeof p.ep !== 'number') return null;
  const level: Level = LEVELS.some((l) => l.id === s.level) ? s.level : 'normal';
  const last = s.last && typeof s.last.f === 'number' && typeof s.last.t === 'number' ? s.last : null;
  return { pos: p, last, over: typeof s.over === 'string' ? s.over : '', level };
}

/** Chess on the tablet. `onBack` returns to the tablet home screen. */
let chessMount = 0;
export function mountChess(el: HTMLElement, onBack: () => void): void {
  let alive = true;
  const mySeq = ++chessMount;
  const saved = restore();
  let pos: Pos = saved ? saved.pos : startPos();
  let level: Level = saved ? saved.level : 'normal';
  let last: Move | null = saved ? saved.last : null;
  let over = saved ? saved.over : '';
  let moves: Move[] = [];
  let sel = -1; let targets: number[] = []; let status = ''; let thinking = false;
  let cur = 52; // keyboard cursor square (e2)
  const timer = { id: 0 };
  const persist = (): void => { saveGame('chess', { pos, last, over, level }); };

  const refresh = (): void => {
    moves = legal(pos);
    if (!moves.length) over = inCheck(pos, pos.side) ? (pos.side === 'w' ? 'Checkmate. Black wins.' : 'Checkmate. You win!') : 'Stalemate. The game is a draw.';
    if (over) status = over;
    else if (inCheck(pos, pos.side)) status = pos.side === 'w' ? 'You are in check.' : 'Black is in check.';
    else status = pos.side === 'w' ? 'Your move. You are White.' : 'Black to move.';
  };

  const render = (): void => {
    if (!alive) return;
    if (over) settleMatch('chess', over.includes('You win') ? 'win' : over.startsWith('Checkmate') ? 'loss' : 'draw', over + pos.b.join('') + pos.side);
    const cells = pos.b.map((p, i) => {
      const x = i % 8, y = (i / 8) | 0;
      const cls = ['ch-sq', (x + y) % 2 ? 'd' : 'l', sel === i ? 'sel' : '', targets.includes(i) ? 'to' : '', cur === i ? 'cur' : '', last && (last.f === i || last.t === i) ? 'last' : ''].filter(Boolean).join(' ');
      const g = p ? `<span class="ch-p ${isW(p) ? 'w' : 'b'}">${GLYPH[p]}</span>` : '';
      return `<button class="${cls}" data-sq="${i}" aria-label="${'abcdefgh'[x]}${8 - y}${p ? ' ' + GLYPH[p] : ''}">${g}</button>`;
    }).join('');
    const lv = levelInfo(level);
    const levels = LEVELS.map((l) => `<button class="tab-btn ch-lvl${l.id === level ? ' on' : ''}" data-lvl="${l.id}" aria-pressed="${l.id === level}">${l.name}</button>`).join('');
    el.innerHTML = `<div class="tab-game ch">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Chess</span><span class="tab-meta">${status} · ${lv.name}</span><button class="tab-btn" data-new>New game</button></div>
      ${matchBar('chess')}
      <div class="ch-wrap">
        <div class="ch-board" role="grid" aria-label="Chess board">${cells}</div>
        <div class="ch-side">
          <div class="ch-status">${thinking ? 'Black is thinking…' : status}</div>
          <div class="ch-levels" role="group" aria-label="Difficulty">${levels}</div>
          <div class="ch-help">${lv.hint} Tap a white piece, then tap a lit square. Pawns promote to a queen. Castling and en passant are allowed.</div>
          ${over ? '<button class="tab-btn prim" data-new>Play again</button>' : ''}
        </div>
      </div>
    </div>`;
  };

  const aiTurn = (): void => {
    if (!alive || over || pos.side !== 'b') return;
    thinking = true; render();
    window.clearTimeout(timer.id);
    timer.id = window.setTimeout(() => {
      if (!alive || over || pos.side !== 'b') return;
      const m = aiMove(pos, level);
      thinking = false;
      if (m) { pos = apply(pos, m); last = m; played(1); }
      sel = -1; targets = []; refresh(); persist(); render();
    }, 180);
  };

  // Tap or keyboard-select a square: pick up a white piece, or play a selected move onto a lit square.
  const tap = (sq: number): void => {
    cur = sq;
    if (thinking || over || pos.side !== 'w') { render(); return; }
    if (sel >= 0 && targets.includes(sq)) {
      const m = { f: sel, t: sq }; pos = apply(pos, m); last = m; sel = -1; targets = [];
      played(1); refresh(); persist(); render(); aiTurn(); return;
    }
    const p = pos.b[sq];
    if (p && mine(p, 'w')) { sel = sq; targets = moves.filter((m) => m.f === sq).map((m) => m.t); }
    else { sel = -1; targets = []; }
    render();
  };

  // Keyboard: arrow keys move the cursor square, Enter or Space acts on it.
  const onKey = (e: KeyboardEvent): void => {
    if (!alive || mySeq !== chessMount || !el.querySelector('.ch')) return;
    if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return;
    const k = e.key; const x = cur % 8, y = (cur / 8) | 0;
    let nx = x, ny = y;
    if (k === 'ArrowLeft') nx = Math.max(0, x - 1); else if (k === 'ArrowRight') nx = Math.min(7, x + 1);
    else if (k === 'ArrowUp') ny = Math.max(0, y - 1); else if (k === 'ArrowDown') ny = Math.min(7, y + 1);
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); tap(cur); return; }
    else return;
    e.preventDefault(); e.stopPropagation(); cur = ny * 8 + nx; render();
  };
  window.addEventListener('keydown', onKey);

  el.addEventListener('click', (e) => {
    if (!alive) return;
    if (matchClick(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-new],[data-sq],[data-lvl]');
    if (!t) return;
    if (t.hasAttribute('data-back')) { alive = false; window.clearTimeout(timer.id); window.removeEventListener('keydown', onKey); onBack(); return; }
    if (t.hasAttribute('data-lvl')) {
      const lv = t.dataset.lvl as Level;
      if (LEVELS.some((l) => l.id === lv)) { level = lv; persist(); render(); }
      return;
    }
    if (t.hasAttribute('data-new')) {
      pos = startPos(); sel = -1; targets = []; last = null; over = ''; thinking = false; window.clearTimeout(timer.id); cur = 52;
      refresh(); persist(); render(); return;
    }
    tap(Number(t.dataset.sq));
  });

  onMatchRedraw('chess', render);
  refresh(); render();
  // Resume a stored game that was waiting for Black.
  if (!over && pos.side === 'b') aiTurn();
}
