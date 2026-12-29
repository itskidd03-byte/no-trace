// Wall tablet "useful" apps: Mail (letters for this character), Trust account (money, things kept in
// the cell, recent account activity) and Schedule (hours, count, lockdown, lights out, tablet).
import type { Game } from './game';
import { COMMISSARY_BY_ID, COMMISSARY_OPEN_FROM, COMMISSARY_OPEN_TO } from './commissary';
import { formatTime } from './state';
import { tabletCommit, tabletData } from './tabletSave';
import './tabletInfo.css';

let gameRef: Game | null = null;

/** Give the info apps the running game (tablet.ts calls it once). */
export function bindInfo(g: Game): void { gameRef = g; }
/** The running game, for the Trust account and Schedule screens in tabletInfoApps.ts. */
export function infoGame(): Game | null { return gameRef; }

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: number): string => '$' + (Number.isFinite(n) ? n : 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Absolute minute to "Day N · HH:MM". absMinute(state) is day * 1440 + minutes (day starts at 1). */
function dayTime(abs: number): string { const a = Math.max(0, Math.floor(abs)); return `Day ${Math.floor(a / 1440)} · ${formatTime(a % 1440)}`; }

// ── Mail ────────────────────────────────────────────────────────────────
export interface Letter { id: string; from: string; subject: string; day: number; lines: string[]; }

/** The letters in this character's inbox, built from the current state. */
export function letters(g: Game): Letter[] {
  const s = g.state; const p = s.player; const pr = p.prison; const day = s.time.day;
  const full = `${p.intakeFirst ?? ''} ${p.intakeLast ?? ''}`.trim() || 'Inmate';
  const seed = Math.abs(Math.floor(s.seed ?? 0)) % 3;
  const served = pr.servedDays ?? 0;
  const family: string[][] = [
    ['We got your first letter from Blackridge. We read it twice.', 'The visiting list form is filled in, with your name on it. The office takes a few days to approve it.', 'Keep your head down in there. We are not going anywhere.'],
    ['Your last letter took eleven days to reach us. We do not mind the wait.', 'We put money on the books on the first of the month, as much as we could spare.', 'Write when you can. Even a few lines is enough.'],
    ['The neighbours ask questions. We tell them you are away for work.', 'Enclosed is a photograph. Keep it where the guards cannot see it.', 'Stay out of trouble. Come home to us somehow.'],
  ];
  const goods = (Array.isArray(pr.goods) ? pr.goods : []).map((id) => COMMISSARY_BY_ID[id]?.name).filter(Boolean) as string[];
  const job = p.jobTitle && p.jobTitle !== 'Unemployed'
    ? [`Work assignment: ${p.jobTitle}.`, 'Report to your post on time. Missed shifts are noted in your file.']
    : ['No work assignment is on file for you.', 'Ask the work office on the block about open details. They keep a list.'];
  return [
    { id: 'family', from: `The ${p.intakeLast || 'family'} family`, subject: 'On the visiting list', day, lines: family[seed] },
    { id: 'legal', from: 'Public Defender — Appeals Unit', subject: 'Your appeal', day, lines: [
      `Dear ${full},`,
      'Your case is open on appeal. The sentence is life without parole. An appeal does not change that unless a court says so.',
      `You have served ${served} day${served === 1 ? '' : 's'} at Blackridge. We will write again when there is news.`,
    ] },
    { id: 'work', from: 'Work Assignment Office', subject: 'Work detail', day, lines: job },
    { id: 'commissary', from: 'Commissary', subject: 'Window hours', day, lines: [
      `The window is staffed ${formatTime(COMMISSARY_OPEN_FROM)} to ${formatTime(COMMISSARY_OPEN_TO)} every day.`,
      'No tobacco is sold. Count your change at the window.',
      goods.length ? `Your things in the cell: ${goods.join(', ')}.` : 'You have nothing kept in your cell yet.',
    ] },
    { id: 'records', from: 'Records Office', subject: 'Sentence summary', day, lines: [
      `Inmate: ${full}.`,
      `Sentence: life without parole. Days served: ${served}.`,
      `Infractions on file: ${pr.infractions ?? 0}.`,
      'This letter is for information only. Keep it in your cell.',
    ] },
  ];
}

function readIds(): string[] {
  if (!gameRef) return [];
  const t = tabletData();
  if (!Array.isArray(t.mailRead)) t.mailRead = [];
  return t.mailRead as string[];
}

/** How many letters this character has not opened yet (for the home screen badge). */
export function mailUnread(): number {
  if (!gameRef) return 0;
  try { const ids = readIds(); return letters(gameRef).filter((l) => !ids.includes(l.id)).length; } catch { return 0; }
}

/** Mail inbox on the tablet. `onBack` returns to the tablet home screen. */
export function mountMail(el: HTMLElement, onBack: () => void): void {
  let alive = true; let open: string | null = null;

  const render = (): void => {
    if (!alive || !gameRef) return;
    const ls = letters(gameRef); const ids = readIds();
    const unread = ls.filter((l) => !ids.includes(l.id)).length;
    el.scrollTop = 0;
    const cur = open ? ls.find((x) => x.id === open) : undefined;
    if (cur) {
      el.innerHTML = `<div class="tab-game tm-mail"><div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Mail</span><span class="tab-meta">${ls.length} letters · ${unread} unread</span><button class="tab-btn" data-list>Back to letters</button></div><article class="mail-read"><div class="mail-kicker">${esc(cur.from)} · Day ${cur.day}</div><h2 class="mail-subj">${esc(cur.subject)}</h2>${cur.lines.map((t) => `<p>${esc(t)}</p>`).join('')}</article></div>`;
      return;
    }
    open = null;
    el.innerHTML = `<div class="tab-game tm-mail"><div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Mail</span><span class="tab-meta">${ls.length} letters · ${unread} unread</span></div><div class="mail-list">${ls.map((l) => {
      const read = ids.includes(l.id);
      return `<button class="mail-item${read ? '' : ' unread'}" data-letter="${l.id}"><span class="mail-from">${esc(l.from)}</span><span class="mail-sbj">${esc(l.subject)}</span><span class="mail-day">Day ${l.day}${read ? '' : ' <span class="mail-new">NEW</span>'}</span></button>`;
    }).join('')}</div><div class="info-hint">Opening a letter marks it as read for this character.</div></div>`;
  };

  el.addEventListener('click', (e) => {
    if (!alive) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-list],[data-letter]'); if (!t) return;
    if (!t.closest('.tm-mail')) return; // a click in another tablet screen
    if (t.hasAttribute('data-back')) { alive = false; onBack(); return; }
    if (t.hasAttribute('data-list')) { open = null; render(); return; }
    const id = t.dataset.letter; if (!id) return;
    open = id;
    const ids = readIds();
    if (!ids.includes(id)) { ids.push(id); tabletCommit(); }
    render();
  });

  render();
}

// Trust account and Schedule live in tabletInfoApps.ts (kept small for commits).
export { mountLedger, mountSchedule } from './tabletInfoApps';
