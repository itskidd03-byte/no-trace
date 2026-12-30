// Map screen: "Shops, dealers & armories" section for the Northgate Row stores (installed from main.ts).
// Each new store has its own row, with a "Pin on map" button that places a map marker at the shop.
import type { Game } from './game';
import { NEW_STORES } from './newStores';

const LABEL: Record<string, string> = { clothing: 'Clothing store', dealership: 'Car dealership', armory: 'Gun store' };

export function installStoreMap(game: Game): void {
  const g = game as any;
  if (!g || !g.ui || g.__storeMapInstalled) return;
  g.__storeMapInstalled = true;
  const esc = (t: string): string => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
  const rowEnd = 'style="display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap"';

  const inject = (): void => {
    let info: any;
    try { info = g.getMapInfo(); } catch { return; }
    if (!info || info.mode !== 'city') return;
    const root: HTMLElement | null = g.ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal-body') as HTMLElement | null; if (!body || body.querySelector('.store-map')) return;
    const rows = NEW_STORES.map((b) =>
      `<div class="kv"><span class="k">${esc(b.name)} <span class="muted">· ${esc(LABEL[b.storeKind] ?? b.storeKind)} · ${esc(b.district || '')}</span></span>` +
      `<span class="v" ${rowEnd}><span class="muted">${esc(b.blurb)}</span><button class="btn sm" data-pin-store="${esc(b.id)}">Pin on map</button></span></div>`).join('');
    const card = document.createElement('div');
    card.className = 'card store-map'; card.style.marginTop = '10px';
    card.innerHTML = `<h4>Shops, dealers &amp; armories</h4><div class="hint">Northgate Row, on the north edge of the city, and Eastgate Row just to its east. Pin a shop to mark it with a cyan diamond on the map.</div><div style="max-height:220px;overflow:auto">${rows}</div>`;
    body.appendChild(card);
    card.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement | null; const btn = t?.closest?.('[data-pin-store]') as HTMLElement | null; if (!btn) return;
      const b = NEW_STORES.find((x) => x.id === btn.dataset.pinStore); if (!b) return;
      try {
        const msg = g.toggleMapMarker(b.x, b.z, b.name);
        g.ui.toast(msg, 'info');
        g.ui.openMap();
      } catch (e) { console.warn('store map pin', e); }
    });
  };

  const origOpenMap = g.ui.openMap.bind(g.ui);
  g.ui.openMap = (): void => { origOpenMap(); try { inject(); } catch (e) { console.warn('store map inject', e); } };
  g.__storeMap = { inject, stores: NEW_STORES };
}
