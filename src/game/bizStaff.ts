// Staff positions and General Manager appointment in the business computer (installed from main.ts).
// Adds a position picker (Cashier, Stocker, Cleaner, General Manager) to every person on the payroll,
// and a General Manager card. The daily effects run in bizGm.ts.
import type { Game } from './game';

export const BIZ_ROLES: [string, string][] = [['', 'No position'], ['cashier', 'Cashier'], ['stocker', 'Stocker'], ['cleaner', 'Cleaner'], ['gm', 'General Manager']];

export function installBizStaff(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__bizStaffInstalled) return;
  g.__bizStaffInstalled = true;
  const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  const bizFor = (id: string): any => g.state.businesses.find((x: any) => x.buildingId === id);

  const setRole = (biz: any, empId: string, role: string): void => {
    const e = biz.employees.find((x: any) => x.id === empId); if (!e) return;
    const prev = e.role || ''; if (prev === role) return;
    const unGm = (o: any): void => { o.role = undefined; if (typeof o.baseWage === 'number') { o.wage = o.baseWage; delete o.baseWage; } };
    if (prev === 'gm') unGm(e);
    if (role === 'gm') {
      for (const o of biz.employees) if (o.role === 'gm' && o.id !== e.id) unGm(o);
      if (typeof e.baseWage !== 'number') e.baseWage = e.wage;
      e.wage = Math.round((e.wage * 1.15) / 2) * 2;
    }
    e.role = role || undefined;
    const label = BIZ_ROLES.find((r) => r[0] === role)?.[1] ?? 'no position';
    g.ui.toast(`${e.name}: ${label}${role === 'gm' ? ` — pay $${e.wage}/day` : ''}.`, 'info');
    try { g.saveAuto?.(); } catch { /* ignore */ }
    g.ui.openBusinessComputer(biz.buildingId);
  };

  const inject = (buildingId: string): void => {
    const biz = bizFor(buildingId); if (!biz) return;
    const root: HTMLElement | null = g.ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal-body') as HTMLElement | null; if (!body) return;
    if (!body.dataset.rolesDone) {
      body.dataset.rolesDone = '1';
      body.querySelectorAll<HTMLInputElement>('input[data-wage-for]').forEach((inp) => {
        const empId = inp.dataset.wageFor ?? ''; const e = biz.employees.find((x: any) => x.id === empId); if (!e) return;
        const actions = inp.closest('.staff-actions'); if (!actions || actions.querySelector('[data-role-for]')) return;
        const sel = document.createElement('select');
        sel.dataset.roleFor = empId; sel.title = 'Position'; sel.style.cssText = 'padding:6px 8px;font-size:12px;';
        for (const [v, l] of BIZ_ROLES) { const o = document.createElement('option'); o.value = v; o.textContent = l; sel.appendChild(o); }
        sel.value = e.role || '';
        actions.insertBefore(sel, actions.firstChild);
        sel.addEventListener('change', () => setRole(biz, empId, sel.value));
      });
    }
    if (!body.querySelector('.gm-card')) {
      const card = document.createElement('div'); card.className = 'card gm-card'; card.style.marginTop = '10px';
      const gm = biz.employees.find((e: any) => e.role === 'gm');
      const opts = ['<option value="">No General Manager</option>'].concat(biz.employees.map((e: any) => `<option value="${esc(e.id)}"${gm && gm.id === e.id ? ' selected' : ''}>${esc(e.name)}</option>`)).join('');
      card.innerHTML = `<h4>General Manager</h4><div class="hint">The General Manager runs the business while you are away: restocks low shelves, fixes a price that drives customers away, and hires when the floor is short-staffed.</div>` +
        (biz.employees.length ? `<div class="inline-row" style="display:flex;gap:8px;align-items:center;margin-top:6px"><select data-gm-pick style="min-width:200px">${opts}</select><button class="btn sm primary" data-gm-set>Appoint</button></div>` : '<div class="hint">Hire someone first, then appoint them here.</div>') +
        `<div class="hint">${gm ? `${esc(gm.name)} runs the business. The manager is paid 15% above their normal wage.` : 'No one runs the business while you are away.'} Positions pay daily bonuses: Cashier +3% of a day's sales each (up to 2); Stocker +0.6 quality each (up to 2); Cleaner +0.8 reputation each (up to 2).</div>`;
      body.appendChild(card);
      const btn = card.querySelector('[data-gm-set]') as HTMLElement | null;
      if (btn) btn.addEventListener('click', () => {
        const sel = card.querySelector('[data-gm-pick]') as HTMLSelectElement | null;
        const id = sel?.value || '';
        if (!id) { const cur = biz.employees.find((e: any) => e.role === 'gm'); if (cur) setRole(biz, cur.id, ''); return; }
        setRole(biz, id, 'gm');
      });
    }
  };

  const origOpen = g.ui.openBusinessComputer.bind(g.ui);
  g.ui.openBusinessComputer = (buildingId: string): any => {
    const out = origOpen(buildingId);
    try { inject(buildingId); } catch (e) { console.warn('biz staff inject', e); }
    return out;
  };
  g.__bizStaff = { roles: BIZ_ROLES, setRole };
}
