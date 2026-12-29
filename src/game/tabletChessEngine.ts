// Chess rules and computer player for the wall tablet (used by tabletChess.ts).
// Every move is checked for legality: castling, en passant and promotion (to a queen) work.
// The computer uses a short alpha-beta search; the difficulty level sets how deep and how long.

export interface Pos { b: string[]; side: 'w' | 'b'; cas: number; ep: number; }
export interface Move { f: number; t: number; }
export type Level = 'easy' | 'normal' | 'hard';
export interface LevelInfo { id: Level; name: string; hint: string; maxDepth: number; ms: number; blunder: number; noise: number; }

/** The three difficulty levels. `blunder` is the chance to play a random legal move; `noise` is score jitter. */
export const LEVELS: LevelInfo[] = [
  { id: 'easy', name: 'Easy', hint: 'Easy: the computer plays fast and misses things.', maxDepth: 1, ms: 150, blunder: 0.35, noise: 120 },
  { id: 'normal', name: 'Normal', hint: 'Normal: the computer looks a few moves ahead.', maxDepth: 4, ms: 500, blunder: 0.08, noise: 25 },
  { id: 'hard', name: 'Hard', hint: 'Hard: the computer thinks longer and takes its chances.', maxDepth: 6, ms: 1200, blunder: 0, noise: 0 },
];

export const levelInfo = (id: Level): LevelInfo => LEVELS.find((l) => l.id === id) ?? LEVELS[1];

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KG = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const BD = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const RD = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const isW = (p: string): boolean => p !== '' && p === p.toUpperCase();
const mine = (p: string, side: 'w' | 'b'): boolean => p !== '' && (side === 'w' ? isW(p) : !isW(p));
const other = (side: 'w' | 'b'): 'w' | 'b' => (side === 'w' ? 'b' : 'w');

/** The starting position. Index 0 is a8 and index 63 is h1. */
export function startPos(): Pos {
  const b: string[] = [];
  for (const row of START.split('/')) for (const ch of row) {
    if (ch >= '1' && ch <= '8') for (let i = 0; i < Number(ch); i++) b.push('');
    else b.push(ch);
  }
  return { b, side: 'w', cas: 15, ep: -1 };
}

/** True when side `by` attacks square `sq`. */
function attacked(b: string[], sq: number, by: 'w' | 'b'): boolean {
  const x = sq % 8, y = (sq / 8) | 0;
  const py = by === 'w' ? y + 1 : y - 1; const pawn = by === 'w' ? 'P' : 'p';
  if (py >= 0 && py < 8) for (const dx of [-1, 1]) if (x + dx >= 0 && x + dx < 8 && b[py * 8 + x + dx] === pawn) return true;
  const kn = by === 'w' ? 'N' : 'n';
  for (const [dx, dy] of KN) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8 && b[ny * 8 + nx] === kn) return true; }
  const kg = by === 'w' ? 'K' : 'k';
  for (const [dx, dy] of KG) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 8 && ny >= 0 && ny < 8 && b[ny * 8 + nx] === kg) return true; }
  const q = by === 'w' ? 'Q' : 'q', r = by === 'w' ? 'R' : 'r', bi = by === 'w' ? 'B' : 'b';
  for (const [dx, dy] of RD) {
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) { const p = b[ny * 8 + nx]; if (p) { if (p === r || p === q) return true; break; } nx += dx; ny += dy; }
  }
  for (const [dx, dy] of BD) {
    let nx = x + dx, ny = y + dy;
    while (nx >= 0 && nx < 8 && ny >= 0 && ny < 8) { const p = b[ny * 8 + nx]; if (p) { if (p === bi || p === q) return true; break; } nx += dx; ny += dy; }
  }
  return false;
}

const kingSq = (b: string[], side: 'w' | 'b'): number => b.indexOf(side === 'w' ? 'K' : 'k');

/** True when `side` is in check in this position. */
export function inCheck(pos: Pos, side: 'w' | 'b'): boolean { return attacked(pos.b, kingSq(pos.b, side), other(side)); }

/** Moves that follow the piece rules, with no check test yet. */
function rawMoves(pos: Pos): Move[] {
  const out: Move[] = []; const b = pos.b; const side = pos.side;
  const dir = side === 'w' ? -1 : 1; const startRow = side === 'w' ? 6 : 1;
  for (let f = 0; f < 64; f++) {
    const p = b[f]; if (!p || !mine(p, side)) continue;
    const x = f % 8, y = (f / 8) | 0; const u = p.toUpperCase();
    const add = (nx: number, ny: number): boolean => {
      if (nx < 0 || nx > 7 || ny < 0 || ny > 7) return false;
      const q = b[ny * 8 + nx]; if (q && mine(q, side)) return false;
      out.push({ f, t: ny * 8 + nx }); return !q;
    };
    if (u === 'P') {
      const fy = y + dir;
      if (fy >= 0 && fy < 8 && !b[fy * 8 + x]) {
        out.push({ f, t: fy * 8 + x });
        if (y === startRow && !b[(y + 2 * dir) * 8 + x]) out.push({ f, t: (y + 2 * dir) * 8 + x });
      }
      for (const dx of [-1, 1]) {
        const nx = x + dx; if (nx < 0 || nx > 7 || fy < 0 || fy > 7) continue;
        const t = fy * 8 + nx; const q = b[t];
        if ((q && !mine(q, side)) || t === pos.ep) out.push({ f, t });
      }
    } else if (u === 'N') { for (const [dx, dy] of KN) add(x + dx, y + dy); }
    else if (u === 'K') {
      for (const [dx, dy] of KG) add(x + dx, y + dy);
      const home = side === 'w' ? 60 : 4; const rook = side === 'w' ? 'R' : 'r'; const o = other(side);
      if (f === home && !attacked(b, home, o)) {
        if ((pos.cas & (side === 'w' ? 1 : 4)) && b[home + 3] === rook && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, o) && !attacked(b, home + 2, o)) out.push({ f, t: home + 2 });
        if ((pos.cas & (side === 'w' ? 2 : 8)) && b[home - 4] === rook && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, o) && !attacked(b, home - 2, o)) out.push({ f, t: home - 2 });
      }
    } else {
      const rays = u === 'B' ? BD : u === 'R' ? RD : [...RD, ...BD];
      for (const [dx, dy] of rays) { let nx = x + dx, ny = y + dy; while (add(nx, ny)) { nx += dx; ny += dy; } }
    }
  }
  return out;
}

/** Play a move and return the new position. */
export function apply(pos: Pos, m: Move): Pos {
  const b = pos.b.slice(); const p = b[m.f]; const ty = (m.t / 8) | 0, fx = m.f % 8, tx = m.t % 8;
  b[m.f] = '';
  let piece = p;
  if (p === 'P' && ty === 0) piece = 'Q'; else if (p === 'p' && ty === 7) piece = 'q';
  b[m.t] = piece;
  // en passant capture: a pawn steps diagonally onto an empty square
  if ((p === 'P' || p === 'p') && tx !== fx && !pos.b[m.t]) b[(p === 'P' ? ty + 1 : ty - 1) * 8 + tx] = '';
  // castling: the king moves two files and the rook jumps over it
  if ((p === 'K' || p === 'k') && Math.abs(tx - fx) === 2) {
    if (tx === 6) { b[ty * 8 + 5] = b[ty * 8 + 7]; b[ty * 8 + 7] = ''; }
    else { b[ty * 8 + 3] = b[ty * 8]; b[ty * 8] = ''; }
  }
  let cas = pos.cas;
  if (p === 'K') cas &= ~3; else if (p === 'k') cas &= ~12;
  if (m.f === 63 || m.t === 63) cas &= ~1; if (m.f === 56 || m.t === 56) cas &= ~2;
  if (m.f === 7 || m.t === 7) cas &= ~4; if (m.f === 0 || m.t === 0) cas &= ~8;
  let ep = -1;
  if ((p === 'P' || p === 'p') && Math.abs(m.t - m.f) === 16) ep = (m.f + m.t) >> 1;
  return { b, side: other(pos.side), cas, ep };
}

/** Every legal move for the side to move. */
export function legal(pos: Pos): Move[] {
  const out: Move[] = []; const enemy = other(pos.side);
  for (const m of rawMoves(pos)) { const n = apply(pos, m); if (!attacked(n.b, kingSq(n.b, pos.side), enemy)) out.push(m); }
  return out;
}

/** Static evaluation in centipawns, positive for White. */
function evalPos(pos: Pos): number {
  let s = 0;
  for (let i = 0; i < 64; i++) {
    const p = pos.b[i]; if (!p) continue;
    const x = i % 8, y = (i / 8) | 0; const u = p.toLowerCase();
    const v = VAL[u] + (u === 'k' ? 0 : (3 - Math.abs(3.5 - x) - Math.abs(3.5 - y)) * 4);
    s += isW(p) ? v : -v;
  }
  return s;
}

/** Negamax with alpha-beta pruning. Throws when the time limit passes. */
function search(pos: Pos, depth: number, alpha: number, beta: number, deadline: number): number {
  if (Date.now() > deadline) throw 0;
  const moves = legal(pos);
  if (!moves.length) return inCheck(pos, pos.side) ? -90000 - depth : 0;
  if (depth === 0) return (pos.side === 'w' ? 1 : -1) * evalPos(pos);
  const order = moves.map((m) => ({ m, s: pos.b[m.t] ? VAL[pos.b[m.t].toLowerCase()] - VAL[pos.b[m.f].toLowerCase()] / 8 : 0 })).sort((a, b) => b.s - a.s);
  let best = -1e9;
  for (const { m } of order) {
    const sc = -search(apply(pos, m), depth - 1, -beta, -alpha, deadline);
    if (sc > best) best = sc;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Pick a computer move for the given difficulty. Deeper searches run while there is time left. */
export function aiMove(pos: Pos, level: Level = 'normal'): Move | null {
  const moves = legal(pos); if (!moves.length) return null;
  const cfg = levelInfo(level);
  // Weak levels sometimes play a random legal move instead of the best one.
  if (cfg.blunder > 0 && Math.random() < cfg.blunder) return moves[Math.floor(Math.random() * moves.length)];
  const deadline = Date.now() + cfg.ms;
  let best = moves[0];
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -1e9; let local = best; let score = -1e9;
    const order = depth === 1 ? moves : [best, ...moves.filter((m) => m !== best)];
    try {
      for (const m of order) {
        let sc = -search(apply(pos, m), depth - 1, -1e9, -alpha, deadline);
        if (cfg.noise > 0) sc += (Math.random() - 0.5) * cfg.noise;
        if (sc > score) { score = sc; local = m; }
        if (sc > alpha) alpha = sc;
      }
    } catch { break; } // time is up: keep the best move from the last finished depth
    best = local;
  }
  return best;
}
