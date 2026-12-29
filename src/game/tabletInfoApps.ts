// Wall tablet info apps, part two: Trust account (money, things kept in the cell, recent account
// activity) and Schedule (hours, count, lockdown, lights out, tablet status). Read-only.
import { COMMISSARY_BY_ID, COMMISSARY_OPEN_FROM, COMMISSARY_OPEN_TO, comfortOf, comfortRelief, commissaryOpen } from './commissary';
import { formatTime, periodOfDay } from './state';
import { lightsOut, lostReason } from './tabletLife';
import { infoGame } from './tabletInfo';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (n: number): string => '$' + (Number.isFinite(n) ? n : 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Absolute minute to "Day N · HH:MM". absMinute(state) is day * 1440 + minutes (day starts at 1). */
function dayTime(abs: number): string { const a = Math.max(0, Math.floor(abs)); return `Day ${Math.floor(a / 1440)} · ${formatTime(a % 1440)}`; }

// ── Trust account ───────────────────────────────────────────────────────
/** Trust account on the tablet. `onBack` returns to the tablet home screen. */
export function mountLedger(el: HTMLElement, onBack: () => void): void {
  let alive = true;

  const render = (): void => {
    const g = infoGame(); if (!alive || !g) return;
    const s = g.state; const p = s.player; const pr = p.prison;
    const goods = Array.isArray(pr.goods) ? pr.goods : [];
    const comfort = comfortOf(goods); const relief = comfortRelief(comfort);
    const goodsHtml = goods.length
      ? `<ul class="led-goods">${goods.map((id) => `<li><span>${esc(COMMISSARY_BY_ID[id]?.name ?? id)}</span><em>comfort +${COMMISSARY_BY_ID[id]?.comfort ?? 0}</em></li>`).join('')}</ul><div class="info-hint">Cell comfort ${comfort}. It eases stress by ${relief} a day (max 8).</div>`
      : '<div class="info-empty">Your cell is bare.</div>';
    const log = (s.log ?? []).filter((e) => e.kind === 'money').slice(-10).reverse();
    const logHtml = log.length
      ? `<ul class="led-log">${log.map((e) => `<li><span class="led-when">Day ${e.day} · ${formatTime(e.minutes)}</span><span class="led-what">${esc(e.text)}</span></li>`).join('')}</ul>`
      : '<div class="info-empty">No account activity yet.</div>';
    el.scrollTop = 0;
    el.innerHTML = `<div class="tab-game tm-led"><div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Trust account</span><span class="tab-meta">Day ${s.time.day} · ${formatTime(s.time.minutes)}</span></div><div class="led-wrap">
      <section class="led-card"><h3 class="info-h">Account</h3>
        <div class="info-row"><span>Prison account</span><b class="led-money">${money(p.cash)}</b></div>
        <div class="info-row"><span>Bank</span><b>${money(p.bank)}</b></div>
        <div class="info-row"><span>Debt</span><b>${money(p.debt)}</b></div>
        <div class="info-row"><span>Credit</span><b>${Math.round(p.credit)}</b></div>
        <div class="info-hint">The commissary takes payment from the prison account.</div>
      </section>
      <section class="led-card"><h3 class="info-h">Your things in the cell</h3>${goodsHtml}</section>
      <section class="led-card led-wide"><h3 class="info-h">Recent account activity</h3>${logHtml}</section>
    </div></div>`;
  };

  el.addEventListener('click', (e) => {
    if (!alive) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back]'); if (!t) return;
    if (!t.closest('.tm-led')) return;
    alive = false; onBack();
  });

  render();
}

// ── Schedule ────────────────────────────────────────────────────────────
/** Schedule and block status on the tablet. `onBack` returns to the tablet home screen. */
export function mountSchedule(el: HTMLElement, onBack: () => void): void {
  let alive = true;

  const render = (): void => {
    const g = infoGame(); if (!alive || !g) return;
    const s = g.state; const p = s.player; const pr = p.prison; const now = s.time;
    const abs = now.day * 1440 + now.minutes; // same as absMinute(state)
    const ai = s.expansion?.prisonAi;
    const rows: { k: string; v: string; d: string; flag?: string }[] = [];

    rows.push({ k: 'Now', v: `Day ${now.day} · ${formatTime(now.minutes)}`, d: `${periodOfDay(now.minutes)} · weather: ${now.weather}` });

    const open = commissaryOpen(now.minutes);
    rows.push(open
      ? { k: 'Commissary', v: 'Open now', d: `Staffed until ${formatTime(COMMISSARY_OPEN_TO)}. The window is on the block.`, flag: 'on' }
      : { k: 'Commissary', v: 'Shut', d: now.minutes < COMMISSARY_OPEN_FROM ? `Opens at ${formatTime(COMMISSARY_OPEN_FROM)}. The tablet can take a pre-order.` : `Opens tomorrow at ${formatTime(COMMISSARY_OPEN_FROM)}. The tablet can take a pre-order.`, flag: 'off' });

    rows.push(p.jobTitle && p.jobTitle !== 'Unemployed'
      ? { k: 'Work detail', v: p.jobTitle, d: 'Report for your shift on time. Missed shifts go in your file.' }
      : { k: 'Work detail', v: 'None', d: 'No work assignment. Ask the work office.' });

    if (ai?.count) rows.push({ k: 'Count', v: ai.count.kind === 'search' ? 'Search in progress' : ai.count.kind === 'check' ? 'Check in progress' : 'Count is running', d: 'Stand at your bunk until it ends.', flag: 'busy' });
    else if (ai && ai.nextCountAt > abs) rows.push({ k: 'Count', v: dayTime(ai.nextCountAt), d: 'Next count. Be at your bunk.' });
    else rows.push({ k: 'Count', v: 'None due', d: 'No count is scheduled yet.' });

    rows.push(ai && ai.lockdownUntil > abs
      ? { k: 'Lockdown', v: 'Lockdown', d: `Until ${dayTime(ai.lockdownUntil)}. The block is shut.`, flag: 'busy' }
      : { k: 'Lockdown', v: 'None', d: 'The block is open.' });

    rows.push(pr.solitaryUntil > abs
      ? { k: 'Solitary', v: 'In the hole', d: `Until ${dayTime(pr.solitaryUntil)}.`, flag: 'busy' }
      : { k: 'Solitary', v: 'No', d: 'You are not in solitary.' });

    rows.push({ k: 'Lights out', v: lightsOut() ? 'Lights are out' : 'Lights are on', d: '22:00 to 06:00. Using the wall tablet after lights out is a write-up if a guard sees the screen.', flag: lightsOut() ? 'off' : undefined });

    const lost = lostReason();
    rows.push(lost
      ? { k: 'Wall tablet', v: 'Confiscated today', d: `${lost} It is back on your wall tomorrow.`, flag: 'off' }
      : { k: 'Wall tablet', v: 'On your wall', d: 'Games in progress are kept for this character.' });

    el.scrollTop = 0;
    el.innerHTML = `<div class="tab-game tm-sch"><div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Schedule</span><span class="tab-meta">Cell Block A</span></div><div class="sch-wrap">${rows.map((r) => `<div class="sch-row"><span class="sch-k">${esc(r.k)}</span><span class="sch-v${r.flag ? ' ' + r.flag : ''}">${esc(r.v)}</span><span class="sch-d">${esc(r.d)}</span></div>`).join('')}</div></div>`;
  };

  el.addEventListener('click', (e) => {
    if (!alive) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back]'); if (!t) return;
    if (!t.closest('.tm-sch')) return;
    alive = false; onBack();
  });

  render();
}
