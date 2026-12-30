// Business ATM (installed from main.ts): buy an ATM for $1,200 from business capital in the business
// computer; it is installed on a free wall spot of the premises. Deposit or withdraw via atmWithdraw.ts.
import type { Game } from './game';
import { collides } from './worldkit';
import { placeAtmModel } from './atmModel';
import { pushLog } from './state';

const COST = 1200;

export function installBusinessAtm(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__businessAtmInstalled) return;
  g.__businessAtmInstalled = true;
  const fmt = (n: number): string => '$' + Number(n).toLocaleString('en-US');
  const bizFor = (id: string): any => g.state.businesses.find((x: any) => x.buildingId === id);

  const buy = (buildingId: string): { ok: boolean; msg: string } => {
    const biz = bizFor(buildingId);
    if (!biz) return { ok: false, msg: 'You do not run a business here.' };
    if (biz.atm?.bought) return { ok: false, msg: 'This business already has an ATM.' };
    if (biz.capital < COST) return { ok: false, msg: `The business account needs ${fmt(COST)} for an ATM.` };
    biz.capital -= COST;
    biz.atm = { bought: true, placed: false, x: null, z: null, rot: 0 };
    pushLog(g.state, `Bought an ATM for ${biz.name} (−${fmt(COST)}).`, 'money');
    try { g.saveAuto?.(); } catch { /* ignore */ }
    return { ok: true, msg: 'ATM bought. Go into the premises to install it.' };
  };

  const injectCard = (buildingId: string): void => {
    const biz = bizFor(buildingId); if (!biz) return;
    const root: HTMLElement | null = g.ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal-body') as HTMLElement | null;
    if (!body || body.querySelector('.biz-atm-card')) return;
    const atm = biz.atm ?? {};
    const card = document.createElement('div');
    card.className = 'card biz-atm-card'; card.style.marginTop = '10px';
    let status: string; let btn = '';
    if (!atm.bought) {
      status = `No ATM in this premises. An ATM lets customers and you take cash out or pay in. Cost: ${fmt(COST)} from business capital.`;
      btn = `<button class="btn sm primary" data-biz-atm="buy">Buy ATM — ${fmt(COST)}</button>`;
    } else if (!atm.placed) status = 'ATM bought. It will be installed the next time you enter the premises.';
    else status = 'ATM installed in the premises. Walk up to it to deposit or withdraw cash.';
    card.innerHTML = `<h4>Premises add-ons · ATM</h4><div class="kv"><span class="k">${status}</span><span class="v">${btn}</span></div><div class="hint">Business capital: ${fmt(biz.capital)}</div>`;
    body.appendChild(card);
    card.querySelector('[data-biz-atm="buy"]')?.addEventListener('click', () => {
      const res = buy(buildingId);
      g.ui.toast(res.msg, res.ok ? 'good' : 'bad');
      if (res.ok) g.ui.openBusinessComputer(buildingId);
    });
  };

  const origOpen = g.ui.openBusinessComputer.bind(g.ui);
  g.ui.openBusinessComputer = (buildingId: string): any => {
    const out = origOpen(buildingId);
    try { injectCard(buildingId); } catch (e) { console.warn('biz atm card', e); }
    return out;
  };

  let lastRt: any = null;
  const findSpot = (rt: any, saved: any): { x: number; z: number; rot: number } | null => {
    const bb = rt.bounds; let at: [number, number] | null = null;
    if (saved && typeof saved.x === 'number' && Math.abs(saved.x) < 8 && Math.abs(saved.z) < 6 && !collides(rt.colliders, saved.x, saved.z, 0.5)) at = [saved.x, saved.z];
    if (!at) {
      const zs = [2.4, 1.6, 0.8, 0, -0.8, -1.6, 3.0, 3.6, -2.4, -3.0];
      const cands: [number, number][] = [];
      for (const x of [bb.maxX - 0.55, bb.maxX - 0.8, bb.maxX - 1.05]) for (const z of zs) cands.push([x, z]);
      for (const x of [bb.minX + 0.55, bb.minX + 0.8, bb.minX + 1.05]) for (const z of zs) cands.push([x, z]);
      for (const [x, z] of cands) {
        if (Math.abs(x) > 8.4 || Math.abs(z) > bb.maxZ - 0.5) continue;
        if (collides(rt.colliders, x, z, 0.5)) continue;
        if (rt.interactables.some((it: any) => it.pos && Math.hypot(it.pos.x - x, it.pos.z - z) < 1.7)) continue;
        at = [x, z]; break;
      }
    }
    if (!at) return null;
    return { x: at[0], z: at[1], rot: at[0] > 0.2 ? -Math.PI / 2 : Math.PI / 2 };
  };

  const tick = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return; lastRt = rt; if (!rt) return;
    try {
      const biz = bizFor(rt.buildingId);
      if (!biz || !biz.atm?.bought) return;
      const at = findSpot(rt, biz.atm.placed ? biz.atm : null);
      if (!at) return;
      placeAtmModel(rt, at.x, at.z, at.rot, {
        id: 'nt:bizAtm', tag: 'ntBizAtm', label: 'Use your business ATM — deposit or withdraw cash',
        signSub: 'Cash in · cash out', signBg: '#1d3324', signFg: '#eafff0', shell: 0x3d4a3f, trim: 0x232a25,
        onUse: () => g.__atmWithdraw?.open('deposit'),
      });
      if (!biz.atm.placed || biz.atm.x !== at.x || biz.atm.z !== at.z) {
        biz.atm.placed = true; biz.atm.x = at.x; biz.atm.z = at.z; biz.atm.rot = at.rot;
        try { g.saveAuto?.(); } catch { /* ignore */ }
        g.ui.toast('Your ATM is installed in the premises.', 'good');
      }
    } catch (e) { console.warn('biz atm setup', e); }
  };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); tick(); };

  g.__businessAtm = { cost: COST, buy, get interior() { return lastRt; } };
}
