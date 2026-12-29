// Progressive web app support: the game can be installed from the browser as an app,
// and the service worker (public/sw.js) keeps the app shell so it opens offline.

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const changeListeners = new Set<() => void>();

function emit(): void {
  changeListeners.forEach((cb) => cb());
}

/** True when the game already runs as an installed app (home screen / standalone window). */
export function isInstalledApp(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches
    || nav.standalone === true;
}

/** True when the browser offers its own install dialog (Chrome, Edge, Samsung Internet on Android). */
export function canPromptInstall(): boolean {
  return deferredPrompt !== null;
}

export function onInstallStateChange(cb: () => void): void {
  changeListeners.add(cb);
}

function installHelpText(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return 'On iPhone and iPad: tap the Share button, then choose "Add to Home Screen". NO TRACE then opens as a full-screen app.';
  }
  if (/Android/.test(ua)) {
    return 'On Android: open the browser menu (three dots) and choose "Install app" or "Add to Home screen". Chrome then installs NO TRACE on the phone as an app, with its own icon.';
  }
  return 'Open the browser menu and choose "Install NO TRACE" or "Add to Home screen". In Chrome and Edge, look for the install icon in the address bar.';
}

/** Show the browser's install dialog when it is available. Returns 'instructions' when the player must use the browser menu. */
export async function promptInstall(): Promise<'prompt' | 'instructions'> {
  const evt = deferredPrompt;
  if (!evt) return 'instructions';
  deferredPrompt = null;
  emit();
  try {
    await evt.prompt();
    await evt.userChoice;
  } catch {
    return 'instructions';
  }
  return 'prompt';
}

/** Small "how to install" dialog in the same style as the game's other modals. */
function showInstallHelp(): void {
  const root = document.getElementById('modal-root');
  if (!root || root.children.length > 0) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="modal-backdrop"><div class="modal">
      <div class="modal-head"><div><div class="modal-kicker">Install</div><h2 class="modal-title">Install NO TRACE</h2></div><button class="modal-close" data-close aria-label="Close">×</button></div>
      <div class="modal-body"><p style="margin:10px 0 0;color:#b5b3aa;line-height:1.65;font-size:14px"></p><div style="margin-top:16px"><button class="btn primary" data-close>Got it <span>→</span></button></div></div>
    </div></div>`;
  (wrap.querySelector('p') as HTMLElement).textContent = installHelpText();
  const backdrop = wrap.firstElementChild as HTMLElement;
  const close = (): void => {
    backdrop.remove();
    document.body.classList.remove('modal-open');
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') close(); };
  backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', onKey);
  root.appendChild(backdrop);
  document.body.classList.add('modal-open');
}

/** Adds the "Install App" entry to the title menu (the game UI is already built when this runs). */
export function mountInstallButton(): void {
  const nav = document.querySelector('#title-screen .title-menu');
  if (!nav || nav.querySelector('#title-install')) return;
  const btn = document.createElement('button');
  btn.className = 'tbtn';
  btn.id = 'title-install';
  btn.innerHTML = 'Install App <small>PLAY FROM YOUR HOME SCREEN</small>';
  btn.hidden = isInstalledApp();
  btn.addEventListener('click', async () => {
    // The browser shows its own install dialog when it can; otherwise tell the player where the menu entry is.
    if (await promptInstall() === 'prompt') return;
    showInstallHelp();
  });
  nav.appendChild(btn);
  onInstallStateChange(() => { btn.hidden = isInstalledApp(); });
}

export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Keep the event so the in-game "Install App" button can open the browser's dialog later.
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
  // The service worker is only for the built site (not the dev server).
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker registration failed:', err));
    });
  }
}
