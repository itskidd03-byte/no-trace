// Quick switches for the hidden invisibility (nighttime) and invincibility (himothymcgee) cheats.
// After a cheat has been entered once in the commissary or tablet search bar, a Cheats card in the
// pause menu (Esc or the HUD pause button) lets the player turn it ON or OFF at any time, anywhere.
// Installed from main.ts after cheatCodes.ts.
import { pushLog } from './state';

export function installCheatToggles(game: any): void {
  const g = game as any;
  if (!g || !g.ui || g.__cheatTogglesInstalled) return;
  g.__cheatTogglesInstalled = true;

  const cheats = (): any => {
    const f = g.state.flags;
    if (!f.cheats || typeof f.cheats !== 'object') f.cheats = {};
    if (!f.cheats.known || typeof f.cheats.known !== 'object') f.cheats.known = {};
    return f.cheats;
  };
  const mark = (key: 'invis' | 'invincible'): void => { cheats().known[key] = true; };
  const set = (key: 'invis' | 'invincible', on: boolean): void => {
    const c = cheats(); c[key] = on; c.known[key] = true;
    const text = key === 'invis'
      ? (on ? 'Cheat: invisibility ON. Nobody sees you — not guards, not police, not cameras, not any person.' : 'Cheat: invisibility OFF. You can be seen again.')
      : (on ? 'Cheat: invincibility ON. Nobody can hurt you.' : 'Cheat: invincibility OFF. You can be hurt again.');
    try { pushLog(g.state, text, 'info'); g.ui.toast(text, 'good'); g.saveAuto?.(); } catch { /* feedback only */ }
  };

  // Any entry of a toggle code unlocks its switch, even when the code turns the cheat off.
  const origCode = typeof g.commissaryCode === 'function' ? g.commissaryCode.bind(g) : null;
  if (origCode) {
    g.commissaryCode = (raw: string): string | null => {
      const res = origCode(raw);
      const code = String(raw ?? '').trim().toLowerCase();
      if (code === 'nighttime') mark('invis'); else if (code === 'himothymcgee') mark('invincible');
      return res;
    };
  }

  // Cheats turned on by any other path are remembered as unlocked too.
  const tick = (): void => { const c = cheats(); if (c.invis) c.known.invis = true; if (c.invincible) c.known.invincible = true; };

  const addPanel = (): void => {
    const c = cheats(); const root = g.ui.modalRoot; if (!root) return;
    const body = root.querySelector('.modal .modal-body'); if (!body || body.querySelector('.cheat-toggles')) return;
    const rows: string[] = [];
    const row = (key: 'invis' | 'invincible', name: string, help: string): string => {
      const on = !!c[key];
      return `<div class="staff-row"><div class="staff-info"><div class="staff-name">${name} <span class="muted" style="font-weight:400">· ${on ? 'ON' : 'OFF'}</span></div>`
        + `<div class="staff-meta">${help}</div></div><div class="staff-actions">`
        + `<button class="btn sm ${on ? 'danger' : 'primary'}" data-cheat-toggle="${key}">${on ? 'Turn OFF' : 'Turn ON'}</button></div></div>`;
    };
    if (c.known.invis) rows.push(row('invis', 'Invisibility', 'Nobody sees you: no witnesses, no cameras, no patrol stops, no arrests.'));
    if (c.known.invincible) rows.push(row('invincible', 'Invincibility', 'Nobody can hurt you: no damage, no collapse, no death.'));
    if (!rows.length) return;
    const card = document.createElement('div'); card.className = 'card cheat-toggles';
    card.innerHTML = '<h4>Cheats</h4>' + rows.join('') + '<div class="hint">Switch these on or off at any time. The codes still work in the commissary and tablet search bars.</div>';
    body.insertBefore(card, body.firstChild);
    card.querySelectorAll<HTMLElement>('[data-cheat-toggle]').forEach((el) => el.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const key = el.dataset.cheatToggle as 'invis' | 'invincible';
      set(key, !c[key]);
      card.remove(); addPanel();
    }));
  };

  const ui = g.ui;
  const origPause = typeof ui.openPause === 'function' ? ui.openPause.bind(ui) : null;
  if (origPause) ui.openPause = (): void => { origPause(); try { addPanel(); } catch { /* the card is only extra detail */ } };

  const origUpdate = g.update.bind(g);
  g.update = (dt: number): void => { origUpdate(dt); try { tick(); } catch { /* ignore */ } };
  g.__cheatToggles = { set, get cheats() { return cheats(); } };
}
