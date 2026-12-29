// Wall tablet game: Three Dice. You and a named inmate each roll three dice per round; the higher
// total takes the round, a tie is re-rolled, and the first to 3 rounds takes the match.
// The match in progress is kept in the character's save (tabletSave.ts), and the match bar comes
// from tabletMatch.ts (opponent, stake, record).
import { loadGame, saveGame } from './tabletSave';
import { played } from './tabletLife';
import { getMatch, matchBar, matchClick, onMatchRedraw, settleMatch } from './tabletMatch';
import './tabletDice.css';

interface DiceSave { you: number[] | null; them: number[] | null; rw: number; ow: number; over: string; msg: string; n: number; }

const TARGET = 3;
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

const roll3 = (): number[] => [1, 2, 3].map(() => 1 + Math.floor(Math.random() * 6));
const sum = (a: number[] | null): number => (a ? a[0] + a[1] + a[2] : 0);
const dieOk = (a: unknown): boolean => a === null || (Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && x >= 1 && x <= 6));
const overText = (rw: number, ow: number, name: string): string => (rw >= TARGET ? 'You win the match!' : `${name} wins the match.`);

function fresh(n: number): DiceSave { return { you: null, them: null, rw: 0, ow: 0, over: '', msg: '', n }; }

/** Read the stored match, or null when there is none or it is damaged. */
function restore(name: string): DiceSave | null {
  const s = loadGame<DiceSave>('dice'); if (!s || typeof s !== 'object') return null;
  if (!dieOk(s.you) || !dieOk(s.them)) return null;
  const rw = s.rw, ow = s.ow;
  if (!Number.isInteger(rw) || !Number.isInteger(ow) || rw < 0 || ow < 0 || rw > TARGET || ow > TARGET) return null;
  const n = Number.isInteger(s.n) ? s.n : 1;
  const done = rw >= TARGET || ow >= TARGET;
  const msg = typeof s.msg === 'string' ? s.msg : '';
  if (done && rw === ow) return null;
  return { you: s.you, them: s.them, rw, ow, over: done ? overText(rw, ow, name) : '', msg: done ? overText(rw, ow, name) : msg, n };
}

/** One die face: a 3x3 grid with pips. */
function die(v: number | null): string {
  if (!v || !PIPS[v]) return '<span class="dc-die empty" aria-label="No die"></span>';
  const pips = PIPS[v];
  return `<span class="dc-die" aria-label="Die shows ${v}">${Array.from({ length: 9 }, (_, i) => (pips.includes(i) ? '<i class="p"></i>' : '<i></i>')).join('')}</span>`;
}

/** Three Dice on the tablet. `onBack` returns to the tablet home screen. */
export function mountDice(el: HTMLElement, onBack: () => void): void {
  let alive = true;
  let rolling = false;
  const saved = restore(getMatch('dice').name);
  let you: number[] | null = saved ? saved.you : null;
  let them: number[] | null = saved ? saved.them : null;
  let rw = saved ? saved.rw : 0;
  let ow = saved ? saved.ow : 0;
  let over = saved ? saved.over : '';
  let msg = saved ? saved.msg : '';
  let n = saved ? saved.n : 1;
  const timer = { id: 0 };

  const persist = (): void => {
    if (rolling) return; // never store a half-finished round
    saveGame('dice', { you, them, rw, ow, over, msg, n });
  };

  const render = (): void => {
    if (!alive) return;
    const m = getMatch('dice');
    if (over) {
      // Idempotent: the finished match is paid and counted once, also after a reload.
      settleMatch('dice', rw > ow ? 'win' : 'loss', `dice-${n}-${rw}-${ow}-${(you ?? []).join('')}-${(them ?? []).join('')}`);
    }
    persist();
    const row = (cls: string, label: string, dice: number[] | null, won: boolean): string => `<div class="dc-row ${cls}">
        <span class="dc-who">${label}${won ? ' <em>takes it</em>' : ''}</span>
        <div class="dc-dice">${[0, 1, 2].map((i) => die(dice ? dice[i] : null)).join('')}</div>
        <span class="dc-total">${dice ? sum(dice) : '–'}</span>
      </div>`;
    el.innerHTML = `<div class="tab-game dc">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Dice</span><span class="tab-meta">Three dice · first to ${TARGET} rounds</span><button class="tab-btn" data-new>New match</button></div>
      ${matchBar('dice')}
      <div class="dc-score">
        <div class="dc-card${rw >= TARGET ? ' win' : ''}"><b>You</b><span>${rw}</span></div>
        <div class="dc-card${ow >= TARGET ? ' win' : ''}"><b>${m.name}</b><span>${ow}</span></div>
      </div>
      <div class="dc-table">${row('you', 'You', you, !over && rw > 0 && !rolling && them !== null && sum(you) > sum(them))}${row('them', m.name, them, false)}</div>
      <div class="dc-msg${over ? ' over' : ''}">${over || msg || `Roll three dice against ${m.name}. Higher total takes the round.`}</div>
      <div class="dc-foot">
        ${over ? '<button class="tab-btn prim" data-new>Play again</button>' : `<button class="tab-btn prim dc-roll" data-roll ${rolling ? 'disabled' : ''}>${rolling ? 'Rolling…' : you && them ? 'Roll again' : 'Roll dice'}</button>`}
      </div>
      <div class="dc-help">Ties are rolled again. The first to ${TARGET} round wins takes the match and the stake.</div>
    </div>`;
  };

  const finish = (): void => {
    if (!alive) return;
    them = roll3();
    const a = sum(you), b = sum(them);
    if (a === b) msg = 'Tie. Roll again.';
    else if (a > b) { rw++; msg = 'You take the round.'; }
    else { ow++; msg = `${getMatch('dice').name} takes the round.`; }
    if (rw >= TARGET || ow >= TARGET) { over = overText(rw, ow, getMatch('dice').name); msg = over; }
    rolling = false;
    render();
  };

  const roll = (): void => {
    if (rolling || over) return;
    rolling = true; you = roll3(); them = null; msg = 'You roll…';
    render();
    played(1);
    window.clearTimeout(timer.id);
    timer.id = window.setTimeout(finish, 700);
  };

  const newMatch = (): void => {
    window.clearTimeout(timer.id);
    rolling = false; n++; you = null; them = null; rw = 0; ow = 0; over = ''; msg = '';
    render();
  };

  onMatchRedraw('dice', render);
  el.addEventListener('click', (e) => {
    if (!alive) return; // the body element is reused by the next screen
    if (matchClick(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-new],[data-roll]');
    if (!t) return;
    if (t.hasAttribute('data-back')) { alive = false; window.clearTimeout(timer.id); onBack(); return; }
    if (t.hasAttribute('data-new')) { newMatch(); return; }
    if (t.hasAttribute('data-roll')) { roll(); return; }
  });

  render();
}
