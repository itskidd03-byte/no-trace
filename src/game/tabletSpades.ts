// Wall tablet card game: Spades. You and North play against West and East. First team to 500 wins.
// The game in progress is kept in localStorage (tabletSave.ts), so it resumes after closing the
// tablet or reloading the page.
import { face, shuffled } from './tabletCards';
import { loadGame, saveGame } from './tabletSave';
import { played } from './tabletLife';
import { matchBar, matchClick, onMatchRedraw, settleMatch } from './tabletMatch';

const suitOf = (c: number): number => Math.floor(c / 13);
const rankOf = (c: number): number => c % 13;
const NAMES = ['You', 'West', 'North', 'East'];
const TEAMS = ['You & North', 'West & East'];

interface Sp {
  hands: number[][]; bids: number[]; tricks: number[]; scores: number[]; bags: number[];
  phase: 'bid' | 'play' | 'done'; turn: number; dealer: number; bidCount: number;
  trick: { p: number; c: number }[]; broken: boolean; msg: string; handOver: boolean;
}

function newGame(dealer = 3): Sp {
  return { hands: [[], [], [], []], bids: [-1, -1, -1, -1], tricks: [0, 0, 0, 0], scores: [0, 0], bags: [0, 0], phase: 'bid', turn: 0, dealer, bidCount: 0, trick: [], broken: false, msg: '', handOver: false };
}

function newHand(g: Sp): void {
  const d = shuffled();
  g.hands = [0, 1, 2, 3].map((p) => d.slice(p * 13, p * 13 + 13).sort((a, b) => suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b)));
  g.bids = [-1, -1, -1, -1]; g.tricks = [0, 0, 0, 0]; g.trick = []; g.broken = false;
  g.phase = 'bid'; g.bidCount = 0; g.handOver = false; g.turn = (g.dealer + 1) % 4;
  g.msg = 'Bids start with ' + NAMES[g.turn] + '. Spades are always trump.';
}

/** Read the stored game, or null when there is none or it is damaged. */
function restoreSp(): Sp | null {
  const g = loadGame<Sp>('spades'); if (!g || typeof g !== 'object') return null;
  const nums = (a: unknown): a is number[] => Array.isArray(a) && a.every((x) => typeof x === 'number');
  const okHands = Array.isArray(g.hands) && g.hands.length === 4 && g.hands.every((h) => nums(h) && h.every((c) => c >= 0 && c < 52));
  const okTrick = Array.isArray(g.trick) && g.trick.every((t) => t && typeof t.p === 'number' && typeof t.c === 'number');
  const okScores = nums(g.scores) && g.scores.length === 2 && nums(g.bags) && g.bags.length === 2 && nums(g.tricks) && g.tricks.length === 4;
  if (!okHands || !okTrick || !okScores || !nums(g.bids) || g.bids.length !== 4) return null;
  if (g.phase !== 'bid' && g.phase !== 'play' && g.phase !== 'done') return null;
  if (typeof g.turn !== 'number' || g.turn < 0 || g.turn > 3 || typeof g.dealer !== 'number' || g.dealer < 0 || g.dealer > 3) return null;
  if (g.phase !== 'done') { const all = g.hands.flat(); if (new Set(all).size !== all.length) return null; }
  return { hands: g.hands, bids: g.bids, tricks: g.tricks, scores: g.scores, bags: g.bags, phase: g.phase, turn: g.turn, dealer: g.dealer, bidCount: typeof g.bidCount === 'number' ? g.bidCount : 4, trick: g.trick, broken: !!g.broken, msg: typeof g.msg === 'string' ? g.msg : '', handOver: !!g.handOver };
}

/** A simple hand estimate for the computer players: spades, aces and face cards. */
function aiBid(hand: number[]): number {
  let b = 0;
  for (const c of hand) {
    const s = suitOf(c), r = rankOf(c);
    if (s === 0) b += r === 0 || r === 12 ? 1.5 : r === 11 ? 1.1 : r === 10 ? 0.8 : r >= 8 ? 0.5 : 0.2;
    else if (r === 0) b += 0.5; else if (r === 12) b += 0.7; else if (r === 11) b += 0.4; else if (r === 10) b += 0.2;
  }
  return Math.max(0, Math.min(13, Math.round(b)));
}

function legal(g: Sp, p: number): number[] {
  const hand = g.hands[p];
  if (!g.trick.length) {
    if (g.broken) return hand.slice();
    const non = hand.filter((c) => suitOf(c) !== 0);
    return non.length ? non : hand.slice();
  }
  const led = suitOf(g.trick[0].c);
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length) return follow;
  if (!g.broken) { const non = hand.filter((c) => suitOf(c) !== 0); if (non.length) return non; }
  return hand.slice();
}

/** The player who wins the trick. */
function winner(cards: { p: number; c: number }[]): number {
  let best = cards[0];
  for (let i = 1; i < cards.length; i++) {
    const x = cards[i]; const s = suitOf(x.c), bs = suitOf(best.c);
    if (s === bs) { if (rankOf(x.c) > rankOf(best.c)) best = x; }
    else if (s === 0 && bs !== 0) best = x;
  }
  return best.p;
}

function aiPlay(g: Sp, p: number): number {
  const opts = legal(g, p);
  const str = (c: number): number => rankOf(c) + (suitOf(c) === 0 ? 20 : 0);
  const sorted = opts.slice().sort((a, b) => str(a) - str(b));
  if (!g.trick.length) {
    const non = sorted.filter((c) => suitOf(c) !== 0);
    return non.length ? non[0] : sorted[0];
  }
  const lead = winner(g.trick);
  if (lead === (p + 2) % 4) return sorted[0];
  for (const c of sorted) if (winner([...g.trick, { p, c }]) === p) return c;
  return sorted[0];
}

function endHand(g: Sp): void {
  const tt = [g.tricks[0] + g.tricks[2], g.tricks[1] + g.tricks[3]];
  const tb = [g.bids[0] + g.bids[2], g.bids[1] + g.bids[3]];
  const parts: string[] = [];
  for (let t = 0; t < 2; t++) {
    if (tt[t] >= tb[t]) {
      const over = tt[t] - tb[t];
      g.scores[t] += tb[t] * 10 + over; g.bags[t] += over;
      parts.push(`${TEAMS[t]} bid ${tb[t]}, took ${tt[t]}: +${tb[t] * 10}${over ? ' and ' + over + ' bag' + (over > 1 ? 's' : '') : ''}.`);
      if (g.bags[t] >= 10) { g.bags[t] -= 10; g.scores[t] -= 100; parts.push(`${TEAMS[t]} bagged out: -100.`); }
    } else {
      g.scores[t] -= tb[t] * 10;
      parts.push(`${TEAMS[t]} bid ${tb[t]}, took ${tt[t]}: -${tb[t] * 10}.`);
    }
  }
  g.msg = parts.join(' ');
  g.handOver = true;
  g.phase = g.scores[0] >= 500 || g.scores[1] >= 500 ? 'done' : 'play';
  if (g.phase === 'done') {
    const win = g.scores[0] === g.scores[1] ? -1 : g.scores[0] > g.scores[1] ? 0 : 1;
    g.msg += win < 0 ? ' The game is a draw.' : ` ${TEAMS[win]} win${win === 0 ? '' : 's'} the game at ${g.scores[win]}.`;
  }
}

/** Spades on the tablet. `onBack` returns to the tablet home screen. */
export function mountSpades(el: HTMLElement, onBack: () => void): void {
  let alive = true;
  const saved = restoreSp();
  let g = saved ?? newGame();
  if (!saved) newHand(g);
  const timer = { id: 0 };

  const render = (): void => {
    if (!alive) return;
    saveGame('spades', g);
    if (g.phase === 'done') settleMatch('spades', g.scores[0] === g.scores[1] ? 'draw' : g.scores[0] > g.scores[1] ? 'win' : 'loss', `sp-${g.scores[0]}-${g.scores[1]}-${g.bids.join('.')}-${g.tricks.join('.')}-${g.dealer}`);
    const myTurn = g.phase === 'play' && !g.handOver && g.turn === 0;
    const ok = myTurn ? legal(g, 0) : [];
    const slot = (p: number): string => {
      const t = g.trick.find((x) => x.p === p);
      return `<div class="sp-slot ${'nwes'[p === 0 ? 3 : p === 1 ? 1 : p === 2 ? 0 : 2]}"><span class="sp-who">${NAMES[p]}</span>${t ? face(t.c) : '<span class="pc ghost"></span>'}</div>`;
    };
    const team = (t: number): string => {
      const made = g.phase !== 'bid' ? ` · bid ${g.bids[t * 2] + g.bids[t * 2 + 1]}` : '';
      const got = g.phase !== 'bid' ? ` · took ${g.tricks[t * 2] + g.tricks[t * 2 + 1]}` : '';
      return `<div class="sp-team${g.scores[t] >= 500 ? ' win' : ''}"><b>${TEAMS[t]}</b><small>${made}${got} · bags ${g.bags[t]}</small><span>${g.scores[t]}</span></div>`;
    };
    const hand = g.hands[0].map((c) => {
      const can = ok.includes(c);
      return `<button class="sp-card${can ? '' : ' off'}" data-c="${c}" ${can ? '' : 'disabled'} aria-label="${'A23456789TJQK'[rankOf(c)]} of ${'♠♥♦♣'[suitOf(c)]}">${face(c)}</button>`;
    }).join('');
    const bidding = g.phase === 'bid' && g.turn === 0;
    const bids = bidding ? `<div class="sp-bids"><span class="sp-ask">Your bid</span>${Array.from({ length: 14 }, (_, n) => `<button class="tab-btn sp-bid" data-bid="${n}">${n}</button>`).join('')}</div>` : '';
    const acts = g.handOver ? `<div class="sp-acts">${g.phase === 'done' ? '<button class="tab-btn prim" data-restart>New game</button>' : '<button class="tab-btn prim" data-next>Next hand</button>'}</div>` : bids;
    el.innerHTML = `<div class="tab-game sp">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Spades</span><span class="tab-meta">Target 500 · spades trump</span><button class="tab-btn" data-restart>New game</button></div>
      ${matchBar('spades')}
      <div class="sp-score">${team(0)}${team(1)}</div>
      <div class="sp-msg">${g.msg}</div>
      <div class="sp-trick">${slot(2)}${slot(1)}${slot(3)}${slot(0)}</div>
      <div class="sp-foot"><div class="sp-hand">${hand}</div>${acts}</div>
    </div>`;
  };

  onMatchRedraw('spades', render);

  const beginPlay = (): void => {
    g.phase = 'play'; g.trick = []; g.tricks = [0, 0, 0, 0]; g.turn = (g.dealer + 1) % 4;
    g.msg = NAMES[g.turn] + ' lead' + (g.turn === 0 ? '' : 's') + '.';
  };

  const doPlay = (p: number, c: number): void => {
    g.hands[p].splice(g.hands[p].indexOf(c), 1);
    if (suitOf(c) === 0) g.broken = true;
    g.trick.push({ p, c });
    if (g.trick.length === 4) {
      const w = winner(g.trick);
      g.tricks[w]++; g.turn = w; g.trick = [];
      g.msg = w === 0 ? 'You take the trick.' : `${NAMES[w]} takes the trick.`;
      if (!g.hands[0].length) endHand(g);
    } else {
      g.turn = (p + 1) % 4; g.msg = '';
    }
  };

  const tick = (): void => {
    window.clearTimeout(timer.id);
    if (!alive || g.handOver || g.phase === 'done' || g.turn === 0) { render(); return; }
    const p = g.turn;
    timer.id = window.setTimeout(() => {
      if (!alive || g.handOver || g.phase === 'done' || g.turn !== p) return;
      if (g.phase === 'bid') {
        const b = aiBid(g.hands[p]); g.bids[p] = b; g.bidCount++;
        g.msg = `${NAMES[p]} bids ${b}.`;
        if (g.bidCount === 4) beginPlay(); else g.turn = (p + 1) % 4;
      } else {
        doPlay(p, aiPlay(g, p));
      }
      render(); tick();
    }, 620);
  };

  el.addEventListener('click', (e) => {
    if (!alive) return;
    if (matchClick(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-restart],[data-next],[data-bid],[data-c]');
    if (!t) return;
    if (t.hasAttribute('data-back')) { alive = false; window.clearTimeout(timer.id); onBack(); return; }
    if (t.hasAttribute('data-restart')) { g = newGame(); newHand(g); render(); tick(); return; }
    if (t.hasAttribute('data-next')) {
      if (g.handOver && g.phase === 'play') { g.dealer = (g.dealer + 1) % 4; newHand(g); render(); tick(); }
      return;
    }
    if (t.hasAttribute('data-bid')) {
      if (g.phase !== 'bid' || g.turn !== 0) return;
      const b = Number(t.dataset.bid);
      g.bids[0] = b; g.bidCount++; g.msg = `You bid ${b}.`;
      if (g.bidCount === 4) beginPlay(); else g.turn = 1;
      played(1); render(); tick(); return;
    }
    const c = Number(t.dataset.c);
    if (g.phase !== 'play' || g.handOver || g.turn !== 0 || !legal(g, 0).includes(c)) return;
    doPlay(0, c); played(1); render(); tick();
  });

  render(); tick();
}
