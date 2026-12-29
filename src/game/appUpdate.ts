// "Update to latest version" for the Settings modal. The service worker keeps the game shell in the
// browser cache, so an installed app can stay on an old build. This removes the worker and the caches,
// then reloads so the browser fetches the newest build from the server.

export async function updateToLatest(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
  } catch { /* keep going: the reload still asks the server */ }
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch { /* keep going */ }
  const url = new URL(window.location.href);
  url.searchParams.set('v', String(Date.now()));
  window.location.replace(url.toString());
}

function addButton(): void {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const save = root.querySelector<HTMLButtonElement>('#set-save');
  if (!save || root.querySelector('#set-update')) return;
  const row = save.closest('.btn-row') ?? save.parentElement;
  if (!row) return;
  const btn = document.createElement('button');
  btn.className = 'btn';
  btn.id = 'set-update';
  btn.innerHTML = 'Update to latest version <span>Clear cache and reload</span>';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Updating…';
    await updateToLatest();
  });
  row.insertBefore(btn, save);
}

/** Adds the update button to Settings and removes the cache-busting query from the address bar after the reload. */
export function mountUpdateButton(): void {
  const u = new URL(window.location.href);
  if (u.searchParams.has('v')) {
    u.searchParams.delete('v');
    window.history.replaceState(null, '', u.toString());
  }
  const root = document.getElementById('modal-root') ?? document.body;
  addButton();
  new MutationObserver(() => addButton()).observe(root, { childList: true, subtree: true });
}
