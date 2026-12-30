// Show the WICKED certificates and law degree on the Identity and Career screens.
// The WICKED code (cheatWicked.ts) stores the list in state.flags.wickedCerts. This overlay adds a
// "Certificates on file" card to the Identity screen and to the Career panel while that list exists.
import type { Game } from './game';

export function installCheatCerts(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__cheatCertsInstalled) return;
  g.__cheatCertsInstalled = true;
  const ui = g.ui;

  const wrap = (name: 'openIdentity' | 'openCareerPanel', anchor: string): void => {
    const orig: ((...args: any[]) => void) | null = typeof ui[name] === 'function' ? ui[name].bind(ui) : null;
    if (!orig) return;
    ui[name] = (...args: any[]): void => {
      orig(...args);
      try { addCertsCard(g, anchor); } catch (e) { console.warn('cheatCerts card', e); }
    };
  };
  wrap('openIdentity', '.form-grid');
  wrap('openCareerPanel', '.stat-grid');
}

const esc = (s: string): string => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** Add the certificate list to the open modal, right after the anchor element (or at the end). */
function addCertsCard(g: any, anchor: string): void {
  const certs = g.state.flags?.wickedCerts;
  if (!Array.isArray(certs) || !certs.length) return;
  const root = g.ui.modalRoot as HTMLElement | undefined; if (!root) return;
  if (root.querySelector('.wicked-certs')) return;
  const body = root.querySelector('.modal .modal-body') as HTMLElement | null; if (!body) return;
  const card = document.createElement('div');
  card.className = 'card wicked-certs';
  const rows = certs.map((name: string) => {
    const degree = /^law degree/i.test(name); const bar = /^bar\b/i.test(name);
    const status = degree ? 'Law degree · on file' : bar ? 'Admitted · on file' : 'On file';
    return `<div class="kv"><span class="k">${degree ? '<span class="amber">' : ''}${esc(name)}${degree ? '</span>' : ''}</span>`
      + `<span class="v">${status}</span></div>`;
  }).join('');
  card.innerHTML = '<h4>Certificates &amp; qualifications</h4>' + rows
    + '<div class="hint" style="margin-top:8px">Your law degree and certificates are on file. Every employer in the city accepts them, and every job is open to you.</div>';
  const at = body.querySelector(anchor);
  if (at && at.parentElement === body) body.insertBefore(card, at.nextSibling); else body.appendChild(card);
}
