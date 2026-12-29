// Shuttered Commissary screen on the wall tablet. Outside 07:00-20:30 the steel shutter is down,
// so the tablet shows the goods with a pre-order list: order now, pay and collect at the window
// when it opens (the tablet collects the order when Commissary is opened during the day).
// The search bar still takes the hidden cheat codes, and filters the goods for anything else.
// The pre-order lives in the character's save (state.flags.tablet.preorder, see tabletSave.ts).
import type { Game } from './game';
import { COMMISSARY, COMMISSARY_BY_ID, COMMISSARY_DEPTS, effectText } from './commissary';
import { tabletCommit, tabletData } from './tabletSave';
import './tabletShop.css';

let gameRef: Game | null = null;
/** Keep the running game so the screen can show the goods already in the cell. */
export function bindShop(g: Game): void { gameRef = g; }

export interface PreItem { id: string; qty: number; }
export interface ShopOpts { note: string; onCode: (raw: string) => string | null; }

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const DEPT: Record<string, string> = Object.fromEntries(COMMISSARY_DEPTS.map((d) => [d.id, d.name]));
const DEFAULT_NOTE = 'The steel shutter is down. Cheat codes typed here still work. Pre-order now and pay at the window when it opens.';
const kindOf = (id: string): string => id.slice(0, Math.max(0, id.indexOf(':')));
const itemOf = (id: string): string => id.slice(id.indexOf(':') + 1);
const maxQty = (id: string): number => (COMMISSARY_BY_ID[itemOf(id)]?.keep ? 1 : 5);

/** One usable pre-order line, or null when the id is not a commissary good of that kind. */
function cleanItem(raw: unknown): PreItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const x = raw as { id?: unknown; qty?: unknown };
  if (typeof x.id !== 'string' || typeof x.qty !== 'number' || !(x.qty > 0)) return null;
  const c = COMMISSARY_BY_ID[itemOf(x.id)]; if (!c) return null;
  if (kindOf(x.id) !== (c.keep ? 'keep' : 'item')) return null;
  return { id: x.id, qty: Math.min(maxQty(x.id), Math.floor(x.qty)) };
}

/** The pre-orders saved for this character (id is 'keep:<item>' or 'item:<item>'). */
export function getPreorder(): PreItem[] {
  const t = tabletData(); const p = t.preorder as { items?: unknown } | undefined;
  const list = p && Array.isArray(p.items) ? p.items : [];
  const out: PreItem[] = []; const seen = new Set<string>();
  for (const raw of list) {
    const it = cleanItem(raw); if (!it || it.qty <= 0 || seen.has(it.id)) continue;
    seen.add(it.id); out.push(it);
  }
  return out;
}

/** Store the pre-order for this character. Empty lists remove the order. */
export function setPreorder(items: PreItem[]): void {
  const t = tabletData();
  const clean: PreItem[] = []; const seen = new Set<string>();
  for (const raw of items) {
    const it = cleanItem(raw); if (!it || it.qty <= 0 || seen.has(it.id)) continue;
    seen.add(it.id); clean.push(it);
  }
  if (clean.length) t.preorder = { items: clean }; else delete t.preorder;
  tabletCommit();
}

function addToOrder(id: string, delta: number): void {
  const items = getPreorder(); const found = items.find((x) => x.id === id);
  if (found) found.qty = Math.min(maxQty(id), Math.max(0, found.qty + delta));
  else if (delta > 0) items.push({ id, qty: 1 });
  setPreorder(items);
}

function priceOf(id: string): number { return COMMISSARY_BY_ID[itemOf(id)]?.price ?? 0; }
function nameOf(id: string): string { return COMMISSARY_BY_ID[itemOf(id)]?.name ?? id; }

/**
 * The Commissary app while the window is shut. `el` is the tablet's `.tab-body`; `onBack` returns to
 * the home screen. `opts.onCode` gets every non-empty search text first; when it returns text (a
 * cheat code ran), the caller redraws the tablet with the result as `opts.note`.
 */
export function mountShutter(el: HTMLElement, onBack: () => void, opts: ShopOpts): void {
  let alive = true;
  let filter = '';
  const note = opts.note ? opts.note : DEFAULT_NOTE;

  const cartHtml = (): string => {
    const items = getPreorder();
    const total = items.reduce((sum, x) => sum + priceOf(x.id) * x.qty, 0);
    const lines = items.map((x) => `<div class="tshop-line">
        <span class="tshop-lname">${esc(nameOf(x.id))}</span>
        <span class="tshop-qty"><button class="tab-btn tshop-mini" data-less="${esc(x.id)}" aria-label="One less">−</button><b>${x.qty}</b><button class="tab-btn tshop-mini" data-more="${esc(x.id)}" aria-label="One more"${x.qty >= maxQty(x.id) ? ' disabled' : ''}>+</button></span>
        <span class="tshop-lp">$${priceOf(x.id) * x.qty}</span>
        <button class="tab-btn tshop-mini" data-drop="${esc(x.id)}" aria-label="Remove ${esc(nameOf(x.id))}">×</button>
      </div>`).join('');
    return `<div class="tshop-cart-h"><b>Pre-order</b><span>${items.length ? 'Total $' + total : 'Nothing on order'}</span></div>
      ${items.length ? lines : '<div class="tshop-empty">Nothing on order. Order now and pay at the window.</div>'}
      <div class="tshop-cart-hint">Pay and collect at the window when it opens. Open Commissary from the tablet during the day to collect.</div>`;
  };

  const listHtml = (): string => {
    const g = gameRef;
    const owned = g && Array.isArray(g.state.player.prison.goods) ? g.state.player.prison.goods : [];
    const onOrder = new Map(getPreorder().map((x) => [x.id, x.qty]));
    const q = filter.trim().toLowerCase();
    const rows = COMMISSARY.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.desc} ${DEPT[c.dept] ?? ''} ${c.dept}`.toLowerCase().includes(q);
    }).map((c) => {
      const id = (c.keep ? 'keep:' : 'item:') + c.id;
      const mine = !!c.keep && owned.includes(c.id);
      const have = onOrder.get(id) ?? 0;
      const meta = [DEPT[c.dept] ?? '', '$' + c.price, c.keep ? `Cell comfort +${c.comfort ?? 0}` : effectText(c.effect), mine ? 'In your cell' : ''].filter(Boolean).join(' · ');
      const on = have > 0 ? `<span class="tshop-on"> · ×${have} on order</span>` : '';
      const btn = mine
        ? '<button class="tab-btn" disabled>In your cell</button>'
        : `<button class="tab-btn" data-order="${esc(id)}"${have >= maxQty(id) ? ' disabled' : ''}>${have >= maxQty(id) ? `On order ×${have}` : 'Order'}</button>`;
      return `<div class="tshop-item"><div class="tshop-info"><b>${esc(c.name)}</b><small>${esc(meta)}${on}</small></div>${btn}</div>`;
    }).join('');
    return rows || `<div class="tshop-empty-row">Nothing on the shelves matches “${esc(filter.trim())}”.</div>`;
  };

  el.scrollTop = 0;
  el.innerHTML = `<div class="tab-game tshop">
      <div class="tab-bar"><button class="tab-btn" data-back>‹ Tablet</button><span class="tab-ttl">Commissary</span><span class="tab-meta">Shuttered · 07:00 to 20:30</span></div>
      <div class="tshop-search"><input type="search" data-tab-code placeholder="Search the commissary…" aria-label="Search the commissary" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="tshop-note">${esc(note)}</div></div>
      <div class="tshop-cart" data-tshop-cart>${cartHtml()}</div>
      <div class="tshop-list" data-tshop-list>${listHtml()}</div>
      <div class="tshop-box"><b>The window is closed</b><p>A hand-painted sign gives the hours: <strong>07:00 to 20:30</strong>. A board beside it reads: <em>No tobacco. Count your change at the window.</em></p></div>
    </div>`;

  const screen = el.querySelector<HTMLElement>('.tshop');
  const cartEl = el.querySelector<HTMLElement>('[data-tshop-cart]');
  const listEl = el.querySelector<HTMLElement>('[data-tshop-list]');
  const input = el.querySelector<HTMLInputElement>('[data-tab-code]');
  /** True while this screen is the one on show (a redraw or the home screen replaces it). */
  const mine = (): boolean => alive && !!screen && screen.isConnected && el.querySelector('.tshop') === screen;

  const refresh = (): void => {
    if (!mine()) return;
    if (cartEl) cartEl.innerHTML = cartHtml();
    if (listEl) listEl.innerHTML = listHtml();
  };

  el.addEventListener('click', (e) => {
    if (!mine()) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-back],[data-order],[data-less],[data-more],[data-drop]');
    if (!t) return;
    if (t.hasAttribute('data-back')) { alive = false; onBack(); return; }
    if (t.hasAttribute('data-order')) { addToOrder(t.dataset.order!, 1); refresh(); return; }
    if (t.hasAttribute('data-more')) { addToOrder(t.dataset.more!, 1); refresh(); return; }
    if (t.hasAttribute('data-less')) { addToOrder(t.dataset.less!, -1); refresh(); return; }
    if (t.hasAttribute('data-drop')) { const id = t.dataset.drop!; setPreorder(getPreorder().filter((x) => x.id !== id)); refresh(); }
  });

  if (input) {
    input.addEventListener('keydown', (e) => {
      if (!mine()) return;
      e.stopPropagation();
      if (e.key === 'Escape') { input.value = ''; filter = ''; refresh(); e.preventDefault(); }
    });
    input.addEventListener('input', () => {
      if (!mine()) return;
      const raw = input.value;
      if (raw.trim()) {
        // A cheat code runs first; the caller redraws the tablet with the result as the note.
        const res = opts.onCode(raw);
        if (res !== null) return;
      }
      filter = raw;
      refresh(); // only the cart and the list are redrawn, so the search box keeps focus
    });
    if (opts.note) window.setTimeout(() => { if (mine()) input.focus(); }, 60);
  }
}
