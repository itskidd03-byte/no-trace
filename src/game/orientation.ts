// Portrait / landscape play choice for touch devices.
// The choice is saved on the device. When the device is held the other way round, a full-screen prompt asks the
// player to turn it. Where the browser allows it, the screen orientation is locked to the chosen one.
export type OrientPref = 'portrait' | 'landscape';

const KEY = 'nt_orient_v1';

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}

function isPref(v: unknown): v is OrientPref { return v === 'portrait' || v === 'landscape'; }

/** Saved choice, or 'landscape' (the default for the 3D view) when nothing is saved. */
export function getOrientPref(): OrientPref {
  try { const v = localStorage.getItem(KEY); if (isPref(v)) return v; } catch { /* storage can be blocked */ }
  return 'landscape';
}

export function saveOrientPref(p: OrientPref): void {
  try { localStorage.setItem(KEY, p); } catch { /* ignore */ }
}

/** The way the screen is held right now. */
export function currentPhysicalOrientation(): OrientPref {
  if (typeof window === 'undefined') return 'landscape';
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

/** Ask the browser to rotate (and, where possible, lock) the screen. Must be called from a tap. Fails quietly. */
export function lockOrientation(pref: OrientPref): void {
  try {
    const so = (screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
    if (!so || typeof so.lock !== 'function') return;
    const p = so.lock(pref);
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Most browsers need fullscreen before they allow a lock. Try once, then rely on the turn prompt.
        const el = document.documentElement as HTMLElement & { requestFullscreen?: () => Promise<void> };
        if (!el.requestFullscreen) return;
        try {
          Promise.resolve(el.requestFullscreen()).then(() => so.lock?.(pref)).catch(() => { /* ignore */ });
        } catch { /* ignore */ }
      });
    }
  } catch { /* ignore */ }
}

/**
 * Show the "turn your device" prompt while the device is held the other way than the player chose.
 * Returns true when the prompt is showing.
 */
export function refreshOrientationPrompt(pref: OrientPref): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.getElementById('rotate-screen');
  const cur = currentPhysicalOrientation();
  const wrong = isTouchDevice() && pref !== cur;
  const b = document.body;
  b.classList.toggle('view-portrait', pref === 'portrait');
  b.classList.toggle('view-landscape', pref === 'landscape');
  if (!el) return wrong;
  el.classList.toggle('on', wrong);
  el.setAttribute('aria-hidden', wrong ? 'false' : 'true');
  const t = document.getElementById('rotate-title');
  const s = document.getElementById('rotate-sub');
  const btn = document.getElementById('rotate-switch');
  if (t) t.textContent = pref === 'landscape' ? 'Turn your device sideways' : 'Turn your device upright';
  if (s) s.textContent = pref === 'landscape' ? 'NO TRACE is set to play in landscape.' : 'NO TRACE is set to play in portrait.';
  if (btn) btn.textContent = cur === 'portrait' ? 'Play in portrait instead' : 'Play in landscape instead';
  return wrong;
}
