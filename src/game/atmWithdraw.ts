// ATM overlay (installed from main.ts): one panel for bank and business ATMs — deposit or withdraw,
// exact amount field, quick amounts and an "All" button.
import type { Game } from './game';

export function installAtmWithdraw(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__atmWithdrawInstalled) return;
  g.__atmWithdrawInstalled = true;

  const money = (n: number): string => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

  const open = (start: 'deposit' | 'withdraw' = 'deposit', note = ''): void => {
    const ui = g.ui;
    const p = g.state.player;
    const mode = start;
    const other = mode === 'deposit' ? 'withdraw' : 'deposit';
    const max = Math.max(0, Math.floor(mode === 'deposit' ? p.cash : p.bank));
    const hint = note || (mode === 'deposit' ? 'Deposits are instant and free.' : 'Withdrawals are instant and free. You can take up to your bank balance.');
    const html = `<p>${mode === 'deposit' ? 'Put cash into your bank account.' : 'Take cash out of your bank account.'}</p>` +
      `<div class="stat-grid"><div class="stat"><span class="sl">Cash on hand</span><span class="sv">${money(p.cash)}</span></div>` +
      `<div class="stat"><span class="sl">Bank balance</span><span class="sv">${money(p.bank)}</span></div></div>` +
      `<div class="inline-row" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="number" id="atm-amount" min="1" step="1" inputmode="numeric" placeholder="Exact amount" style="flex:1;min-width:120px" />` +
      `<button class="btn primary" id="atm-go" data-atm-go="1">${mode === 'deposit' ? 'Deposit' : 'Withdraw'}</button></div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px"><button class="btn sm" data-atm-amt="50">$50</button><button class="btn sm" data-atm-amt="100">$100</button><button class="btn sm" data-atm-amt="500">$500</button><button class="btn sm" data-atm-amt="1000">$1,000</button>` +
      `<button class="btn sm" data-atm-amt="all">All (${money(max)})</button></div>` +
      `<div style="display:flex;gap:6px;margin-top:10px"><button class="btn sm" data-atm-mode="${other}">Switch to ${other === 'deposit' ? 'deposit' : 'withdraw'}</button><button class="btn sm" data-atm-close="1">Step away</button></div>` +
      `<div class="hint" id="atm-note" style="margin-top:8px">${esc(hint)}</div>`;
    ui.modalShell('First Ledger · ATM', 'Cash machine', html, {});
    const root: HTMLElement = ui.modalRoot;
    const inp = root.querySelector('#atm-amount') as HTMLInputElement | null;
    const say = (t: string): void => { const el = root.querySelector('#atm-note'); if (el) el.textContent = t; };
    const go = async (): Promise<void> => {
      const amount = Math.floor(Number(inp?.value ?? 0));
      if (!Number.isFinite(amount) || amount < 1) { say('Enter an amount of $1 or more.'); inp?.focus(); return; }
      if (mode === 'deposit' && amount > p.cash) { say('You do not have that much cash on you.'); return; }
      if (mode === 'withdraw' && amount > p.bank) { say('Your bank balance is too low for that.'); return; }
      const res = await g.bankAction(mode, amount);
      if (!res?.ok) { say(res?.msg ?? 'The machine refuses.'); return; }
      g.ui.toast(mode === 'deposit' ? `Deposited $${amount.toLocaleString('en-US')}.` : `Withdrew $${amount.toLocaleString('en-US')}.`, 'money');
      open(mode, mode === 'deposit' ? `Deposited $${amount.toLocaleString('en-US')}.` : `Withdrew $${amount.toLocaleString('en-US')}.`);
    };
    const run = (fn: () => void): void => { try { fn(); } catch (e) { console.warn('atm', e); } };
    root.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement | null; if (!t || !t.closest) return;
      const goBtn = t.closest('[data-atm-go]');
      if (goBtn) { run(() => { void go(); }); return; }
      const amtBtn = t.closest('[data-atm-amt]') as HTMLElement | null;
      if (amtBtn) {
        const v = amtBtn.dataset.atmAmt ?? '';
        if (inp) { inp.value = String(v === 'all' ? max : Math.min(max, Number(v) || 0)); inp.focus(); }
        return;
      }
      const modeBtn = t.closest('[data-atm-mode]') as HTMLElement | null;
      if (modeBtn) { open((modeBtn.dataset.atmMode as 'deposit' | 'withdraw') || 'deposit', ''); return; }
      if (t.closest('[data-atm-close]')) g.ui.closeModal();
    });
    root.addEventListener('keydown', (ev) => {
      if ((ev as KeyboardEvent).key === 'Enter' && (ev.target as HTMLElement | null) === inp) { ev.preventDefault(); run(() => { void go(); }); }
    });
    window.setTimeout(() => inp?.focus(), 30);
  };

  // Patch the bank ATM (bankAtm.ts) and the business ATM (businessAtm.ts) as soon as an interior loads.
  let lastRt: any = null;
  const patch = (): void => {
    const rt = g.worldMode === 'interior' ? g.interior : null;
    if (rt === lastRt) return;
    lastRt = rt; if (!rt) return;
    for (const it of rt.interactables || []) {
      if (it.id === 'nt:atm' || it.tag === 'ntAtm') {
        it.label = 'Use the ATM — deposit or withdraw cash';
        it.action = () => open('deposit');
      }
    }
  };
  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); patch(); };

  g.__atmWithdraw = { open, get interior() { return lastRt; } };
  g.__atm = g.__atmWithdraw;
}
